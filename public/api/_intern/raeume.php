<?php
// Räume und Varianten im Konto. Ein Eintrag je Variante; gruppe verbindet die Varianten eines Raums.
// Grenzen (Inhaber, 21.12.2026): höchstens 200 Räume je Konto, höchstens 3 Varianten je Raum.
// Der Raum selbst ist das Raummodell aus src/lib/room.ts; der Browser bereinigt es beim Laden (sanitizeRoom),
// der Server prüft nur Form und Größe.
declare(strict_types=1);
require_once __DIR__ . '/konten.php';

const RAEUME_MAX = 200;
const VARIANTEN_MAX = 3;
const RAUM_MAX_BYTES = 100_000;
const NOTIZ_MAX = 2000;

function raum_konto(bool $schreiben): array {
  $k = konto_pflicht();
  $z = zugang($k);
  if ($z === 'keiner') fehler('keinZugang', 403);
  if ($schreiben && $z !== 'voll') fehler('nurExport', 403);
  return $k;
}

function raum_zeile(int $kontoId, int $id): array {
  $q = db()->prepare('SELECT * FROM raeume WHERE id = ? AND konto_id = ?');
  $q->execute([$id, $kontoId]);
  $r = $q->fetch();
  if (!$r) fehler('unbekannt', 404);
  return $r;
}

function raum_kopf(array $r): array {
  return ['id' => (int)$r['id'], 'gruppe' => (int)$r['gruppe'], 'kunde' => $r['kunde'], 'name' => $r['name'], 'variante' => $r['variante'],
          'notiz' => $r['notiz'], 'geaendert' => $r['geaendert'], 'version' => (int)$r['version']];
}

// Übersicht ohne Raumdaten (für „Meine Räume“)
function raeume_liste(): array {
  $k = raum_konto(false);
  $q = db()->prepare('SELECT id, gruppe, kunde, name, variante, notiz, geaendert, version FROM raeume WHERE konto_id = ? ORDER BY kunde, name, gruppe, variante');
  $q->execute([$k['id']]);
  return ['ok' => true, 'raeume' => array_map('raum_kopf', $q->fetchAll()), 'zugang' => zugang($k), 'max' => RAEUME_MAX, 'variantenMax' => VARIANTEN_MAX];
}

function raum_laden(array $d): array {
  $k = raum_konto(false);
  $r = raum_zeile((int)$k['id'], (int)($d['id'] ?? 0));
  return ['ok' => true, 'kopf' => raum_kopf($r), 'raum' => json_decode($r['json'], true)];
}

function raum_json(array $d): string {
  $raum = $d['raum'] ?? null;
  if (!is_array($raum) || array_is_list($raum) || !isset($raum['version'])) fehler('format');
  $json = json_encode($raum, JSON_UNESCAPED_UNICODE);
  if ($json === false || strlen($json) > RAUM_MAX_BYTES) fehler('zuGross', 413);
  return $json;
}

function gruppen_zahl(int $kontoId): int {
  $q = db()->prepare('SELECT COUNT(DISTINCT gruppe) FROM raeume WHERE konto_id = ?');
  $q->execute([$kontoId]);
  return (int)$q->fetchColumn();
}

// Neuer Raum (ohne gruppe) oder neue Variante eines Raums (mit gruppe)
function raum_anlegen(array $d): array {
  $k = raum_konto(true);
  $kid = (int)$k['id'];
  $json = raum_json($d);
  $kunde = text($d, 'kunde', 150, false);
  $name = text($d, 'name', 150);
  $notiz = langtext($d, 'notiz', NOTIZ_MAX);
  $pdo = db();
  $pdo->beginTransaction();
  try {
    $gruppe = (int)($d['gruppe'] ?? 0);
    if ($gruppe > 0) {
      $q = $pdo->prepare('SELECT variante, kunde FROM raeume WHERE konto_id = ? AND gruppe = ?');
      $q->execute([$kid, $gruppe]);
      $vorh = $q->fetchAll();
      if (!$vorh) fehler('unbekannt', 404);
      if (count($vorh) >= VARIANTEN_MAX) fehler('zuVieleVarianten', 400, ['max' => VARIANTEN_MAX]);
      $frei = array_values(array_diff(['A', 'B', 'C'], array_column($vorh, 'variante')));
      $variante = $frei[0];
      $kunde = $vorh[0]['kunde']; // Varianten gehören zum selben Kunden
    } else {
      if (gruppen_zahl($kid) >= RAEUME_MAX) fehler('zuVieleRaeume', 400, ['max' => RAEUME_MAX]);
      $variante = 'A';
    }
    $pdo->prepare('INSERT INTO raeume (konto_id, gruppe, kunde, name, variante, notiz, json, erstellt, geaendert, version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)')
      ->execute([$kid, $gruppe, $kunde, $name, $variante, $notiz, $json, jetzt(), jetzt()]);
    $id = (int)$pdo->lastInsertId();
    if ($gruppe === 0) $pdo->prepare('UPDATE raeume SET gruppe = ? WHERE id = ?')->execute([$id, $id]);
    $pdo->commit();
  } catch (Throwable $t) { if ($pdo->inTransaction()) $pdo->rollBack(); throw $t; }
  return ['ok' => true, 'kopf' => raum_kopf(raum_zeile($kid, $id))];
}

// Speichern mit Versionszähler: ein zweites Gerät überschreibt keine neueren Änderungen
function raum_speichern(array $d): array {
  $k = raum_konto(true);
  $kid = (int)$k['id'];
  $r = raum_zeile($kid, (int)($d['id'] ?? 0));
  $json = array_key_exists('raum', $d) ? raum_json($d) : $r['json'];
  $name = array_key_exists('name', $d) ? text($d, 'name', 150) : $r['name'];
  $notiz = array_key_exists('notiz', $d) ? langtext($d, 'notiz', NOTIZ_MAX) : $r['notiz'];
  $q = db()->prepare('UPDATE raeume SET json = ?, name = ?, notiz = ?, geaendert = ?, version = version + 1 WHERE id = ? AND konto_id = ? AND version = ?');
  $q->execute([$json, $name, $notiz, jetzt(), $r['id'], $kid, (int)($d['version'] ?? -1)]);
  if ($q->rowCount() !== 1) fehler('konflikt', 409, ['version' => (int)raum_zeile($kid, (int)$r['id'])['version']]);
  return ['ok' => true, 'kopf' => raum_kopf(raum_zeile($kid, (int)$r['id']))];
}

// Notiz ändern, ohne den Versionszähler zu erhöhen (die Notiz gehört nicht zum Raummodell;
// so entsteht kein Konflikt mit einem Gerät, das die Variante gerade im Rechner offen hat)
function raum_notiz(array $d): array {
  $k = raum_konto(true);
  $r = raum_zeile((int)$k['id'], (int)($d['id'] ?? 0));
  db()->prepare('UPDATE raeume SET notiz = ?, geaendert = ? WHERE id = ? AND konto_id = ?')->execute([langtext($d, 'notiz', NOTIZ_MAX), jetzt(), $r['id'], $k['id']]);
  return ['ok' => true, 'kopf' => raum_kopf(raum_zeile((int)$k['id'], (int)$r['id']))];
}

// Kunde gilt für alle Varianten eines Raums
function raum_kunde(array $d): array {
  $k = raum_konto(true);
  $r = raum_zeile((int)$k['id'], (int)($d['id'] ?? 0));
  db()->prepare('UPDATE raeume SET kunde = ?, geaendert = ? WHERE konto_id = ? AND gruppe = ?')->execute([text($d, 'kunde', 150, false), jetzt(), $k['id'], $r['gruppe']]);
  return ['ok' => true];
}

// Löscht eine Variante. War es die erste, übernimmt die nächste die Gruppe nicht neu: gruppe bleibt als Kennung bestehen.
function raum_loeschen(array $d): array {
  $k = raum_konto(true);
  $r = raum_zeile((int)$k['id'], (int)($d['id'] ?? 0));
  db()->prepare('DELETE FROM raeume WHERE id = ? AND konto_id = ?')->execute([$r['id'], $k['id']]);
  return ['ok' => true];
}

// Alle Räume als eine JSON-Datei (Konto → „Alle Räume herunterladen“, Art. 20 DSGVO), auch im Zeitraum nur Herunterladen
function raeume_export(): array {
  $k = konto_pflicht();
  $q = db()->prepare('SELECT * FROM raeume WHERE konto_id = ? ORDER BY gruppe, variante');
  $q->execute([$k['id']]);
  $raeume = array_map(fn($r) => raum_kopf($r) + ['raum' => json_decode($r['json'], true)], $q->fetchAll());
  return ['ok' => true, 'export' => ['app' => 'Plan My Cinema Pro', 'erstellt' => jetzt(), 'konto' => oeffentlich($k), 'raeume' => $raeume]];
}
