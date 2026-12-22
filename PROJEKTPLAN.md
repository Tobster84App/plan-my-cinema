# Plan My Cinema – Projektplan

Domain: plan-my-cinema.com (gekauft). Schwesterprojekt: rate-my-throne.com.
Stand: 2026-11-27.

## Ziel
Zweisprachige Website (DE zuerst, EN zweitrangig) mit Heimkino-Rechnern auf einem **gemeinsamen Raummodell**. Statisch, PWA, später ggf. als App mit Capacitor. Einnahmen später über Affiliate (Amazon, Thomann), eventuell Werbung.

## Abgrenzung zur Konkurrenz
- theatercalc.com (gesichtet am 2026-11-04): nur Englisch, imperial, jeder Rechner hat eigene Eingaben, Helligkeit als „benötigte Lumen“ mit Ziel-fL, Atmos-Rechner nur für Deckenpositionen .2/.4, viel Amazon-Affiliate und Kaufberatung.
- cinemaconfig.com: aus der Arbeitsumgebung nicht erreichbar, noch **nicht gesichtet**.
- The Cinema Designer / TCD (thecinemadesigner.com, gesichtet am 2026-11-25): Profi-Werkzeug für Installateure, gehört seit 2018 zur CEDIA (Quelle: audioxpress.com). Laut eigener Preisseite Abo „Media Room“ £45/Monat oder £425/Jahr, „Cinema Room Pro“ £75/Monat oder £630/Jahr, kein Test-Zugang. Erzeugt CAD-Zeichnungen, Renderings, Angebots-PDFs und Stücklisten aus einer Herstellerdatenbank. Rechnet unter anderem Moden, Nachhall (Sabine), SPL je Platz und Verstärkerleistung, Projektor-Wurfweite und fL. Codecs laut Preisseite: Dolby Digital, Dolby Atmos bis 9.1.6, DTS:X bis 7.1.6; **Auro-3D nicht aufgeführt**. Nur quaderförmige Räume mit flacher Decke, Seite nur auf Englisch/Spanisch. Projektor-Lens-Shift laut Preisseite „Coming Soon“. Abgrenzung: TCD ist ein kostenpflichtiges Angebotswerkzeug für Firmen; wir sind kostenlos, deutsch, ohne Anmeldung und legen die Rechenwege offen.
- Unser Ansatz: Raum einmal eingeben, alle Rechner nutzen ihn. Deutsch zuerst, metrisch. Tiefe für Enthusiasten: nits/fL, AT-Verlust, Zoom vs. Linse, Lens Shift, Moden mit Sub-Positionen.

## Technik (Versionen geprüft am 2026-11-04)
| Werkzeug | Version | Zweck |
|---|---|---|
| Astro | 7.4.5 | statische Seiten, i18n-Routing `/de/…`, `/en/…` |
| Preact + @preact/signals | 11.1.1 / 2.11.4 | interaktive Inseln, gemeinsamer Raum-Store |
| TypeScript | 6.0.3 | 7.x wird von @astrojs/check (0.9.12) noch nicht unterstützt |
| Vitest | 5.1.0 | Tests der Rechenlogik |
| eigener Service Worker | – | `scripts/build-sw.mjs` erzeugt `dist/sw.js` mit inhaltsbasierter Cache-Version (ersetzt @vite-pwa/astro 2.0.0: erst 4 Tage alt, zusätzliche Peer-Abhängigkeiten, 10 Audit-Warnungen) |
| @astrojs/sitemap | 3.7.4 | Sitemap mit hreflang |
| @fontsource/* | 5.3.0 | Schriften selbst gehostet (kein Google-Fonts-Abruf, DSGVO) |
| Node | ≥ 22.23.4 | von Astro 7.4 vorausgesetzt |
Hosting: ALL-INKL (Tarif PrivatPlus, Server in Deutschland, AVV vorhanden). Deploy per GitHub Action über FTPS (`.github/workflows/deploy.yml`), Header/Weiterleitungen in `public/.htaccess`.

## Architektur
- `src/lib/` – reine Rechenfunktionen ohne DOM (screen, room, storage, projectors, units), mit Vitest-Tests.
- `scripts/build-sw.mjs` + `scripts/sw-template.js` – Service Worker (Seiten: Netz zuerst, Assets: Cache zuerst)
- `src/state/room.ts` – Raummodell als Preact-Signal, wird in localStorage gespeichert (try/catch), Teilen-Link `#r=…`, Export/Import als JSON.
- `src/components/` – Inseln (Rechner, Draufsicht, Seitenansicht, Eingabefelder).
- `src/i18n/` – Texte DE/EN, Routenzuordnung mit übersetzten Slugs.
- `data/projectors.json` – eigene, von Hand gepflegte Projektordaten (Schema in `data/projectors.schema.json`), keine fremden Datenbanken.
- `data/speaker-guidelines.json` + `docs/dolby-lautsprecherwinkel.md` – Dolby-Werte mit Quellen.
- `data/speakers.json` – Lautsprecherdaten von Herstellerseiten, je Modell Quelle und Abrufdatum (Schema `data/speakers.schema.json`); Auswahlliste im Browser über `/data/speakers.json` (`src/pages/data/speakers.json.ts`), wird erst beim Öffnen geladen.

## Meilensteine
**M1 – Gerüst + Rechner 1 „Leinwand & Projektion“** (fertig, lokal lauffähig, 2026-11-04)
- Astro-Projekt, i18n DE/EN mit übersetzten Slugs, Sprachweiche auf `/`
- Raummodell v1 + Speicherung, Teilen-Link, Export/Import
- Rechner 1: Seitenverhältnis, Breite oder Diagonale (cm/Zoll), Gain, AT-Verlust, Lumen, Throw Ratio, Zoom/Linse, Lens Shift V/H, Projektorhöhe, Sitzabstand
- Ausgaben: Maße, nits/fL mit Ampel, Abstände, Blickwinkel, SMPTE/THX-Abstände, Shift-Prüfung, Raum-Plausibilität
- Draufsicht + Seitenansicht maßstäblich (SVG)
- Projektorauswahl aus JSON (3 Beispiele), Hinweis Datenblatt-Lumen
- Einheiten metrisch/imperial umschaltbar
- Erklärtext DE/EN, Meta, hreflang, Sitemap, JSON-LD (WebApplication + FAQ)
- Impressum/Datenschutz als Platzhalter, Affiliate-Link-Komponente
- PWA-Grundlage (Manifest, Service Worker, Icons) – offline geprüft
- Tests der Rechenlogik

**M2 – Rechner 2 „Raummoden“** (fertig, 2026-11-05)
- axiale, tangentiale, oblique Moden bis 300 Hz, c aus Temperatur (c = 331,3 · √(1 + T/273,15))
- Modendichte (10-Hz-Bänder), Druckverteilung der axialen Moden je Raumrichtung mit Sitz und Subs
- Raummodell v2: bis zu 4 Subs (Position ab Stirnwand/linker Wand/Boden), Lufttemperatur; Migration v1 → v2
- Modenspektrum am Sitz: Anregung durch Subs × Modenform am Sitz (vereinfacht, ohne Dämpfung)
- Schnellauswahl Sub-Anordnungen (1 Ecke, 1 Mitte, 2 vorn/hinten, 4 Wandmitten, 4 Ecken), Hinweise (Knoten/Bauch, Modenhäufungen, Auslöschung)
- Diagrammfarben mit Validator geprüft (dunkler Hintergrund, Farbsehschwäche)
- Quelle Multi-Sub: Todd Welti (Harman), „Subwoofers: Optimum Number and Locations“ (Präsentation, vom Inhaber als PDF geliefert, gelesen 2026-11-19; Ergebnis: 4 Wandmitten beste Gleichmäßigkeit, 2 gegenüberliegende Wandmitten fast gleich gut mit mehr Tiefbass, 4 Ecken etwas schlechter, > 4 nicht gerechtfertigt; Annahme Rechteckraum, Sitzbereich Mitte/Mitte-hinten); AES-Paper „How Many Subwoofers are Enough?“ 2002

**M3 – Rechner 3 „Lautsprecher-Planer“ (Dolby Atmos 5.1–9.1.6)** (fertig, 2026-11-05)
- Werte aus freigegebener Dolby-Tabelle (`data/speaker-guidelines.json`)
- Raummodell v3: Layout, Höhe der Ohrhöhen-Lautsprecher, von Hand verschobene Lautsprecher (übrige automatisch)
- Automatische Platzierung: Mitte des Dolby-Bereichs, Strahl vom MLP bis zur Wand (15 cm Abstand); Overheads an der Decke, seitlich wie L/R bei 30°
- Azimut (Draufsicht) und Elevation (Seitenansicht) zum MLP, Ampel: Grün im Bereich, Gelb bis 10° außerhalb bzw. L/R 30–40°, Rot darüber (10° = eigene Festlegung)
- Zusatzprüfungen: hintere Höhe ≤ 1,25 × Front, Overheads 2–3 × Ohrhöhen-Lautsprecher, Abstandsunterschiede zum MLP
- Draufsicht + Seitenansicht maßstäblich, Tabelle mit Verschieben/Zurücksetzen
- Korrektur: Draufsichten (auch Rechner 1) waren seitlich gespiegelt

**M3b – Sitzreihen, Sichtlinie, Erstreflexionen** (fertig, 2026-11-07)
- Raummodell v5: 1–3 Reihen, 1–6 Plätze je Reihe, Platz-/Reihenabstand, Podesthöhe je Reihe; MLP = mittlerer Platz Reihe 1
- Bewertung der Lautsprecherwinkel je Platz, Platzwahl, Spalte „alle Plätze“ (schlechteste Bewertung)
- Sichtlinie: C-Wert zur Bildunterkante, Richtwerte 12 cm optimal / 6 cm Minimum (keine verbindliche Norm gefunden), nötige Augenhöhe für 12 cm
- Erstreflexionen L/C/R/Wides an Seitenwänden, Decke, Boden (Spiegelquellen) mit Umweg, in Drauf- und Seitenansicht markiert

**M3c – Plätze verschieben, Reflexionen erweitert** (fertig, 2026-11-09)
- Raummodell v6: einzelne Plätze von Hand verschieben (x/y, Höhe bleibt die der Reihe), MLP nur über Hauptsitzplatz
- Sichtlinie je Platz (Person davor = nächster Platz der vorderen Reihe), Anzeige des ungünstigsten Platzes je Reihe
- Reflexionen aller Lautsprecher an allen 6 Flächen (inkl. Stirn-/Rückwand); ausgelassen, wenn der Lautsprecher < 30 cm vor der Fläche hängt (eigene Festlegung)
- Absorberbereich = Fläche, die die Reflexionspunkte aller Plätze abdeckt; Auswahl nach Fläche und Kanal, Bereiche in Drauf- und Seitenansicht

**M3d – Bass je Sitzplatz (Rechner 2)** (fertig, 2026-11-09)
- Sitzreihen auch im Raummoden-Rechner (gemeinsame Komponente), Spektrum/Hinweise/Druckverteilung für den gewählten Platz
- Gleichmäßigkeit: je Mode bis 120 Hz Spanne zwischen stärkstem und schwächstem Platz (Untergrenze −30 dB), Hervorhebung ab 10 dB (eigene Festlegungen)
- Sub-Schnellauswahl zeigt den mittleren Platzunterschied je Anordnung
- Projektordaten: Sony XW5000ES/5100/6100/7000ES/8100 (106 Modelle); Lens Shift Sony auf ganze Bildhöhe umgerechnet

**M3e – SBA/DBA (Rechner 2)** (fertig, 2026-11-09)
- Raummodell v7: Bass-System `free` (einzelne Subs) / `sba` / `dba`, Raster Spalten × Reihen (1–4 × 1–3), Wandabstand
- Raster p = (2n + 1) · w / (2a), Grenzfrequenz f = c / (2d) (Wikipedia „Double bass array“, abgerufen 2026-11-09); DBA-Rückwand verpolt, Verzögerung = Raumlänge ÷ c (D. Schmelzer, Nubert, 31.01.2005; Wikipedia). CABS: Celestinos & Nielsen, JAES 56, 2008, nicht gelesen
- Korrektur 2026-11-09: Verzögerung war zuerst Abstand der Arrays ÷ c (falsch) → Raumlänge ÷ c; damit löscht das DBA im Modell die Längsmoden unabhängig vom Wandabstand
- Kopplung komplex: Σ g·ψ·e^(−i2πfτ), normiert auf unverzögerte Subs
- Neue Kennzahl „mittlere Modenstärke an den Plätzen“ (Energiemittel bis 120 Hz), weil DBA die Platzunterschiede kaum, die Modenstärke aber deutlich ändert
- Modell ideal (starre Wände, leerer Quader): DBA löscht alle Moden bis 120 Hz; reale Einschränkungen (Möbel, Türen, nachgiebige Wände) laut Wikipedia nur als Hinweis
- Sub-Schnellauswahl zeigt zusätzlich die mittlere Modenstärke

**M3f – Laufzeit/Pegel je Platz + Rechner 4 „Pegel & Verstärker“** (fertig, 2026-11-13)
- Planer: je Platz Abstand, Laufzeit, Δ Laufzeit und Δ Pegel gegenüber der Einmessung auf den MLP (Abstandsgesetz, ohne Reflexionen)
- Rechner 4 (`/de/pegel-verstaerker/`, `/en/spl-amplifier/`), Raummodell v8 `levels`: Kalibrierpegel (Dolby 79–82 dB SPL(C) bei −20 dBFS rosa Rauschen, Dolby Atmos Home Theater Installation Guidelines 12/2018 S. 15) + 20 dB = Ziel bei Vollaussteuerung
- Je Gruppe (Front / Surround-Rear-Wides / Höhe): Empfindlichkeit (1 W oder 2,83 V), Impedanz, Verstärkerleistung → nötige Leistung, max. Pegel, Reserve je Lautsprecher am MLP; „knapp“ < 3 dB = eigene Festlegung
- Raumform (2026-12-07, Raummodell v12): Dachschrägen (je Wand eine, Kniestock + Abstand bis volle Höhe) und bis zu 3 Aussparungen über die volle Höhe (L-Form, Nische, Schacht), Eingabe `ShapeFields` in Assistent, Leinwand, Raummoden, Lautsprecher; Darstellung in Drauf- und Seitenansicht; Prüfungen (Leinwand/Beamer unter der Schräge, Plätze/Subs/Lautsprecher außerhalb). Raummoden bei Nicht-Quader per FDTD-Simulation im Web Worker (`src/lib/fdtd.ts`, 15-cm-Raster, 15–150 Hz, T60-Annahme 0,5 s, Wände schallhart), Test gegen exakte Modensumme des Quaders (15–100 Hz < 0,6 dB). Offene Durchgänge weggelassen (Inhaber). Lautsprecher-Planer (Teil C): automatische Lage vor Schräge/Aussparung (15 cm Abstand, eigene Festlegung), Overheads an der Schräge, Warnung bei Lautsprechern außerhalb des Raums (auch im Assistenten), Erstreflexionen an Schrägflächen (Spiegelquelle), ungültige Reflexionspunkte verworfen, Wände von Aussparungen ohne Reflexion
- Assistent „Kino planen“ (2026-12-06, Wunsch des Inhabers, Weg B „für Anfänger“): eigene Seite `/de/kino-planen/`, `/en/plan-your-cinema/`, erster Menüpunkt und Kachel auf der Startseite; 6 Schritte Raum & Plätze → Bild & Beamer → Subwoofer → Lautsprecher → Lautsprecher-Daten → Übersicht (Ampeln, Drucken, Teilen); gleiches Raummodell wie die Rechner (keine neue Version); Schritt in `?schritt=N`; Vorschläge in `src/lib/wizard.ts` (Bildbreite 36° vom MLP, Beamer-Abstand Mitte des möglichen Bereichs, Sub-Aufstellung mit kleinster Spanne) – eigene Festlegungen, auf „Rechenwege & Quellen“ eingetragen; Bass ohne Ampel
- Anonymer Seitenzähler (2026-11-27): `navigator.sendBeacon` schickt nur den Seitenpfad an `z.php` (nur bekannte Seiten), gespeichert je Tag und Seite eine Zahl in `_stats/JJJJ-MM.json` (von außen gesperrt), keine IP/Cookies/Kennung; Auswertung `/statistik/` per Passwort (Secret `STATS_PASSWORD`, beim Deploy als PBKDF2-Hash in `config.php`); eigene Aufrufe werden seit 17.12.2026 mitgezählt (vorher Merker im Browser, entfernt wegen § 25 TDDDG); Sicherung über `server_….zip` bei jedem Deploy; Datenschutzerklärung Abschnitt 4
- Auro-3D im Lautsprecher-Planer (2026-11-26, Raummodell v11): Layouts Auro 9.1, 10.1, 11.1, 11.1 (7.1), 13.1 aus dem offiziellen Leitfaden Rev. 11 (`data/auro-guidelines.json`, `docs/auro-lautsprecherwinkel.md`); Höhenlautsprecher an der Wand mit echter Elevation, Top über dem MLP; Dolby-Höhenprüfungen bei Auro ausgeblendet
- Seite „Rechenwege & Quellen“ (`/de/rechenwege-quellen/`, `/en/methods-sources/`, 2026-11-25): alle Formeln, Werte, Quellen und Beispiele je Rechner aus `src/i18n/methods-data.ts`, eigene Festlegungen markiert, Link im Fuß und auf „Über das Projekt“; Anlass: Händler-Einwand „KI macht Fehler“ → Rechenwege offenlegen statt beteuern
- Schnellrechner „Lautstärke und Abstand“ (2026-11-25, Anfrage eines Händlers): Pegel am Platz ↔ nötiger Pegel am Lautsprecher, Abstandsgesetz L = L_ref − 20·log10(d/d_ref) (Quelle: Wikipedia „Inverse-square law“), Bezugsabstand einstellbar (Standard 1 m), Abstand vorbelegt mit Center → MLP; Werte nicht gespeichert, kein Eingriff ins Raummodell
- Subwoofer/LFE: Ziel = Kalibrierpegel + 20 dB + LFE-Anhebung (Standard +10 dB = Erfahrungswert des Inhabers, nicht in der Dolby-Richtlinie; im Raum fein abstimmen); Subs aus Rechner 2, phasengleich summiert, DBA nur vorderes Array; Freifeld ohne Raumverstärkung
- Nicht enthalten: Belastbarkeit, Leistungskompression
- Lens Shift JVC: Bezug ganze Bildhöhe laut Bedienungsanleitung B5A-3961-44 S. 30 bestätigt

**M3g – Ausrichtung (Toe-in) und Abdeckung** (fertig, 2026-11-18)
- Raummodell v9: `speakers.aim` (MLP / Mitte aller Plätze), Abstrahlwinkel ± je Gruppe (Front, Surround/Rear/Wides, Höhe) und je Lautsprecher
- Eindrehen gegenüber der Montagewand (Front → Stirnwand, Rear → Rückwand, Surround/Wides → Seitenwand), Neigung zum Ziel
- Abdeckung je Platz: Winkel Achse ↔ Platz; grün ≤ Abstrahlwinkel, gelb bis +10° (eigene Festlegung), rot darüber
- Decke: ab ±45° senkrecht nach unten (Dolby-Leitfaden S. 7), dann höchstens gelb; schmaler → zum Ziel geneigt
- Abstrahlkegel eines gewählten Lautsprechers in der Draufsicht (Keil bzw. Kreis auf Ohrhöhe)
- Raummodell v10: Schalter „Leinwand akustisch transparent“; ohne AT-Tuch L/R ≥ 15 cm neben dem Bildrand, C unter (sonst über) der Leinwand (15 cm eigene Festlegung)
- 2026-11-19 Texte gegengelesen: Formel-/Quellenfehler korrigiert, eigene Einordnungen gekennzeichnet, Welti-Volltext gelesen

**M3h – Lautsprecher-Datenbank** (fertig, 2026-12-07)
- 1367 Modelle von 20 Herstellern (Quadral aus dem Webarchiv; JBL, Wharfedale, Q Acoustics über Händler; Canton, Klipsch, Dynaudio, ELAC, Monitor Audio, DALI, B&W, Focal, KEF, Jamo, Polk, SVS, Magnat, Teufel, Nubert, HECO), aktuelle und vom Hersteller als ausgelaufen gekennzeichnete Modelle; ohne Soundbars, WLAN-/aktive Stereo-Lautsprecher, Außenlautsprecher
- Daten per Programm von Produktseiten/Datenblättern der Hersteller gelesen (Entscheidung des Inhabers: veröffentlichen mit Quelle und Datum), Stichproben in `tests/speakerdb.test.ts`
- Eigene Festlegungen: Impedanzbereich → kleinerer Wert; fehlender Bezug bei 8 Ω → 2,83 V (= 1 W); Messart (Halbraum, eingebaut) und fehlende Angaben als Hinweis je Modell
- Raummodell v13: `levels.*.modelId`; Auswahl Hersteller → Modell im Pegel-Rechner und im Assistenten (nur passive Modelle mit Empfindlichkeit), übernimmt Empfindlichkeit, Bezug, Impedanz; Hinweis, wenn Angaben fehlen oder Werte von Hand geändert wurden. Keine Preise.
- Händler-Ausnahme (Inhaber, 07.12.2026): JBL (11) und Wharfedale (25) von hifi-regler.de, gekennzeichnet (`sourceKind: retailer`, „Händlerseite“). Richer Sounds ausgelassen (robots.txt sperrt KI-Crawler), Preisvergleiche (geizhals) nicht genutzt; andere Seiten derselben Hersteller (support.jbl.com u. ä.) nicht genutzt, weil das die Sperre umginge
- Q Acoustics (9) von justhifi.de (vom Inhaber genannt, robots.txt erlaubt). Nicht genutzt: hifi-schluderbacher.de (robots.txt sperrt Claude), stassen-hifi.de (Empfindlichkeit als „max. Schalldruckpegel“ beschriftet, 3050c weicht ab: 91,5 statt 90 dB)
- Quadral (131, davon 120 mit Empfindlichkeit) aus Archivkopien (web.archive.org) der alten Seiten von quadral.com (ca. 2002–2019), gekennzeichnet (`sourceKind: archive`, „Archivkopie“), alle als ausgelaufen. Bauform (Stand/Regal/Center) leitet das Skript aus Maßen ab, Quadral nennt sie nicht; vermerkt. Komplettsets (Front/Rear/Center in einer Tabelle), WLAN-Serie breeze, Zubehör ausgelassen. Ältere Seiten (2001–2005) nur dort, wo der Modellname eindeutig im Pfad steht (Name sonst nur als Bild)
- Fehlt: neuere Aurum-Generationen (Titan/Vulkan VII/VIII u. ä., Unterseiten nicht archiviert), ältere Modelle der übrigen Hersteller

**M4 – Veröffentlichung**
- 2026-11-18 Lighthouse 13.6.0 (mobil, lokaler Build, 10 Seiten DE/EN): Barrierefreiheit, Best Practices, SEO je 100; Leistung 96–100 (Raummoden: Blockierzeit ~230 ms durch die Modenrechnung, unkritisch). Tastatur: Sprunglink, sichtbarer Fokus. Sitemap 12 Seiten mit hreflang, canonical gesetzt.
- Offen: Search Console (Inhaber), Affiliate-Anmeldung (Inhaber), Inhalte überarbeiten
- Deploy ALL-INKL, Domain, Search Console, Lighthouse/Barrierefreiheit-Prüfung
- Inhalte überarbeiten, Affiliate-Partnerprogramme

**Später:** mehrere Raumvarianten, Capacitor-App, ggf. DTS:X.

**M3i – Lautsprecher per Finger/Maus verschieben** (fertig, 2026-12-08)
- Draufsicht (Lautsprecher-Planer und Assistent): Lautsprecher ziehen, Farbe und alle Prüfungen rechnen live mit; gestrichelter „Vorschlag“, „Zurück zum Vorschlag“, „Alle zurück zum Vorschlag“
- Seitenansicht: Höhe und Abstand zur Leinwand; linker und rechter Partner wandern zusammen (`mirrorId` in `src/lib/speakers.ts`)
- Kein neues Raumformat: nutzt die vorhandenen `speakers.overrides` (Raummodell v13 bleibt); Zahlenfelder bei „Verschieben“ bleiben für Zentimeter-Genauigkeit und Tastatur
- Erklärtext „Der Lautsprecher passt nicht an die ideale Stelle?“ (DE/EN)

## Entscheidungen
- 2026-12-22: Pro Phase 5 (Rechtstexte), Antworten des Inhabers: **Kleinunternehmer nach § 19 UStG** (F3, ersetzt H5: Rechnung ohne USt mit Hinweis nach § 34a UStDV; Konfiguration `rechnung.kleinunternehmer = true`), Widerruf **F1 a**: Pro ist digitale Dienstleistung (§ 327 Abs. 2 BGB), Widerrufsrecht erlischt erst mit vollständiger Erbringung (§ 356 Abs. 5 Nr. 2 BGB) → freiwilliges Häkchen „sofort freischalten“ (dann Wertersatz § 357a Abs. 2 BGB), ohne Häkchen Freischaltung frühestens am 15. Tag nach Bestellung (täglicher Lauf). **Kündigungsbutton** (F2, § 312k BGB): `/de/pro/kuendigen/` und **Online-Widerruf** `/de/pro/widerrufen/` (§ 356a BGB laut Muster Anlage 1 EGBGB, Fassung 2026) ohne Anmeldung, Bestätigung per E-Mail mit Eingangszeit, nichts gespeichert (`api/erklaerung.php`). Links im Seitenfuß erst beim Go-live (`PRO_VERTRAEGE_IM_FUSS` in `src/i18n/routes.ts`). Seiten Nutzungsbedingungen mit AV-Anlage (`/de/pro/nutzungsbedingungen/`), Widerrufsbelehrung mit Muster-Formular (`/de/pro/widerrufsbelehrung/`), Datenschutz Abschnitt 9 „Plan My Cinema Pro“; EN als Übersetzung, DE maßgeblich. Storno auch für bezahlte Rechnungen (nach Widerruf; Laufzeit wird zurückgenommen, Erstattung überweist der Inhaber). Rechnungen werden nach 8 Jahren ab Ende des Rechnungsjahres gelöscht (§ 14b Abs. 1 UStG, § 147 Abs. 3 AO). Gelesen am 22.12.2026 auf gesetze-im-internet.de: §§ 312j, 312k, 327, 355, 356, 357a BGB, Art. 246a § 1 Abs. 2 EGBGB, Anlage 1 und 2 (teilweise, Teile als Bild), §§ 14, 14b, 14c, 19, 27 Abs. 38 UStG, § 34a UStDV. Nicht lesbar (503): § 356a BGB.
- 2026-12-22: Pro, Antworten K (Inhaber): Rechnung als PDF per E-Mail und im Konto (K1 a), Rechnungen getrennt vom Konto aufbewahren (K2), Nummern `PMC-JJJJ-NNNN` (K3), Absender laut Impressum, IBAN als Secret, Zahlungsziel 14 Tage (K4), Freischaltung über „Zahlung erhalten“ in der Verwaltung (K5), Bestellung zunächst nur aus Deutschland (K6 a). Phase 4 gebaut: `api/bestellung.php` + `_intern/bestellung.php` (Tabellen `bestellungen`, `nummern`), eigener kleiner PDF-Erzeuger `_intern/pdf.php` (Standardschriften, keine fremde Bibliothek), Mail mit PDF-Anhang, Storno nur für offene Rechnungen als Stornorechnung mit eigener Nummer, Konto löschen lässt Rechnungen stehen (konto_id = NULL). Laufzeit: 12 Monate ab Zahlungseingang bzw. direkt im Anschluss; täglich Erinnerung 30 Tage vor Ende (mit Bestell-Link, keine Rechnung ohne Bestellung), Hinweis nach Ende, 30 Tage danach Räume und Logo löschen (Konto bleibt, 12-Monats-Frist J4 zählt ab dann), überfällige Rechnungen im Tagesbericht. Seiten: `/de/pro/bestellen/` (`/en/pro/order/`), Rechnungen im Konto, Bestellungen in der Verwaltung. Bestellung bleibt geschlossen (`rechnung.offen = false` fest im Deploy) und braucht zusätzlich die Secrets PRO_PREIS_CENT, PRO_STEUERNUMMER oder PRO_USTID, PRO_IBAN (PRO_BIC, PRO_BANK freiwillig). Befund § 147 Abs. 3 AO (Wortlaut am 22.12.2026 gelesen): Buchungsbelege 8 Jahre (nicht 10). Rechtstexte der Bestellseite (Zustimmung zum vorzeitigen Beginn, Bestellbutton) sind Entwürfe für die Rechtsprüfung.
- 2026-12-21: Pro Phase 3 (Pro-Funktionen) fertig, nicht verlinkt und `noindex`: Seiten unter `/de/pro/…` bzw. `/en/pro/…` (eine Astro-Seite `src/pages/[lang]/pro/[seite].astro`) – Anmelden, Konto anlegen (zeigt „noch nicht möglich“, solange geschlossen), E-Mail bestätigen, Passwort, Konto (Angaben, Firma für den Bericht, Logo, Export, Passwort, Löschen), Verwaltung (Freischalten, Sperren, Notiz, Löschen), Meine Räume (nach Kunden, Varianten A–C, Notiz je Variante, Kunde ändern, bis 3 Varianten vergleichen), Pro-Leiste oben in den Rechnern (nur mit Anmelde-Merker `pmc-pro` im Browser-Speicher; Speichern mit Versionsprüfung, Konfliktauflösung, neue Variante, Schließen), Vergleich (`#ids=`; Unterschiede markiert) und Bericht (`#id=`; Logo, Firma, Kunde, Notiz, Übersicht wie Assistent Schritt 6, Draufsicht; PDF über den Druckdialog, helle Druckfarben). Übersichtskarten dafür aus dem Assistenten in `SummaryCards.tsx` ausgelagert. Anonyme Besucher: keine Pro-Leiste, keine Anfrage an `/api/`, kein Cookie (geprüft).
- 2026-12-21: Pro, Antworten J (Inhaber): **1 Jahr ohne automatische Verlängerung** (J1 a; vor Ablauf Erinnerung mit Rechnung, nach Zahlung ein weiteres Jahr), Steuernummer/USt-IdNr. beantragt der Inhaber noch (J2), Verkauf nach **DACH** (J3; Schweiz nicht EU – umsatzsteuerliche Behandlung mit Steuerberater klären), Konten ohne Pro nach 12 Monaten ohne Anmeldung löschen, 30 Tage vorher Erinnerung (J4, umgesetzt in `taeglich.php`). Cronjob-Schlüssel wahlweise in der Adresse (`?k=`) oder als Passwort der HTTP-Anmeldung im KAS (laut Forenberichten nimmt der KAS evtl. keine Adresse mit Parametern an; offizielle Anleitung: KAS → Tools → Cronjobs, Skript muss per HTTP aufrufbar sein). Anleitung für KAS und GitHub für den Inhaber erstellt.
- 2026-12-21: Pro, Antworten zum Klickmuster (Inhaber): bis 3 Varianten je Raum (H1), höchstens 200 Räume je Konto (H2), Notizfeld je Variante im Bericht (H3), Konto und Bestellung getrennte Schritte (H4), **Rechnung mit Umsatzsteuer** (H5, keine Kleinunternehmerregelung), keine Testphase (H6). Phase 2 fertig: PHP unter `public/api/` (→ `dist/api/`), Bibliothek in `api/_intern/` (per `.htaccess` gesperrt), Tabellen konten/tokens/versuche/raeume/logos, Konto ohne Pro = Status `frei`, Registrierung per Konfiguration geschlossen (nur Inhaber über „Passwort vergessen“), Tests `npm run test:php` (SQLite), Deploy schreibt `config.php` aus Secrets `PRO_*` erst nach der Drive-Sicherung und kopiert `api/_intern/` nie ins Drive. Befund: § 309 Nr. 9 b BGB (Wortlaut am 21.12.2026 auf gesetze-im-internet.de gelesen) – stillschweigende Verlängerung in AGB gegenüber Verbrauchern nur auf unbestimmte Zeit mit Kündigung jederzeit mit höchstens 1 Monat Frist; Verlängerung um 12 Monate (G1 b) wäre für Privatkunden unwirksam → Vertragsform offen (siehe unten). Verlängerung/Erinnerungen im Cronjob deshalb erst in Phase 4.
- 2026-12-18: **Plan My Cinema Pro** wird gebaut (Inhaber). Umfang: Räume im Konto auf dem Server speichern und auf jedem Gerät öffnen, mehrere Räume und Varianten, Variantenvergleich, Bericht (PDF über den Browser) mit Firmenname/Logo und Kundenname je Raum (G2 → KernDigit wird Auftragsverarbeiter, AV-Vertrag als Anlage nötig). Zielgruppe Privatleute und Firmen. Kostenpflichtig, Preis noch offen; Bezahlung per Überweisung auf Rechnung, PayPal evtl. später. Jahresabo mit automatischer Verlängerung (G1 b → Kündigungsbutton § 312k BGB, Bestellbutton § 312j BGB, Widerruf). Sitzungs-Cookie nur für angemeldete Pro-Nutzer erlaubt (G3). Server-Teil nach Vorbild kunststoffrechner.de Pro (Repo Tobster84App/kerndigit, nur gelesen; PHP + MariaDB bei ALL-INKL, Freischaltung durch den Inhaber nach Zahlungseingang). Postfach noreply@plan-my-cinema.com legt der Inhaber an (G5). Name „Plan My Cinema Pro“ (G6). Kostenlose Version bleibt ohne Anmeldung. Vor dem Go-live erneut Rechtsprüfung (Inhaber). Ablauf: 1 Klickmuster → 2 Server-Teil mit Tests, Registrierung geschlossen → 3 Pro-Funktionen → 4 Bestellung/Rechnung/Freischaltung → 5 Rechtstexte + Rechtsprüfung → Go-live nach „los“.
- 2026-12-17: Rechtsprüfung nach KernDigit-Prompt (Bestandsaufnahme, keine Rechtsberatung). Live geprüft: nur eigener Server, keine Cookies, localStorage `pmc-room-v1`/`pmc-units`, Service Worker. Umgesetzt mit Freigabe des Inhabers: Zähler liest `pmc-nocount` nicht mehr (§ 25 Abs. 1 TDDDG, eigene Aufrufe zählen mit; Tests blockieren `/z.php` im Testbrowser); Seite „Lizenzen“ (`/de/lizenzen/`, `/en/licenses/`, Texte beim Bauen aus den Paketen); Kontaktformular (`/de/kontakt/`, `/en/contact/` → `dist/kontakt.php`, PHP `mail()` an info@, nichts gespeichert außer Tageszahl in `_stats/kontakt-*.txt`, max. 30/Tag, unsichtbares Feld + Mindestzeit, kein Captcha) statt Telefon im Impressum, Testnachricht nach dem Deploy angekommen; Impressum nennt Lautsprecherliste mit Händler- und Archivdaten; Datenschutz: Speicherdauer ergänzt, Verantwortlicher „KernDigit“, Kontaktformular. Mails ruft der Inhaber direkt per Mailprogramm ab (keine Weiterleitung). Logfiles im KAS aus (bestätigt). Bewusst gelassen: Browser-Speicher als „unbedingt erforderlich“ (Einschätzung unsicher), Händlerdaten nicht weiter ausbauen (§ 87b Abs. 1 S. 2 UrhG). BFSG gilt nicht (kein E-Commerce, Kleinstunternehmen, § 3 Abs. 3). Offen: siehe unten.
- 2026-11-24: Startadresse `/` leitet der Server (`.htaccess`, 302) direkt nach Browsersprache weiter: erste Sprache Deutsch oder keine Angabe → `/de/`, sonst → `/en/`; `Vary: Accept-Language`. Die noindex-Zwischenseite `index.html` bleibt nur als Rückfall, falls mod_rewrite fehlt. In der Search Console erscheinen die Startadressen danach als „Seite mit Weiterleitung“ statt „noindex“.
- 2026-11-22: Alle Texte in einfacher Sprache („für 10-Jährige“), DE/EN: Seitentexte mit aufklappbarem Kasten „Für Technik-Fans“ (Formeln, Normen, Quellen unverändert), Rechner-Beschriftungen/Hinweise vereinfacht; Fachwörter aus Datenblättern (Gain, Throw Ratio, Lens Shift, Lumen) bleiben mit Erklärung. Datenschutz/Impressum unverändert.
- 2026-11-20: Impressum mit Firmenname KernDigit (Inhaber Tobias Kern) und Logo (Konzept 4, Negativversion freigestellt, `public/img/kerndigit-logo.png`)
- 2026-11-18: Server-Logfiles im KAS (Einstellungen → Logs & Statistiken) auf „Es werden keine Logs erzeugt“ – so in der Datenschutzerklärung eingetragen; Search Console als Domain-Property per DNS-TXT bestätigt, Sitemap eingereicht
- 2026-11-15: Titelbild der Startseite = SVG aus dem Raummodell (`scripts/make-hero.ts` → `public/img/titelbild.svg`, 7,0 × 4,0 m, 7.1.4, 2 Reihen, Blickwinkel), nur auf der Startseite; Gemini-Entwurf verworfen (fachlich falsche Geometrie)
- 2026-11-13: Seite „Über das Projekt“ (`/de/ueber-das-projekt/`, `/en/about/`) + Abschnitt auf der Startseite; Kontaktadresse für Fragen in `src/config/site.ts` (`CONTACT_EMAIL`) = info@plan-my-cinema.com (bestehendes Postfach); Text vom Inhaber freigegeben, persönliche Angaben (Name, Kino-Eckdaten, Foto) vorerst nicht
- 2026-11-05: Projektordaten aus Hersteller-Websites (Epson, BenQ: 50 Modelle), Lens Shift getrennt oben/unten/links/rechts (Raummodell v4); Regeln in `docs/projektordaten.md`
- 2026-11-05: Sicherung über Google Apps Script (`scripts/drive-upload.gs`), erster Deploy mit Sicherung erfolgreich; Seite läuft auf plan-my-cinema.com
- 2026-11-05: Einheiten-Umschalter beschriftet (m · cm / ft · in)
- 2026-11-05: Subwoofer bleiben unabhängig von Lautsprechern (eigene Liste im Raummodell)
- 2026-11-04: Sicherung bei jedem Deploy ins Google Drive (Serverstand vorher + neue Version), Upload nur nach erfolgreicher Sicherung
- 2026-11-04: Deploy ohne Löschen, nur manuell, nur mit Markierungsdatei im Ziel (nach Löschvorfall beim ersten Upload)
- 2026-11-04: Hosting und Postfach bei ALL-INKL (PrivatPlus)
- 2026-11-04: Logo B „Grundriss & Blickwinkel“ (`public/favicon.svg`)
- 2026-11-04: Dolby-Tabelle freigegeben, Widersprüche wie vorgeschlagen aufgelöst
- Normangaben: 14 fL = SMPTE ST 431-1 (48 cd/m²); 30° = SMPTE EG 18-1994 (2003 zurückgezogen); THX 36° vom entferntesten Sitz, THX-TV-Regel 0,835 ≈ 40°

## Offen
- Pro vor dem Go-live: Wortlaut § 356a BGB lesen und Beschriftungen/Pflichtfelder der Widerrufsseite prüfen; Widerrufsbelehrung und Formular gegen Anlage 1 und 2 EGBGB abgleichen (Bildteile); `PRO_VERTRAEGE_IM_FUSS = true`; Rechtstexte vom Inhaber freigeben (Entwürfe von Claude, keine Rechtsberatung)
- Pro: Preis, Steuernummer oder USt-IdNr. für die Rechnung (§ 14 Abs. 4 Nr. 2 UStG, Inhaber beantragt), Umsatzsteuer bei Kunden in Österreich (§ 3a Abs. 5 UStG, Schwelle 10 000 €) und der Schweiz (Steuerberater); vom Inhaber anzulegen: MariaDB im KAS, Secrets PRO_DB_HOST/NAME/USER/PASSWORD, PRO_CRON_KEY, PRO_ADMIN_EMAIL, Postfach noreply@, Cronjob (erledigt); für die Rechnung noch PRO_PREIS_CENT, PRO_STEUERNUMMER oder PRO_USTID, PRO_IBAN, PRO_BIC, PRO_BANK; E-Rechnung: Kleinunternehmer dürfen nach § 34a Satz 3 UStDV immer eine sonstige Rechnung (PDF) ausstellen – mit Steuerberater bestätigen
- Rechtsprüfung: AV-Vertrag ALL-INKL geprüft (Drive „Auftragsverarbeitungsvertrag_893324_20261112.pdf“, Stand der Bedingungen 25.08.2026, Datum 12.11.2026, Anschrift Schwaigern richtig): gilt je Kundennummer 893324 für den Webhosting-Vertrag (Tarif PrivatPlus mit plan-my-cinema.com), beruht auf den Standardvertragsklauseln nach Art. 28 Abs. 7 DSGVO (Durchführungsbeschluss (EU) 2021/915), Rechenzentren nur in Deutschland (Dresden, Friedersdorf), einziger Unterauftragnehmer Neue Medien Münnich GmbH (Neusalza-Spremberg). Satz zu den Standardvertragsklauseln in der Datenschutzerklärung (DE/EN) wieder aufgenommen (18.12.2026).
- Vereinfachung (Inhaber, 08.12.2026, Bildvorschau freigegeben): A wichtigste Felder sichtbar, Rest unter „Mehr Einstellungen“; B Ergebnis oben; C Pegel „Alle Lautsprecher gleich“; D Erklärungen einfacher (Inhalt bleibt); E Startseite mit Assistent als Haupteinstieg, Einheiten/Sprache ins Menü. „Gemessen mit 1 W/2,83 V“ bleibt sichtbar. Stand 09.12.2026: A+B (Lautsprecher, Pegel), C und eingeklappte Ergebnis-Teile auf der Lautsprecher-Seite (✓/!/✕ in der Überschrift) erledigt; offen: D, E, A/B für die übrigen Seiten.
- Lautsprecherdaten: ältere Modelle der übrigen Hersteller über das Webarchiv (Quadral erledigt)
- Projektordaten: Hisense (502); Definition des Lens Shift bei XGIMI ungeprüft, LG im Handbuch nicht angegeben (JVC, Epson: ganze Bildhöhe; Sony, BenQ, Valerion: halbe Bildhöhe → halbiert) (manuals.jvckenwood.com gesperrt, files.support.epson.com 403, Handbuch-Links bei Epson/BenQ nicht gefunden)
- Analytics: vorerst keine
