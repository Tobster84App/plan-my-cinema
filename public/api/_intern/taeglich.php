<?php
// Tägliche Aufgaben (Cronjob im KAS): unbestätigte und lange unbenutzte Konten ohne Pro löschen, abgelaufene Links entfernen, Datenbank sichern.
// Erinnerung vor Laufzeitende und Löschung danach kommen mit dem Bestellablauf (Phase 4).
// Vertragsform (Inhaber, J1 a, 21.12.2026): 1 Jahr ohne automatische Verlängerung.
declare(strict_types=1);
require_once __DIR__ . '/konten.php';

const UNBESTAETIGT_TAGE = 14;  // unbestätigte Registrierungen löschen
const SICHERUNG_TAGE = 30;     // Datenbanksicherungen auf dem Server 30 Tage aufbewahren
const FREI_MONATE = 12;        // Konten ohne Pro nach 12 Monaten ohne Anmeldung löschen (Inhaber, J4, 21.12.2026)
const FREI_WARNUNG_TAGE = 30;  // vorher eine Erinnerung per E-Mail

function tagesaufgaben(?string $heute = null): array {
  $heute ??= heute();
  $log = [];
  $q = db()->prepare("SELECT id, email, erstellt FROM konten WHERE status = 'unbestaetigt' AND rolle <> 'admin' AND erstellt < ?");
  $q->execute([plus($heute, '-' . UNBESTAETIGT_TAGE . ' days') . ' 00:00:00']);
  foreach ($q->fetchAll() as $k) { konto_daten_loeschen((int)$k['id']); $log[] = "Unbestätigtes Konto gelöscht: {$k['email']}"; }
  // Konten ohne Pro: zuletzt aktiv = letzte Anmeldung, sonst Bestätigung
  $q = db()->query("SELECT * FROM konten WHERE status = 'frei' AND rolle <> 'admin'");
  foreach ($q->fetchAll() as $k) {
    $zuletzt = substr((string)($k['letzte_anmeldung'] ?? $k['bestaetigt'] ?? $k['erstellt']), 0, 10);
    $loeschen = plus($zuletzt, '+' . FREI_MONATE . ' months');
    if ($heute >= $loeschen) {
      konto_daten_loeschen((int)$k['id']);
      $log[] = "Konto ohne Pro nach " . FREI_MONATE . " Monaten ohne Anmeldung gelöscht: {$k['email']}";
    } elseif ($heute >= plus($loeschen, '-' . FREI_WARNUNG_TAGE . ' days') && $k['erinnert_kunde'] !== $loeschen) {
      $sp = $k['sprache'];
      mail_senden($k['email'], t('frei_warnung_betreff', [], $sp), t('frei_warnung_text', ['name' => $k['name'],
        'datum' => $sp === 'en' ? $loeschen : datum_de($loeschen), 'link' => url_zu(pro_pfad($sp, 'anmelden/'))], $sp));
      db()->prepare('UPDATE konten SET erinnert_kunde = ? WHERE id = ?')->execute([$loeschen, $k['id']]);
    }
  }
  db()->prepare('DELETE FROM tokens WHERE ablauf < ?')->execute([plus($heute, '-7 days') . ' 00:00:00']);
  $s = datenbank_sichern($heute);
  if ($s) $log[] = $s;
  if ($log) {
    mail_senden(konfig()['mail_admin'], t('admin_tag_betreff', ['datum' => datum_de($heute)]),
      t('admin_tag_text', ['datum' => datum_de($heute), 'liste' => '- ' . implode("\n- ", $log), 'link' => url_zu('/de/pro/verwaltung/')]));
  }
  return $log;
}

// Sicherung im gesperrten Ordner auf dem Server (nicht im Drive: enthält Kundendaten)
function datenbank_sichern(string $heute): ?string {
  $ordner = konfig()['sicherung_ordner'] ?? (__DIR__ . '/sicherungen');
  if (!is_dir($ordner) && !@mkdir($ordner, 0700, true)) return 'Sicherung fehlgeschlagen: Ordner nicht anlegbar';
  $daten = ['erstellt' => jetzt()];
  foreach (['konten', 'raeume', 'logos'] as $tab) $daten[$tab] = db()->query("SELECT * FROM $tab")->fetchAll();
  $datei = "$ordner/pro-db_$heute.json.gz";
  if (file_put_contents($datei, gzencode(json_encode($daten, JSON_UNESCAPED_UNICODE), 9)) === false) return 'Sicherung fehlgeschlagen: Datei nicht schreibbar';
  @chmod($datei, 0600);
  foreach (glob("$ordner/pro-db_*.json.gz") ?: [] as $alt) {
    if (preg_match('/pro-db_(\d{4}-\d{2}-\d{2})\.json\.gz$/', $alt, $m) && $m[1] < plus($heute, '-' . SICHERUNG_TAGE . ' days')) @unlink($alt);
  }
  return null;
}

// Schlüssel des Cronjobs: als ?k=… in der Adresse oder als Passwort der HTTP-Anmeldung
// (im KAS lassen sich für Cronjobs Benutzer und Passwort eintragen; Benutzername beliebig)
function cron_erlaubt(array $server, array $get): bool {
  $soll = (string)(konfig()['cron_schluessel'] ?? '');
  if (strlen($soll) < 32) return false;
  $ist = (string)($get['k'] ?? '');
  if ($ist === '') $ist = (string)($server['PHP_AUTH_PW'] ?? '');
  if ($ist === '') {
    $kopf = (string)($server['HTTP_AUTHORIZATION'] ?? $server['REDIRECT_HTTP_AUTHORIZATION'] ?? '');
    if (stripos($kopf, 'basic ') === 0) {
      $paar = base64_decode(substr($kopf, 6), true);
      if ($paar !== false && str_contains($paar, ':')) $ist = substr($paar, strpos($paar, ':') + 1);
    }
  }
  return $ist !== '' && hash_equals($soll, $ist);
}
