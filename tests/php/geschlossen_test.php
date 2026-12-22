<?php
// Registrierung geschlossen (Standard bis zum Go-live): nur der Inhaber kommt über „Passwort vergessen“ hinein.
declare(strict_types=1);
require __DIR__ . '/hilfe.php';
test_config(['registrierung' => false]);
require __DIR__ . '/../../public/api/_intern/bestellung.php';

wirft(fn() => registrieren(['email' => 'max@example.de', 'passwort' => 'sehr-geheim-123', 'name' => 'Max', 'zustimmung' => true]), 'registrierungGeschlossen', 'Registrierung geschlossen');
pruefe(ich()['registrierung'] === false, 'ich() meldet geschlossene Registrierung');
pruefe(mails() === [], 'keine E-Mail verschickt');
passwort_vergessen(['email' => 'max@example.de']);
pruefe(konto_per_email('max@example.de') === null && mails() === [], 'Passwort vergessen legt für Fremde kein Konto an');
passwort_vergessen(['email' => 'Chef@Example.com']);
pruefe(konto_per_email('chef@example.com')['rolle'] === 'admin', 'Inhaber-Konto über „Passwort vergessen“');

// Bestellung: ohne Freigabe, Preis, Steuernummer und IBAN geschlossen
pruefe(bestellung_fehlt() === ['freigabe', 'preis', 'steuernummer', 'iban'], 'Bestellung geschlossen, alle fehlenden Angaben genannt');
db()->prepare("INSERT INTO konten (email, pw_hash, name, status, erstellt, zustimmung) VALUES ('k@example.de', 'x', 'K', 'frei', ?, ?)")->execute([jetzt(), jetzt()]);
als((int)db()->lastInsertId());
wirft(fn() => bestellen(['bedingungen' => true, 'beginn' => true, 'name' => 'K', 'strasse' => 'A 1', 'plz' => '12345', 'ort' => 'B']), 'bestellungGeschlossen', 'Bestellen geschlossen');
pruefe(bestell_info()['preis'] === null, 'kein Preis angezeigt');
ende('geschlossen');
