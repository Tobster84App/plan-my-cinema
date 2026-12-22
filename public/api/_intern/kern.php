<?php
// Plan My Cinema Pro – Kern: Konfiguration, Datenbank, Sitzung, Antworten, Bremse, Einmal-Links, E-Mail.
// Aufbau übernommen aus dem Pro-Teil von KernDigit (gleicher Inhaber), angepasst an Plan My Cinema.
declare(strict_types=1);

const STATUS = ['unbestaetigt', 'frei', 'wartet', 'aktiv', 'gesperrt'];
const PASSWORT_MIN = 10;
const SITZUNG_COOKIE = 'PMCPRO';

function konfig(): array {
  static $k = null;
  if ($k === null) {
    $datei = getenv('PMC_CONFIG') ?: __DIR__ . '/config.php';
    if (!is_file($datei)) { antwort(503, ['fehler' => 'nichtEingerichtet']); }
    $k = require $datei;
  }
  return $k;
}

function db(): PDO {
  static $pdo = null;
  if ($pdo === null) {
    $k = konfig();
    $pdo = new PDO($k['db_dsn'], $k['db_user'] ?? null, $k['db_pass'] ?? null, [
      PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    schema($pdo);
  }
  return $pdo;
}

// Tabellen anlegen, falls sie fehlen (MariaDB auf dem Server, SQLite in den Tests)
function schema(PDO $pdo): void {
  $sqlite = $pdo->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite';
  $id = $sqlite ? 'INTEGER PRIMARY KEY AUTOINCREMENT' : 'INT UNSIGNED AUTO_INCREMENT PRIMARY KEY';
  $txt = $sqlite ? 'TEXT' : 'VARCHAR(255)';
  $lang = $sqlite ? 'TEXT' : 'MEDIUMTEXT';
  $engine = $sqlite ? '' : ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci';
  $pdo->exec("CREATE TABLE IF NOT EXISTS konten (
    id $id, email $txt NOT NULL UNIQUE, pw_hash $txt NOT NULL, name $txt NOT NULL, firma $txt NOT NULL DEFAULT '',
    strasse $txt NOT NULL DEFAULT '', plz $txt NOT NULL DEFAULT '', ort $txt NOT NULL DEFAULT '', land $txt NOT NULL DEFAULT '',
    ustid $txt NOT NULL DEFAULT '', sprache $txt NOT NULL DEFAULT 'de',
    status $txt NOT NULL, rolle $txt NOT NULL DEFAULT 'kunde', test INT NOT NULL DEFAULT 0, lizenz_bis $txt NULL,
    erstellt $txt NOT NULL, bestaetigt $txt NULL, zustimmung $txt NOT NULL, letzte_anmeldung $txt NULL, notiz $txt NOT NULL DEFAULT '',
    gekuendigt INT NOT NULL DEFAULT 0, gekuendigt_am $txt NULL, erinnert_kunde $txt NULL, erinnert_admin $txt NULL,
    bericht_firma $txt NOT NULL DEFAULT ''
  )$engine");
  $pdo->exec("CREATE TABLE IF NOT EXISTS tokens (
    id $id, konto_id INT NOT NULL, art $txt NOT NULL, hash $txt NOT NULL, ablauf $txt NOT NULL, benutzt INT NOT NULL DEFAULT 0
  )$engine");
  $pdo->exec("CREATE TABLE IF NOT EXISTS versuche (id $id, schluessel $txt NOT NULL, zeit INT NOT NULL)$engine");
  // Ein Eintrag je Variante. gruppe = Raum (id der ersten Variante), variante = A/B/C
  $pdo->exec("CREATE TABLE IF NOT EXISTS raeume (
    id $id, konto_id INT NOT NULL, gruppe INT NOT NULL DEFAULT 0, kunde $txt NOT NULL DEFAULT '', name $txt NOT NULL,
    variante $txt NOT NULL DEFAULT 'A', notiz TEXT NOT NULL, json $lang NOT NULL, erstellt $txt NOT NULL, geaendert $txt NOT NULL,
    version INT NOT NULL DEFAULT 1
  )$engine");
  $pdo->exec("CREATE TABLE IF NOT EXISTS logos (konto_id INT NOT NULL PRIMARY KEY, mime $txt NOT NULL, daten $lang NOT NULL, geaendert $txt NOT NULL)$engine");
  // Bestellungen und Rechnungen. Bleiben nach dem Löschen eines Kontos erhalten (konto_id = NULL), weil Rechnungen
  // aufbewahrt werden müssen. art: neu | verlaengerung | storno (storno_zu = id der stornierten Rechnung)
  $pdo->exec("CREATE TABLE IF NOT EXISTS bestellungen (
    id $id, konto_id INT NULL, nummer $txt NOT NULL UNIQUE, art $txt NOT NULL, datum $txt NOT NULL, faellig $txt NULL,
    empfaenger $lang NOT NULL, email $txt NOT NULL, netto_cent INT NOT NULL, ust_satz INT NOT NULL, ust_cent INT NOT NULL, brutto_cent INT NOT NULL,
    status $txt NOT NULL, bezahlt_am $txt NULL, leistung_von $txt NULL, leistung_bis $txt NULL, storno_zu INT NULL,
    zustimmung $txt NOT NULL DEFAULT '', pdf $lang NOT NULL, erstellt $txt NOT NULL
  )$engine");
  // Spalten, die nach dem ersten Deploy dazugekommen sind
  spalte_ergaenzen($pdo, 'bestellungen', 'sofort', 'INT NOT NULL DEFAULT 0');
  // fortlaufende Rechnungsnummern je Jahr
  $pdo->exec("CREATE TABLE IF NOT EXISTS nummern (jahr INT NOT NULL PRIMARY KEY, letzte INT NOT NULL)$engine");
}

function spalte_ergaenzen(PDO $pdo, string $tabelle, string $spalte, string $typ): void {
  try { $pdo->query("SELECT $spalte FROM $tabelle LIMIT 0"); }
  catch (PDOException) { $pdo->exec("ALTER TABLE $tabelle ADD COLUMN $spalte $typ"); }
}

function jetzt(): string { return gmdate('Y-m-d H:i:s'); }
function heute(): string { return gmdate('Y-m-d'); }

/* ---------- HTTP ---------- */
class Antwort extends Exception { public function __construct(public int $http, public array $daten) { parent::__construct('antwort'); } }

function antwort(int $code, array $daten): never {
  if (defined('PMC_TEST')) throw new Antwort($code, $daten);
  http_response_code($code);
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: no-store');
  header('X-Content-Type-Options: nosniff');
  header('X-Robots-Tag: noindex');
  echo json_encode($daten, JSON_UNESCAPED_UNICODE);
  exit;
}
function fehler(string $code, int $http = 400, array $mehr = []): never { antwort($http, ['fehler' => $code] + $mehr); }

// Nur JSON-POST von der eigenen Seite (Schutz gegen Anfragen fremder Seiten, zusätzlich zu SameSite=Strict)
function eingabe(int $max = 1_000_000): array {
  if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') fehler('methode', 405);
  if (($_SERVER['HTTP_X_PMC'] ?? '') !== '1') fehler('herkunft', 403);
  $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
  if ($origin !== '' && rtrim($origin, '/') !== rtrim(konfig()['site_url'], '/')) fehler('herkunft', 403);
  $roh = file_get_contents('php://input') ?: '';
  if (strlen($roh) > $max) fehler('zuGross', 413);
  $d = json_decode($roh, true);
  return is_array($d) ? $d : [];
}

// Sitzungs-Cookie nur nach der Anmeldung (CLAUDE.md: Ausnahme Pro, 18.12.2026)
function sitzung_starten(): void {
  if (defined('PMC_TEST') || session_status() === PHP_SESSION_ACTIVE) return;
  session_name(SITZUNG_COOKIE);
  session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
  ini_set('session.use_strict_mode', '1');
  session_start();
}

/* ---------- Eingaben prüfen ---------- */
function text(array $d, string $k, int $max = 200, bool $pflicht = true): string {
  $v = trim((string)($d[$k] ?? ''));
  $v = preg_replace('/[\x00-\x1F\x7F]/u', '', $v) ?? '';
  if (mb_strlen($v) > $max) $v = mb_substr($v, 0, $max);
  if ($pflicht && $v === '') fehler('pflicht', 400, ['feld' => $k]);
  return $v;
}
// Mehrzeiliger Text (Notizen): Zeilenumbrüche bleiben, andere Steuerzeichen nicht
function langtext(array $d, string $k, int $max): string {
  $v = str_replace("\r\n", "\n", trim((string)($d[$k] ?? '')));
  $v = preg_replace('/[\x00-\x09\x0B-\x1F\x7F]/u', '', $v) ?? '';
  return mb_strlen($v) > $max ? mb_substr($v, 0, $max) : $v;
}
function email_pruefen(string $e): string {
  $e = mb_strtolower(trim($e));
  if (!filter_var($e, FILTER_VALIDATE_EMAIL) || strlen($e) > 200) fehler('email', 400, ['feld' => 'email']);
  return $e;
}
function passwort_pruefen(string $p): void {
  if (mb_strlen($p) < PASSWORT_MIN || strlen($p) > 200) fehler('passwort', 400, ['feld' => 'passwort', 'min' => PASSWORT_MIN]);
}

/* ---------- Bremse gegen Passwortraten und Massenregistrierung ---------- */
function bremse(string $schluessel, int $max, int $sekunden): void {
  $pdo = db();
  $pdo->prepare('DELETE FROM versuche WHERE zeit < ?')->execute([time() - 86400]);
  $q = $pdo->prepare('SELECT COUNT(*) FROM versuche WHERE schluessel = ? AND zeit >= ?');
  $q->execute([$schluessel, time() - $sekunden]);
  if ((int)$q->fetchColumn() >= $max) fehler('zuVieleVersuche', 429);
}
function versuch(string $schluessel): void { db()->prepare('INSERT INTO versuche (schluessel, zeit) VALUES (?, ?)')->execute([$schluessel, time()]); }
// IP-Adresse nur als Hash und nur höchstens 24 Stunden (Tabelle versuche)
function ip(): string { return hash('sha256', 'ip|' . ($_SERVER['REMOTE_ADDR'] ?? '')); }

/* ---------- Einmal-Links (Bestätigung, Passwort) – in der Datenbank nur als Hash ---------- */
function token_erzeugen(int $kontoId, string $art, int $sekunden): string {
  $roh = bin2hex(random_bytes(32));
  db()->prepare('UPDATE tokens SET benutzt = 1 WHERE konto_id = ? AND art = ? AND benutzt = 0')->execute([$kontoId, $art]);
  db()->prepare('INSERT INTO tokens (konto_id, art, hash, ablauf, benutzt) VALUES (?, ?, ?, ?, 0)')
    ->execute([$kontoId, $art, hash('sha256', $roh), gmdate('Y-m-d H:i:s', time() + $sekunden)]);
  return $roh;
}
function token_einloesen(string $roh, string $art): ?int {
  if (!preg_match('/^[a-f0-9]{64}$/', $roh)) return null;
  $q = db()->prepare('SELECT id, konto_id, ablauf FROM tokens WHERE hash = ? AND art = ? AND benutzt = 0');
  $q->execute([hash('sha256', $roh), $art]);
  $t = $q->fetch();
  if (!$t || $t['ablauf'] < jetzt()) return null;
  db()->prepare('UPDATE tokens SET benutzt = 1 WHERE id = ?')->execute([$t['id']]);
  return (int)$t['konto_id'];
}

/* ---------- E-Mail ---------- */
// $anhang: ['name' => 'Rechnung.pdf', 'mime' => 'application/pdf', 'daten' => Binärdaten]
function mail_senden(string $an, string $betreff, string $text, ?array $anhang = null): bool {
  $k = konfig();
  if (($k['mail_modus'] ?? 'mail') === 'datei') {
    $z = ['an' => $an, 'betreff' => $betreff, 'text' => $text];
    if ($anhang) $z['anhang'] = ['name' => $anhang['name'], 'mime' => $anhang['mime'], 'bytes' => strlen($anhang['daten'])];
    file_put_contents($k['mail_datei'], json_encode($z, JSON_UNESCAPED_UNICODE) . "\n", FILE_APPEND);
    return true;
  }
  $von = 'From: ' . mb_encode_mimeheader($k['mail_name']) . ' <' . $k['mail_von'] . '>';
  if (!$anhang) {
    $kopf = implode("\r\n", [$von, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: 8bit']);
    return mail($an, mb_encode_mimeheader($betreff), $text, $kopf, '-f' . $k['mail_von']);
  }
  $grenze = 'pmc-' . bin2hex(random_bytes(12));
  $kopf = implode("\r\n", [$von, 'MIME-Version: 1.0', "Content-Type: multipart/mixed; boundary=\"$grenze\""]);
  $name = preg_replace('/[^A-Za-z0-9._-]/', '_', $anhang['name']);
  $koerper = "--$grenze\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n$text\r\n"
    . "--$grenze\r\nContent-Type: {$anhang['mime']}; name=\"$name\"\r\nContent-Transfer-Encoding: base64\r\n"
    . "Content-Disposition: attachment; filename=\"$name\"\r\n\r\n" . chunk_split(base64_encode($anhang['daten'])) . "--$grenze--\r\n";
  return mail($an, mb_encode_mimeheader($betreff), $koerper, $kopf, '-f' . $k['mail_von']);
}
