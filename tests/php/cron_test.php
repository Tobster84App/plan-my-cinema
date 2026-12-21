<?php
// Schlüssel des Cronjobs: Adresse oder HTTP-Anmeldung. Aufruf: php tests/php/cron_test.php
declare(strict_types=1);
require __DIR__ . '/hilfe.php';
$s = str_repeat('Ab1', 12); // 36 Zeichen
test_config(['cron_schluessel' => $s]);
require __DIR__ . '/../../public/api/_intern/taeglich.php';
pruefe(cron_erlaubt([], ['k' => $s]), 'Schlüssel in der Adresse');
pruefe(!cron_erlaubt([], ['k' => $s . 'x']), 'falscher Schlüssel');
pruefe(!cron_erlaubt([], []), 'ohne Schlüssel');
pruefe(cron_erlaubt(['PHP_AUTH_PW' => $s], []), 'HTTP-Anmeldung (PHP_AUTH_PW)');
pruefe(cron_erlaubt(['HTTP_AUTHORIZATION' => 'Basic ' . base64_encode("cron:$s")], []), 'HTTP-Anmeldung über weitergegebenen Kopf');
pruefe(cron_erlaubt(['REDIRECT_HTTP_AUTHORIZATION' => 'Basic ' . base64_encode("egal:$s")], []), 'Kopf nach Umleitung, Benutzername beliebig');
pruefe(!cron_erlaubt(['HTTP_AUTHORIZATION' => 'Basic ' . base64_encode("cron:falsch")], []), 'falsches Passwort');
pruefe(!cron_erlaubt(['HTTP_AUTHORIZATION' => 'Bearer ' . $s], []), 'nur Basic');
ende('cron');
