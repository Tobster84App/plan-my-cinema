<?php
// Tests der täglichen Aufgaben. Aufruf: php tests/php/taeglich_test.php
declare(strict_types=1);
require __DIR__ . '/hilfe.php';
test_config();
require __DIR__ . '/../../public/api/_intern/taeglich.php';

$ins = db()->prepare('INSERT INTO konten (email, pw_hash, name, status, rolle, erstellt, zustimmung) VALUES (?, ?, ?, ?, ?, ?, ?)');
$ins->execute(['alt@example.de', 'x', 'Alt', 'unbestaetigt', 'kunde', '2027-01-01 10:00:00', '2027-01-01 10:00:00']);
$ins->execute(['neu@example.de', 'x', 'Neu', 'unbestaetigt', 'kunde', '2027-01-10 10:00:00', '2027-01-10 10:00:00']);
$ins->execute(['frei@example.de', 'x', 'Frei', 'frei', 'kunde', '2026-12-01 10:00:00', '2026-12-01 10:00:00']);

$log = tagesaufgaben('2027-01-15');
pruefe(konto_per_email('alt@example.de') !== null, '14 Tage noch nicht vorbei: bleibt (01.01. 10 Uhr, Grenze 01.01. 0 Uhr)');
$log = tagesaufgaben('2027-01-16');
pruefe(konto_per_email('alt@example.de') === null, 'unbestätigt nach 14 Tagen gelöscht');
pruefe(konto_per_email('neu@example.de') !== null && konto_per_email('frei@example.de') !== null, 'andere Konten bleiben');
pruefe(count($log) === 1 && letzte()['an'] === 'chef@example.com', 'Inhaber bekommt die Liste');
global $tmp;
pruefe(is_file("$tmp/sicherungen/pro-db_2027-01-16.json.gz"), 'Datenbanksicherung angelegt');
$d = json_decode(gzdecode(file_get_contents("$tmp/sicherungen/pro-db_2027-01-16.json.gz")), true);
pruefe(count($d['konten']) === 2 && isset($d['raeume'], $d['logos']), 'Sicherung enthält Konten, Räume, Logos');
touch("$tmp/sicherungen/pro-db_2026-12-01.json.gz");
tagesaufgaben('2027-01-16');
pruefe(!is_file("$tmp/sicherungen/pro-db_2026-12-01.json.gz"), 'Sicherungen älter als 30 Tage gelöscht');

// Konten ohne Pro: 12 Monate nach letzter Anmeldung löschen, 30 Tage vorher erinnern
$f = konto_per_email('frei@example.de');
db()->prepare('UPDATE konten SET letzte_anmeldung = ?, bestaetigt = ?, sprache = ? WHERE id = ?')->execute(['2026-03-15 08:00:00', '2026-01-01 10:00:00', 'de', $f['id']]);
tagesaufgaben('2027-02-12');
pruefe(!str_contains(json_encode(mails()), 'bald gelöscht'), '31 Tage vorher: noch keine Erinnerung');
tagesaufgaben('2027-02-13');
pruefe(letzte()['an'] === 'frei@example.de' && str_contains(letzte()['text'], '15.03.2027'), 'Erinnerung 30 Tage vorher mit Löschdatum (15.03.2026 + 12 Monate)');
$n = count(mails());
tagesaufgaben('2027-02-14');
pruefe(count(array_filter(array_slice(mails(), $n), fn($m) => $m['an'] === 'frei@example.de')) === 0, 'Erinnerung nur einmal');
tagesaufgaben('2027-03-14');
pruefe(konto_per_email('frei@example.de') !== null, 'am Tag vorher noch da');
tagesaufgaben('2027-03-15');
pruefe(konto_per_email('frei@example.de') === null, 'nach 12 Monaten ohne Anmeldung gelöscht');

// Cron-Schlüssel (Testkonfiguration hat keinen → immer gesperrt; danach mit Schlüssel prüfen)
pruefe(cron_erlaubt([], ['k' => '']) === false, 'ohne Schlüssel in der Konfiguration gesperrt');
ende('taeglich');
