<?php
// Tests der täglichen Aufgaben. Aufruf: php tests/php/taeglich_test.php
declare(strict_types=1);
require __DIR__ . '/hilfe.php';
test_config();
require __DIR__ . '/../../public/api/_intern/taeglich.php';

$ins = db()->prepare('INSERT INTO konten (email, pw_hash, name, status, rolle, erstellt, zustimmung) VALUES (?, ?, ?, ?, ?, ?, ?)');
$ins->execute(['alt@example.de', 'x', 'Alt', 'unbestaetigt', 'kunde', '2027-01-01 10:00:00', '2027-01-01 10:00:00']);
$ins->execute(['neu@example.de', 'x', 'Neu', 'unbestaetigt', 'kunde', '2027-01-10 10:00:00', '2027-01-10 10:00:00']);
$ins->execute(['frei@example.de', 'x', 'Frei', 'frei', 'kunde', '2026-01-01 10:00:00', '2026-01-01 10:00:00']);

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
ende('taeglich');
