<?php
// Plan My Cinema Pro – Kündigung (§ 312k BGB, „Verträge hier kündigen“) und Online-Widerruf (§ 356a BGB) ohne Anmeldung.
// Inhaber 22.12.2026 (F2): Kündigungsbutton einbauen. Widerrufsfunktion nach dem Muster in Anlage 1 zu Art. 246a § 1 Abs. 2 EGBGB
// (Fassung 2026); der Wortlaut von § 356a BGB war am 22.12.2026 nicht abrufbar → vor dem Go-live prüfen (Beschriftungen, Pflichtfelder).
// Gespeichert wird nichts: Die Erklärung geht als E-Mail an den Inhaber (Nachweis im Postfach) und als Bestätigung an den Kunden
// (§ 312k Abs. 4 BGB: Inhalt, Datum und Uhrzeit des Eingangs, Zeitpunkt der Beendigung).
declare(strict_types=1);
require_once __DIR__ . '/konten.php';

const ERKLAERUNG_JE_IP = 5;      // je IP-Hash und Tag
const ERKLAERUNG_GESAMT = 50;    // alle zusammen je Tag (Schutz vor Missbrauch der Bestätigungs-Mail)

function erklaerung_abgeben(string $art, array $d): array {
  if ($art !== 'kuendigen' && $art !== 'widerrufen') fehler('aktion', 404);
  bremse('erklaerung:' . ip(), ERKLAERUNG_JE_IP, 86400);
  bremse('erklaerung:alle', ERKLAERUNG_GESAMT, 86400);
  $name = text($d, 'name', 150);
  $email = email_pruefen((string)($d['email'] ?? ''));
  $vertrag = text($d, 'vertrag', 100, false);
  $sp = ($d['sprache'] ?? 'de') === 'en' ? 'en' : 'de';
  $zeit = jetzt();   // UTC
  $ortszeit = (new DateTimeImmutable($zeit . ' UTC'))->setTimezone(new DateTimeZone('Europe/Berlin'))->format('d.m.Y H:i:s');
  $z = ['name' => $name, 'email' => $email, 'vertrag' => $vertrag !== '' ? $vertrag : '–', 'eingang' => $ortszeit];
  if ($art === 'kuendigen') {
    $ausser = ($d['kuendigungsart'] ?? '') === 'ausserordentlich';
    $grund = $ausser ? text($d, 'grund', 1000) : '';
    $wann = (string)($d['zeitpunkt'] ?? '');
    if ($wann !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $wann)) fehler('datum', 400, ['feld' => 'zeitpunkt']);
    // § 312k Abs. 5 BGB: ohne Angabe im Zweifel zum frühestmöglichen Zeitpunkt
    $z += ['art' => t($ausser ? 'kuendigung_ausser' : 'kuendigung_ordentlich', [], $sp), 'grund' => $grund !== '' ? $grund : '–',
           'zeitpunkt' => $wann === '' ? t('kuendigung_fruehest', [], $sp) : ($sp === 'en' ? $wann : datum_de($wann))];
  } else {
    $bestellt = (string)($d['bestellt'] ?? '');
    if ($bestellt !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $bestellt)) fehler('datum', 400, ['feld' => 'bestellt']);
    $z += ['bestellt' => $bestellt === '' ? '–' : ($sp === 'en' ? $bestellt : datum_de($bestellt))];
  }
  versuch('erklaerung:' . ip());
  versuch('erklaerung:alle');
  $text = t($art . '_bestaetigung_text', $z, $sp);
  mail_senden($email, t($art . '_bestaetigung_betreff', [], $sp), $text);
  mail_senden(konfig()['mail_admin'], t('admin_' . $art . '_betreff', ['email' => $email]), t('admin_erklaerung_text', ['inhalt' => $text]));
  return ['ok' => true, 'eingang' => $ortszeit, 'text' => $text];
}
