<?php
// Tests für Kündigung (§ 312k BGB) und Online-Widerruf ohne Anmeldung. Aufruf: php tests/php/erklaerung_test.php
declare(strict_types=1);
require __DIR__ . '/hilfe.php';
test_config();
require __DIR__ . '/../../public/api/_intern/erklaerung.php';

$k = ['name' => 'Max Muster', 'email' => 'Max@Example.de', 'vertrag' => 'PMC-2027-0001'];
wirft(fn() => erklaerung_abgeben('loeschen', $k), 'aktion', 'unbekannte Art');
wirft(fn() => erklaerung_abgeben('kuendigen', ['email' => 'max@example.de']), 'pflicht', 'Name fehlt');
wirft(fn() => erklaerung_abgeben('kuendigen', ['name' => 'Max', 'email' => 'kaputt']), 'email', 'E-Mail ungültig');
wirft(fn() => erklaerung_abgeben('kuendigen', ['kuendigungsart' => 'ausserordentlich'] + $k), 'pflicht', 'außerordentlich ohne Grund');
wirft(fn() => erklaerung_abgeben('kuendigen', ['zeitpunkt' => '1.1.2027'] + $k), 'datum', 'Zeitpunkt falsch');
pruefe(mails() === [], 'keine Mail bei Fehlern');

// ordentliche Kündigung ohne Zeitpunkt → frühestmöglicher Zeitpunkt (§ 312k Abs. 5 BGB)
$r = erklaerung_abgeben('kuendigen', $k);
$m = mails();
pruefe(count($m) === 2 && $m[0]['an'] === 'max@example.de' && $m[1]['an'] === 'chef@example.com', 'Bestätigung an Kunden, Kopie an Inhaber');
foreach (['ordentliche Kündigung', 'frühestmöglicher Zeitpunkt', 'PMC-2027-0001', 'Max Muster', $r['eingang']] as $t) {
  pruefe(str_contains($m[0]['text'], $t), "Bestätigung enthält „{$t}“");
}
pruefe(preg_match('/^\d{2}\.\d{2}\.\d{4} \d{2}:\d{2}:\d{2}$/', $r['eingang']) === 1 && $r['text'] === $m[0]['text'], 'Eingang mit Datum und Uhrzeit, Text zum Speichern');
pruefe(str_contains($m[1]['betreff'], 'KÜNDIGUNG') && str_contains($m[1]['text'], 'Max Muster'), 'Inhaber erkennt die Kündigung');

// außerordentlich mit Grund und Datum, englisch
neueIp();
erklaerung_abgeben('kuendigen', ['kuendigungsart' => 'ausserordentlich', 'grund' => 'Dienst geht nicht', 'zeitpunkt' => '2027-03-01', 'sprache' => 'en'] + $k);
$t = mails()[2]['text'];
pruefe(str_contains($t, 'extraordinary') && str_contains($t, 'Dienst geht nicht') && str_contains($t, '2027-03-01'), 'außerordentlich, Grund, Datum (EN)');

// Widerruf
neueIp();
erklaerung_abgeben('widerrufen', ['bestellt' => '2027-01-05'] + $k);
$w = mails()[4];
pruefe(str_contains($w['betreff'], 'Widerruf') && str_contains($w['text'], 'Hiermit widerrufe ich') && str_contains($w['text'], '05.01.2027'), 'Eingangsbestätigung des Widerrufs');
pruefe(str_contains(mails()[5]['betreff'], 'WIDERRUF'), 'Inhaber erkennt den Widerruf');

// Missbrauchsbremse je IP
neueIp();
for ($i = 0; $i < ERKLAERUNG_JE_IP; $i++) erklaerung_abgeben('kuendigen', $k);
wirft(fn() => erklaerung_abgeben('kuendigen', $k), 'zuVieleVersuche', 'höchstens 5 je IP und Tag');
ende('erklaerung');
