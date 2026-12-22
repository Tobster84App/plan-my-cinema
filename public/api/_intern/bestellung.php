<?php
// Plan My Cinema Pro – Bestellung, Rechnung (PDF), Zahlungseingang, Storno.
// Entscheidungen des Inhabers (22.12.2026): Rechnung als PDF per E-Mail und im Konto (K1 a), getrennt vom Konto aufbewahrt (K2),
// Nummern PMC-JJJJ-NNNN (K3), Absender laut Impressum, IBAN als Secret, Zahlungsziel 14 Tage (K4),
// Freischaltung über „Zahlung erhalten“ in der Verwaltung (K5), Bestellung zunächst nur aus Deutschland (K6 a).
// Vertragsform (J1 a): 1 Jahr ohne automatische Verlängerung. Vor dem Go-live Rechtsprüfung (Pflichtangaben § 14 Abs. 4 UStG,
// Bestellbutton § 312j BGB, Widerruf § 356 BGB) – die Texte hier sind Entwürfe.
declare(strict_types=1);
require_once __DIR__ . '/konten.php';
require_once __DIR__ . '/pdf.php';

const LAUFZEIT_MONATE = 12;
const ERINNERUNG_TAGE = 30;   // Erinnerung vor Laufzeitende

function rechnung_konfig(): array {
  $r = (konfig()['rechnung'] ?? []) + [
    'offen' => false,               // Bestellung erst nach Rechtsprüfung und „los“ des Inhabers
    'preis_brutto_cent' => null,    // Preis noch offen
    'ust_satz' => 19,
    'steuernummer' => '', 'ustid' => '',
    'iban' => '', 'bic' => '', 'bank' => '',
    'zahlungsziel_tage' => 14,
    'absender' => ['KernDigit', 'Inhaber: Tobias Kern', 'Leharweg 17', '74193 Schwaigern', 'Deutschland'],
    'absender_email' => 'info@plan-my-cinema.com',
  ];
  return $r;
}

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
          'von' => $b['leistung_von'], 'bis' => $b['leistung_bis'], 'stornoZu' => $b['storno_zu'] === null ? null : (int)$b['storno_zu']];
}

/* ---------- Kunde ---------- */

// Daten für die Bestellseite
function bestell_info(): array {
  $k = konto_pflicht();
  $r = rechnung_konfig();
  $preis = is_int($r['preis_brutto_cent']) ? preis_aufteilen($r['preis_brutto_cent'], (int)$r['ust_satz']) : null;
  $offen = offene_bestellung((int)$k['id']);
  return ['ok' => true, 'fehlt' => bestellung_fehlt(), 'preis' => $preis, 'art' => bestell_art($k, heute()),
          'offen' => $offen ? bestellung_oeffentlich($offen) : null, 'zahlungszielTage' => (int)$r['zahlungsziel_tage']];
}

function bestellen(array $d): array {
  $k = konto_pflicht();
  if ($k['rolle'] === 'admin') fehler('eigenesKonto');
  if (bestellung_fehlt()) fehler('bestellungGeschlossen', 503);
  bremse('bestellen:' . $k['id'], 5, 86400);   // höchstens 5 Rechnungen je Konto und Tag (gezählt werden nur erzeugte)
  if (offene_bestellung((int)$k['id'])) fehler('offeneBestellung', 409);
  if (empty($d['bedingungen'])) fehler('zustimmung', 400, ['feld' => 'bedingungen']);
  if (empty($d['beginn'])) fehler('zustimmung', 400, ['feld' => 'beginn']);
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
  $zustimmung = jetzt() . ' Bedingungen gelesen; Zustimmung zum Beginn vor Ablauf der Widerrufsfrist und Kenntnis vom Erlöschen des Widerrufsrechts';
  $faellig = plus($heute, '+' . (int)$r['zahlungsziel_tage'] . ' days');

  $pdo = db();
  $pdo->beginTransaction();
  try {
    $pdo->prepare('UPDATE konten SET name = ?, firma = ?, strasse = ?, plz = ?, ort = ?, land = ?, ustid = ?, status = ? WHERE id = ?')
      ->execute([$adr['name'], $adr['firma'], $adr['strasse'], $adr['plz'], $adr['ort'], $adr['land'], $adr['ustid'],
        $k['status'] === 'frei' ? 'wartet' : $k['status'], $k['id']]);
    $nummer = naechste_nummer($heute);
    $b = ['nummer' => $nummer, 'art' => $art['art'], 'datum' => $heute, 'faellig' => $faellig, 'empfaenger' => $adr, 'email' => $k['email'],
          'kunde_nr' => (int)$k['id'], 'preis' => $preis, 'von' => $art['von'], 'bis' => $art['bis'], 'storno_zu' => null];
    $pdf = rechnung_pdf_erzeugen($b);
    $pdo->prepare('INSERT INTO bestellungen (konto_id, nummer, art, datum, faellig, empfaenger, email, netto_cent, ust_satz, ust_cent, brutto_cent,
        status, leistung_von, leistung_bis, zustimmung, pdf, erstellt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      ->execute([$k['id'], $nummer, $art['art'], $heute, $faellig, json_encode($adr + ['kunde_nr' => (int)$k['id']], JSON_UNESCAPED_UNICODE), $k['email'],
        $preis['netto'], $preis['satz'], $preis['ust'], $preis['brutto'], 'offen', $art['von'], $art['bis'], $zustimmung, base64_encode($pdf), jetzt()]);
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
    'nummer' => $nummer, 'art' => $art['art'] === 'neu' ? 'Neu' : 'Verlängerung', 'name' => $adr['name'], 'firma' => $adr['firma'],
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
  // Laufzeit: an eine laufende anschließen, sonst ab heute
  $von = ($k['status'] === 'aktiv' && $k['lizenz_bis'] && $k['lizenz_bis'] >= $heute) ? plus($k['lizenz_bis'], '+1 days') : $heute;
  $bis = laufzeit_ende($von);
  db()->prepare("UPDATE bestellungen SET status = 'bezahlt', bezahlt_am = ?, leistung_von = ?, leistung_bis = ? WHERE id = ?")->execute([$am, $von, $bis, $b['id']]);
  db()->prepare("UPDATE konten SET status = 'aktiv', lizenz_bis = ?, test = 0, erinnert_kunde = NULL, erinnert_admin = NULL WHERE id = ?")->execute([$bis, $k['id']]);
  $sp = $k['sprache'];
  mail_senden($k['email'], t('bezahlt_betreff', [], $sp), t('bezahlt_text', ['name' => $k['name'], 'nummer' => $b['nummer'],
    'von' => $sp === 'en' ? $von : datum_de($von), 'bis' => $sp === 'en' ? $bis : datum_de($bis), 'link' => url_zu(pro_pfad($sp, 'raeume/'))], $sp));
  return ['ok' => true, 'bestellung' => bestellung_oeffentlich(bestellung_laden((int)$b['id']))];
}

// Offene Bestellung stornieren: Stornorechnung mit eigener Nummer, Betrag negativ
function bestellung_stornieren(array $d): array {
  admin_pflicht();
  $b = bestellung_laden((int)($d['id'] ?? 0));
  if (!$b || $b['art'] === 'storno') fehler('unbekannt', 404);
  if ($b['status'] !== 'offen') fehler('schonErledigt', 409);
  $heute = heute();
  $adr = json_decode($b['empfaenger'], true);
  $pdo = db();
  $pdo->beginTransaction();
  try {
    $nummer = naechste_nummer($heute);
    $preis = ['brutto' => -(int)$b['brutto_cent'], 'netto' => -(int)$b['netto_cent'], 'ust' => -(int)$b['ust_cent'], 'satz' => (int)$b['ust_satz']];
    $pdf = rechnung_pdf_erzeugen(['nummer' => $nummer, 'art' => 'storno', 'datum' => $heute, 'faellig' => null, 'empfaenger' => $adr, 'email' => $b['email'],
      'kunde_nr' => (int)($adr['kunde_nr'] ?? 0), 'preis' => $preis, 'von' => null, 'bis' => null, 'storno_zu' => $b['nummer'], 'storno_datum' => $b['datum']]);
    $pdo->prepare('INSERT INTO bestellungen (konto_id, nummer, art, datum, faellig, empfaenger, email, netto_cent, ust_satz, ust_cent, brutto_cent,
        status, storno_zu, pdf, erstellt) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      ->execute([$b['konto_id'], $nummer, 'storno', $heute, null, $b['empfaenger'], $b['email'], $preis['netto'], $preis['satz'], $preis['ust'], $preis['brutto'],
        'erledigt', $b['id'], base64_encode($pdf), jetzt()]);
    $pdo->prepare("UPDATE bestellungen SET status = 'storniert' WHERE id = ?")->execute([$b['id']]);
    if ($b['konto_id'] !== null) $pdo->prepare("UPDATE konten SET status = 'frei' WHERE id = ? AND status = 'wartet'")->execute([$b['konto_id']]);
    $pdo->commit();
  } catch (Throwable $e) {
    $pdo->rollBack();
    throw $e;
  }
  $k = $b['konto_id'] === null ? null : konto_laden((int)$b['konto_id']);
  $sp = $k['sprache'] ?? 'de';
  mail_senden($b['email'], t('storno_betreff', ['nummer' => $b['nummer']], $sp), t('storno_text', ['name' => $adr['name'] ?? '', 'nummer' => $b['nummer'], 'storno' => $nummer], $sp),
    ['name' => "Stornorechnung_$nummer.pdf", 'mime' => 'application/pdf', 'daten' => $pdf]);
  return ['ok' => true];
}

/* ---------- PDF ---------- */

function rechnung_pdf_erzeugen(array $b): string {
  $r = rechnung_konfig();
  $abs = $r['absender'];
  $storno = $b['art'] === 'storno';
  $pdf = new Pdf(($storno ? 'Stornorechnung ' : 'Rechnung ') . $b['nummer'], $abs[0]);
  $L = 20; $R = 190;
  // Absenderzeile über der Anschrift
  $pdf->text($L, 45, implode(' · ', array_filter([$abs[0], $abs[2] ?? '', $abs[3] ?? ''])), 7);
  $e = $b['empfaenger'];
  $y = 53;
  foreach (array_filter([$e['firma'] ?? '', $e['name'] ?? '', $e['strasse'] ?? '', trim(($e['plz'] ?? '') . ' ' . ($e['ort'] ?? '')), $e['land'] ?? '']) as $z) {
    $pdf->text($L, $y, $z, 10); $y += 5;
  }
  // Absender rechts oben
  $y2 = 20;
  foreach ($abs as $i => $z) { $pdf->text(130, $y2, $z, 9, $i === 0 ? 'B' : 'R'); $y2 += 4.5; }
  $pdf->text(130, $y2 + 1, $r['absender_email'], 9);
  $pdf->text(130, $y2 + 5.5, 'plan-my-cinema.com', 9);
  // Kopfdaten
  $kopf = [['Rechnungsnummer', $b['nummer']], ['Rechnungsdatum', datum_de($b['datum'])], ['Kundennummer', (string)$b['kunde_nr']]];
  if (($e['ustid'] ?? '') !== '') $kopf[] = ['USt-IdNr. Kunde', $e['ustid']];
  $y = 92;
  $pdf->text($L, $y, $storno ? 'Stornorechnung' : 'Rechnung', 16, 'B');
  $y += 9;
  foreach ($kopf as [$a, $w]) { $pdf->text($L, $y, $a, 9); $pdf->text(60, $y, $w, 9, 'B'); $y += 5; }
  $y += 6;
  if ($storno) {
    $pdf->text($L, $y, "Storno der Rechnung {$b['storno_zu']} vom " . datum_de($b['storno_datum'] ?? null) . '.', 10); $y += 9;
  }
  // Tabelle
  $pdf->text($L, $y, 'Pos.', 9, 'B'); $pdf->text(32, $y, 'Leistung', 9, 'B'); $pdf->text(140, $y, 'Menge', 9, 'B'); $pdf->textRechts($R, $y, 'Netto', 9, true);
  $y += 2; $pdf->linie($L, $y, $R, $y); $y += 6;
  $p = $b['preis'];
  $pdf->text($L, $y, '1', 10);
  $pdf->text(32, $y, 'Plan My Cinema Pro – Nutzung für ' . LAUFZEIT_MONATE . ' Monate', 10);
  $pdf->text(140, $y, '1', 10);
  $pdf->textRechts($R, $y, euro($p['netto']), 10);
  $y += 5;
  if (!$storno) {
    $zeit = $b['von'] ? 'Leistungszeitraum: ' . datum_de($b['von']) . ' bis ' . datum_de($b['bis'])
                      : 'Leistungszeitraum: ' . LAUFZEIT_MONATE . ' Monate ab Freischaltung nach Zahlungseingang';
    $pdf->text(32, $y, $zeit, 8.5); $y += 4.5;
    $pdf->text(32, $y, 'Online-Zugang ohne automatische Verlängerung', 8.5); $y += 4.5;
  }
  $y += 2; $pdf->linie($L, $y, $R, $y, 0.3); $y += 6;
  foreach ([['Summe netto', euro($p['netto']), false], ["Umsatzsteuer {$p['satz']} %", euro($p['ust']), false], ['Gesamtbetrag', euro($p['brutto']), true]] as [$a, $w, $f]) {
    $pdf->text(110, $y, $a, 10, $f ? 'B' : 'R'); $pdf->textRechts($R, $y, $w, 10, $f); $y += 5.5;
  }
  $y += 8;
  if ($storno) {
    $pdf->text($L, $y, 'Der Betrag der stornierten Rechnung ist nicht mehr zu zahlen.', 10);
  } else {
    $pdf->text($L, $y, 'Bitte überweise den Gesamtbetrag bis ' . datum_de($b['faellig']) . ' auf folgendes Konto:', 10); $y += 6;
    foreach ([['Empfänger', $abs[0]], ['IBAN', $r['iban']], ['BIC', $r['bic']], ['Bank', $r['bank']], ['Verwendungszweck', $b['nummer']]] as [$a, $w]) {
      if ($w === '') continue;
      $pdf->text($L, $y, $a, 9); $pdf->text(60, $y, $w, 9, 'B'); $y += 4.8;
    }
    $y += 4;
    $pdf->text($L, $y, 'Nach Zahlungseingang schalten wir Pro frei und schicken dir eine E-Mail.', 9);
  }
  // Fußzeile
  $pdf->linie($L, 272, $R, 272, 0.3);
  $steuer = array_filter([$r['steuernummer'] !== '' ? 'Steuernummer ' . $r['steuernummer'] : '', $r['ustid'] !== '' ? 'USt-IdNr. ' . $r['ustid'] : '']);
  $pdf->text($L, 277, implode(' · ', array_filter([$abs[0], $abs[1] ?? '', $abs[2] ?? '', $abs[3] ?? ''])), 7.5);
  $pdf->text($L, 281, implode(' · ', [...$steuer, $r['absender_email']]), 7.5);
  return $pdf->ausgabe();
}
