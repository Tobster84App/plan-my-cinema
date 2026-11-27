/**
 * Erzeugt dist/z.php: anonymer Seitenzähler (PHP auf dem ALL-INKL-Server).
 * Gespeichert wird nur Datum, Seite und Anzahl – keine IP-Adresse, kein Cookie, keine Kennung je Besucher.
 * Gezählt werden nur bekannte Seiten (aus ROUTES) und die 404-Seite, damit niemand beliebige Einträge anlegen kann.
 */
import { ROUTES } from '../i18n/routes';

export const COUNT_PATHS = [...Object.values(ROUTES).flatMap((r) => Object.values(r)), '/404'];

export function GET() {
  const allowed = COUNT_PATHS.map((p) => `'${p}' => true`).join(', ');
  const php = `<?php
// Plan My Cinema – anonymer Seitenzähler. Erzeugt aus src/pages/z.php.ts, nicht von Hand bearbeiten.
// Speichert je Tag und Seite nur eine Zahl. Keine IP-Adresse, keine Cookies, keine Kennung.
header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { http_response_code(405); exit; }
$allowed = [${allowed}];
$p = trim((string) file_get_contents('php://input', false, null, 0, 120));
if (!isset($allowed[$p])) { http_response_code(400); exit; }
date_default_timezone_set('Europe/Berlin');
$dir = __DIR__ . '/_stats';
if (!is_dir($dir) && !@mkdir($dir, 0750)) { http_response_code(500); exit; }
$fh = @fopen($dir . '/' . date('Y-m') . '.json', 'c+');
if (!$fh) { http_response_code(500); exit; }
flock($fh, LOCK_EX);
$raw = stream_get_contents($fh);
$d = $raw === '' ? [] : json_decode($raw, true);
// Kaputte Datei nie überschreiben (sonst wäre der Monat verloren)
if (!is_array($d)) { flock($fh, LOCK_UN); fclose($fh); http_response_code(500); exit; }
$day = date('Y-m-d');
$d[$day][$p] = ($d[$day][$p] ?? 0) + 1;
ftruncate($fh, 0);
rewind($fh);
fwrite($fh, json_encode($d, JSON_UNESCAPED_SLASHES));
fflush($fh);
flock($fh, LOCK_UN);
fclose($fh);
http_response_code(204);
`;
  return new Response(php, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
