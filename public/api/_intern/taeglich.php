<?php
// Tägliche Aufgaben (Cronjob im KAS): unbestätigte und lange unbenutzte Konten ohne Pro löschen, abgelaufene Links entfernen, Datenbank sichern.
// Pro-Laufzeit: Erinnerung 30 Tage vor dem Ende, Hinweis nach dem Ende, Räume und Logo 30 Tage danach löschen (Konto bleibt).
// Vertragsform (Inhaber, J1 a, 21.12.2026): 1 Jahr ohne automatische Verlängerung.
declare(strict_types=1);
require_once __DIR__ . '/bestellung.php';

const UNBESTAETIGT_TAGE = 14;  // unbestätigte Registrierungen löschen
const SICHERUNG_TAGE = 30;     // Datenbanksicherungen auf dem Server 30 Tage aufbewahren
const FREI_MONATE = 12;        // Konten ohne Pro nach 12 Monaten ohne Anmeldung löschen (Inhaber, J4, 21.12.2026)
const FREI_WARNUNG_TAGE = 30;  // vorher eine Erinnerung per E-Mail
const RECHNUNG_JAHRE = 8;      // § 14b Abs. 1 UStG, § 147 Abs. 3 AO: 8 Jahre ab Ende des Rechnungsjahres

function tagesaufgaben(?string $heute = null): array {
  $heute ??= heute();
  $log = [];
  $q = db()->prepare("SELECT id, email, erstellt FROM konten WHERE status = 'unbestaetigt' AND rolle <> 'admin' AND erstellt < ?");
  $q->execute([plus($heute, '-' . UNBESTAETIGT_TAGE . ' days') . ' 00:00:00']);
  foreach ($q->fetchAll() as $k) { konto_daten_loeschen((int)$k['id']); $log[] = "Unbestätigtes Konto gelöscht: {$k['email']}"; }
  // Konten ohne Pro: zuletzt aktiv = letzte Anmeldung, sonst Bestätigung
  $q = db()->query("SELECT * FROM konten WHERE status = 'frei' AND rolle <> 'admin'");
  foreach ($q->fetchAll() as $k) {
    $zuletzt = substr((string)($k['letzte_anmeldung'] ?? $k['bestaetigt'] ?? $k['erstellt']), 0, 10);
    // nach einem abgelaufenen Pro zählt die Frist erst ab dem Löschen der Räume
    if ($k['lizenz_bis']) $zuletzt = max($zuletzt, plus($k['lizenz_bis'], '+' . EXPORT_TAGE . ' days'));
    $loeschen = plus($zuletzt, '+' . FREI_MONATE . ' months');
    if ($heute >= $loeschen) {
      konto_daten_loeschen((int)$k['id']);
      $log[] = "Konto ohne Pro nach " . FREI_MONATE . " Monaten ohne Anmeldung gelöscht: {$k['email']}";
    } elseif ($heute >= plus($loeschen, '-' . FREI_WARNUNG_TAGE . ' days') && $k['erinnert_kunde'] !== $loeschen) {
      $sp = $k['sprache'];
      mail_senden($k['email'], t('frei_warnung_betreff', [], $sp), t('frei_warnung_text', ['name' => $k['name'],
        'datum' => $sp === 'en' ? $loeschen : datum_de($loeschen), 'link' => url_zu(pro_pfad($sp, 'anmelden/'))], $sp));
      db()->prepare('UPDATE konten SET erinnert_kunde = ? WHERE id = ?')->execute([$loeschen, $k['id']]);
    }
  }
  $log = [...$log, ...pro_laufzeiten($heute)];
  // Rechnungen nach Ablauf der Aufbewahrungsfrist löschen: Rechnung aus Jahr J bis 31.12. J+8 aufbewahren
  $grenze = ((int)substr($heute, 0, 4) - RECHNUNG_JAHRE - 1) . '-12-31';
  $q = db()->prepare('DELETE FROM bestellungen WHERE datum <= ?');
  $q->execute([$grenze]);
  if ($q->rowCount() > 0) $log[] = "{$q->rowCount()} Rechnung(en) nach Ablauf der Aufbewahrungsfrist gelöscht (bis Rechnungsjahr " . substr($grenze, 0, 4) . ')';
  db()->prepare('DELETE FROM tokens WHERE ablauf < ?')->execute([plus($heute, '-7 days') . ' 00:00:00']);
  $s = datenbank_sichern($heute);
  if ($s) $log[] = $s;
  if ($log) {
    mail_senden(konfig()['mail_admin'], t('admin_tag_betreff', ['datum' => datum_de($heute)]),
      t('admin_tag_text', ['datum' => datum_de($heute), 'liste' => '- ' . implode("\n- ", $log), 'link' => url_zu('/de/pro/verwaltung/')]));
  }
  return $log;
}

function pro_laufzeiten(string $heute): array {
  $log = faellige_freischaltungen($heute);
  $q = db()->query("SELECT * FROM konten WHERE status = 'aktiv' AND rolle <> 'admin' AND lizenz_bis IS NOT NULL");
  foreach ($q->fetchAll() as $k) {
    $bis = $k['lizenz_bis'];
    $sp = $k['sprache'];
    $loeschen = plus($bis, '+' . EXPORT_TAGE . ' days');
    if ($heute > $loeschen) {
      foreach (['DELETE FROM raeume WHERE konto_id = ?', 'DELETE FROM logos WHERE konto_id = ?'] as $sql) db()->prepare($sql)->execute([$k['id']]);
      db()->prepare("UPDATE konten SET status = 'frei', test = 0, erinnert_kunde = NULL WHERE id = ?")->execute([$k['id']]);
      $log[] = "Pro beendet, Räume und Logo gelöscht: {$k['email']} (Ende {$bis})";
    } elseif ($heute > $bis) {
      if ($k['erinnert_kunde'] !== "ende:$bis") {
        mail_senden($k['email'], t('abgelaufen_betreff', [], $sp), t('abgelaufen_text', ['name' => $k['name'],
          'bis' => $sp === 'en' ? $bis : datum_de($bis), 'loeschen' => $sp === 'en' ? $loeschen : datum_de($loeschen), 'link' => url_zu(pro_pfad($sp, 'konto/'))], $sp));
        db()->prepare('UPDATE konten SET erinnert_kunde = ? WHERE id = ?')->execute(["ende:$bis", $k['id']]);
        $log[] = "Pro abgelaufen (Hinweis verschickt): {$k['email']}";
      }
    } elseif ($heute >= plus($bis, '-' . ERINNERUNG_TAGE . ' days') && !(int)$k['test'] && $k['erinnert_kunde'] !== "vorher:$bis") {
      // keine Erinnerung, wenn schon eine Verlängerung bestellt ist (offen oder bezahlt mit späterem Beginn)
      $offen = db()->prepare("SELECT COUNT(*) FROM bestellungen WHERE konto_id = ? AND art <> 'storno' AND (status = 'offen' OR (status = 'bezahlt' AND leistung_von > ?))");
      $offen->execute([$k['id'], $bis]);
      if (!(int)$offen->fetchColumn()) {
        mail_senden($k['email'], t('ende_erinnerung_betreff', ['bis' => $sp === 'en' ? $bis : datum_de($bis)], $sp), t('ende_erinnerung_text', ['name' => $k['name'],
          'bis' => $sp === 'en' ? $bis : datum_de($bis), 'link' => url_zu(pro_pfad($sp, 'bestellen/'))], $sp));
        $log[] = "Erinnerung vor Laufzeitende: {$k['email']} (Ende {$bis})";
      }
      db()->prepare('UPDATE konten SET erinnert_kunde = ? WHERE id = ?')->execute(["vorher:$bis", $k['id']]);
    }
  }
  // überfällige Rechnungen nur melden (kein automatisches Storno)
  $q = db()->prepare("SELECT nummer, email, faellig FROM bestellungen WHERE status = 'offen' AND art <> 'storno' AND faellig < ?");
  $q->execute([$heute]);
  foreach ($q->fetchAll() as $b) $log[] = "Rechnung {$b['nummer']} ({$b['email']}) überfällig seit " . datum_de($b['faellig']);
  return $log;
}

// Sicherung im gesperrten Ordner auf dem Server (nicht im Drive: enthält Kundendaten)
function datenbank_sichern(string $heute): ?string {
  $ordner = konfig()['sicherung_ordner'] ?? (__DIR__ . '/sicherungen');
  if (!is_dir($ordner) && !@mkdir($ordner, 0700, true)) return 'Sicherung fehlgeschlagen: Ordner nicht anlegbar';
  $daten = ['erstellt' => jetzt()];
  foreach (['konten', 'raeume', 'logos', 'bestellungen', 'nummern'] as $tab) $daten[$tab] = db()->query("SELECT * FROM $tab")->fetchAll();
  $datei = "$ordner/pro-db_$heute.json.gz";
  if (file_put_contents($datei, gzencode(json_encode($daten, JSON_UNESCAPED_UNICODE), 9)) === false) return 'Sicherung fehlgeschlagen: Datei nicht schreibbar';
  @chmod($datei, 0600);
  foreach (glob("$ordner/pro-db_*.json.gz") ?: [] as $alt) {
    if (preg_match('/pro-db_(\d{4}-\d{2}-\d{2})\.json\.gz$/', $alt, $m) && $m[1] < plus($heute, '-' . SICHERUNG_TAGE . ' days')) @unlink($alt);
  }
  return null;
}

// Schlüssel des Cronjobs: als ?k=… in der Adresse oder als Passwort der HTTP-Anmeldung
// (im KAS lassen sich für Cronjobs Benutzer und Passwort eintragen; Benutzername beliebig)
function cron_erlaubt(array $server, array $get): bool {
  $soll = (string)(konfig()['cron_schluessel'] ?? '');
  if (strlen($soll) < 32) return false;
  $ist = (string)($get['k'] ?? '');
  if ($ist === '') $ist = (string)($server['PHP_AUTH_PW'] ?? '');
  if ($ist === '') {
    $kopf = (string)($server['HTTP_AUTHORIZATION'] ?? $server['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if (stripos($kopf, 'basic ') === 0) {
      $paar = base64_decode(substr($kopf, 6), true);
      if ($paar !== false && str_contains($paar, ':')) $ist = substr($paar, strpos($paar, ':') + 1);
    }
  }
  return $ist !== '' && hash_equals($soll, $ist);
}
