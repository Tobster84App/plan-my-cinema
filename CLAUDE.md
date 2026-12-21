# CLAUDE.md – Plan My Cinema

Heimkino-Rechner (DE/EN) auf plan-my-cinema.com. Projektplan: `PROJEKTPLAN.md`.

## Arbeitsweise
- Deutsch als Hauptsprache, Inhalte zuerst DE schreiben, EN eigenständig (nicht wörtlich übersetzt).
- Keine Werte zu Normen/Grenzwerten aus Modellwissen: Quelle nennen oder Unsicherheit kennzeichnen.
- Kleine, nachvollziehbare Commits. Nach jedem Meilenstein kurz: fertig / offen.
- Versionen von Werkzeugen vor Updates mit `npm view` prüfen.

## Technik
- Astro 7 + Preact-Inseln + @preact/signals, TypeScript 6 (TS 7 noch nicht mit @astrojs/check kompatibel).
- Rechenlogik nur in `src/lib/` als reine Funktionen, jede Formel mit Vitest-Test (Sollwerte von Hand gerechnet, im Testkommentar).
- Intern alles in SI (m, cd/m²). Anzeige metrisch oder imperial über `src/lib/format.ts`.
- Raummodell: `src/lib/room.ts` (Typ, Standardwerte, `sanitizeRoom`). Änderungen am Format → `ROOM_MODEL_VERSION` erhöhen und `migrate()` ergänzen.
- Browser-Speicher nur über `src/lib/storage.ts` (try/catch). Keine Cookies, kein Tracking. Ausnahme Pro (Inhaber, 18.12.2026): ein Sitzungs-Cookie (httponly, secure, SameSite=Strict) erst bei der Anmeldung eines Pro-Kontos, nie für nicht angemeldete Besucher. Einzige Ausnahme: anonymer Seitenzähler (`src/pages/z.php.ts` → `dist/z.php`, Daten in `_stats/` auf dem Server, nur Zahl je Tag und Seite, keine IP). Auswertung `/statistik/` mit Passwort aus Secret `STATS_PASSWORD`. Der Zähler liest nichts aus dem Gerät (§ 25 TDDDG); eigene Testläufe blockieren `/z.php` im Testbrowser. Kontaktformular `src/pages/kontakt.php.ts` → `dist/kontakt.php`: E-Mail an `CONTACT_EMAIL`, speichert keine Nachricht und keine IP, nur Tageszahl in `_stats/`; keine Captchas von Drittanbietern. Lizenzhinweise: Seite `/de/lizenzen/` liest die LICENSE-Dateien beim Bauen – neue Laufzeit-Pakete oder Schriften dort in `src/components/Licenses.astro` ergänzen.
- Schriften lokal über @fontsource, keine CDNs, kein Google Fonts.
- Projektordaten nur von Hand aus Hersteller-Datenblättern (`data/projectors.json`), kein Scraping (§ 87b UrhG).
- Lautsprecherdaten (`data/speakers.json`, Schema `data/speakers.schema.json`): nur von Produktseiten/Datenblättern der Hersteller, je Modell `source` + `asOf` (Entscheidung des Inhabers, 07.12.2026). Keine Sammeldatenbanken (Preisvergleiche usw.), keine Sperren umgehen (Bot-Prüfung, 403, auch nicht über andere Seiten desselben Herstellers). Ausnahme (Inhaber, 07.12.2026): Blockiert der Hersteller, dürfen Werte von einer Händler-Produktseite kommen, deren robots.txt das erlaubt (hifi-regler.de für JBL und Wharfedale, justhifi.de für Q Acoustics; nicht: Richer Sounds und hifi-schluderbacher.de – robots.txt sperrt KI/Claude; stassen-hifi.de – beschriftet die Empfindlichkeit als „max. Schalldruck“): `sourceKind: "retailer"` + Hinweis, im Rechner als „Händlerseite“ beschriftet. Webarchiv (Inhaber, 07.12.2026): Für Modelle, die der Hersteller nicht mehr zeigt (bisher Quadral), dürfen Werte aus Kopien der Herstellerseite auf web.archive.org kommen: `sourceKind: "archive"`, Quelle = Archiv-URL, `discontinued: true`, im Rechner als „Archivkopie“ beschriftet. Fehlende Angaben (Bezug 1 W/2,83 V, Impedanz) nicht raten, sondern `null` + `notes`. Nur passive Modelle mit Empfindlichkeit sind im Rechner wählbar (`src/lib/speakerdb.ts`, Ausgabe `/data/speakers.json`, nicht im Service-Worker-Vorabcache).

## Befehle
- `npm run dev` – Entwicklungsserver
- `npm test` – Tests
- `npm run test:php` – PHP-Tests des Pro-Server-Teils (`tests/php/`, SQLite im Speicher)
- `npm run check` – Typprüfung
- `npm run build` – statischer Build nach `dist/` inkl. `dist/sw.js`
- `npm run preview` – Build lokal ansehen (Service Worker nur hier aktiv, nicht in `dev`)

## Hosting
ALL-INKL (PrivatPlus). Manueller Start (Actions → Deploy) → GitHub Action baut, testet und spiegelt `dist/` per FTPS (ohne Löschen, nur mit Markierungsdatei `.plan-my-cinema-deploy` im Ziel) ins Website-Verzeichnis, vorher Sicherung ins Google Drive. Server-Konfiguration in `public/.htaccess`. Pro-Server-Teil: `public/api/` (PHP + MariaDB), Zugangsdaten nur als Secrets `PRO_*` → `dist/api/_intern/config.php` beim Deploy (nie im Git, nie im Drive); Registrierung bleibt geschlossen bis zum „los“ des Inhabers.

## Google-Drive-Kopie
Ordner „Plan My Cinema“: Dokumente (PROJEKTPLAN.md, CLAUDE.md, Dolby-Tabelle, Logo-Vorschau, später Verträge) nach Änderungen aktualisieren, alte Versionen in den Papierkorb. Quellcode liegt auf GitHub.

**Sicherungen (Wunsch des Inhabers, immer):** Jeder Deploy legt vor dem Upload zwei ZIPs in „Plan My Cinema/Sicherungen“ ab: `server_<Datum>_<Commit>.zip` (Serverstand vorher) und `neu_<Datum>_<Commit>.zip` (hochgeladene Version). Ohne erfolgreiche Sicherung kein Upload. Empfänger ist ein Google Apps Script im Konto des Inhabers (`scripts/drive-upload.gs`), Adresse fest im Workflow, Schlüssel im Secret `DRIVE_UPLOAD_KEY`.
