<?php
// Kleinunternehmer (§ 19 UStG): Standard der Rechnungs-Konfiguration. Aufruf: php tests/php/kleinunternehmer_test.php
declare(strict_types=1);
require __DIR__ . '/hilfe.php';
test_config(['rechnung' => ['offen' => true, 'preis_brutto_cent' => 9900, 'steuernummer' => '12/345/67890', 'iban' => 'DE00 1234 5678 9012 3456 78']]);
require __DIR__ . '/../../public/api/_intern/bestellung.php';
function im_pdf(string $pdf, string $text): bool { return str_contains($pdf, mb_convert_encoding($text, 'Windows-1252', 'UTF-8')); }
db()->prepare('INSERT INTO konten (email, pw_hash, name, status, rolle, erstellt, zustimmung, bestaetigt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  ->execute(['klein@example.de', 'x', 'Test', 'frei', 'kunde', jetzt(), jetzt(), jetzt()]);
$klein = (int)db()->lastInsertId();
$adresse = ['name' => 'Max Muster', 'strasse' => 'Hauptstr. 1', 'plz' => '74193', 'ort' => 'Schwaigern', 'land' => 'Deutschland', 'bedingungen' => true];

// Kleinunternehmer (§ 19 UStG, Inhaber 22.12.2026): keine Umsatzsteuer, Hinweis auf der Rechnung (§ 34a UStDV)
pruefe(rechnung_konfig()['kleinunternehmer'] === true && rechnung_konfig()['ust_satz'] === 0, 'Standard: Kleinunternehmer, 0 %');
als($klein);
$info = bestell_info();
pruefe($info['kleinunternehmer'] === true && $info['preis'] === ['brutto' => 9900, 'netto' => 9900, 'ust' => 0, 'satz' => 0], 'Bestellseite: 99,00 € ohne USt');
$kb = bestellen($adresse)['bestellung'];
$kpdf = base64_decode(rechnung_holen(['id' => $kb['id']])['pdf']);
pruefe(im_pdf($kpdf, 'Gemäß § 19 UStG wird keine Umsatzsteuer berechnet') && im_pdf($kpdf, '99,00 €'), 'Rechnung mit Hinweis § 19 UStG');
pruefe(!im_pdf($kpdf, 'Umsatzsteuer 0 %') && !im_pdf($kpdf, 'Summe netto'), 'keine Netto- und Steuerzeile');

ende('kleinunternehmer');
