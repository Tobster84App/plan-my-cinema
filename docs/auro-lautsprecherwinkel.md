# Auro-3D – Lautsprecherwinkel (Quellenauswertung)

Stand der Auswertung: 2026-11-25. Status: **FREIGEGEBEN am 2026-11-26** wie vorgeschlagen. Maschinenlesbar in `data/auro-guidelines.json`, im Lautsprecher-Planer seit 2026-11-26.

## Quelle

| Kürzel | Dokument | Stand | URL |
|---|---|---|---|
| A | AURO-3D® Home Theater Setup – Installation Guidelines, Rev. 11, 35 S., © NEWAURO BV | 29.04.2024 | https://www.auro-3d.com/wp-content/uploads/2024/05/Auro-3D-Home-Theater-Setup-Guidelines-v11-20240429.pdf |

Übersichtsseite: https://www.auro-3d.com/setup-guide/
Urheberrecht: Das PDF darf nicht vervielfältigt werden (A S. 3). Wir übernehmen nur einzelne Zahlenwerte mit Quellenangabe, keine Grafiken oder Textpassagen.

## Grundregeln (A S. 23–25)

- Alle Lautsprecher **gleich weit** vom Hauptplatz (MLP); sonst Laufzeit über Delay ausgleichen (S. 23).
- Untere Ebene auf **Ohrhöhe**, typisch ca. 120 cm (S. 23). Bezug ist ITU-R BS.775 (S. 23).
- **Höhenebene: 30° Elevation**, direkt über der unteren Ebene (gleicher Azimut), auf den Kopf eines *stehenden* Zuhörers ausgerichtet (S. 23–24).
- **Top (T, „Voice of God“): 90°**, direkt über dem MLP, nach unten gerichtet (S. 23).
- Ideale Elevation der Höhenebene laut Galaxy-Studios-Forschung 25–35° (S. 9).
- Untere Ebene darf in großen Räumen bis höchstens 10° angehoben werden; dann muss der **Öffnungswinkel zwischen unterer und Höhenebene mindestens 25°** bleiben → Höhenebene mind. 35° (S. 24–25).
- Wichtiger Unterschied zu Dolby Atmos: Die Auro-Höhenlautsprecher hängen an der **Wand über den unteren Lautsprechern** (Elevation 30°), nicht verteilt an der Decke. Nur T sitzt an der Decke.

## Normative Positionen (A S. 26, Tabelle 3)

Azimut gegen Center (0°), Elevation gegen Ohrhöhe (0°).

| Lautsprecher | Kürzel | Azimut min / nom / max | Elevation min / nom / max |
|---|---|---|---|
| Left / Right | L / R | 22 / 30 / 40 | – / 0 / 10 |
| Center | C | – / 0 / – | – / 0 / 10 |
| Left/Right Surround | Ls / Rs | 90 / 110 / 135 | – / 0 / 10 |
| Left/Right Back | Lb / Rb | 135 / 150 / 155 | – / 0 / 10 |
| Height Left / Right | HL / HR | 22 / 30 / 40 | 25 / 30 / 40 |
| Height Center | HC | – / 0 / – | 25 / 30 / 40 |
| Height Left/Right Surround | HLs / HRs | 90 / 110 / 135 | 25 / 30 / 40 |
| Top | T | – | 65 / 90 / 100 |

- Druckfehler in A: Bei HR steht als Azimut-Maximum „−40“. Gemeint ist offensichtlich +40 (symmetrisch zu HL, wie bei R).
- Hinweis unter der Tabelle: Öffnungswinkel untere ↔ Höhenebene mind. **25°** bei den Surrounds, mind. **22°** bei den Höhenkanälen vorn (S. 26).

## Layouts (A S. 11, Tabelle 1; S. 15–17)

| Layout | Kanäle |
|---|---|
| Auro 8.0 (4.0+4H) | L R Ls Rs + HL HR HLs HRs |
| Auro 9.1 (5.1+4H) | L R C LFE Ls Rs + HL HR HLs HRs |
| Auro 10.1 (5.1+4H+T) | wie 9.1 + T |
| Auro 11.1 (5.1+5H+T) | wie 10.1 + HC |
| Auro 11.1 (7.1+4H) | L R C LFE Ls Rs Lb Rb + HL HR HLs HRs |
| Auro 13.1 (7.1+5H+T) | wie 11.1 (7.1+4H) + HC + T |

Bei 7.1-Basis: untere Ebene nach ITU-R für 7.1, Höhenebene wie 5.1 (S. 25).

## Sonderfall niedrige Decke (A S. 27)

- Reicht die Deckenhöhe nicht für mind. 25°, dürfen die vorderen Höhenlautsprecher an die Decke und etwas zum Platz hin rücken.
- Grenze: Abstand Höhenlautsprecher → MLP mind. 90 % des Abstands der unteren Frontlautsprecher (D_H ≥ 0,9 · D_L), auch wenn der Winkel dann unter 25° bleibt.

## Raumgrößen (A S. 20)

- Klein: eine Reihe mit bis zu 4 Plätzen, Bild bis 105″.
- Groß: 2–3 Reihen, Bild über 120″.

## Entscheidungen beim Einbau (2026-11-26)

1. Freigegeben wie vorgeschlagen.
2. Höhenlautsprecher HL/HR/HC/HLs/HRs: an der Wand über dem Lautsprecher darunter (gleicher Azimut), Höhe so, dass die echte Elevation 30° ergibt; reicht die Decke nicht, knapp unter der Decke (Ampel zeigt den kleineren Winkel). T an der Decke über dem MLP.
3. Bewertung: min–max aus Tabelle 3 = grün, bis 10° daneben = gelb (eigene Festlegung wie bei Dolby), Ziel = Nennwert. Höhenlautsprecher: Elevation und Azimut geprüft, die schlechtere Bewertung zählt.
4. Auro 8.0 (ohne Center) weggelassen. Layouts: 9.1, 10.1, 11.1 (5.1+5H+T), 11.1 (7.1+4H), 13.1.
5. Lb/Rb nutzen intern die Kennungen Lrs/Rrs; angezeigt als „Back (Lb/Rb)“.
6. Nicht automatisch: Verschieben der Höhenlautsprecher an die Decke bei niedriger Decke (S. 27) – nur als Hinweis, manuell per „Verschieben“.
