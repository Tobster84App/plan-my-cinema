import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOM, sanitizeRoom, type RoomModel } from '../src/lib/room';
import { SUB_PRESET_IDS, subPreset, suggestProjectorDistance, suggestScreenWidth, wizardSummary } from '../src/lib/wizard';

const room = (fn: (d: RoomModel) => void = () => {}) => {
  const d = structuredClone(DEFAULT_ROOM);
  fn(d);
  return sanitizeRoom(d);
};

describe('suggestScreenWidth', () => {
  it('Blickwinkel 36° bei 3,8 m', () => {
    // b = 2 · 3,8 · tan(18°) = 7,6 · 0,324920 = 2,46939 m; Raum 4,0 m breit, Höhe (2,5 − 0,6) · 2,35 = 4,465 m → nicht begrenzt
    const r = suggestScreenWidth(room());
    expect(r.width).toBeCloseTo(2.46939, 4);
    expect(r.limited).toBe(false);
  });
  it('begrenzt durch die Raumbreite', () => {
    // d = 8 m: b = 16 · 0,324920 = 5,1987 m > Raumbreite 4,0 m → 4,0 m
    const r = suggestScreenWidth(room((d) => void ((d.seat.distance = 8), (d.room.length = 10))));
    expect(r.ideal).toBeCloseTo(5.1987, 3);
    expect(r.width).toBeCloseTo(4.0, 6);
    expect(r.limited).toBe(true);
  });
  it('begrenzt durch die Höhe bis zur Decke', () => {
    // 16:9, Unterkante 0,6 m, Decke 2,0 m: max. Bildhöhe 1,4 m → Breite 1,4 · 16/9 = 2,48889 m; ideal 2,46939 → nicht begrenzt
    // Decke 1,9 m: 1,3 · 16/9 = 2,31111 m < 2,46939 → begrenzt
    const r = suggestScreenWidth(room((d) => void ((d.screen.aspect = 16 / 9), (d.room.height = 1.9))));
    expect(r.width).toBeCloseTo(2.31111, 4);
    expect(r.limited).toBe(true);
  });
});

describe('suggestProjectorDistance', () => {
  it('Mitte des Zoombereichs, der in den Raum passt', () => {
    // 16:9, Breite 2,4 m: Zoom 1,35–2,84 → 3,24–6,816 m; Raum 6,0 − Abstand 0,4 = 5,6 m → Bereich 3,24–5,6, Mitte 4,42 m
    const r = suggestProjectorDistance(room((d) => void ((d.screen.aspect = 16 / 9), (d.screen.width = 2.4))))!;
    expect(r.min).toBeCloseTo(3.24, 6);
    expect(r.max).toBeCloseTo(5.6, 6);
    expect(r.distance).toBeCloseTo(4.42, 6);
  });
  it('null, wenn der Zoombereich nicht in den Raum passt', () => {
    // Zoom 3,0–4,0, Breite 2,4 m: 7,2–9,6 m > 5,6 m
    expect(suggestProjectorDistance(room((d) => void ((d.screen.aspect = 16 / 9), (d.screen.width = 2.4), (d.projector.throwMin = 3), (d.projector.throwMax = 4))))).toBeNull();
  });
});

describe('subPreset', () => {
  it('Positionen im Raum 6 × 4 m', () => {
    const R = { length: 6, width: 4 };
    expect(subPreset('frontMid', R)).toEqual([{ x: 0.3, y: 2, z: 0.25 }]);
    expect(subPreset('fourMid', R).map((s) => [s.x, s.y])).toEqual([[0.3, 2], [5.7, 2], [3, 0.3], [3, 3.7]]);
    expect(SUB_PRESET_IDS.map((id) => subPreset(id, R).length)).toEqual([1, 1, 2, 4, 4]);
  });
});

describe('wizardSummary', () => {
  it('Beispielraum: Ampeln vorhanden', () => {
    const s = wizardSummary(room());
    for (const k of ['room', 'screen', 'speakers', 'levels'] as const) expect(['ok', 'warn', 'bad']).toContain(s.status[k]);
    expect(s.speakersResult.speakers.length).toBe(11); // 7.1.4: 7 + 4 Lautsprecher
  });
  it('Zoombereich passt nicht → Bild rot', () => {
    const s = wizardSummary(room((d) => void (d.projector.distance = 1)));
    expect(s.detail.throw).toBe('bad');
    expect(s.status.screen).toBe('bad');
  });
});
