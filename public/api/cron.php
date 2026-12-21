<?php
// Tägliche Aufgaben, aufgerufen vom Cronjob im KAS (Tools → Cronjobs):
// https://plan-my-cinema.com/api/cron.php?k=SCHLUESSEL oder mit HTTP-Anmeldung (Passwort = SCHLUESSEL)
declare(strict_types=1);
require __DIR__ . '/_intern/taeglich.php';
if (!cron_erlaubt($_SERVER, $_GET)) fehler('keinRecht', 403);
antwort(200, ['ok' => true, 'erledigt' => count(tagesaufgaben())]);
