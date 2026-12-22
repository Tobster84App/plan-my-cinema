<?php
// Plan My Cinema Pro – Bestellung, Rechnung (PDF), Zahlungseingang, Storno.
// Entscheidungen des Inhabers (22.12.2026): Rechnung als PDF per E-Mail und im Konto (K1 a), getrennt vom Konto aufbewahrt (K2),
// Nummern PMC-JJJJ-NNNN (K3), Absender laut Impressum, IBAN als Secret, Zahlungsziel 14 Tage (K4),
// Freischaltung über „Zahlung erhalten“ in der Verwaltung (K5), Bestellung zunächst nur aus Deutschland (K6 a).
// Vertragsform (J1 a): 1 Jahr ohne automatische Verlängerung. Kleinunternehmer nach § 19 UStG (Inhaber, 22.12.2026): keine USt,
// Rechnung nach § 34a UStDV mit Hinweis auf die Steuerbefreiung. Widerruf (F1 a, 22.12.2026): Pro ist eine digitale Dienstleistung
// (§ 327 Abs. 2 BGB); Freischaltung vor Ablauf der Widerrufsfrist nur, wenn der Kunde das ausdrücklich verlangt (Häkchen „sofort“,
// dann Wertersatz nach § 357a Abs. 2 BGB), sonst erst am Tag nach Ablauf der 14 Tage (§ 355 Abs. 2 BGB, Beginn mit Vertragsschluss).
declare(strict_types=1);
require_once __DIR__ . '/konten.php';
require_once __DIR__ . '/pdf.php';

const LAUFZEIT_MONATE = 12;
const ERINNERUNG_TAGE = 30;   // Erinnerung vor Laufzeitende

function rechnung_konfig(): array {
  $r = (konfig()['rechnung'] ?? []) + [
    'offen' => false,               // Bestellung erst nach Rechtsprüfung und „los“ des Inhabers
    'preis_brutto_cent' => null,    // Preis noch offen
    'kleinunternehmer' => true,     // § 19 UStG: keine Umsatzsteuer
    'ust_satz' => 19,               // nur ohne Kleinunternehmerregelung
    'steuernummer' => '', 'ustid' => '',
    'iban' => '', 'bic' => '', 'bank' => '',
    'zahlungsziel_tage' => 14,
    'absender' => ['KernDigit', 'Inhaber: Tobias Kern', 'Leharweg 17', '74193 Schwaigern', 'Deutschland'],
    'absender_email' => 'info@plan-my-cinema.com',
  ];
  if ($r['kleinunternehmer']) $r['ust_satz'] = 0;
  return $r;
}

const WIDERRUF_TAGE = 14;
// Erster Tag nach Ablauf der Widerrufsfrist (Frist beginnt mit Vertragsschluss am Bestelltag)
function nach_widerrufsfrist(string $bestellt): string { return plus($bestellt, '+' . (WIDERRUF_TAGE + 1) . ' days'); }

// Warum gerade nicht bestellt werden kann (leer = möglich)
function bestellung_fehlt(): array {
  $r = rechnung_konfig();
  $fehlt = [];
  if (!$r['offen']) $fehlt[] = 'freigabe';
  if (!is_int($r['preis_brutto_cent']) || $r['preis_brutto_cent'] <= 0) $fehlt[] = 'preis';
  if ($r['steuernummer'] === '' && $r['ustid'] === '') $fehlt[] = 'steuernummer';
  if ($r['iban'] === '') $fehlt[] = 'iban';
  return $fehlt;
}

// Bruttopreis → Netto und Steuer (Netto gerundet, Steuer = Differenz, damit die Summe stimmt)
function preis_aufteilen(int $brutto, int $satz): array {
  $netto = (int)round($brutto * 100 / (100 + $satz));
  return ['brutto' => $brutto, 'netto' => $netto, 'ust' => $brutto - $netto, 'satz' => $satz];
}

function euro(int $cent): string {
  $v = number_format(abs($cent) / 100, 2, ',', '.');
  return ($cent < 0 ? '-' : '') . $v . ' €';
}

// Nächste Rechnungsnummer (fortlaufend je Jahr, in derselben Transaktion wie die Rechnung)
function naechste_nummer(string $datum): string {
  $jahr = (int)substr($datum, 0, 4);
  $u = db()->prepare('UPDATE nummern SET letzte = letzte + 1 WHERE jahr = ?');
  $u->execute([$jahr]);
  if ($u->rowCount() === 0) db()->prepare('INSERT INTO nummern (jahr, letzte) VALUES (?, 1)')->execute([$jahr]);
  $q = db()->prepare('SELECT letzte FROM nummern WHERE jahr = ?');
  $q->execute([$jahr]);
  return sprintf('PMC-%d-%04d', $jahr, (int)$q->fetchColumn());
}

// Welche Bestellung als Nächstes ansteht: neu (noch nie Pro / abgelaufen) oder Verlängerung (läuft noch)
function bestell_art(array $k, string $heute): array {
  if ($k['status'] === 'aktiv' && $k['lizenz_bis'] && $k['lizenz_bis'] >= $heute) {
    $von = plus($k['lizenz_bis'], '+1 days');
    return ['art' => 'verlaengerung', 'von' => $von, 'bis' => laufzeit_ende($von)];
  }
  return ['art' => 'neu', 'von' => null, 'bis' => null];
}
function laufzeit_ende(string $von): string { return plus(plus($von, '+' . LAUFZEIT_MONATE . ' months'), '-1 days'); }

function offene_bestellung(int $kontoId): ?array {
  $q = db()->prepare("SELECT * FROM bestellungen WHERE konto_id = ? AND status = 'offen' AND art <> 'storno' ORDER BY id DESC");
  $q->execute([$kontoId]);
  return $q->fetch() ?: null;
}

function bestellung_oeffentlich(array $b): array {
  return ['id' => (int)$b['id'], 'nummer' => $b['nummer'], 'art' => $b['art'], 'datum' => $b['datum'], 'faellig' => $b['faellig'],
          'brutto' => (int)$b['brutto_cent'], 'status' => $b['status'], 'bezahltAm' => $b['bezahlt_am'],
          'von' => $b['leistung_von'], 'bis' => $b['leistung_bis'], 'stornoZu' => $b['storno_zu'] === null ? null : (int)$b['storno_zu'],
          'sofort' => (bool)($b['sofort'] ?? false)];
}

/* ---------- Kunde ---------- */

// Daten für die Bestellseite
function bestell_info(): array {
  $k = konto_pflicht();
  $r = rechnung_konfig();
  $preis = is_int($r['preis_brutto_cent']) ? preis_aufteilen($r['preis_brutto_cent'], (int)$r['ust_satz']) : null;
  $offen = offene_bestellung((int)$k['id']);
  return ['ok' => true, 'fehlt' => bestellung_fehlt(), 'preis' => $preis, 'art' => bestell_art($k, heute()),
          'offen' => $offen ? bestellung_oeffentlich($offen) : null, 'zahlungszielTage' => (int)$r['zahlungsziel_tage'],
          'kleinunternehmer' => (bool)$r['kleinunternehmer'], 'widerrufTage' => WIDERRUF_TAGE];
}

function bestellen(array $d): array {
  $k = konto_pflicht();
  if ($k['rolle'] === 'admin') fehler('eigenesKonto');
  if (bestellung_fehlt()) fehler('bestellungGeschlossen', 503);
  bremse('bestellen:' . $k['id'], 5, 86400);   // höchstens 5 Rechnungen je Konto und Tag (gezählt werden nur erzeugte)
  if (offene_bestellung((int)$k['id'])) fehler('offeneBestellung', 409);
  if (empty($d['bedingungen'])) fehler('zustimmung', 400, ['feld' => 'bedingungen']);
  $sofort = !empty($d['sofort']);
  $adr = [
    'name' => text($d, 'name', 150), 'firma' => text($d, 'firma', 150, false), 'strasse' => text($d, 'strasse', 150),
    'plz' => text($d, 'plz', 10), 'ort' => text($d, 'ort', 100), 'land' => 'Deutschland', 'ustid' => text($d, 'ustid', 20, false),
  ];
  if (!preg_match('/^\d{5}$/', $adr['plz'])) fehler('plz', 400, ['feld' => 'plz']);
  if (($d['land'] ?? 'Deutschland') !== 'Deutschland') fehler('nurDeutschland', 400, ['feld' => 'land']);
  if ($adr['ustid'] !== '' && !preg_match('/^DE\d{9}$/', strtoupper(str_replace(' ', '', $adr['ustid'])))) fehler('ustid', 400, ['feld' => 'ustid']);
  $adr['ustid'] = strtoupper(str_replace(' ', '', $adr['ustid']));

  $r = rechnung_konfig();
  $heute = heute();
  $preis = preis_aufteilen($r['preis_brutto_cent'], (int)$r['ust_satz']);
  $art = bestell_art($k, $heute);
  $zustimmung = jetzt() . ' Nutzungsbedingungen und Widerrufsbelehrung zur Kenntnis genommen'
    . ($sofort ? '; verlangt ausdrücklich Beginn vor Ablauf der Widerrufsfrist (Wertersatz bei Widerruf)' : '; Beginn erst nach Ablauf der Widerrufsfrist');
  $faellig = plus($heute, '+' . (int)$r['zahlungsziel_tage'] . ' days');

  $pdo = db();
  $pdo->beginTransaction();
  try {
    $pdo->prepare('UPDATE konten SET name = ?, firma = ?, strasse = ?, plz = ?, ort = ?, land = ?, ustid = ?, status = ? WHERE id = ?')
      ->execute([$adr['name'], $adr['firma'], $adr['strasse'], $adr['plz'], $adr['ort'], $adr['land'], $adr['ustid'],
        $k['status'] === 'frei' ? 'wartet' : $k['status'], $k['id']]);
    $nummer = naechste_nummer($heute);
    $b = ['nummer' => $nummer, 'art' => $art['art'], 'datum' => $heute, 'faellig' => $faellig, 'empfaenger' => $adr, 'email' => $k['email'],
          'kunde_nr' => (int)$k['id'], 'preis' => $preis, 'von' => $art['von'], 'bis' => $art['bis'], 'storno_zu' => null, 'sofort' => $sofort];
    $pdf = rechnung_pdf_erzeugen($b);
    $pdo->prepare('INSERT INTO bestellungen (konto_id, nummer, art, datum, faellig, empfaenger, email, netto_cent, ust_satz, ust_cent, brutto_cent,
        status, leistung_von, leistung_bis, zustimmung, sofort, pdf, erstellt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      ->execute([$k['id'], $nummer, $art['art'], $heute, $faellig, json_encode($adr + ['kunde_nr' => (int)$k['id']], JSON_UNESCAPED_UNICODE), $k['email'],
        $preis['netto'], $preis['satz'], $preis['ust'], $preis['brutto'], 'offen', $art['von'], $art['bis'], $zustimmung, $sofort ? 1 : 0, base64_encode($pdf), jetzt()]);
    $id = (int)$pdo->lastInsertId();
    versuch('bestellen:' . $k['id']);
    $pdo->commit();
  } catch (Throwable $e) {
    $pdo->rollBack();
    throw $e;
  }
  $sp = $k['sprache'];
  mail_senden($k['email'], t('bestellt_betreff', ['nummer' => $nummer], $sp), t('bestellt_text', [
    'name' => $adr['name'], 'nummer' => $nummer, 'betrag' => euro($preis['brutto']), 'faellig' => $sp === 'en' ? $faellig : datum_de($faellig),
    'iban' => $r['iban'], 'bic' => $r['bic'], 'bank' => $r['bank'], 'empfaenger' => $r['absender'][0], 'link' => url_zu(pro_pfad($sp, 'konto/')),
  ], $sp), ['name' => "Rechnung_$nummer.pdf", 'mime' => 'application/pdf', 'daten' => $pdf]);
  mail_senden(konfig()['mail_admin'], t('admin_bestellt_betreff', ['nummer' => $nummer, 'email' => $k['email']]), t('admin_bestellt_text', [
    'nummer' => $nummer, 'art' => ($art['art'] === 'neu' ? 'Neu' : 'Verlängerung') . ($sofort ? ', sofort freischalten' : ', Freischaltung erst nach der Widerrufsfrist'),
    'name' => $adr['name'], 'firma' => $adr['firma'],
    'email' => $k['email'], 'betrag' => euro($preis['brutto']), 'faellig' => datum_de($faellig), 'link' => url_zu('/de/pro/verwaltung/'),
  ]));
  return ['ok' => true, 'bestellung' => bestellung_oeffentlich(bestellung_laden($id))];
}

function bestellung_laden(int $id): ?array {
  $q = db()->prepare('SELECT * FROM bestellungen WHERE id = ?');
  $q->execute([$id]);
  return $q->fetch() ?: null;
}

function meine_rechnungen(): array {
  $k = konto_pflicht();
  $q = db()->prepare('SELECT * FROM bestellungen WHERE konto_id = ? ORDER BY id DESC');
  $q->execute([$k['id']]);
  return ['ok' => true, 'rechnungen' => array_map('bestellung_oeffentlich', $q->fetchAll())];
}

// PDF einer Rechnung (eigene oder als Verwalter jede)
function rechnung_holen(array $d): array {
  $k = konto_pflicht();
  $b = bestellung_laden((int)($d['id'] ?? 0));
  if (!$b || ($k['rolle'] !== 'admin' && (int)$b['konto_id'] !== (int)$k['id'])) fehler('unbekannt', 404);
  return ['ok' => true, 'name' => "Rechnung_{$b['nummer']}.pdf", 'pdf' => $b['pdf']];
}

/* ---------- Verwaltung ---------- */

function bestellungen_liste(): array {
  admin_pflicht();
  $rows = db()->query('SELECT * FROM bestellungen ORDER BY id DESC LIMIT 500')->fetchAll();
  return ['ok' => true, 'bestellungen' => array_map(fn($b) => bestellung_oeffentlich($b) + [
    'kontoId' => $b['konto_id'] === null ? null : (int)$b['konto_id'], 'email' => $b['email'],
    'name' => json_decode($b['empfaenger'], true)['name'] ?? '', 'firma' => json_decode($b['empfaenger'], true)['firma'] ?? '',
  ], $rows), 'fehlt' => bestellung_fehlt()];
}

// Zahlung eingegangen: Pro freischalten bzw. verlängern
function bestellung_bezahlt(array $d): array {
  admin_pflicht();
  $b = bestellung_laden((int)($d['id'] ?? 0));
  if (!$b || $b['art'] === 'storno') fehler('unbekannt', 404);
  if ($b['status'] !== 'offen') fehler('schonErledigt', 409);
  $am = (string)($d['am'] ?? heute());
  if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $am) || $am > heute()) fehler('datum', 400, ['feld' => 'am']);
  $k = $b['konto_id'] === null ? null : konto_laden((int)$b['konto_id']);
  if (!$k) fehler('kontoFehlt', 409);
  $heute = heute();
  // Laufzeit: an eine laufende anschließen, sonst ab heute; ohne „sofort“ frühestens nach Ablauf der Widerrufsfrist
  $laeuft = $k['status'] === 'aktiv' && $k['lizenz_bis'] && $k['lizenz_bis'] >= $heute;
  $von = $laeuft ? plus($k['lizenz_bis'], '+1 days') : $heute;
  if (empty($b['sofort'])) $von = max($von, nach_widerrufsfrist($b['datum']));
  $bis = laufzeit_ende($von);
  db()->prepare("UPDATE bestellungen SET status = 'bezahlt', bezahlt_am = ?, leistung_von = ?, leistung_bis = ? WHERE id = ?")->execute([$am, $von, $bis, $b['id']]);
  $sp = $k['sprache'];
  $f = fn($x) => $sp === 'en' ? $x : datum_de($x);
  // Sofort freischalten, wenn die Zeit heute beginnt oder lückenlos an die laufende anschließt; sonst schaltet der tägliche Lauf frei
  if ($von <= $heute || ($laeuft && $von === plus($k['lizenz_bis'], '+1 days'))) {
    freischalten($k, $bis);
    mail_senden($k['email'], t('bezahlt_betreff', [], $sp), t('bezahlt_text', ['name' => $k['name'], 'nummer' => $b['nummer'],
      'von' => $f($von), 'bis' => $f($bis), 'link' => url_zu(pro_pfad($sp, 'raeume/'))], $sp));
  } else {
    mail_senden($k['email'], t('bezahlt_spaeter_betreff', [], $sp), t('bezahlt_spaeter_text', ['name' => $k['name'], 'nummer' => $b['nummer'],
      'von' => $f($von), 'bis' => $f($bis)], $sp));
  }
  return ['ok' => true, 'bestellung' => bestellung_oeffentlich(bestellung_laden((int)$b['id']))];
}

function freischalten(array $k, string $bis): void {
  db()->prepare("UPDATE konten SET status = 'aktiv', lizenz_bis = ?, test = 0, erinnert_kunde = NULL, erinnert_admin = NULL WHERE id = ?")->execute([$bis, $k['id']]);
}

// Täglich: bezahlte Bestellungen freischalten, deren Laufzeit heute beginnt (Freischaltung nach der Widerrufsfrist)
function faellige_freischaltungen(string $heute): array {
  $q = db()->prepare("SELECT * FROM bestellungen WHERE status = 'bezahlt' AND art <> 'storno' AND leistung_von <= ? AND leistung_bis >= ? AND konto_id IS NOT NULL");
  $q->execute([$heute, $heute]);
  $log = [];
  foreach ($q->fetchAll() as $b) {
    $k = konto_laden((int)$b['konto_id']);
    if (!$k || $k['status'] === 'gesperrt' || ($k['lizenz_bis'] && $k['lizenz_bis'] >= $b['leistung_bis'])) continue;
    freischalten($k, $b['leistung_bis']);
    $sp = $k['sprache'];
    $f = fn($x) => $sp === 'en' ? $x : datum_de($x);
    mail_senden($k['email'], t('bezahlt_betreff', [], $sp), t('bezahlt_text', ['name' => $k['name'], 'nummer' => $b['nummer'],
      'von' => $f($b['leistung_von']), 'bis' => $f($b['leistung_bis']), 'link' => url_zu(pro_pfad($sp, 'raeume/'))], $sp));
    $log[] = "Pro nach der Widerrufsfrist freigeschaltet: {$k['email']} ({$b['nummer']})";
  }
  return $log;
}

// Rechnung stornieren: offene (nicht bezahlt) oder bezahlte (z. B. nach Widerruf). Stornorechnung mit eigener Nummer, Betrag negativ.
// Bei einer bezahlten Rechnung endet die damit gekaufte Laufzeit; eine Erstattung (ggf. abzüglich Wertersatz) überweist der Inhaber selbst.
function bestellung_stornieren(array $d): array {
  admin_pflicht();
  $b = bestellung_laden((int)($d['id'] ?? 0));
  if (!$b || $b['art'] === 'storno') fehler('unbekannt', 404);
  if ($b['status'] !== 'offen' && $b['status'] !== 'bezahlt') fehler('schonErledigt', 409);
  $heute = heute();
  $adr = json_decode($b['empfaenger'], true);
  $k = $b['konto_id'] === null ? null : konto_laden((int)$b['konto_id']);
  $pdo = db();
  $pdo->beginTransaction();
  try {
    $nummer = naechste_nummer($heute);
    $preis = ['brutto' => -(int)$b['brutto_cent'], 'netto' => -(int)$b['netto_cent'], 'ust' => -(int)$b['ust_cent'], 'satz' => (int)$b['ust_satz']];
    $pdf = rechnung_pdf_erzeugen(['nummer' => $nummer, 'art' => 'storno', 'datum' => $heute, 'faellig' => null, 'empfaenger' => $adr, 'email' => $b['email'],
      'kunde_nr' => (int)($adr['kunde_nr'] ?? 0), 'preis' => $preis, 'von' => null, 'bis' => null, 'storno_zu' => $b['nummer'], 'storno_datum' => $b['datum'],
      'war_bezahlt' => $b['status'] === 'bezahlt']);
    $pdo->prepare('INSERT INTO bestellungen (konto_id, nummer, art, datum, faellig, empfaenger, email, netto_cent, ust_satz, ust_cent, brutto_cent,
        status, storno_zu, pdf, erstellt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      ->execute([$b['konto_id'], $nummer, 'storno', $heute, null, $b['empfaenger'], $b['email'], $preis['netto'], $preis['satz'], $preis['ust'], $preis['brutto'],
        'erledigt', $b['id'], base64_encode($pdf), jetzt()]);
    $pdo->prepare("UPDATE bestellungen SET status = 'storniert' WHERE id = ?")->execute([$b['id']]);
    if ($k && $b['status'] === 'offen') {
      $pdo->prepare("UPDATE konten SET status = 'frei' WHERE id = ? AND status = 'wartet'")->execute([$k['id']]);
    } elseif ($k && $b['status'] === 'bezahlt' && $b['leistung_von']) {
      // Laufzeit dieser Rechnung zurücknehmen: Ende auf den Tag vor ihrem Beginn. Eine frühere Laufzeit bleibt so erhalten;
      // ohne frühere Laufzeit gilt danach die normale Exportfrist. Noch nicht freigeschaltet (wartet): zurück auf frei.
      if ($k['lizenz_bis'] && $k['lizenz_bis'] >= $b['leistung_von']) {
        $pdo->prepare('UPDATE konten SET lizenz_bis = ? WHERE id = ?')->execute([plus($b['leistung_von'], '-1 days'), $k['id']]);
      } elseif ($k['status'] === 'wartet') {
        $pdo->prepare("UPDATE konten SET status = 'frei' WHERE id = ?")->execute([$k['id']]);
      }
    }
    $pdo->commit();
  } catch (Throwable $e) {
    $pdo->rollBack();
    throw $e;
  }
  $sp = $k['sprache'] ?? 'de';
  mail_senden($b['email'], t('storno_betreff', ['nummer' => $b['nummer']], $sp),
    t($b['status'] === 'bezahlt' ? 'storno_bezahlt_text' : 'storno_text', ['name' => $adr['name'] ?? '', 'nummer' => $b['nummer'], 'storno' => $nummer], $sp),
    ['name' => "Stornorechnung_$nummer.pdf", 'mime' => 'application/pdf', 'daten' => $pdf]);
  return ['ok' => true];
}

/* ---------- PDF ---------- */

// Gestaltung nach Vorlage des Inhabers (22.12.2026): Logo oben links, Absender rechts, Tabelle mit Kopfzeile, Summenblock,
// Fußzeile in drei Spalten. Farben aus dem KernDigit-Logo. kerndigit-logo.jpg: einmalig aus dem offiziellen Logo
// (Repo kerndigit, marke/original/01_KernDigit_Horizontal.svg, Schrift IBM Plex Sans 600) gerendert, weißer Hintergrund.
const PDF_DUNKEL = '#2F3A45';
const PDF_ORANGE = '#FF6A13';
const PDF_GRAU = '#6B7580';
const PDF_HELL = '#EEF1F4';

function rechnung_pdf_erzeugen(array $b): string {
  $r = rechnung_konfig();
  $abs = $r['absender'];
  $storno = $b['art'] === 'storno';
  $titel = $storno ? 'Stornorechnung' : 'Rechnung';
  $pdf = new Pdf("$titel {$b['nummer']}", $abs[0]);
  $L = 20; $R = 190;

  // Kopf: Logo links, Absender rechts
  $logo = @file_get_contents(__DIR__ . '/kerndigit-logo.jpg');
  if ($logo !== false) $pdf->bild($logo, $L, 16, 58);
  $pdf->farbe(PDF_DUNKEL);
  $y = 17;
  foreach ($abs as $i => $z) {
    if ($i === 1) continue;                       // „Inhaber: …“ steht in der Fußzeile
    $pdf->text(140, $y, $z, 9, $i === 0 ? 'B' : 'R'); $y += 4.3;
  }
  $pdf->farbe(PDF_GRAU);
  $pdf->text(140, $y + 1, $r['absender_email'], 9);
  $pdf->text(140, $y + 5.3, 'plan-my-cinema.com', 9);
  $pdf->linie($L, 45, $R, 45, 0.8, PDF_ORANGE);

  // Anschrift mit Absenderzeile (Fensterumschlag)
  $pdf->farbe(PDF_GRAU);
  $pdf->text($L, 53, implode(' · ', array_filter([$abs[0], $abs[2] ?? '', $abs[3] ?? ''])), 7);
  $pdf->linie($L, 54.5, 100, 54.5, 0.3, '#B8C0C8');
  $pdf->farbe('#000000');
  $e = $b['empfaenger'];
  $y = 60;
  foreach (array_filter([$e['firma'] ?? '', $e['name'] ?? '', $e['strasse'] ?? '', trim(($e['plz'] ?? '') . ' ' . ($e['ort'] ?? '')), $e['land'] ?? '']) as $z) {
    $pdf->text($L, $y, $z, 10); $y += 4.8;
  }

  // Rechnungsdaten rechts
  $kopf = [['Rechnungsnummer', $b['nummer']], ['Rechnungsdatum', datum_de($b['datum'])], ['Kundennummer', (string)$b['kunde_nr']]];
  if (($e['ustid'] ?? '') !== '') $kopf[] = ['USt-IdNr. Kunde', $e['ustid']];
  $y = 60;
  foreach ($kopf as [$a, $w]) {
    $pdf->farbe(PDF_GRAU); $pdf->text(130, $y, $a, 8.5);
    $pdf->farbe(PDF_DUNKEL); $pdf->text(160, $y, $w, 8.5, 'B');
    $y += 4.8;
  }

  // Titel und Anrede
  $pdf->farbe(PDF_DUNKEL);
  $pdf->text($L, 98, $titel, 20, 'B');
  $pdf->flaeche($L, 101, 14, 1.2, PDF_ORANGE);
  $pdf->farbe('#000000');
  $y = 111;
  $name = trim((string)($e['name'] ?? ''));
  $pdf->text($L, $y, $name !== '' ? "Hallo $name," : 'Hallo,', 10); $y += 5.5;
  $pdf->text($L, $y, $storno ? "hiermit stornieren wir die Rechnung {$b['storno_zu']} vom " . datum_de($b['storno_datum'] ?? null) . '.'
                             : 'vielen Dank für deine Bestellung. Wir berechnen dir:', 10);
  $y += 10;

  // Tabelle
  $pdf->flaeche($L, $y - 5, $R - $L, 7.5, PDF_HELL);
  $pdf->farbe(PDF_DUNKEL);
  $pdf->text($L + 2, $y, 'Pos.', 8.5, 'B'); $pdf->text(32, $y, 'Bezeichnung', 8.5, 'B'); $pdf->text(122, $y, 'Menge', 8.5, 'B');
  $pdf->textRechts(162, $y, 'Einzelpreis', 8.5, true); $pdf->textRechts($R - 2, $y, 'Gesamtpreis', 8.5, true);
  $y += 9;
  $p = $b['preis'];
  $pdf->farbe('#000000');
  $pdf->text($L + 2, $y, '1', 10);
  $pdf->text(32, $y, 'Plan My Cinema Pro – Nutzung für ' . LAUFZEIT_MONATE . ' Monate', 10, 'B');
  $pdf->text(122, $y, '1 Stück', 10);
  $pdf->textRechts(162, $y, euro($p['netto']), 10);
  $pdf->textRechts($R - 2, $y, euro($p['netto']), 10);
  $y += 4.8;
  $pdf->farbe(PDF_GRAU);
  if (!$storno) {
    $pdf->text(32, $y, 'Online-Zugang zum Heimkino-Planer mit Räumen im Konto, Varianten, Vergleich und Bericht.', 8.5); $y += 4.3;
    $pdf->text(32, $y, 'Ohne automatische Verlängerung.', 8.5); $y += 4.3;
  }
  $y += 2;
  $pdf->linie($L, $y, $R, $y, 0.3, '#B8C0C8');
  $y += 4;
  if (!$storno) {
    $zeit = $b['von'] ? 'Leistungszeitraum: ' . datum_de($b['von']) . ' bis ' . datum_de($b['bis'])
                      : 'Leistungszeitraum: ' . LAUFZEIT_MONATE . ' Monate ab Freischaltung nach Zahlungseingang';
    $pdf->text($L + 2, $y + 2, $zeit, 8.5);
  }

  // Summenblock rechts
  $sy = $y + 2;
  $pdf->farbe('#000000');
  $klein = (int)$p['satz'] === 0;
  if (!$klein) {
    foreach ([['Summe netto', euro($p['netto'])], ["Umsatzsteuer {$p['satz']} %", euro($p['ust'])]] as [$a, $w]) {
      $pdf->text(128, $sy, $a, 9.5); $pdf->textRechts($R - 2, $sy, $w, 9.5); $sy += 5.5;
    }
  }
  $pdf->flaeche(124, $sy - 4.2, $R - 124, 8, PDF_DUNKEL);
  $pdf->farbe('#FFFFFF');
  $pdf->text(128, $sy + 0.8, 'Gesamtbetrag', 10.5, 'B');
  $pdf->textRechts($R - 2, $sy + 0.8, euro($p['brutto']), 10.5, true);
  $y = $sy + 16;
  if ($klein) {
    $pdf->farbe(PDF_GRAU);
    $pdf->text($L, $y - 4, 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet (Kleinunternehmer).', 9);
    $y += 6;
  }

  // Zahlung
  $pdf->farbe('#000000');
  if ($storno) {
    $pdf->text($L, $y, !empty($b['war_bezahlt']) ? 'Den bezahlten Betrag erstatten wir dir, gegebenenfalls abzüglich Wertersatz für die genutzte Zeit.'
                                                  : 'Der Betrag der stornierten Rechnung ist nicht mehr zu zahlen.', 10); $y += 12;
  } else {
    $pdf->text($L, $y, 'Bitte überweise den Gesamtbetrag bis ' . datum_de($b['faellig']) . '. Nach Zahlungseingang schalten wir Pro frei', 10); $y += 4.8;
    $pdf->text($L, $y, empty($b['sofort']) ? 'und schicken dir eine E-Mail, frühestens nach Ablauf der Widerrufsfrist von 14 Tagen.' : 'und schicken dir eine E-Mail.', 10); $y += 7;
    $zeilen = array_values(array_filter([['Empfänger', $abs[0]], ['IBAN', $r['iban']], ['BIC', $r['bic']], ['Bank', $r['bank']], ['Verwendungszweck', $b['nummer']]], fn($z) => $z[1] !== ''));
    $pdf->flaeche($L, $y - 4.5, 100, count($zeilen) * 4.8 + 4, PDF_HELL);
    $pdf->flaeche($L, $y - 4.5, 1.2, count($zeilen) * 4.8 + 4, PDF_ORANGE);
    foreach ($zeilen as [$a, $w]) {
      $pdf->farbe(PDF_GRAU); $pdf->text($L + 5, $y, $a, 9);
      $pdf->farbe(PDF_DUNKEL); $pdf->text($L + 38, $y, $w, 9, 'B');
      $y += 4.8;
    }
    $y += 8;
  }
  $pdf->farbe('#000000');
  $pdf->text($L, $y, 'Viele Grüße', 10);
  $pdf->text($L, $y + 5, $abs[0], 10, 'B');

  // Fußzeile in drei Spalten
  $pdf->linie($L, 268, $R, 268, 0.3, '#B8C0C8');
  $steuer = array_values(array_filter([$r['steuernummer'] !== '' ? 'Steuernummer ' . $r['steuernummer'] : '', $r['ustid'] !== '' ? 'USt-IdNr. ' . $r['ustid'] : '']));
  $spalten = [
    [$abs[0], $abs[1] ?? '', $abs[2] ?? '', trim(($abs[3] ?? '') . ', ' . ($abs[4] ?? ''), ', ')],
    ['Kontakt', $r['absender_email'], 'plan-my-cinema.com'],
    ['Bank und Steuer', $r['bank'] !== '' ? $r['bank'] : '', $r['iban'] !== '' ? 'IBAN ' . $r['iban'] : '', ...$steuer],
  ];
  foreach ($spalten as $i => $sp) {
    $x = [$L, 82, 130][$i];
    $yy = 273;
    foreach (array_values(array_filter($sp, fn($z) => $z !== '')) as $j => $z) {
      $pdf->farbe($j === 0 ? PDF_DUNKEL : PDF_GRAU);
      $pdf->text($x, $yy, $z, 7.2, $j === 0 ? 'B' : 'R'); $yy += 3.6;
    }
  }
  return $pdf->ausgabe();
}
