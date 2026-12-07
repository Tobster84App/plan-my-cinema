/**
 * Inhalte der Seite „Rechenwege & Quellen“. Jede Formel steht hier mit Quelle und einem Beispiel,
 * das 1:1 als Test in tests/ abgesichert ist (Testdatei in `test`). DE zuerst, EN eigenständig.
 * own = eigene Festlegung oder Annahme (keine Norm, keine Quelle).
 */
import type { Lang } from '../lib/format';
import type { PageId } from './routes';

type T = Record<Lang, string>;
export interface Src { label: T; href?: string }
export interface Method {
  title: T;
  formula: T;
  note?: T;
  example?: T;
  sources: Src[];
  own?: boolean;
  test?: string;
}
export interface MethodGroup { page: PageId; title: T; items: Method[] }

const DOLBY_G: Src = {
  label: { de: 'Dolby Atmos Home Theater Installation Guidelines, 12/2018', en: 'Dolby Atmos Home Theater Installation Guidelines, 12/2018' },
  href: 'https://www.dolby.com/siteassets/technologies/dolby-atmos/atmos-installation-guidelines-121318_r3.1.pdf',
};
const WIKI = (title: string, section?: string): Src => ({
  label: { de: `Wikipedia (engl.): „${title}“${section ? `, Abschnitt „${section}“` : ''}`, en: `Wikipedia: “${title}”${section ? `, section “${section}”` : ''}` },
  href: `https://en.wikipedia.org/wiki/${title.replace(/ /g, '_')}`,
});
const GEOMETRY: Src = { label: { de: 'Geometrie (Satz des Pythagoras, Winkelfunktionen)', en: 'Geometry (Pythagoras, trigonometry)' } };
const OWN: Src = { label: { de: 'eigene Festlegung', en: 'our own choice' } };

export const METHODS: MethodGroup[] = [
  {
    page: 'screen',
    title: { de: 'Leinwand & Projektion', en: 'Screen & projection' },
    items: [
      {
        title: { de: 'Bildbreite aus der Diagonale', en: 'Image width from the diagonal' },
        formula: { de: 'Breite = Diagonale × r ÷ √(1 + r²), r = Seitenverhältnis', en: 'width = diagonal × r ÷ √(1 + r²), r = aspect ratio' },
        example: { de: '100″ (2,54 m) bei 16:9 → 2,54 × 1,778 ÷ √(1 + 1,778²) = 2,214 m', en: '100″ (2.54 m) at 16:9 → 2.54 × 1.778 ÷ √(1 + 1.778²) = 2.214 m' },
        sources: [GEOMETRY],
        test: 'screen.test.ts',
      },
      {
        title: { de: 'Helligkeit auf der Leinwand', en: 'Brightness on the screen' },
        formula: {
          de: 'nits = Lumen × Gain × (1 − Tuchverlust) × (1 − Linsenverlust) ÷ (π × Fläche in m²)',
          en: 'nits = lumens × gain × (1 − cloth loss) × (1 − lens loss) ÷ (π × area in m²)',
        },
        note: {
          de: 'Gilt für eine ideal streuende Fläche (Lambert-Strahler: Lichtstrom = π × größte Lichtstärke). Gain beschreibt die Abweichung davon in Blickrichtung.',
          en: 'Holds for an ideally diffusing surface (Lambertian: luminous flux = π × peak intensity). Gain describes the deviation from that towards the viewer.',
        },
        example: { de: '1000 lm auf 2,25 m², Gain 1 → 1000 ÷ (π × 2,25) = 141,5 nits', en: '1000 lm on 2.25 m², gain 1 → 1000 ÷ (π × 2.25) = 141.5 nits' },
        sources: [WIKI("Lambert's cosine law")],
        test: 'screen.test.ts',
      },
      {
        title: { de: 'Foot-Lambert (fL)', en: 'Foot-lamberts (fL)' },
        formula: { de: '1 fL = 3,426 nits (cd/m²)', en: '1 fL = 3.426 nits (cd/m²)' },
        sources: [WIKI('Foot-lambert')],
      },
      {
        title: { de: 'Kino-Referenz 14 fL', en: 'Cinema reference 14 fL' },
        formula: { de: '48 cd/m² (≈ 14 fL), Toleranz ±3,5 cd/m²', en: '48 cd/m² (≈ 14 fL), tolerance ±3.5 cd/m²' },
        sources: [{ label: { de: 'SMPTE ST 431-1 (digitale Kinoprojektion)', en: 'SMPTE ST 431-1 (digital cinema projection)' } }],
      },
      {
        title: { de: 'Helligkeits-Stufen über 16 fL', en: 'Brightness tiers above 16 fL' },
        formula: { de: '16–24 fL „helles SDR“, ab 24 fL „Reserve für HDR“', en: '16–24 fL “bright SDR”, 24 fL and up “headroom for HDR”' },
        sources: [OWN],
        own: true,
      },
      {
        title: { de: 'Kalibrierte Lumen aus der Projektorliste', en: 'Calibrated lumens from the projector list' },
        formula: { de: '70 % der Herstellerangabe', en: '70 % of the manufacturer’s figure' },
        note: { de: 'Grobe Annahme, weil Datenblatt-Lumen meist im hellsten Modus gemessen werden. Eigener Messwert geht vor.', en: 'A rough assumption, because data-sheet lumens are usually measured in the brightest mode. Your own measurement wins.' },
        sources: [OWN],
        own: true,
      },
      {
        title: { de: 'Scope per Zoom: wie viel Licht nutzbar ist', en: 'Scope by zooming: usable light' },
        formula: { de: 'Nutzanteil = (16/9) ÷ Leinwandformat', en: 'usable share = (16/9) ÷ screen ratio' },
        example: { de: '3,00 m breit, 2,35:1 → Panelbild 3,00 × 1,6875 m = 5,06 m², nutzbar 75,65 %', en: '3.00 m wide, 2.35:1 → panel image 3.00 × 1.6875 m = 5.06 m², 75.65 % usable' },
        sources: [GEOMETRY],
        test: 'screen.test.ts',
      },
      {
        title: { de: 'Projektionsabstand', en: 'Throw distance' },
        formula: { de: 'Abstand = Throw Ratio × Bildbreite (bei Linse: ungedehnte Breite = Höhe × 16/9)', en: 'distance = throw ratio × image width (with a lens: unstretched width = height × 16/9)' },
        example: { de: 'Throw Ratio 1,35–2,84, 3,00 m breit → 4,05–8,52 m', en: 'throw ratio 1.35–2.84, 3.00 m wide → 4.05–8.52 m' },
        sources: [{ label: { de: 'Definition der Throw Ratio in den Hersteller-Handbüchern', en: 'Throw ratio definition in the manufacturers’ manuals' } }],
        test: 'screen.test.ts',
      },
      {
        title: { de: 'Lens Shift', en: 'Lens shift' },
        formula: { de: 'Shift = Abstand Bildmitte ↔ Objektivachse ÷ Bildhöhe (bzw. -breite) × 100 %', en: 'shift = offset of image centre from lens axis ÷ image height (or width) × 100 %' },
        note: {
          de: 'Hersteller beziehen die Prozent unterschiedlich: JVC und Epson auf die ganze Bildhöhe, Sony, BenQ und Valerion auf die halbe. Wir rechnen alle Werte auf die ganze Bildhöhe um. Nachweise je Hersteller in unserer Projektordaten-Dokumentation.',
          en: 'Manufacturers define the percentage differently: JVC and Epson against full image height, Sony, BenQ and Valerion against half. We convert everything to full height. Evidence per manufacturer is in our projector data notes.',
        },
        example: { de: 'Zoom-Bild 1,6875 m hoch, Bildmitte auf 1,2383 m, Objektiv auf 2,2 m → (1,2383 − 2,2) ÷ 1,6875 = −57,0 % (Bild liegt unter dem Objektiv)', en: 'zoomed image 1.6875 m high, image centre at 1.2383 m, lens at 2.2 m → (1.2383 − 2.2) ÷ 1.6875 = −57.0 % (image sits below the lens)' },
        sources: [{ label: { de: 'Handbücher von JVC, Epson, Sony, BenQ, Valerion', en: 'Manuals from JVC, Epson, Sony, BenQ, Valerion' } }],
        test: 'screen.test.ts',
      },
      {
        title: { de: 'Sehwinkel und Sitzabstand', en: 'Viewing angle and seating distance' },
        formula: { de: 'Winkel = 2 × arctan(Bildbreite ÷ (2 × Abstand))', en: 'angle = 2 × arctan(image width ÷ (2 × distance))' },
        note: {
          de: 'Vergleichswerte: 30° (SMPTE EG 18-1994, 2003 zurückgezogen), 36° (THX-Empfehlung für den hintersten Platz), ≈ 40° (THX-Faustregel Diagonale = 0,835 × Abstand).',
          en: 'Reference points: 30° (SMPTE EG 18-1994, withdrawn in 2003), 36° (THX recommendation for the rearmost seat), ≈ 40° (THX rule of thumb diagonal = 0.835 × distance).',
        },
        example: { de: '3 m breit, 3,8 m Abstand → 2 × arctan(3 ÷ 7,6) = 43,1°', en: '3 m wide, 3.8 m away → 2 × arctan(3 ÷ 7.6) = 43.1°' },
        sources: [GEOMETRY, { label: { de: 'SMPTE EG 18-1994; THX', en: 'SMPTE EG 18-1994; THX' } }],
        test: 'screen.test.ts',
      },
    ],
  },
  {
    page: 'modes',
    title: { de: 'Raummoden', en: 'Room modes' },
    items: [
      {
        title: { de: 'Räume, die kein Quader sind: Wellen-Simulation (FDTD)', en: 'Rooms that aren’t boxes: wave simulation (FDTD)' },
        formula: {
          de: '∂u/∂t = −(1/ρ)·∇p,  ∂p/∂t = −ρc²·∇·u  auf einem versetzten Gitter (Zellen ≈ 15 cm), Zeitschritt c·Δt = 0,99 / √(1/Δx² + 1/Δy² + 1/Δz²); Wände schallhart; Antwort × e^(−t/τ), τ = T60 / 6,908',
          en: '∂u/∂t = −(1/ρ)·∇p,  ∂p/∂t = −ρc²·∇·u  on a staggered grid (cells ≈ 15 cm), time step c·Δt = 0.99 / √(1/Δx² + 1/Δy² + 1/Δz²); rigid walls; response × e^(−t/τ), τ = T60 / 6.908',
        },
        note: {
          de: 'Nur bei Dachschräge oder Aussparung, sonst gilt die Modenformel. Schrägen werden als Treppe aus Zellen angenähert. T60 = 0,5 s ist eine Annahme, Rastergröße und Frequenzbereich 15–150 Hz sind eigene Festlegungen. Geprüft gegen die exakte Lösung des Quaders (Modensumme).',
          en: 'Only with a sloped ceiling or a cut-out; otherwise the mode formula applies. Slopes are approximated as steps of cells. T60 = 0.5 s is an assumption; grid size and the 15–150 Hz range are our own choices. Checked against the exact solution for a box (mode sum).',
        },
        example: { de: 'Quader 6 × 4 × 2,5 m, 15-cm-Raster: Abweichung zur exakten Lösung 15–100 Hz im Mittel < 0,6 dB, erste Spitze bei 28,6 Hz (c / 2L)', en: 'Box 6 × 4 × 2.5 m, 15 cm grid: deviation from the exact solution 15–100 Hz on average < 0.6 dB, first peak at 28.6 Hz (c / 2L)' },
        sources: [WIKI('Finite-difference time-domain method'), WIKI('Acoustic wave equation'), OWN],
        test: 'fdtd.test.ts',
      },
      {
        title: { de: 'Deckenhöhe unter der Dachschräge', en: 'Ceiling height under a slope' },
        formula: { de: 'h = Kniestock + (Raumhöhe − Kniestock) × Abstand zur Wand ÷ Abstand bis volle Höhe; bei mehreren Schrägen die niedrigste', en: 'h = knee wall + (room height − knee wall) × distance from the wall ÷ distance to full height; with several slopes the lowest' },
        example: { de: 'Kniestock 1,0 m, volle Höhe 2,5 m ab 2,0 m, Abstand 1,0 m → 1,0 + 1,5 × 1,0 ÷ 2,0 = 1,75 m', en: 'Knee wall 1.0 m, full height 2.5 m from 2.0 m, distance 1.0 m → 1.0 + 1.5 × 1.0 ÷ 2.0 = 1.75 m' },
        sources: [GEOMETRY],
        test: 'shape.test.ts',
      },
      {
        title: { de: 'Schallgeschwindigkeit', en: 'Speed of sound' },
        formula: { de: 'c = 331,3 × √(1 + T ÷ 273,15) m/s, T in °C (trockene Luft)', en: 'c = 331.3 × √(1 + T ÷ 273.15) m/s, T in °C (dry air)' },
        example: { de: '20 °C → 343,2 m/s', en: '20 °C → 343.2 m/s' },
        sources: [WIKI('Speed of sound')],
        test: 'modes.test.ts',
      },
      {
        title: { de: 'Modenfrequenzen im Quader', en: 'Mode frequencies in a box-shaped room' },
        formula: { de: 'f = c/2 × √((nx/L)² + (ny/B)² + (nz/H)²)', en: 'f = c/2 × √((nx/L)² + (ny/W)² + (nz/H)²)' },
        note: { de: 'Starre Wände, rechteckiger Raum. Der Rechner nimmt alle Moden bis 300 Hz.', en: 'Rigid walls, rectangular room. The calculator includes all modes up to 300 Hz.' },
        example: { de: 'Raum 6 × 4 × 2,5 m, c = 343 m/s: erste Längsmode 343 ÷ 12 = 28,58 Hz, Mode (1,1,0) = 171,5 × √(1/36 + 1/16) = 51,53 Hz', en: 'room 6 × 4 × 2.5 m, c = 343 m/s: first length mode 343 ÷ 12 = 28.58 Hz, mode (1,1,0) = 171.5 × √(1/36 + 1/16) = 51.53 Hz' },
        sources: [WIKI('Room modes', 'Calculating modal frequencies')],
        test: 'modes.test.ts',
      },
      {
        title: { de: 'Wie stark eine Mode an einem Ort ist', en: 'How strong a mode is at a given spot' },
        formula: { de: 'ψ = cos(nx·π·x/L) × cos(ny·π·y/B) × cos(nz·π·z/H)', en: 'ψ = cos(nx·π·x/L) × cos(ny·π·y/W) × cos(nz·π·z/H)' },
        note: { de: 'Wände sind immer Druckbäuche (ψ = ±1). Am Sitz zählt: Anregung durch die Subs × ψ am Platz. Subs werden mit Polarität und Verzögerung phasenrichtig addiert.', en: 'Walls are always pressure maxima (ψ = ±1). At the seat: excitation by the subs × ψ at the seat. Subs are summed in phase with their polarity and delay.' },
        example: { de: 'Zwei Subs an gegenüberliegenden Stirnwänden: 1. Längsmode cos 0 + cos π = 0 (ausgelöscht), 2. Längsmode (cos 0 + cos 2π) ÷ 2 = 1', en: 'two subs on opposite end walls: 1st length mode cos 0 + cos π = 0 (cancelled), 2nd length mode (cos 0 + cos 2π) ÷ 2 = 1' },
        sources: [WIKI('Room modes')],
        test: 'modes.test.ts',
      },
      {
        title: { de: 'Sub-Anordnungen', en: 'Subwoofer layouts' },
        formula: { de: 'Schnellauswahl: 2 Subs an gegenüberliegenden Wandmitten, 4 Subs an den Wandmitten, 4 Subs in den Ecken', en: 'Presets: 2 subs at opposite wall centres, 4 subs at wall centres, 4 subs in the corners' },
        sources: [{ label: { de: 'T. Welti (Harman): „Subwoofers: Optimum Number and Locations“; AES-Paper „How Many Subwoofers are Enough?“, 2002', en: 'T. Welti (Harman): “Subwoofers: Optimum Number and Locations”; AES paper “How Many Subwoofers are Enough?”, 2002' } }],
      },
      {
        title: { de: 'SBA und DBA', en: 'SBA and DBA' },
        formula: {
          de: 'Rasterposition = (2n + 1) × Wandmaß ÷ (2 × Anzahl); DBA-Rückwand verpolt und verzögert um Raumlänge ÷ c; obere Grenzfrequenz f = c ÷ (2 × Sub-Abstand)',
          en: 'grid position = (2n + 1) × wall size ÷ (2 × count); DBA rear array inverted and delayed by room length ÷ c; upper limit f = c ÷ (2 × sub spacing)',
        },
        example: { de: 'Raum 6 m lang → Verzögerung 6 ÷ 343 = 17,49 ms (Nubert nennt für 6 m und 340 m/s 17,6 ms)', en: 'room 6 m long → delay 6 ÷ 343 = 17.49 ms (Nubert gives 17.6 ms for 6 m and 340 m/s)' },
        sources: [
          WIKI('Double bass array'),
          { label: { de: 'D. Schmelzer, Nubert electronic: „Kompensation von Raummoden mittels einer doppelten Subwooferanordnung (DBA)“, 2005', en: 'D. Schmelzer, Nubert electronic: “Kompensation von Raummoden mittels einer doppelten Subwooferanordnung (DBA)”, 2005 (German)' } },
        ],
        test: 'modes.test.ts',
      },
      {
        title: { de: 'Grenzen für die Bewertung', en: 'Thresholds for the ratings' },
        formula: { de: 'Knoten unter 0,3, Bauch über 0,7; Vergleich der Plätze bis 120 Hz, Warnung ab 10 dB Unterschied; Untergrenze −30 dB', en: 'node below 0.3, maximum above 0.7; seat comparison up to 120 Hz, warning from 10 dB difference; floor −30 dB' },
        sources: [OWN],
        own: true,
      },
    ],
  },
  {
    page: 'speakers',
    title: { de: 'Lautsprecher', en: 'Speakers' },
    items: [
      {
        title: { de: 'Dolby-Atmos-Winkel', en: 'Dolby Atmos angles' },
        formula: { de: 'Azimut und Elevation je Kanal aus den Dolby-Unterlagen (Tabelle im Rechner unter „Für Technik-Fans“)', en: 'Azimuth and elevation per channel from Dolby’s documents (table in the calculator under “For the technically minded”)' },
        note: { de: 'Wo sich die Dolby-Unterlagen widersprechen, zeigt der Planer den engeren Bereich grün und den weiteren gelb.', en: 'Where Dolby’s documents contradict each other, the planner shows the narrower range green and the wider one yellow.' },
        sources: [DOLBY_G, { label: { de: 'Dolby Speaker Setup Guides, 03/2020', en: 'Dolby Speaker Setup Guides, 03/2020' }, href: 'https://www.dolby.com/about/support/guide/speaker-setup-guides/' }],
      },
      {
        title: { de: 'Auro-3D-Winkel', en: 'Auro-3D angles' },
        formula: {
          de: 'L/R 22–40° (Nennwert 30°), Surround 90–135° (110°), Back 135–155° (150°); Höhenlautsprecher an der Wand darüber mit echter Elevation 25–40° (30°); Top über dem Platz 65–100° (90°)',
          en: 'L/R 22–40° (nominal 30°), surround 90–135° (110°), back 135–155° (150°); height speakers on the wall above with true elevation 25–40° (30°); top above the seat 65–100° (90°)',
        },
        note: { de: 'Bei Höhenlautsprechern werden Elevation und Azimut geprüft, es zählt die schlechtere Bewertung. Druckfehler im Leitfaden (HR max. „−40“) als +40° gelesen.', en: 'Height speakers are checked on elevation and azimuth, the worse result counts. A misprint in the guidelines (HR max “−40”) is read as +40°.' },
        example: { de: 'HL bei −30°, Abstand waagerecht 3,7 m, Ohr 1,2 m → Höhe 1,2 + 3,7 × tan 30° = 3,34 m; bei 2,35 m Deckengrenze nur atan(1,15 ÷ 3,7) = 17,3°', en: 'HL at −30°, 3.7 m away horizontally, ear at 1.2 m → height 1.2 + 3.7 × tan 30° = 3.34 m; with a 2.35 m ceiling limit only atan(1.15 ÷ 3.7) = 17.3°' },
        sources: [{ label: { de: 'AURO-3D Home Theater Setup Guidelines, Rev. 11, 04/2024, Tabelle 3 (S. 26)', en: 'AURO-3D Home Theater Setup Guidelines, rev. 11, 04/2024, table 3 (p. 26)' }, href: 'https://www.auro-3d.com/wp-content/uploads/2024/05/Auro-3D-Home-Theater-Setup-Guidelines-v11-20240429.pdf' }],
        test: 'auro.test.ts',
      },
      {
        title: { de: 'Winkel vom Platz aus', en: 'Angles from the seat' },
        formula: { de: 'Azimut = atan2(seitlicher Versatz, Abstand nach vorn); Elevation = atan2(Höhenunterschied, waagerechter Abstand)', en: 'azimuth = atan2(sideways offset, distance forward); elevation = atan2(height difference, horizontal distance)' },
        example: { de: '1,3 m höher und 1,3 m davor → 45°', en: '1.3 m higher and 1.3 m in front → 45°' },
        sources: [GEOMETRY],
        test: 'speakers.test.ts',
      },
      {
        title: { de: 'Ampel und automatische Platzierung', en: 'Traffic light and automatic placement' },
        formula: { de: 'gelb = bis 10° außerhalb des Dolby- bzw. Auro-Bereichs; automatisch: Mitte des Bereichs, 15 cm vor der Wand bzw. neben dem Bildrand', en: 'yellow = up to 10° outside Dolby’s or Auro’s range; automatic: middle of the range, 15 cm from the wall or the image edge' },
        sources: [OWN],
        own: true,
      },
      {
        title: { de: 'Laufzeit und Pegel je Platz', en: 'Timing and level per seat' },
        formula: { de: 'Laufzeit = Abstand ÷ c; Pegelunterschied = 20 × log10(Abstand 1 ÷ Abstand 2)', en: 'delay = distance ÷ c; level difference = 20 × log10(distance 1 ÷ distance 2)' },
        sources: [WIKI('Inverse-square law', 'Sound in a gas')],
        test: 'seating.test.ts',
      },
      {
        title: { de: 'Erstreflexionen', en: 'First reflections' },
        formula: { de: 'Spiegelquelle: Lautsprecher an der Fläche spiegeln, Gerade zum Ohr schneidet die Fläche im Reflexionspunkt (Einfallswinkel = Ausfallswinkel)', en: 'Image source: mirror the speaker in the surface; the line to the ear crosses the surface at the reflection point (angle in = angle out)' },
        example: { de: 'Lautsprecher 0,9 m, Ohr 2 m von der linken Wand, 3,8 m dazwischen → Punkt bei 0,4 + 3,8 × 0,9 ÷ 2,9 = 1,579 m', en: 'speaker 0.9 m, ear 2 m from the left wall, 3.8 m apart → point at 0.4 + 3.8 × 0.9 ÷ 2.9 = 1.579 m' },
        sources: [GEOMETRY],
        test: 'seating.test.ts',
      },
      {
        title: { de: 'Lautsprecher und Reflexionen bei Dachschräge oder Aussparung', en: 'Speakers and reflections with a sloped ceiling or cut-out' },
        formula: { de: 'Automatische Lage: auf dem Strahl vom Hauptsitzplatz stehen bleiben, bevor der Lautsprecher näher als 15 cm an Decke/Schräge oder an eine Aussparung kommt; Overheads dort, wo der Strahl unter der Ziel-Elevation die Decke trifft. Reflexion an der Schräge: Spiegelquelle an der schrägen Ebene (Normale ∝ (Raumhöhe − Kniestock, −Tiefe)); Punkte, die nicht auf einer echten Fläche liegen, fallen weg', en: 'Automatic position: stop on the ray from the main seat before the speaker gets closer than 15 cm to the ceiling/slope or to a cut-out; overheads where the ray at the target elevation meets the ceiling. Reflection off the slope: image source on the sloped plane (normal ∝ (room height − knee wall, −depth)); points not on a real surface are dropped' },
        note: { de: 'Die 15 cm Abstand sind eine eigene Festlegung. Wände einer Aussparung werden für Reflexionen nicht berechnet.', en: 'The 15 cm clearance is our own choice. Walls of a cut-out are not included in the reflections.' },
        example: { de: 'Schräge links, Kniestock 1,0 m, volle Höhe nach 2 m: Decke = 1 + 0,75 × Abstand; Lautsprecher auf 1,2 m braucht 1,35 m → steht 0,467 m vor der Wand', en: 'Left slope, 1.0 m knee wall, full height after 2 m: ceiling = 1 + 0.75 × distance; a speaker at 1.2 m needs 1.35 m → stands 0.467 m from the wall' },
        sources: [GEOMETRY],
        test: 'speaker-shape.test.ts',
      },
      {
        title: { de: 'Ausrichtung (Toe-in)', en: 'Aiming (toe-in)' },
        formula: { de: 'Winkel zwischen Wandsenkrechter und Richtung zum Ziel', en: 'angle between the wall normal and the direction to the target' },
        note: { de: 'Deckenlautsprecher mit breiter Abstrahlung (≈ ±45°) dürfen senkrecht nach unten zeigen (Dolby-Leitfaden S. 7). Für Ohrhöhe nennt Dolby keinen Eindrehwinkel.', en: 'Ceiling speakers with wide dispersion (≈ ±45°) may point straight down (Dolby guidelines p. 7). Dolby gives no toe-in for ear-level speakers.' },
        example: { de: 'L 1,1 m seitlich und 3,8 m vor dem Platz → atan(1,1 ÷ 3,8) = 16,1°', en: 'L 1.1 m to the side and 3.8 m in front of the seat → atan(1.1 ÷ 3.8) = 16.1°' },
        sources: [GEOMETRY, DOLBY_G],
        test: 'aiming.test.ts',
      },
      {
        title: { de: 'Sichtlinie (C-Wert)', en: 'Sightline (C-value)' },
        formula: { de: 'C = Höhe der Sichtlinie (Auge hinten → Bildunterkante) über dem Auge davor', en: 'C = height of the sightline (rear eye → image bottom edge) above the eye in front' },
        note: { de: '12 / 9 / 6 cm werden oft als optimal / empfohlen / Minimum genannt; eine verbindliche Norm haben wir nicht gefunden.', en: '12 / 9 / 6 cm are often quoted as optimal / recommended / minimum; we have not found a binding standard.' },
        example: { de: 'Bildunterkante 0,6 m, Augen 1,2 m (4,2 m) und 1,5 m (5,8 m) → 0,6 + 0,9 × 3,8 ÷ 5,4 − 1,2 = 3,3 cm', en: 'image bottom 0.6 m, eyes at 1.2 m (4.2 m) and 1.5 m (5.8 m) → 0.6 + 0.9 × 3.8 ÷ 5.4 − 1.2 = 3.3 cm' },
        sources: [GEOMETRY],
        test: 'seating.test.ts',
      },
    ],
  },
  {
    page: 'levels',
    title: { de: 'Pegel & Verstärker', en: 'SPL & amplifier' },
    items: [
      {
        title: { de: 'Pegel am Platz', en: 'Level at the seat' },
        formula: { de: 'L = Empfindlichkeit + 10 × log10(P ÷ P_ref) − 20 × log10(Abstand ÷ 1 m); P_ref = 1 W oder 2,83² ÷ Impedanz', en: 'L = sensitivity + 10 × log10(P ÷ P_ref) − 20 × log10(distance ÷ 1 m); P_ref = 1 W or 2.83² ÷ impedance' },
        example: { de: '88 dB (2,83 V, 8 Ω), 500 W, 4 m → 102,9 dB', en: '88 dB (2.83 V, 8 Ω), 500 W, 4 m → 102.9 dB' },
        sources: [WIKI('Inverse-square law', 'Sound in a gas')],
        test: 'levels.test.ts',
      },
      {
        title: { de: 'Schnellrechner Lautstärke und Abstand', en: 'Quick check loudness and distance' },
        formula: { de: 'Pegel am Platz = Pegel bei d_ref − 20 × log10(Abstand ÷ d_ref); umgekehrt + statt −', en: 'level at seat = level at d_ref − 20 × log10(distance ÷ d_ref); the other way round + instead of −' },
        example: { de: '85 dB in 1 m → in 3,5 m 74,1 dB; für 85 dB in 3,5 m braucht es 95,9 dB in 1 m', en: '85 dB at 1 m → 74.1 dB at 3.5 m; 85 dB at 3.5 m needs 95.9 dB at 1 m' },
        sources: [WIKI('Inverse-square law', 'Sound in a gas')],
        test: 'levels.test.ts',
      },
      {
        title: { de: 'Zielpegel', en: 'Target level' },
        formula: { de: 'Einstellpegel 79–82 dB SPL(C) bei −20 dBFS; Vollaussteuerung = Einstellpegel + 20 dB', en: 'calibration level 79–82 dB SPL(C) at −20 dBFS; full scale = calibration level + 20 dB' },
        sources: [{ ...DOLBY_G, label: { de: `${DOLBY_G.label.de}, S. 15`, en: `${DOLBY_G.label.en}, p. 15` } }],
      },
      {
        title: { de: 'Mehrere Subwoofer', en: 'Several subwoofers' },
        formula: { de: 'L = 20 × log10(Σ 10^(Lᵢ ÷ 20)) (gleichphasig; doppelte Anzahl ≈ +6 dB)', en: 'L = 20 × log10(Σ 10^(Lᵢ ÷ 20)) (in phase; twice as many ≈ +6 dB)' },
        example: { de: '2 Subs mit je 102,94 dB → 108,96 dB', en: '2 subs at 102.94 dB each → 108.96 dB' },
        sources: [{ label: { de: 'Addition kohärenter Schallquellen (Schalldruck addiert sich)', en: 'Summing coherent sources (sound pressures add)' } }],
        test: 'levels.test.ts',
      },
      {
        title: { de: 'LFE +10 dB und Reserve 3 dB', en: 'LFE +10 dB and 3 dB headroom' },
        formula: { de: 'Bass-Kanal +10 dB über den anderen Kanälen (Erfahrungswert, im Raum fein abstimmen); „knapp“ bei weniger als 3 dB Reserve', en: 'bass channel +10 dB above the others (rule of thumb, fine-tune in the room); “tight” below 3 dB headroom' },
        sources: [OWN],
        own: true,
      },
    ],
  },
  {
    page: 'wizard',
    title: { de: 'Kino planen (Assistent)', en: 'Plan your cinema (assistant)' },
    items: [
      {
        title: { de: 'Vorschlag Bildbreite', en: 'Suggested screen width' },
        formula: { de: 'Breite = 2 × Sitzabstand × tan(36° ÷ 2), höchstens Raumbreite und (Raumhöhe − Bildunterkante) × Seitenverhältnis', en: 'width = 2 × seating distance × tan(36° ÷ 2), at most the room width and (room height − bottom edge) × aspect ratio' },
        note: { de: '36° nennt THX für Kinos, gemessen vom entferntesten Sitz. Der Assistent misst vom Hauptsitzplatz (eigene Festlegung).', en: 'THX names 36° for cinemas, measured from the farthest seat. The assistant measures from the main seat (our own choice).' },
        example: { de: 'Sitzabstand 3,8 m → 2 × 3,8 × 0,3249 = 2,469 m', en: 'Seating distance 3.8 m → 2 × 3.8 × 0.3249 = 2.469 m' },
        sources: [GEOMETRY, OWN],
        own: true,
        test: 'wizard.test.ts',
      },
      {
        title: { de: 'Vorschlag Beamer-Abstand', en: 'Suggested projector distance' },
        formula: { de: 'Mitte von [max(Projektionsverhältnis min × Bildbreite; 0,1 m) … min(Projektionsverhältnis max × Bildbreite; Raumlänge − Abstand Leinwand–Wand)]', en: 'middle of [max(min throw ratio × image width; 0.1 m) … min(max throw ratio × image width; room length − screen-to-wall gap)]' },
        example: { de: '16:9, 2,4 m breit, Zoom 1,35–2,84, Raum 6 m, Abstand 0,4 m → 3,24 … 5,6 m → 4,42 m', en: '16:9, 2.4 m wide, zoom 1.35–2.84, room 6 m, gap 0.4 m → 3.24 … 5.6 m → 4.42 m' },
        sources: [OWN],
        own: true,
        test: 'wizard.test.ts',
      },
      {
        title: { de: 'Vorschlag Subwoofer-Aufstellung', en: 'Suggested subwoofer layout' },
        formula: { de: 'Aus der Schnellauswahl (Wandabstand 0,3 m) die Aufstellung mit der gewählten Anzahl und der kleinsten mittleren Spanne zwischen den Plätzen; bei einem Platz die mit der kleinsten mittleren Modenstärke', en: 'From the presets (0.3 m from the wall) the layout with the chosen number and the smallest average spread between seats; with one seat the one with the smallest average mode strength' },
        sources: [OWN],
        own: true,
        test: 'wizard.test.ts',
      },
    ],
  },
];
