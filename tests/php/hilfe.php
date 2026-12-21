<?php
// Gemeinsamer Testaufbau: SQLite im Speicher, E-Mails in eine Datei, Sitzung als Variable.
declare(strict_types=1);
define('PMC_TEST', true);
$tmp = sys_get_temp_dir() . '/pmc-test-' . getmypid();
@mkdir($tmp);
$mails = "$tmp/mails.log"; @unlink($mails);
function test_config(array $mehr = []): void {
  global $tmp, $mails;
  file_put_contents("$tmp/config.php", '<?php return ' . var_export($mehr + [
    'db_dsn' => 'sqlite::memory:', 'db_user' => null, 'db_pass' => null, 'site_url' => 'https://plan-my-cinema.com',
    'admin_email' => 'chef@example.com', 'mail_von' => 'noreply@plan-my-cinema.com', 'mail_name' => 'Plan My Cinema', 'mail_admin' => 'chef@example.com',
    'mail_modus' => 'datei', 'mail_datei' => $mails, 'registrierung' => true, 'sicherung_ordner' => "$tmp/sicherungen",
  ], true) . ';');
  putenv("PMC_CONFIG=$tmp/config.php");
}
$_SERVER['REMOTE_ADDR'] = '203.0.113.5';

$ok = 0; $fail = 0;
function pruefe(bool $b, string $text): void { global $ok, $fail; if ($b) { $ok++; } else { $fail++; echo "FEHLER: $text\n"; } }
function wirft(callable $f, string $code, string $text): void {
  try { $f(); pruefe(false, "$text (kein Fehler)"); }
  catch (Antwort $a) { pruefe(($a->daten['fehler'] ?? '') === $code, "$text: erwartet $code, bekam " . json_encode($a->daten)); }
}
function mails(): array { global $mails; return is_file($mails) ? array_map(fn($l) => json_decode($l, true), file($mails, FILE_IGNORE_NEW_LINES)) : []; }
function letzterToken(string $an): string { foreach (array_reverse(mails()) as $m) if ($m['an'] === $an && preg_match('/#([a-f0-9]{64})/', $m['text'], $x)) return $x[1]; return ''; }
function letzte(): array { $m = mails(); return $m ? $m[count($m) - 1] : []; }
function neueIp(): void { static $n = 0; $n++; $_SERVER['REMOTE_ADDR'] = '198.51.' . intdiv($n, 250) . '.' . ($n % 250 + 1); }
function als(?int $id): void { $GLOBALS['PMC_SITZUNG'] = $id ? ['konto_id' => $id] : []; }
function ende(string $name): void {
  global $ok, $fail, $tmp;
  array_map('unlink', glob("$tmp/sicherungen/*") ?: []); @rmdir("$tmp/sicherungen");
  array_map('unlink', glob("$tmp/*") ?: []); @rmdir($tmp);
  echo "$name: $ok ok, $fail Fehler\n";
  exit($fail ? 1 : 0);
}
