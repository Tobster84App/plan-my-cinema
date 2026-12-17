/**
 * Erzeugt dist/kontakt.php: Kontaktformular → E-Mail an das Postfach bei ALL-INKL.
 * Speichert keine Nachricht und keine IP-Adresse. Gegen Spam: unsichtbares Feld, Mindestzeit, Längengrenzen
 * und eine Obergrenze je Tag für alle Absender zusammen (nur eine Zahl in _stats/, keine personenbezogenen Daten).
 */
import { CONTACT_EMAIL } from '../config/site';
import { ROUTES } from '../i18n/routes';

export function GET() {
  const php = `<?php
// Plan My Cinema – Kontaktformular. Erzeugt aus src/pages/kontakt.php.ts, nicht von Hand bearbeiten.
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
$lang = (($_POST['lang'] ?? '') === 'en') ? 'en' : 'de';
$back = $lang === 'en' ? '${ROUTES.contact.en}' : '${ROUTES.contact.de}';
function done($back, $q) { header('Location: ' . $back . '?' . $q, true, 303); exit; }
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { header('Location: ' . $back, true, 303); exit; }
// Unsichtbares Feld ausgefüllt → Bot. Scheinbar erfolgreich, damit er nicht weiterprobiert.
if (trim((string) ($_POST['website'] ?? '')) !== '') done($back, 'ok=1');
// Zeit zwischen Laden und Absenden (vom Browser gesetzt): mindestens 3 s, höchstens 1 Tag
$t = (int) ($_POST['t'] ?? 0);
$age = time() - $t;
if ($t <= 0 || $age < 3 || $age > 86400) done($back, 'fehler=zeit');
$name = trim(preg_replace('/[\\r\\n\\t]+/', ' ', (string) ($_POST['name'] ?? '')));
$mail = trim((string) ($_POST['email'] ?? ''));
$msg = trim(str_replace("\\r\\n", "\\n", (string) ($_POST['nachricht'] ?? '')));
if (mb_strlen($name) > 100 || !filter_var($mail, FILTER_VALIDATE_EMAIL) || mb_strlen($mail) > 200 || mb_strlen($msg) < 10 || mb_strlen($msg) > 5000) done($back, 'fehler=eingabe');
// Obergrenze für alle zusammen: 30 Nachrichten je Tag
date_default_timezone_set('Europe/Berlin');
$dir = __DIR__ . '/_stats';
if (!is_dir($dir)) @mkdir($dir, 0750);
$fh = @fopen($dir . '/kontakt-' . date('Y-m-d') . '.txt', 'c+');
if ($fh) {
  flock($fh, LOCK_EX);
  $n = (int) stream_get_contents($fh);
  if ($n >= 30) { flock($fh, LOCK_UN); fclose($fh); done($back, 'fehler=voll'); }
  ftruncate($fh, 0); rewind($fh); fwrite($fh, (string) ($n + 1)); fflush($fh);
  flock($fh, LOCK_UN); fclose($fh);
}
$to = '${CONTACT_EMAIL}';
$subject = mb_encode_mimeheader('Kontaktformular Plan My Cinema' . ($name !== '' ? ': ' . $name : ''), 'UTF-8');
$body = "Name: " . ($name !== '' ? $name : '(keine Angabe)') . "\\nE-Mail: " . $mail . "\\nSprache: " . $lang . "\\n\\n" . $msg . "\\n";
$headers = "From: Plan My Cinema <" . $to . ">\\r\\nReply-To: " . $mail . "\\r\\nMIME-Version: 1.0\\r\\nContent-Type: text/plain; charset=UTF-8\\r\\nContent-Transfer-Encoding: 8bit";
$ok = @mail($to, $subject, $body, $headers, '-f' . $to);
done($back, $ok ? 'ok=1' : 'fehler=versand');
`;
  return new Response(php, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
