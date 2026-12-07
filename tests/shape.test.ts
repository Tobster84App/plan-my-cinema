import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOM, ROOM_MODEL_VERSION, roomIssues, sanitizeRoom, type RoomModel } from '../src/lib/room';
import { ceilingAt, insideRoom, isBox, sanitizeShape, shapeArea } from '../src/lib/shape';

const R = { length: 6, width: 4, height: 2.5 };
const room = (fn: (d: RoomModel) => void) => {
  const d = structuredClone(DEFAULT_ROOM);
  fn(d);
  return sanitizeRoom(d);
};

describe('Raumform', () => {
  const slope = { slopes: [{ side: 'left' as const, knee: 1.0, depth: 2.0 }], cutouts: [] };
  it('Deckenhöhe unter der Schräge linear', () => {
    // Kniestock 1,0 m, volle Höhe 2,5 m ab 2,0 m: bei y = 1,0 m → 1,0 + 1,5 · 1,0 / 2,0 = 1,75 m
    expect(ceilingAt(R, slope, 3, 0)).toBeCloseTo(1.0, 9);
    expect(ceilingAt(R, slope, 3, 1)).toBeCloseTo(1.75, 9);
    expect(ceilingAt(R, slope, 3, 2.5)).toBeCloseTo(2.5, 9);
  });
  it('zwei Schrägen: die niedrigere zählt', () => {
    // links wie oben, hinten Kniestock 2,0 m auf 1,0 m: bei x = 5,5 (0,5 m vor der Rückwand) → 2,0 + 0,5 · 0,5 = 2,25 m; bei y = 1 links 1,75 m
    const s = { slopes: [slope.slopes[0], { side: 'back' as const, knee: 2.0, depth: 1.0 }], cutouts: [] };
    expect(ceilingAt(R, s, 5.5, 3)).toBeCloseTo(2.25, 9);
    expect(ceilingAt(R, s, 5.5, 1)).toBeCloseTo(1.75, 9);
  });
  it('Aussparung und Punkt im Raum', () => {
    const s = { slopes: [], cutouts: [{ x: 4, y: 2.5, length: 2, width: 1.5 }] };
    expect(insideRoom(R, s, { x: 5, y: 3, z: 1 })).toBe(false);
    expect(insideRoom(R, s, { x: 3, y: 3, z: 1 })).toBe(true);
    expect(insideRoom(R, slope, { x: 3, y: 0.2, z: 1.2 })).toBe(false); // Decke dort 1,15 m
  });
  it('Fläche und Volumen', () => {
    // L-Form: 24 − 3 = 21 m², Volumen 21 · 2,5 = 52,5 m³
    const l = shapeArea(R, { slopes: [], cutouts: [{ x: 4, y: 2.5, length: 2, width: 1.5 }] });
    expect(l.floor).toBeCloseTo(21, 6);
    expect(l.volume).toBeCloseTo(52.5, 6);
    // Schräge: Querschnitt 4 · 2,5 − Dreieck 2 · 1,5 / 2 = 8,5 m² → 8,5 · 6 = 51 m³
    expect(shapeArea(R, slope).volume).toBeCloseTo(51, 6);
  });
  it('sanitizeShape: je Wand eine Schräge, Werte begrenzt, höchstens 3 Aussparungen', () => {
    const s = sanitizeShape(
      {
        slopes: [{ side: 'left', knee: 9, depth: 99 }, { side: 'left', knee: 1, depth: 1 }, { side: 'oben', knee: 1, depth: 1 }],
        cutouts: [{ x: 5.5, y: 0, length: 3, width: 1 }, {}, {}, {}],
      },
      R,
    );
    expect(s.slopes).toEqual([{ side: 'left', knee: 2.5, depth: 4 }]);
    expect(s.cutouts).toHaveLength(3);
    expect(s.cutouts[0].length).toBeCloseTo(0.5, 9);
  });
});

describe('Raummodell v12', () => {
  it('v11 ohne Raumform → Quader', () => {
    const r = sanitizeRoom({ ...DEFAULT_ROOM, version: 11, shape: undefined });
    expect(r.version).toBe(ROOM_MODEL_VERSION);
    expect(isBox(r)).toBe(true);
  });
  it('Platz unter der Schräge wird gemeldet', () => {
    // Plätze 0,7 m auseinander um y = 2,0: linker Platz bei y = 1,3 → Decke 1,0 + 1,5 · 1,3 / 2,0 = 1,975 m; Kniestock 0,2: 0,2 + 2,3 · 1,3 / 2 = 1,695 > 1,2 → passt
    expect(roomIssues(room((d) => void (d.shape = { slopes: [{ side: 'left', knee: 0.2, depth: 2 }], cutouts: [] })))).not.toContain('seatOutsideRoom');
    // depth 4 m: 0,2 + 2,3 · 1,3 / 4 = 0,9475 < 1,2 → gemeldet
    expect(roomIssues(room((d) => void (d.shape = { slopes: [{ side: 'left', knee: 0.2, depth: 4 }], cutouts: [] })))).toContain('seatOutsideRoom');
  });
  it('Leinwand unter Schräge an der Stirnwand', () => {
    // Bild 3,0 / 2,35 = 1,277 m hoch, Unterkante 0,6 → Oberkante 1,877 m; Schräge vorn Kniestock 1,5 auf 2 m: bei x = 0,4 → 1,5 + 1,0 · 0,4 / 2 = 1,7 m
    expect(roomIssues(room((d) => void (d.shape = { slopes: [{ side: 'front', knee: 1.5, depth: 2 }], cutouts: [] })))).toContain('screenTopAboveCeiling');
  });
  it('Sub in der Aussparung wird gemeldet', () => {
    expect(roomIssues(room((d) => void ((d.shape = { slopes: [], cutouts: [{ x: 0, y: 0, length: 1, width: 1 }] }), (d.subs = [{ x: 0.3, y: 0.3, z: 0.25 }]))))).toContain('subOutsideRoom');
  });
});
