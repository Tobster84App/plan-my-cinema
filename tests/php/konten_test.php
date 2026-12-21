<?php
// Tests der Pro-Konten. Aufruf: php tests/php/konten_test.php
declare(strict_types=1);
require __DIR__ . '/hilfe.php';
test_config();
require __DIR__ . '/../../public/api/_intern/konten.php';

$kunde = ['email' => 'Max@Example.de', 'passwort' => 'sehr-geheim-123', 'name' => 'Max Muster', 'firma' => 'Muster Heimkino GmbH', 'zustimmung' => true, 'sprache' => 'de'];

// Registrierung: Prüfungen
wirft(fn() => registrieren(['passwort' => 'kurz'] + $kunde), 'passwort', 'zu kurzes Passwort (< 10 Zeichen)');
wirft(fn() => registrieren(['email' => 'kein-mail'] + $kunde), 'email', 'ungültige E-Mail');
wirft(fn() => registrieren(['zustimmung' => false] + $kunde), 'zustimmung', 'ohne Zustimmung');
wirft(fn() => registrieren(['name' => ' '] + $kunde), 'pflicht', 'Name leer');
neueIp();
pruefe(registrieren($kunde)['ok'] === true, 'Registrierung ok');
$k = konto_per_email('max@example.de');
pruefe($k && $k['status'] === 'unbestaetigt', 'E-Mail kleingeschrieben, Status unbestätigt');
pruefe(password_verify($kunde['passwort'], $k['pw_hash']) && $k['pw_hash'] !== $kunde['passwort'], 'Passwort nur als Hash');
$tok = letzterToken('max@example.de');
pruefe(strlen($tok) === 64, 'Bestätigungsmail mit Link');
pruefe(str_contains(letzte()['text'], 'https://plan-my-cinema.com/de/pro/bestaetigen/#'), 'Link zeigt auf die deutsche Seite');
pruefe(!db()->query("SELECT COUNT(*) FROM tokens WHERE hash = '$tok'")->fetchColumn(), 'Link nur als Hash gespeichert');

// Englisch: Mail und Link auf Englisch
neueIp();
registrieren(['email' => 'anna@example.com', 'name' => 'Anna', 'sprache' => 'en'] + $kunde);
pruefe(letzte()['betreff'] === 'Please confirm your email address' && str_contains(letzte()['text'], '/en/pro/bestaetigen/#'), 'englische Bestätigungsmail');

// Doppelte Registrierung verrät nichts
neueIp();
pruefe(registrieren($kunde)['ok'] === true, 'doppelte Registrierung: gleiche Antwort');
pruefe(letzte()['betreff'] === t('vorhanden_betreff'), 'Hinweis nur per E-Mail an die bestehende Adresse');
pruefe((int)db()->query("SELECT COUNT(*) FROM konten WHERE email = 'max@example.de'")->fetchColumn() === 1, 'kein zweites Konto');

// Bremse: 5 Registrierungen je IP und Stunde
neueIp();
for ($i = 0; $i < 5; $i++) registrieren(['email' => "spam$i@example.com"] + $kunde);
wirft(fn() => registrieren(['email' => 'spam9@example.com'] + $kunde), 'zuVieleVersuche', '6. Registrierung derselben IP');

// Anmeldung vor Bestätigung
neueIp();
wirft(fn() => anmelden(['email' => 'max@example.de', 'passwort' => $kunde['passwort']]), 'nichtBestaetigt', 'Anmeldung vor Bestätigung');

// Bestätigung
wirft(fn() => bestaetigen(['token' => str_repeat('a', 64)]), 'linkUngueltig', 'falscher Link');
bestaetigen(['token' => $tok]);
$k = konto_per_email('max@example.de');
pruefe($k['status'] === 'frei', 'nach Bestätigung: Konto ohne Pro (frei)');
pruefe(letzte()['an'] === 'chef@example.com', 'Inhaber wird benachrichtigt');
wirft(fn() => bestaetigen(['token' => $tok]), 'linkUngueltig', 'Link nur einmal gültig');
pruefe(zugang($k) === 'keiner', 'ohne Pro kein Zugang zu den Pro-Funktionen');

// Anmeldung
neueIp();
wirft(fn() => anmelden(['email' => 'max@example.de', 'passwort' => 'falsch-falsch']), 'anmeldung', 'falsches Passwort');
wirft(fn() => anmelden(['email' => 'niemand@example.de', 'passwort' => 'falsch-falsch']), 'anmeldung', 'unbekannte Adresse: gleiche Meldung');
$r = anmelden(['email' => 'MAX@example.de', 'passwort' => $kunde['passwort']]);
pruefe($r['konto']['email'] === 'max@example.de' && $GLOBALS['PMC_SITZUNG']['konto_id'] === (int)$k['id'], 'Anmeldung setzt Sitzung');
pruefe(!isset($r['konto']['pw_hash']) && !isset($r['konto']['notiz']), 'öffentliche Angaben ohne Hash und Verwalter-Notiz');
pruefe(ich()['konto']['status'] === 'frei', 'ich() liefert das Konto');
abmelden();
pruefe(ich()['konto'] === null, 'nach Abmeldung kein Konto');

// Bremse Anmeldung: 5 Fehlversuche je Adresse in 15 Minuten
neueIp();
for ($i = 0; $i < 5; $i++) { try { anmelden(['email' => 'max@example.de', 'passwort' => 'falsch-' . $i . 'xxxxx']); } catch (Antwort $a) {} }
wirft(fn() => anmelden(['email' => 'max@example.de', 'passwort' => $kunde['passwort']]), 'zuVieleVersuche', 'nach 5 Fehlversuchen gebremst, auch mit richtigem Passwort');
db()->exec('DELETE FROM versuche');

// Passwort vergessen
neueIp();
pruefe(passwort_vergessen(['email' => 'niemand@example.de'])['ok'], 'unbekannte Adresse: gleiche Antwort');
passwort_vergessen(['email' => 'max@example.de']);
$pt = letzterToken('max@example.de');
wirft(fn() => passwort_neu(['token' => $pt, 'passwort' => 'kurz']), 'passwort', 'neues Passwort zu kurz');
passwort_neu(['token' => $pt, 'passwort' => 'neues-passwort-456']);
wirft(fn() => passwort_neu(['token' => $pt, 'passwort' => 'noch-ein-passwort']), 'linkUngueltig', 'Passwort-Link nur einmal');
pruefe(anmelden(['email' => 'max@example.de', 'passwort' => 'neues-passwort-456'])['ok'], 'Anmeldung mit neuem Passwort');

// Passwort ändern im Konto
wirft(fn() => passwort_aendern(['passwortAlt' => 'falsch-falsch', 'passwort' => 'drittes-passwort-789']), 'passwortFalsch', 'altes Passwort falsch');
passwort_aendern(['passwortAlt' => 'neues-passwort-456', 'passwort' => 'drittes-passwort-789']);
pruefe(password_verify('drittes-passwort-789', konto_per_email('max@example.de')['pw_hash']), 'Passwort geändert');

// Angaben für Rechnung und Bericht
$r = angaben(['name' => 'Max Muster', 'firma' => 'Muster Heimkino GmbH', 'strasse' => 'Kinoweg 1', 'plz' => '12345', 'ort' => 'Musterstadt', 'land' => 'Deutschland', 'berichtFirma' => "Muster\nHeimkino", 'sprache' => 'en']);
pruefe($r['konto']['berichtFirma'] === 'MusterHeimkino' && $r['konto']['sprache'] === 'en' && $r['konto']['ort'] === 'Musterstadt', 'Angaben gespeichert, Steuerzeichen entfernt');

// Logo nur mit Pro
$png = 'data:image/png;base64,' . base64_encode(base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='));
wirft(fn() => logo_setzen(['bild' => $png]), 'keinZugang', 'Logo ohne Pro');

// Verwaltung: Inhaber über „Passwort vergessen“ anlegen
als(null);
neueIp();
passwort_vergessen(['email' => 'chef@example.com']);
$admin = konto_per_email('chef@example.com');
pruefe($admin && $admin['rolle'] === 'admin' && $admin['status'] === 'aktiv', 'Verwalterkonto angelegt');
passwort_neu(['token' => letzterToken('chef@example.com'), 'passwort' => 'chef-passwort-000']);
als((int)$k['id']);
wirft(fn() => verwaltung_liste(), 'keinRecht', 'Kunde sieht die Verwaltung nicht');
als((int)$admin['id']);
$liste = verwaltung_liste()['konten'];
pruefe(count($liste) >= 3 && !isset($liste[0]['pw_hash']), 'Verwaltung listet Konten ohne Hash');
wirft(fn() => verwaltung_aendern(['id' => $admin['id'], 'aktion' => 'sperren']), 'eigenesKonto', 'Inhaber kann sich nicht selbst sperren');
wirft(fn() => verwaltung_aendern(['id' => $k['id'], 'aktion' => 'freischalten', 'bis' => '2020-01-01']), 'datum', 'Freischalten mit Datum in der Vergangenheit');
$bis = plus(heute(), '+12 months');
verwaltung_aendern(['id' => $k['id'], 'aktion' => 'freischalten', 'bis' => $bis, 'mail' => true]);
pruefe(letzte()['an'] === 'max@example.de' && letzte()['betreff'] === 'Plan My Cinema Pro is active', 'Freischalt-Mail in der Sprache des Kontos');
$k = konto_per_email('max@example.de');
pruefe($k['status'] === 'aktiv' && zugang($k) === 'voll', 'nach Freischaltung voller Zugang');
verwaltung_aendern(['id' => $k['id'], 'aktion' => 'notiz', 'notiz' => 'Rechnung 2026-001']);
pruefe(konto_laden((int)$k['id'])['notiz'] === 'Rechnung 2026-001', 'Notiz gespeichert');

// Zugang nach Laufzeitende
pruefe(zugang(['lizenz_bis' => '2027-01-10'] + $k, '2027-01-10') === 'voll', 'am letzten Tag voller Zugang');
pruefe(zugang(['lizenz_bis' => '2027-01-10'] + $k, '2027-01-11') === 'export', 'danach nur Herunterladen');
pruefe(zugang(['lizenz_bis' => '2027-01-10'] + $k, '2027-02-09') === 'export', '30 Tage nach Ende noch Herunterladen');
pruefe(zugang(['lizenz_bis' => '2027-01-10'] + $k, '2027-02-10') === 'keiner', '31 Tage nach Ende kein Zugang');
pruefe(plus('2027-01-31', '+1 month') === '2027-02-28', 'Monat auf Monatsende begrenzt');

// Logo mit Pro
als((int)$k['id']);
wirft(fn() => logo_setzen(['bild' => 'data:image/gif;base64,R0lGODlhAQABAAAAACw=']), 'logoFormat', 'GIF abgelehnt');
wirft(fn() => logo_setzen(['bild' => 'data:image/png;base64,' . base64_encode('kein bild')]), 'logoFormat', 'kein echtes Bild');
wirft(fn() => logo_setzen(['bild' => 'data:image/jpeg;' . substr($png, 15)]), 'logoFormat', 'PNG als JPEG ausgegeben');
wirft(fn() => logo_setzen(['bild' => 'data:image/png;base64,' . base64_encode(str_repeat('x', LOGO_MAX_BYTES + 1))]), 'logoGross', 'Logo über 500 KB');
logo_setzen(['bild' => $png]);
pruefe(logo_laden()['bild'] === $png && ich()['konto']['hatLogo'] === true, 'Logo gespeichert und geladen');
logo_loeschen();
pruefe(logo_laden()['bild'] === null, 'Logo gelöscht');

// Sperren beendet die Sitzung
als((int)$admin['id']);
verwaltung_aendern(['id' => $k['id'], 'aktion' => 'sperren']);
als((int)$k['id']);
pruefe(ich()['konto'] === null, 'gesperrtes Konto: Sitzung ungültig');
als((int)$admin['id']);
verwaltung_aendern(['id' => $k['id'], 'aktion' => 'entsperren']);
pruefe(konto_laden((int)$k['id'])['status'] === 'aktiv', 'entsperrt: wieder aktiv');

// Konto selbst löschen
als((int)$k['id']);
db()->prepare('INSERT INTO raeume (konto_id, gruppe, name, notiz, json, erstellt, geaendert) VALUES (?, 1, ?, ?, ?, ?, ?)')->execute([$k['id'], 'Kino', '', '{}', jetzt(), jetzt()]);
wirft(fn() => konto_loeschen(['passwortAlt' => 'falsch-falsch']), 'passwortFalsch', 'Löschen nur mit Passwort');
konto_loeschen(['passwortAlt' => 'drittes-passwort-789']);
pruefe(konto_laden((int)$k['id']) === null, 'Konto gelöscht');
pruefe((int)db()->query("SELECT COUNT(*) FROM raeume WHERE konto_id = {$k['id']}")->fetchColumn() === 0, 'Räume mitgelöscht');
pruefe(ich()['konto'] === null, 'nach Löschen abgemeldet');

ende('konten');
