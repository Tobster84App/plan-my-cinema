<?php
// Tägliche Aufgaben, aufgerufen vom Cronjob im KAS: https://plan-my-cinema.com/api/cron.php?k=SCHLUESSEL
declare(strict_types=1);
require __DIR__ . '/_intern/taeglich.php';
$soll = (string)(konfig()['cron_schluessel'] ?? '');
if (strlen($soll) < 32 || !hash_equals($soll, (string)($_GET['k'] ?? ''))) fehler('keinRecht', 403);
antwort(200, ['ok' => true, 'erledigt' => count(tagesaufgaben())]);
