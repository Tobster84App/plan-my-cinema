<?php
// Plan My Cinema Pro – Verwaltung (nur Inhaber): POST /api/verwaltung.php?aktion=liste|aendern
declare(strict_types=1);
require __DIR__ . '/_intern/konten.php';
$d = eingabe(20_000);
$r = match ($_GET['aktion'] ?? '') {
  'liste' => verwaltung_liste(),
  'aendern' => verwaltung_aendern($d),
  default => fehler('aktion', 404),
};
antwort(200, $r);
