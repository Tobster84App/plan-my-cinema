<?php
// Tägliche Aufgaben (Cronjob im KAS): unbestätigte Konten löschen, abgelaufene Links entfernen, Datenbank sichern.
// Verlängerung, Erinnerungen und Löschung nach Laufzeitende kommen mit dem Bestellablauf (Phase 4),
// sobald die Vertragsform geklärt ist.
declare(strict_types=1);
require_once __DIR__ . '/konten.php';

const UNBESTAETIGT_TAGE = 14;  // unbestätigte Registrierungen löschen
const SICHERUNG_TAGE = 30;     // Datenbanksicherungen auf dem Server 30 Tage aufbewahren

function tagesaufgaben(?string $heute = null): array {
  $heute ??= heute();
  $log = [];
  $q = db()->prepare("SELECT id, email, erstellt FROM konten WHERE status = 'unbestaetigt' AND rolle <> 'admin' AND erstellt < ?");
  $q->execute([plus($heute, '-' . UNBESTAETIGT_TAGE . ' days') . ' 00:00:00']);
  foreach ($q->fetchAll() as $k) { konto_daten_loeschen((int)$k['id']); $log[] = "Unbestätigtes Konto gelöscht: {$k['email']}"; }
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
