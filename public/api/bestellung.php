<?php
// Plan My Cinema Pro – Bestellung und Rechnungen: POST /api/bestellung.php?aktion=…
declare(strict_types=1);
require __DIR__ . '/_intern/bestellung.php';
$d = eingabe(20_000);
$r = match ($_GET['aktion'] ?? '') {
  'info' => bestell_info(),
  'bestellen' => bestellen($d),
  'rechnungen' => meine_rechnungen(),
  'pdf' => rechnung_holen($d),
  'liste' => bestellungen_liste(),
  'bezahlt' => bestellung_bezahlt($d),
  'stornieren' => bestellung_stornieren($d),
  default => fehler('aktion', 404),
};
antwort(200, $r);
