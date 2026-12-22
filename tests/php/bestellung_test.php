<?php
// Tests von Bestellung, Rechnung, Zahlung, Storno und Laufzeit. Aufruf: php tests/php/bestellung_test.php
declare(strict_types=1);
require __DIR__ . '/hilfe.php';
test_config(['rechnung' => ['offen' => true, 'preis_brutto_cent' => 11900, 'ust_satz' => 19, 'steuernummer' => '12/345/67890',
  'iban' => 'DE00 1234 5678 9012 3456 78', 'bic' => 'TESTDEFFXXX', 'bank' => 'Testbank']]);
require __DIR__ . '/../../public/api/_intern/taeglich.php';

function konto(string $email, string $status, ?string $bis, string $rolle = 'kunde'): int {
  db()->prepare('INSERT INTO konten (email, pw_hash, name, status, rolle, lizenz_bis, erstellt, zustimmung, bestaetigt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    ->execute([$email, 'x', 'Test', $status, $rolle, $bis, jetzt(), jetzt(), jetzt()]);
  return (int)db()->lastInsertId();
}
// PDF-Text liegt in Windows-1252 vor
function im_pdf(string $pdf, string $text): bool { return str_contains($pdf, mb_convert_encoding($text, 'Windows-1252', 'UTF-8')); }
$jahr = substr(heute(), 0, 4);
$adresse = ['name' => 'Max Muster', 'firma' => 'Muster GmbH', 'strasse' => 'Hauptstr. 1', 'plz' => '74193', 'ort' => 'Schwaigern',
            'bedingungen' => true, 'beginn' => true];

// Rechenhilfen (von Hand: 119,00 € brutto bei 19 % = 100,00 € netto + 19,00 € USt;
// 99,00 € / 1,19 = 83,193… → 83,19 € netto, USt 99,00 − 83,19 = 15,81 €)
pruefe(preis_aufteilen(11900, 19) === ['brutto' => 11900, 'netto' => 10000, 'ust' => 1900, 'satz' => 19], 'Preis 119,00 € aufgeteilt');
pruefe(preis_aufteilen(9900, 19) === ['brutto' => 9900, 'netto' => 8319, 'ust' => 1581, 'satz' => 19], 'Preis 99,00 € aufgeteilt');
pruefe(euro(-123456) === '-1.234,56 €', 'Eurobetrag deutsch formatiert');
pruefe(laufzeit_ende('2026-12-22') === '2027-12-21' && laufzeit_ende('2028-02-29') === '2029-02-27', '12 Monate Laufzeit, letzter Tag');

$admin = konto('chef@example.com', 'aktiv', null, 'admin');
$max = konto('max@example.de', 'frei', null);
$eva = konto('eva@example.de', 'frei', null);

// Eingaben prüfen
als($max);
pruefe(bestell_info()['art']['art'] === 'neu' && bestell_info()['preis']['brutto'] === 11900 && bestell_info()['fehlt'] === [], 'Bestellseite: neu, Preis, offen');
wirft(fn() => bestellen(['bedingungen' => false] + $adresse), 'zustimmung', 'ohne Bedingungen');
wirft(fn() => bestellen(['beginn' => false] + $adresse), 'zustimmung', 'ohne Zustimmung zum Beginn');
wirft(fn() => bestellen(['plz' => '1234'] + $adresse), 'plz', 'PLZ nicht 5-stellig');
wirft(fn() => bestellen(['land' => 'Österreich'] + $adresse), 'nurDeutschland', 'nur Deutschland (K6 a)');
wirft(fn() => bestellen(['ustid' => 'ATU12345678'] + $adresse), 'ustid', 'USt-IdNr. nicht deutsch');
wirft(fn() => bestellen(['strasse' => ''] + $adresse), 'pflicht', 'Straße fehlt');
pruefe(mails() === [], 'keine E-Mail bei Fehlern');

// Gültige Bestellung
$b = bestellen($adresse + ['ustid' => 'de 123456789'])['bestellung'];
pruefe($b['nummer'] === "PMC-$jahr-0001" && $b['status'] === 'offen' && $b['art'] === 'neu' && $b['brutto'] === 11900, 'Rechnung PMC-Jahr-0001, offen');
pruefe($b['faellig'] === plus(heute(), '+14 days'), 'Zahlungsziel 14 Tage');
$k = konto_laden($max);
pruefe($k['status'] === 'wartet' && $k['strasse'] === 'Hauptstr. 1' && $k['ustid'] === 'DE123456789' && $k['land'] === 'Deutschland', 'Konto wartet, Anschrift übernommen');
$m = mails();
pruefe(count($m) === 2 && $m[0]['an'] === 'max@example.de' && ($m[0]['anhang']['name'] ?? '') === "Rechnung_PMC-$jahr-0001.pdf" && $m[0]['anhang']['bytes'] > 1000, 'Kunde bekommt Rechnung als PDF-Anhang');
pruefe(str_contains($m[0]['text'], 'DE00 1234 5678 9012 3456 78') && str_contains($m[0]['text'], '119,00 €'), 'Mail nennt IBAN und Betrag');
pruefe($m[1]['an'] === 'chef@example.com' && str_contains($m[1]['betreff'], "PMC-$jahr-0001"), 'Inhaber wird benachrichtigt');
wirft(fn() => bestellen($adresse), 'offeneBestellung', 'keine zweite offene Bestellung');

// PDF-Inhalt (Pflichtangaben laut Entwurf; Prüfung vor dem Go-live)
$pdf = base64_decode(rechnung_holen(['id' => $b['id']])['pdf']);
pruefe(str_starts_with($pdf, '%PDF-1.4') && str_ends_with(rtrim($pdf), '%%EOF'), 'gültiger PDF-Rahmen');
foreach (["PMC-$jahr-0001", 'KernDigit', 'Leharweg 17', 'Muster GmbH', 'Max Muster', 'Hauptstr. 1', '74193 Schwaigern', 'Steuernummer 12/345/67890',
          'DE123456789', '100,00 €', 'Umsatzsteuer 19 %', '19,00 €', '119,00 €', 'Leistungszeitraum: 12 Monate ab Freischaltung', datum_de(heute())] as $t) {
  pruefe(im_pdf($pdf, $t), "PDF enthält „{$t}“");
}
pruefe(str_contains($pdf, '/Subtype /Image') && str_contains($pdf, '/Filter /DCTDecode'), 'Logo als JPEG im PDF');
// xref-Tabelle zeigt auf die Objekte
preg_match('/startxref\n(\d+)/', $pdf, $x);
pruefe(substr($pdf, (int)$x[1], 4) === 'xref', 'startxref zeigt auf die xref-Tabelle');

// Zugriff
als($eva);
wirft(fn() => rechnung_holen(['id' => $b['id']]), 'unbekannt', 'fremde Rechnung nicht abrufbar');
pruefe(meine_rechnungen()['rechnungen'] === [], 'Eva hat keine Rechnungen');
wirft(fn() => bestellung_bezahlt(['id' => $b['id']]), 'keinRecht', 'Kunde kann nicht freischalten');
als($admin);
pruefe(strlen(rechnung_holen(['id' => $b['id']])['pdf']) > 1000, 'Verwalter kann jede Rechnung abrufen');
wirft(fn() => bestellen($adresse), 'eigenesKonto', 'Verwalter bestellt nicht');
pruefe(bestellungen_liste()['bestellungen'][0]['firma'] === 'Muster GmbH', 'Verwaltung sieht Bestellung');

// Zahlung erhalten
wirft(fn() => bestellung_bezahlt(['id' => $b['id'], 'am' => plus(heute(), '+1 days')]), 'datum', 'Zahlungsdatum in der Zukunft');
$bz = bestellung_bezahlt(['id' => $b['id']])['bestellung'];
$bis1 = laufzeit_ende(heute());
pruefe($bz['status'] === 'bezahlt' && $bz['von'] === heute() && $bz['bis'] === $bis1, 'bezahlt, Laufzeit ab heute 12 Monate');
$k = konto_laden($max);
pruefe($k['status'] === 'aktiv' && $k['lizenz_bis'] === $bis1 && zugang($k) === 'voll', 'Konto aktiv bis Laufzeitende');
pruefe(letzte()['an'] === 'max@example.de' && str_contains(letzte()['text'], datum_de($bis1)), 'Kunde bekommt Freischaltungs-Mail');
wirft(fn() => bestellung_bezahlt(['id' => $b['id']]), 'schonErledigt', 'nicht doppelt freischalten');

// Verlängerung schließt an
als($max);
$info = bestell_info();
pruefe($info['art']['art'] === 'verlaengerung' && $info['art']['von'] === plus($bis1, '+1 days'), 'Verlängerung beginnt am Tag nach dem Ende');
$v = bestellen($adresse)['bestellung'];
pruefe($v['nummer'] === "PMC-$jahr-0002" && $v['art'] === 'verlaengerung', 'Verlängerung: Rechnung 0002');
$vpdf = base64_decode(rechnung_holen(['id' => $v['id']])['pdf']);
pruefe(im_pdf($vpdf, 'Leistungszeitraum: ' . datum_de(plus($bis1, '+1 days')) . ' bis ' . datum_de(laufzeit_ende(plus($bis1, '+1 days')))), 'Verlängerung nennt den Zeitraum');
pruefe(konto_laden($max)['status'] === 'aktiv', 'Konto bleibt während der Verlängerung aktiv');
als($admin);
bestellung_bezahlt(['id' => $v['id']]);
pruefe(konto_laden($max)['lizenz_bis'] === laufzeit_ende(plus($bis1, '+1 days')), 'nach Zahlung zwei Jahre Laufzeit');

// Storno
als($eva);
$e = bestellen(['name' => 'Eva'] + $adresse)['bestellung'];
pruefe($e['nummer'] === "PMC-$jahr-0003", 'Eva: Rechnung 0003');
als($admin);
bestellung_stornieren(['id' => $e['id']]);
$liste = bestellungen_liste()['bestellungen'];
pruefe($liste[0]['nummer'] === "PMC-$jahr-0004" && $liste[0]['art'] === 'storno' && $liste[0]['brutto'] === -11900 && $liste[0]['stornoZu'] === $e['id'], 'Stornorechnung 0004 mit negativem Betrag');
pruefe($liste[1]['status'] === 'storniert' && konto_laden($eva)['status'] === 'frei', 'Original storniert, Konto wieder ohne Pro');
$spdf = base64_decode(rechnung_holen(['id' => $liste[0]['id']])['pdf']);
pruefe(im_pdf($spdf, 'Stornorechnung') && im_pdf($spdf, "stornieren wir die Rechnung PMC-$jahr-0003") && im_pdf($spdf, '-119,00 €'), 'Storno-PDF verweist auf das Original');
pruefe(str_starts_with(letzte()['anhang']['name'] ?? '', 'Stornorechnung_'), 'Kunde bekommt Stornorechnung');
wirft(fn() => bestellung_stornieren(['id' => $e['id']]), 'schonErledigt', 'nicht doppelt stornieren');
wirft(fn() => bestellung_bezahlt(['id' => $liste[0]['id']]), 'unbekannt', 'Stornorechnung kann nicht bezahlt werden');

// Konto löschen: Rechnungen bleiben
konto_daten_loeschen($eva);
$q = db()->query("SELECT COUNT(*) FROM bestellungen WHERE email = 'eva@example.de' AND konto_id IS NULL");
pruefe((int)$q->fetchColumn() === 2, 'Rechnungen bleiben nach dem Löschen, ohne Konto-Verbindung');

// Tägliche Aufgaben: Erinnerung, Ende, Löschen
$bald = konto('bald@example.de', 'aktiv', plus(heute(), '+20 days'));
$weg = konto('weg@example.de', 'aktiv', plus(heute(), '-2 days'));
$alt = konto('alt@example.de', 'aktiv', plus(heute(), '-31 days'));
$test = konto('test@example.de', 'aktiv', plus(heute(), '+10 days'));
db()->prepare("UPDATE konten SET test = 1 WHERE id = ?")->execute([$test]);
db()->prepare("INSERT INTO raeume (konto_id, gruppe, name, notiz, json, erstellt, geaendert) VALUES (?, 0, 'R', '', '{}', ?, ?)")->execute([$alt, jetzt(), jetzt()]);
$vorher = count(mails());
$log = tagesaufgaben();
$neu = array_slice(mails(), $vorher);
$an = array_column($neu, 'an');
pruefe(in_array('bald@example.de', $an, true) && str_contains($neu[array_search('bald@example.de', $an)]['text'], '/de/pro/bestellen/'), 'Erinnerung 30 Tage vorher mit Bestell-Link');
pruefe(in_array('weg@example.de', $an, true), 'Hinweis nach Ablauf');
pruefe(!in_array('test@example.de', $an, true), 'Testzugang bekommt keine Bestell-Erinnerung');
$ka = konto_laden($alt);
$r = db()->prepare('SELECT COUNT(*) FROM raeume WHERE konto_id = ?'); $r->execute([$alt]);
pruefe($ka['status'] === 'frei' && (int)$r->fetchColumn() === 0 && zugang($ka) === 'keiner', '30 Tage nach Ende: Räume gelöscht, Konto ohne Pro');
pruefe((bool)array_filter($log, fn($z) => str_contains($z, 'alt@example.de')), 'Inhaber erfährt das im Tagesbericht');
$vorher = count(mails());
tagesaufgaben();
$zweit = array_column(array_slice(mails(), $vorher), 'an');
pruefe(!in_array('bald@example.de', $zweit, true) && !in_array('weg@example.de', $zweit, true), 'keine doppelten Erinnerungen');
// das abgelaufene Konto wird nicht sofort wegen J4 gelöscht (Frist zählt ab dem Löschen der Räume)
pruefe(konto_laden($alt) !== null, 'abgelaufenes Konto bleibt bestehen');

ende('bestellung');
