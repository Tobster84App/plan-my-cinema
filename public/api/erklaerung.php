<?php
// Plan My Cinema Pro – Kündigung und Widerruf ohne Anmeldung: POST /api/erklaerung.php?aktion=kuendigen|widerrufen
declare(strict_types=1);
require __DIR__ . '/_intern/erklaerung.php';
$d = eingabe(10_000);
antwort(200, erklaerung_abgeben((string)($_GET['aktion'] ?? ''), $d));
