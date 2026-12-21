<?php
// Tests der Räume und Varianten. Aufruf: php tests/php/raeume_test.php
declare(strict_types=1);
require __DIR__ . '/hilfe.php';
test_config();
require __DIR__ . '/../../public/api/_intern/raeume.php';

function konto(string $email, string $status, ?string $bis): int {
  db()->prepare('INSERT INTO konten (email, pw_hash, name, status, rolle, lizenz_bis, erstellt, zustimmung) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    ->execute([$email, password_hash('x', PASSWORD_DEFAULT), 'Test', $status, 'kunde', $bis, jetzt(), jetzt()]);
  return (int)db()->lastInsertId();
}
$raum = ['version' => 13, 'width' => 4.2, 'length' => 6.0, 'height' => 2.5];
$pro = konto('pro@example.de', 'aktiv', plus(heute(), '+1 year'));
$frei = konto('frei@example.de', 'frei', null);
$alt = konto('alt@example.de', 'aktiv', plus(heute(), '-5 days'));
$fremd = konto('fremd@example.de', 'aktiv', plus(heute(), '+1 year'));

// Ohne Anmeldung, ohne Pro
als(null);
wirft(fn() => raeume_liste(), 'nichtAngemeldet', 'ohne Anmeldung');
als($frei);
wirft(fn() => raeume_liste(), 'keinZugang', 'Konto ohne Pro');

// Anlegen
als($pro);
wirft(fn() => raum_anlegen(['name' => 'Kino', 'raum' => [1, 2]]), 'format', 'Raum als Liste');
wirft(fn() => raum_anlegen(['name' => 'Kino', 'raum' => ['width' => 4]]), 'format', 'Raum ohne Version');
wirft(fn() => raum_anlegen(['name' => ' ', 'raum' => $raum]), 'pflicht', 'Raum ohne Namen');
wirft(fn() => raum_anlegen(['name' => 'Kino', 'raum' => $raum + ['x' => str_repeat('a', RAUM_MAX_BYTES)]]), 'zuGross', 'Raum über 100 KB');
$a = raum_anlegen(['name' => 'Keller Kino', 'kunde' => 'Familie Becker', 'notiz' => "Zeile 1\nZeile 2\x07", 'raum' => $raum])['kopf'];
pruefe($a['variante'] === 'A' && $a['gruppe'] === $a['id'] && $a['version'] === 1, 'erster Raum: Variante A, eigene Gruppe');
pruefe($a['notiz'] === "Zeile 1\nZeile 2", 'Notiz behält Zeilenumbrüche, ohne Steuerzeichen');

// Varianten: höchstens 3, Kunde wird übernommen
$b = raum_anlegen(['gruppe' => $a['gruppe'], 'name' => 'Keller Kino', 'kunde' => 'Anderer', 'raum' => $raum])['kopf'];
$c = raum_anlegen(['gruppe' => $a['gruppe'], 'name' => 'Keller Kino', 'raum' => $raum])['kopf'];
pruefe($b['variante'] === 'B' && $c['variante'] === 'C' && $b['kunde'] === 'Familie Becker', 'Varianten B und C, Kunde vom Raum');
wirft(fn() => raum_anlegen(['gruppe' => $a['gruppe'], 'name' => 'x', 'raum' => $raum]), 'zuVieleVarianten', '4. Variante');
raum_loeschen(['id' => $b['id']]);
$b2 = raum_anlegen(['gruppe' => $a['gruppe'], 'name' => 'Keller Kino', 'raum' => $raum])['kopf'];
pruefe($b2['variante'] === 'B', 'nach Löschen von B wird B wieder vergeben');

// Laden und Speichern mit Versionszähler
$l = raum_laden(['id' => $a['id']]);
pruefe($l['raum'] == $raum, 'Raum unverändert geladen (6.0 kommt als 6 zurück, für JavaScript gleich)');
$neu = ['width' => 4.5] + $raum;
$s = raum_speichern(['id' => $a['id'], 'version' => 1, 'raum' => $neu])['kopf'];
pruefe($s['version'] === 2 && raum_laden(['id' => $a['id']])['raum']['width'] === 4.5, 'gespeichert, Version 2');
wirft(fn() => raum_speichern(['id' => $a['id'], 'version' => 1, 'raum' => $raum]), 'konflikt', 'altes Gerät überschreibt nicht');
raum_speichern(['id' => $a['id'], 'version' => 2, 'notiz' => 'Angebot folgt']);
$l = raum_laden(['id' => $a['id']]);
pruefe($l['kopf']['notiz'] === 'Angebot folgt' && $l['raum']['width'] === 4.5, 'nur Notiz geändert, Raum bleibt');

// Notiz ohne neue Version
$vor = raum_laden(['id' => $a['id']])['kopf']['version'];
$n = raum_notiz(['id' => $a['id'], 'notiz' => 'Nur Notiz'])['kopf'];
pruefe($n['notiz'] === 'Nur Notiz' && $n['version'] === $vor, 'Notiz ändert die Version nicht');

// Kunde für alle Varianten
raum_kunde(['id' => $c['id'], 'kunde' => 'Familie Becker-Schmidt']);
$kunden = array_unique(array_column(array_filter(raeume_liste()['raeume'], fn($r) => $r['gruppe'] === $a['gruppe']), 'kunde'));
pruefe($kunden === ['Familie Becker-Schmidt'], 'Kunde gilt für alle Varianten');

// Fremde Räume
als($fremd);
wirft(fn() => raum_laden(['id' => $a['id']]), 'unbekannt', 'fremdes Konto lädt nicht');
wirft(fn() => raum_speichern(['id' => $a['id'], 'version' => 3, 'raum' => $raum]), 'unbekannt', 'fremdes Konto speichert nicht');
wirft(fn() => raum_loeschen(['id' => $a['id']]), 'unbekannt', 'fremdes Konto löscht nicht');
wirft(fn() => raum_notiz(['id' => $a['id'], 'notiz' => 'x']), 'unbekannt', 'fremdes Konto ändert keine Notiz');
wirft(fn() => raum_anlegen(['gruppe' => $a['gruppe'], 'name' => 'x', 'raum' => $raum]), 'unbekannt', 'keine Variante in fremder Gruppe');
pruefe(raeume_liste()['raeume'] === [], 'fremdes Konto sieht keine Räume');

// Liste ohne Raumdaten
als($pro);
$liste = raeume_liste();
pruefe(count($liste['raeume']) === 3 && !isset($liste['raeume'][0]['raum']) && $liste['max'] === 200, 'Liste: 3 Varianten, ohne Raumdaten');

// Höchstens 200 Räume (Varianten zählen nicht extra)
$ins = db()->prepare('INSERT INTO raeume (konto_id, gruppe, name, notiz, json, erstellt, geaendert) VALUES (?, ?, ?, ?, ?, ?, ?)');
for ($i = 0; $i < 199; $i++) $ins->execute([$pro, 100000 + $i, "R$i", '', '{"version":13}', jetzt(), jetzt()]);
wirft(fn() => raum_anlegen(['name' => 'Nr. 201', 'raum' => $raum]), 'zuVieleRaeume', '201. Raum');
$v = raum_anlegen(['gruppe' => 100000, 'name' => 'R0', 'raum' => $raum])['kopf'];
pruefe($v['variante'] === 'B', 'Variante eines vorhandenen Raums geht auch beim Höchststand');

// Export
$e = raeume_export()['export'];
pruefe(count($e['raeume']) === 203 && $e['raeume'][0]['raum']['version'] === 13 && $e['konto']['email'] === 'pro@example.de', 'Export mit allen Varianten und Raumdaten');

// Nach Laufzeitende: nur laden und herunterladen
als($alt);
pruefe(raeume_liste()['zugang'] === 'export', 'abgelaufen: Liste noch sichtbar');
wirft(fn() => raum_anlegen(['name' => 'x', 'raum' => $raum]), 'nurExport', 'abgelaufen: kein neuer Raum');
pruefe(count(raeume_export()['export']['raeume']) === 0, 'abgelaufen: Export geht');

ende('raeume');
