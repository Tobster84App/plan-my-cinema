<?php
// Konten: Registrierung, Bestätigung, Anmeldung, Passwort, Bericht-Angaben, Logo, Löschen, Verwaltung.
// Reine Logik; die Endpunkte unter api/ rufen sie auf.
declare(strict_types=1);
require_once __DIR__ . '/kern.php';

const EXPORT_TAGE = 30;          // nach Ende der Laufzeit noch 30 Tage Räume herunterladen, dann löschen
const LOGO_MAX_BYTES = 500_000;  // 500 KB (Klickmuster, Bildschirm 8)

function t(string $k, array $w = [], string $sprache = 'de'): string {
  static $texte = null;
  $texte ??= require __DIR__ . '/texte.php';
  $s = $texte[$sprache][$k] ?? $texte['de'][$k] ?? $texte['admin'][$k];
  return preg_replace_callback('/\{(\w+)\}/', fn($m) => (string)($w[$m[1]] ?? $m[0]), $s);
}
function url_zu(string $pfad): string { return rtrim(konfig()['site_url'], '/') . $pfad; }
// Seiten der Pro-Oberfläche (src/i18n/routes.ts); $seite = deutscher Name
function pro_pfad(string $sprache, string $seite): string {
  $en = ['anmelden/' => 'sign-in/', 'bestaetigen/' => 'confirm/', 'passwort/' => 'password/', 'verwaltung/' => 'admin/', 'konto/' => 'account/', 'raeume/' => 'rooms/', 'bestellen/' => 'order/'];
  return $sprache === 'en' ? '/en/pro/' . ($en[$seite] ?? $seite) : '/de/pro/' . $seite;
}
function sprache(array $d): string { return ($d['sprache'] ?? '') === 'en' ? 'en' : 'de'; }
function datum_de(?string $iso): string { return $iso ? gmdate('d.m.Y', strtotime($iso . ' UTC')) : ''; }

function &sitzung(): array {
  if (defined('PMC_TEST')) { $GLOBALS['PMC_SITZUNG'] ??= []; return $GLOBALS['PMC_SITZUNG']; }
  // Ohne Cookie keine Sitzung starten: das Cookie entsteht erst bei der Anmeldung
  if (session_status() !== PHP_SESSION_ACTIVE && !isset($_COOKIE[SITZUNG_COOKIE])) { static $leer = []; $leer = []; return $leer; }
  sitzung_starten();
  return $_SESSION;
}

function konto_laden(int $id): ?array {
  $q = db()->prepare('SELECT * FROM konten WHERE id = ?');
  $q->execute([$id]);
  return $q->fetch() ?: null;
}
function konto_per_email(string $email): ?array {
  $q = db()->prepare('SELECT * FROM konten WHERE email = ?');
  $q->execute([$email]);
  return $q->fetch() ?: null;
}

// Zugang zu den Pro-Funktionen: voll (Laufzeit gültig), export (bis 30 Tage nach Ende nur herunterladen), keiner
function zugang(array $k, ?string $heute = null): string {
  $heute ??= heute();
  if ($k['status'] === 'gesperrt' || $k['status'] === 'unbestaetigt') return 'keiner';
  if ($k['rolle'] === 'admin') return 'voll';
  if ($k['status'] !== 'aktiv' || !$k['lizenz_bis']) return 'keiner';
  if ($k['lizenz_bis'] >= $heute) return 'voll';
  return $heute <= plus($k['lizenz_bis'], '+' . EXPORT_TAGE . ' days') ? 'export' : 'keiner';
}

// Datum verschieben; Monate auf das Monatsende begrenzen (31.03. + 1 Monat = 30.04.)
function plus(string $datum, string $was): string {
  if (preg_match('/^([+-]?\d+) months?$/', $was, $m)) {
    [$j, $mo, $t] = array_map('intval', explode('-', $datum));
    $z = $j * 12 + ($mo - 1) + (int)$m[1];
    $nj = intdiv($z, 12); $nm = $z % 12 + 1;
    $max = (int)gmdate('t', gmmktime(0, 0, 0, $nm, 1, $nj));
    return sprintf('%04d-%02d-%02d', $nj, $nm, min($t, $max));
  }
  return gmdate('Y-m-d', strtotime($datum . ' ' . $was . ' UTC'));
}

function oeffentlich(array $k): array {
  return ['email' => $k['email'], 'name' => $k['name'], 'firma' => $k['firma'], 'strasse' => $k['strasse'], 'plz' => $k['plz'],
          'ort' => $k['ort'], 'land' => $k['land'], 'ustid' => $k['ustid'], 'sprache' => $k['sprache'], 'status' => $k['status'], 'rolle' => $k['rolle'],
          'lizenzBis' => $k['lizenz_bis'], 'test' => (bool)$k['test'], 'zugang' => zugang($k), 'gekuendigt' => (bool)$k['gekuendigt'],
          'berichtFirma' => $k['bericht_firma'], 'hatLogo' => logo_vorhanden((int)$k['id']), 'startetAm' => spaeterer_start($k)];
}

// Bezahlt, aber Freischaltung erst nach Ablauf der Widerrufsfrist: Beginn der nächsten Laufzeit, sonst null
function spaeterer_start(array $k): ?string {
  if ($k['status'] !== 'wartet') return null;
  $q = db()->prepare("SELECT MIN(leistung_von) FROM bestellungen WHERE konto_id = ? AND status = 'bezahlt' AND art <> 'storno' AND leistung_von > ?");
  $q->execute([$k['id'], heute()]);
  $v = $q->fetchColumn();
  return $v ? (string)$v : null;
}

function aktuelles_konto(): ?array {
  $s = &sitzung();
  if (empty($s['konto_id'])) return null;
  $k = konto_laden((int)$s['konto_id']);
  if (!$k || $k['status'] === 'gesperrt') { $s = []; return null; }
  return $k;
}
function konto_pflicht(): array { $k = aktuelles_konto(); if (!$k) fehler('nichtAngemeldet', 401); return $k; }
function admin_pflicht(): array {
  $k = konto_pflicht();
  if ($k['rolle'] !== 'admin') fehler('keinRecht', 403);
  return $k;
}

/* ---------- Registrierung (geschlossen, bis der Inhaber Pro freigibt) ---------- */
function registrierung_offen(): bool { return (bool)(konfig()['registrierung'] ?? false); }

function registrieren(array $d): array {
  if (!registrierung_offen()) fehler('registrierungGeschlossen', 403);
  bremse('reg|' . ip(), 5, 3600);
  $email = email_pruefen((string)($d['email'] ?? ''));
  $pw = (string)($d['passwort'] ?? '');
  passwort_pruefen($pw);
  $sp = sprache($d);
  // Anschrift erst bei der Bestellung Pflicht (für die Rechnung); hier freiwillig
  $f = ['name' => text($d, 'name', 100), 'firma' => text($d, 'firma', 150, false), 'strasse' => text($d, 'strasse', 150, false),
        'plz' => text($d, 'plz', 20, false), 'ort' => text($d, 'ort', 100, false), 'land' => text($d, 'land', 100, false)];
  if (empty($d['zustimmung'])) fehler('zustimmung', 400, ['feld' => 'zustimmung']);
  versuch('reg|' . ip());
  if (konto_per_email($email)) {
    // Keine Auskunft, ob die Adresse schon registriert ist: gleiche Antwort, Hinweis nur per E-Mail
    mail_senden($email, t('vorhanden_betreff', [], $sp), t('vorhanden_text', ['link' => url_zu(pro_pfad($sp, 'passwort/'))], $sp));
    return ['ok' => true];
  }
  db()->prepare('INSERT INTO konten (email, pw_hash, name, firma, strasse, plz, ort, land, sprache, status, rolle, erstellt, zustimmung)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    ->execute([$email, password_hash($pw, PASSWORD_DEFAULT), $f['name'], $f['firma'], $f['strasse'], $f['plz'], $f['ort'], $f['land'], $sp,
               'unbestaetigt', 'kunde', jetzt(), jetzt()]);
  $id = (int)db()->lastInsertId();
  $token = token_erzeugen($id, 'bestaetigen', 48 * 3600);
  mail_senden($email, t('bestaetigen_betreff', [], $sp), t('bestaetigen_text', ['name' => $f['name'], 'link' => url_zu(pro_pfad($sp, 'bestaetigen/') . '#' . $token)], $sp));
  return ['ok' => true];
}

function bestaetigen(array $d): array {
  $id = token_einloesen((string)($d['token'] ?? ''), 'bestaetigen');
  $k = $id ? konto_laden($id) : null;
  if (!$k) fehler('linkUngueltig');
  if ($k['status'] === 'unbestaetigt') {
    db()->prepare('UPDATE konten SET status = ?, bestaetigt = ? WHERE id = ?')->execute(['frei', jetzt(), $id]);
    mail_senden(konfig()['mail_admin'], t('admin_neu_betreff', $k), t('admin_neu_text', $k + ['link' => url_zu('/de/pro/verwaltung/')]));
  }
  return ['ok' => true];
}

/* ---------- Anmeldung ---------- */
function anmelden(array $d): array {
  $email = mb_strtolower(trim((string)($d['email'] ?? '')));
  bremse('login|' . hash('sha256', $email), 5, 900);
  bremse('loginip|' . ip(), 20, 900);
  $k = $email !== '' ? konto_per_email($email) : null;
  $ok = $k && password_verify((string)($d['passwort'] ?? ''), $k['pw_hash']);
  if (!$ok) {
    versuch('login|' . hash('sha256', $email)); versuch('loginip|' . ip());
    fehler('anmeldung', 401);
  }
  if ($k['status'] === 'unbestaetigt') fehler('nichtBestaetigt', 403);
  if ($k['status'] === 'gesperrt') fehler('gesperrt', 403);
  if (password_needs_rehash($k['pw_hash'], PASSWORD_DEFAULT)) db()->prepare('UPDATE konten SET pw_hash = ? WHERE id = ?')->execute([password_hash((string)$d['passwort'], PASSWORD_DEFAULT), $k['id']]);
  if (!defined('PMC_TEST')) { sitzung_starten(); session_regenerate_id(true); }
  $s = &sitzung();
  $s['konto_id'] = (int)$k['id'];
  db()->prepare('UPDATE konten SET letzte_anmeldung = ? WHERE id = ?')->execute([jetzt(), $k['id']]);
  return ['ok' => true, 'konto' => oeffentlich(konto_laden((int)$k['id']))];
}

function abmelden(): array {
  $s = &sitzung();
  $s = [];
  if (!defined('PMC_TEST') && session_status() === PHP_SESSION_ACTIVE) {
    session_destroy();
    setcookie(SITZUNG_COOKIE, '', ['expires' => 1, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
  }
  return ['ok' => true];
}

function ich(): array {
  $k = aktuelles_konto();
  return ['ok' => true, 'konto' => $k ? oeffentlich($k) : null, 'registrierung' => registrierung_offen()];
}

/* ---------- Passwort ---------- */
function passwort_vergessen(array $d): array {
  bremse('pwv|' . ip(), 5, 3600);
  versuch('pwv|' . ip());
  $email = mb_strtolower(trim((string)($d['email'] ?? '')));
  $k = filter_var($email, FILTER_VALIDATE_EMAIL) ? konto_per_email($email) : null;
  if (!$k && $email === mb_strtolower((string)konfig()['admin_email'])) $k = admin_anlegen($email);
  if ($k && $k['status'] !== 'gesperrt') {
    $sp = $k['sprache'];
    $token = token_erzeugen((int)$k['id'], 'passwort', 3600);
    mail_senden($email, t('passwort_betreff', [], $sp), t('passwort_text', ['link' => url_zu(pro_pfad($sp, 'passwort/') . '#' . $token)], $sp));
  }
  return ['ok' => true]; // immer gleiche Antwort
}

// Erstes Verwalterkonto ohne Registrierung: „Passwort vergessen“ mit admin_email legt es an.
// Den Link erhält nur das Postfach des Inhabers; bis dahin ist ein Zufallspasswort hinterlegt.
function admin_anlegen(string $email): array {
  db()->prepare('INSERT INTO konten (email, pw_hash, name, status, rolle, erstellt, bestaetigt, zustimmung) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    ->execute([$email, password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT), 'Verwalter', 'aktiv', 'admin', jetzt(), jetzt(), jetzt()]);
  return konto_laden((int)db()->lastInsertId());
}

function passwort_neu(array $d): array {
  $pw = (string)($d['passwort'] ?? '');
  passwort_pruefen($pw);
  $id = token_einloesen((string)($d['token'] ?? ''), 'passwort');
  if (!$id) fehler('linkUngueltig');
  db()->prepare('UPDATE konten SET pw_hash = ? WHERE id = ?')->execute([password_hash($pw, PASSWORD_DEFAULT), $id]);
  // Wer den Link aus der E-Mail nutzt, hat das Postfach bestätigt
  db()->prepare("UPDATE konten SET status = 'frei', bestaetigt = ? WHERE id = ? AND status = 'unbestaetigt'")->execute([jetzt(), $id]);
  return ['ok' => true];
}

function altes_passwort_pruefen(array $k, array $d): void {
  bremse('pwalt|' . $k['id'], 5, 900);
  if (!password_verify((string)($d['passwortAlt'] ?? ''), $k['pw_hash'])) { versuch('pwalt|' . $k['id']); fehler('passwortFalsch', 403); }
}

function passwort_aendern(array $d): array {
  $k = konto_pflicht();
  altes_passwort_pruefen($k, $d);
  $pw = (string)($d['passwort'] ?? '');
  passwort_pruefen($pw);
  db()->prepare('UPDATE konten SET pw_hash = ? WHERE id = ?')->execute([password_hash($pw, PASSWORD_DEFAULT), $k['id']]);
  return ['ok' => true];
}

/* ---------- Angaben im Konto ---------- */
function angaben(array $d): array {
  $k = konto_pflicht();
  $f = ['name' => text($d, 'name', 100), 'firma' => text($d, 'firma', 150, false), 'strasse' => text($d, 'strasse', 150, false),
        'plz' => text($d, 'plz', 20, false), 'ort' => text($d, 'ort', 100, false), 'land' => text($d, 'land', 100, false),
        'bericht_firma' => text($d, 'berichtFirma', 150, false), 'sprache' => sprache($d)];
  $sets = implode(', ', array_map(fn($s) => "$s = ?", array_keys($f)));
  db()->prepare("UPDATE konten SET $sets WHERE id = ?")->execute([...array_values($f), $k['id']]);
  return ['ok' => true, 'konto' => oeffentlich(konto_laden((int)$k['id']))];
}

/* ---------- Logo für den Bericht (nur mit Pro) ---------- */
function logo_vorhanden(int $id): bool { $q = db()->prepare('SELECT 1 FROM logos WHERE konto_id = ?'); $q->execute([$id]); return (bool)$q->fetchColumn(); }

function logo_setzen(array $d): array {
  $k = konto_pflicht();
  if (zugang($k) !== 'voll') fehler('keinZugang', 403);
  if (!preg_match('#^data:(image/(?:png|jpeg));base64,([A-Za-z0-9+/=]+)$#', (string)($d['bild'] ?? ''), $m)) fehler('logoFormat');
  $bin = base64_decode($m[2], true);
  if ($bin === false || $bin === '') fehler('logoFormat');
  if (strlen($bin) > LOGO_MAX_BYTES) fehler('logoGross', 413, ['max' => LOGO_MAX_BYTES]);
  // Inhalt prüfen, nicht nur die Angabe des Browsers
  $info = @getimagesizefromstring($bin);
  $typ = $info ? ($info[2] === IMAGETYPE_PNG ? 'image/png' : ($info[2] === IMAGETYPE_JPEG ? 'image/jpeg' : '')) : '';
  if ($typ === '' || $typ !== $m[1] || $info[0] < 1 || $info[1] < 1 || $info[0] > 4000 || $info[1] > 4000) fehler('logoFormat');
  db()->prepare('DELETE FROM logos WHERE konto_id = ?')->execute([$k['id']]);
  db()->prepare('INSERT INTO logos (konto_id, mime, daten, geaendert) VALUES (?, ?, ?, ?)')->execute([$k['id'], $typ, base64_encode($bin), jetzt()]);
  return ['ok' => true];
}
function logo_loeschen(): array { $k = konto_pflicht(); db()->prepare('DELETE FROM logos WHERE konto_id = ?')->execute([$k['id']]); return ['ok' => true]; }
function logo_laden(): array {
  $k = konto_pflicht();
  $q = db()->prepare('SELECT mime, daten FROM logos WHERE konto_id = ?');
  $q->execute([$k['id']]);
  $r = $q->fetch();
  return ['ok' => true, 'bild' => $r ? 'data:' . $r['mime'] . ';base64,' . $r['daten'] : null];
}

/* ---------- Konto löschen ---------- */
function konto_daten_loeschen(int $id): void {
  // Rechnungen bleiben (Aufbewahrungspflicht), nur die Verbindung zum Konto entfällt
  db()->prepare('UPDATE bestellungen SET konto_id = NULL WHERE konto_id = ?')->execute([$id]);
  foreach (['DELETE FROM raeume WHERE konto_id = ?', 'DELETE FROM logos WHERE konto_id = ?', 'DELETE FROM tokens WHERE konto_id = ?', 'DELETE FROM konten WHERE id = ?'] as $sql) {
    db()->prepare($sql)->execute([$id]);
  }
}

function konto_loeschen(array $d): array {
  $k = konto_pflicht();
  if ($k['rolle'] === 'admin') fehler('eigenesKonto');
  altes_passwort_pruefen($k, $d);
  konto_daten_loeschen((int)$k['id']);
  mail_senden($k['email'], t('geloescht_betreff', [], $k['sprache']), t('geloescht_text', ['name' => $k['name']], $k['sprache']));
  mail_senden(konfig()['mail_admin'], t('admin_geloescht_betreff', $k), t('admin_geloescht_text', $k + ['link' => url_zu('/de/pro/verwaltung/')]));
  abmelden();
  return ['ok' => true];
}

/* ---------- Verwaltung (nur Inhaber) ---------- */
function verwaltung_liste(): array {
  admin_pflicht();
  $rows = db()->query('SELECT k.id, k.email, k.name, k.firma, k.strasse, k.plz, k.ort, k.land, k.sprache, k.status, k.rolle, k.test, k.lizenz_bis,
                              k.erstellt, k.bestaetigt, k.letzte_anmeldung, k.notiz, k.gekuendigt,
                              (SELECT COUNT(DISTINCT r.gruppe) FROM raeume r WHERE r.konto_id = k.id) AS raeume
                       FROM konten k ORDER BY k.erstellt DESC')->fetchAll();
  foreach ($rows as &$r) {
    $r['zugang'] = zugang($r); $r['test'] = (bool)$r['test']; $r['gekuendigt'] = (bool)$r['gekuendigt'];
    $r['id'] = (int)$r['id']; $r['raeume'] = (int)$r['raeume'];
  }
  return ['ok' => true, 'konten' => $rows];
}

function verwaltung_aendern(array $d): array {
  $admin = admin_pflicht();
  $id = (int)($d['id'] ?? 0);
  $k = konto_laden($id);
  if (!$k) fehler('unbekannt', 404);
  if ((int)$k['id'] === (int)$admin['id'] && ($d['aktion'] ?? '') !== 'notiz') fehler('eigenesKonto');
  switch ($d['aktion'] ?? '') {
    case 'freischalten':
      $bis = (string)($d['bis'] ?? '');
      if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $bis) || $bis < heute()) fehler('datum', 400, ['feld' => 'bis']);
      if ($k['status'] === 'unbestaetigt') fehler('nichtBestaetigt');
      db()->prepare('UPDATE konten SET status = ?, lizenz_bis = ?, test = ?, erinnert_kunde = NULL, erinnert_admin = NULL WHERE id = ?')
        ->execute(['aktiv', $bis, empty($d['test']) ? 0 : 1, $id]);
      if (!empty($d['mail'])) {
        $sp = $k['sprache'];
        mail_senden($k['email'], t('freigeschaltet_betreff', [], $sp),
          t('freigeschaltet_text', ['name' => $k['name'], 'bis' => $sp === 'en' ? $bis : datum_de($bis), 'link' => url_zu(pro_pfad($sp, 'anmelden/'))], $sp));
      }
      break;
    case 'sperren': db()->prepare('UPDATE konten SET status = ? WHERE id = ?')->execute(['gesperrt', $id]); break;
    case 'entsperren': db()->prepare('UPDATE konten SET status = ? WHERE id = ?')->execute([$k['lizenz_bis'] ? 'aktiv' : 'frei', $id]); break;
    case 'notiz': db()->prepare('UPDATE konten SET notiz = ? WHERE id = ?')->execute([text($d, 'notiz', 500, false), $id]); break;
    case 'loeschen': konto_daten_loeschen($id); return ['ok' => true];
    default: fehler('aktion');
  }
  return ['ok' => true, 'konto' => oeffentlich(konto_laden($id))];
}
