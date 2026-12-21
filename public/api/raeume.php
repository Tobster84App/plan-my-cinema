<?php
// Plan My Cinema Pro – Räume und Varianten: POST /api/raeume.php?aktion=… (nur angemeldet, mit Pro)
declare(strict_types=1);
require __DIR__ . '/_intern/raeume.php';
$d = eingabe(200_000);
$r = match ($_GET['aktion'] ?? '') {
  'liste' => raeume_liste(),
  'laden' => raum_laden($d),
  'anlegen' => raum_anlegen($d),
  'speichern' => raum_speichern($d),
  'kunde' => raum_kunde($d),
  'notiz' => raum_notiz($d),
  'loeschen' => raum_loeschen($d),
  'export' => raeume_export(),
  default => fehler('aktion', 404),
};
antwort(200, $r);
