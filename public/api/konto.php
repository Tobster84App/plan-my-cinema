<?php
// Plan My Cinema Pro – Konto: POST /api/konto.php?aktion=…
declare(strict_types=1);
require __DIR__ . '/_intern/konten.php';
$aktion = $_GET['aktion'] ?? '';
$d = eingabe($aktion === 'logo-setzen' ? 800_000 : 20_000);
$r = match ($aktion) {
  'registrieren' => registrieren($d),
  'bestaetigen' => bestaetigen($d),
  'anmelden' => anmelden($d),
  'abmelden' => abmelden(),
  'ich' => ich(),
  'passwort-vergessen' => passwort_vergessen($d),
  'passwort-neu' => passwort_neu($d),
  'passwort-aendern' => passwort_aendern($d),
  'angaben' => angaben($d),
  'logo-setzen' => logo_setzen($d),
  'logo-loeschen' => logo_loeschen(),
  'logo' => logo_laden(),
  'loeschen' => konto_loeschen($d),
  default => fehler('aktion', 404),
};
antwort(200, $r);
