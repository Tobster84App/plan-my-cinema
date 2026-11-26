import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOM, sanitizeRoom } from '../src/lib/room';
import { LAYOUT_CHANNELS, autoPlace, channelRule, formatOf, placeHeight, trueElevationDeg, type PlacementInput } from '../src/lib/speakers';
import { computeSpeakers, evaluateFrom } from '../src/lib/speakers-calc';
import { computeAiming } from '../src/lib/aiming';

// Werte: Auro-3D Home Theater Setup Guidelines Rev. 11 (2024), Tabelle 3, S. 26
const input = (height: number): PlacementInput => ({ room: { length: 6, width: 4, height }, mlp: { x: 4.2, y: 2, z: 1.2 }, frontPlaneX: 0.15, listenerZ: 1.2, inset: 0.15 });

describe('Auro-3D: Layouts und Regeln', () => {
  it('Kanalzahl ohne LFE: 9.1 → 9, 10.1 → 10, 11.1 → 11, 11.1 (7.1) → 11, 13.1 → 13', () => {
    expect(LAYOUT_CHANNELS['Auro 9.1']).toHaveLength(9);
    expect(LAYOUT_CHANNELS['Auro 10.1']).toHaveLength(10);
    expect(LAYOUT_CHANNELS['Auro 11.1']).toHaveLength(11);
    expect(LAYOUT_CHANNELS['Auro 11.1 (7.1)']).toHaveLength(11);
    expect(LAYOUT_CHANNELS['Auro 13.1']).toHaveLength(13);
    expect(formatOf('Auro 13.1')).toBe('auro');
    expect(formatOf('7.1.4')).toBe('dolby');
  });
  it('Tabelle 3: L/R 22–40 (Ziel 30), Ls/Rs 90–135 (110), Lb/Rb 135–155 (150)', () => {
    expect(channelRule('L', 'Auro 9.1')).toMatchObject({ measure: 'azimuth', range: { min: 22, max: 40 }, target: 30 });
    expect(channelRule('Rs', 'Auro 9.1')).toMatchObject({ range: { min: 90, max: 135 }, target: 110 });
    expect(channelRule('Lrs', 'Auro 13.1')).toMatchObject({ group: 'rear', range: { min: 135, max: 155 }, target: 150 });
  });
  it('Höhe: Elevation 25–40 (Ziel 30), Azimut wie darunter; Top 65–100 (Ziel 90)', () => {
    expect(channelRule('HLs', 'Auro 13.1')).toMatchObject({ measure: 'height', range: { min: 25, max: 40 }, target: 30, azRange: { min: 90, max: 135 }, azTarget: 110 });
    expect(channelRule('HC', 'Auro 13.1')).toMatchObject({ azRange: { min: 0, max: 0 }, side: 0 });
    expect(channelRule('T', 'Auro 13.1')).toMatchObject({ measure: 'elevation', range: { min: 65, max: 100 }, target: 90, side: 0 });
  });
  it('Dolby-Kanäle gibt es bei Auro nicht (und umgekehrt)', () => {
    expect(() => channelRule('Ltf', 'Auro 13.1')).toThrow();
    expect(() => channelRule('HL', '7.1.4')).toThrow();
  });
});

describe('Auro-3D: Winkel und Platzierung', () => {
  it('echte Elevation: 3 m vor, 4 m seitlich, 5 m höher → atan(5 / 5) = 45°', () => {
    expect(trueElevationDeg({ x: 3, y: 4, z: 0 }, { x: 0, y: 0, z: 5 })).toBeCloseTo(45, 10);
  });
  it('HL bei −30°, Raum 4 m hoch: Strahl trifft linke Wand nach 1,85/0,5 = 3,7 m → x = 4,2 − 0,866 · 3,7 = 0,996, y = 0,15, z = 1,2 + 3,7 · tan 30° = 3,336', () => {
    const p = placeHeight(-30, 30, input(4));
    expect(p.x).toBeCloseTo(0.9957, 3);
    expect(p.y).toBeCloseTo(0.15, 10);
    expect(p.z).toBeCloseTo(3.3362, 3);
    expect(trueElevationDeg(input(4).mlp, p)).toBeCloseTo(30, 9);
  });
  it('niedrige Decke 2,5 m: z begrenzt auf 2,35 → Elevation atan(1,15 / 3,7) = 17,27° → gelb (bis 10° unter 25°)', () => {
    const rule = channelRule('HL', 'Auro 9.1');
    const p = autoPlace(rule, input(2.5));
    expect(p.z).toBeCloseTo(2.35, 10);
    const e = evaluateFrom(rule, input(2.5).mlp, p);
    expect(e.elevation).toBeCloseTo(17.27, 2);
    expect(e.status).toBe('warn');
  });
  it('Höhe: schlechtere von Elevation und Azimut zählt', () => {
    const rule = channelRule('HR', 'Auro 9.1');
    const lis = { x: 0, y: 0, z: 0 };
    const at = (azDeg: number, elDeg: number) => {
      const a = (azDeg * Math.PI) / 180;
      const e = (elDeg * Math.PI) / 180;
      return { x: -Math.cos(a) * Math.cos(e), y: Math.sin(a) * Math.cos(e), z: Math.sin(e) };
    };
    expect(evaluateFrom(rule, lis, at(30, 30)).status).toBe('ok');
    expect(evaluateFrom(rule, lis, at(30, 20)).status).toBe('warn');
    expect(evaluateFrom(rule, lis, at(50, 30)).status).toBe('warn');
    expect(evaluateFrom(rule, lis, at(55, 30)).status).toBe('bad');
  });
  it('Top: senkrecht über dem Hauptsitzplatz an der Decke', () => {
    const p = autoPlace(channelRule('T', 'Auro 10.1'), input(2.5));
    expect(p).toEqual({ x: 4.2, y: 2, z: 2.5 });
  });
});

describe('Auro-3D im Raummodell', () => {
  it('Standardraum mit Auro 13.1: 13 Lautsprecher, Dolby-Höhenprüfungen entfallen, Toe-in für Wand-Höhenlautsprecher', () => {
    const m = structuredClone(DEFAULT_ROOM);
    m.speakers.layout = 'Auro 13.1';
    const r = computeSpeakers(m);
    expect(r.format).toBe('auro');
    expect(r.speakers).toHaveLength(13);
    expect(r.checks.overheadFactor).toBeNull();
    expect(r.checks.rearHeightFactor).toBeNull();
    const a = computeAiming(m, r);
    expect(a.rows.find((x) => x.id === 'HL')!.toeIn).not.toBeNull();
    expect(a.rows.find((x) => x.id === 'T')!.toeIn).toBeNull();
  });
  it('Gespeicherter Raum v10 bleibt gültig; Auro-Layout wird übernommen', () => {
    expect(sanitizeRoom({ ...DEFAULT_ROOM, version: 10 }).speakers.layout).toBe('7.1.4');
    expect(sanitizeRoom({ ...DEFAULT_ROOM, speakers: { ...DEFAULT_ROOM.speakers, layout: 'Auro 11.1 (7.1)' } }).speakers.layout).toBe('Auro 11.1 (7.1)');
  });
});
