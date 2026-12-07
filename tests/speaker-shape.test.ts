import { describe, expect, it } from 'vitest';
import { placeHeight, placeOnWalls, placeOverhead, type PlacementInput } from '../src/lib/speakers';
import type { RoomShape } from '../src/lib/shape';

// Raum 6 × 4 × 2,5 m, MLP (4,2 | 2 | 1,2), Abstand zur Wand 0,15 m
const base = (shape?: RoomShape): PlacementInput => ({ room: { length: 6, width: 4, height: 2.5 }, mlp: { x: 4.2, y: 2, z: 1.2 }, frontPlaneX: 0.15, listenerZ: 1.2, inset: 0.15, shape });

describe('Lautsprecher mit Raumform', () => {
  it('ohne Raumform unverändert (Quader)', () => {
    const a = placeOnWalls(-90, base());
    const b = placeOnWalls(-90, base({ slopes: [], cutouts: [] }));
    expect(a).toEqual(b);
    expect(a.y).toBeCloseTo(0.15, 9);
  });

  it('Seitenlautsprecher steht vor der Schräge links', () => {
    // Schräge links: Kniestock 1,0 m, volle Höhe nach 2 m → Decke(y) = 1 + 1,5·y/2 = 1 + 0,75·y
    // Mitte auf 1,2 m, 0,15 m Luft bis zur Decke: 1 + 0,75·y ≥ 1,35 → y ≥ 0,4667 m
    const p = placeOnWalls(-90, base({ slopes: [{ side: 'left', knee: 1, depth: 2 }], cutouts: [] }));
    expect(p.y).toBeCloseTo(0.4667, 2);
    expect(p.x).toBeCloseTo(4.2, 9);
  });

  it('hinterer Lautsprecher bleibt vor der Aussparung (L-Form)', () => {
    // Aussparung hinten links x 5–6, y 0–1. Strahl unter −150°: x = 4,2 + 0,866·t, y = 2 − 0,5·t
    // mit 0,15 m Abstand zur Aussparung gesperrt ab x > 4,85 und y < 1,15 → t > 1,7 → (5,672 | 1,15)
    const p = placeOnWalls(-150, base({ slopes: [], cutouts: [{ x: 5, y: 0, length: 1, width: 1 }] }));
    expect(p.x).toBeCloseTo(5.672, 2);
    expect(p.y).toBeCloseTo(1.15, 2);
  });

  it('Overhead trifft die Schräge an der Leinwandwand', () => {
    // Schräge vorn: Kniestock 1,5 m, Tiefe 3 m → Decke(x) = 1,5 + x/3. Strahl unter 45°: z = 1,2 + (4,2 − x)
    // 5,4 − x = 1,5 + x/3 → x = 2,925 m, z = 2,475 m (ohne Schräge wäre x = 2,9 m, z = 2,5 m)
    const p = placeOverhead(45, 1, base({ slopes: [{ side: 'front', knee: 1.5, depth: 3 }], cutouts: [] }));
    expect(p.x).toBeCloseTo(2.925, 2);
    expect(p.z).toBeCloseTo(2.475, 2);
  });

  it('Overhead über dem Platz sitzt an der Schräge', () => {
    // 90°: x bleibt beim MLP; Schräge hinten Kniestock 1,5, Tiefe 3 → Decke bei x = 4,2: Abstand 1,8 → 1,5 + 1·1,8/3 = 2,1 m
    const p = placeOverhead(90, 0, base({ slopes: [{ side: 'back', knee: 1.5, depth: 3 }], cutouts: [] }));
    expect(p.x).toBeCloseTo(4.2, 9);
    expect(p.z).toBeCloseTo(2.1, 9);
  });

  it('Auro-Höhenlautsprecher bleibt unter der Schräge', () => {
    // −30°: Strahl trifft zuerst die linke Wand (t = 1,85/0,5 = 3,7) bei x = 4,2 − 3,7·0,8660 = 0,9957 m.
    // Ziel wäre z = 1,2 + 3,7·tan 30° = 3,34 m; Decke dort: 1,5 + 0,9957/3 = 1,8319 → höchstens 1,6819 m
    const p = placeHeight(-30, 30, base({ slopes: [{ side: 'front', knee: 1.5, depth: 3 }], cutouts: [] }));
    expect(p.x).toBeCloseTo(1.0, 2);
    expect(p.z).toBeCloseTo(1.6819, 3);
  });
});

import { DEFAULT_ROOM } from '../src/lib/room';
import { computeSpeakers, slopeReflection } from '../src/lib/speakers-calc';
import { reflectionDelay } from '../src/lib/seating';

describe('Reflexionen und Warnung mit Raumform', () => {
  const room = { length: 6, width: 4, height: 2.5 };
  const left = { side: 'left' as const, knee: 1, depth: 2 };
  const shape = { slopes: [left], cutouts: [] };

  it('Reflexionspunkt auf der Schräge links', () => {
    // Normale n = (1,5 | −2)/2,5 = (0,6 | −0,8) in (y | z). Lautsprecher (3 | 1,5 | 1,2), Hörer (5 | 1,5 | 1,2):
    // Abstand zur Ebene je 1,5·0,6 + 0,2·(−0,8) = 0,74 → Mitte x = 4, y = 1,5 − 0,74·0,6 = 1,056, z = 1,2 + 0,74·0,8 = 1,792
    // Probe: Decke(1,056) = 1 + 0,75·1,056 = 1,792. Umweg 2·√(1² + 0,74²) − 2 = 0,4881 m
    const spk = { x: 3, y: 1.5, z: 1.2 };
    const lis = { x: 5, y: 1.5, z: 1.2 };
    const p = slopeReflection(spk, lis, left, room, shape)!;
    expect(p.x).toBeCloseTo(4, 6);
    expect(p.y).toBeCloseTo(1.056, 6);
    expect(p.z).toBeCloseTo(1.792, 6);
    expect(reflectionDelay(spk, lis, p)).toBeCloseTo(0.4881, 3);
  });

  it('kein Punkt, wenn er hinter der Schräge (auf der flachen Decke) läge', () => {
    // Lautsprecher und Hörer weit innen und tief: Spiegelpunkt läge bei u > Tiefe
    expect(slopeReflection({ x: 3, y: 3.8, z: 0.5 }, { x: 5, y: 3.8, z: 0.5 }, left, room, shape)).toBeNull();
  });

  it('Planer: Wandreflexion über dem Kniestock fällt weg, Schrägreflexion kommt dazu, Warnung bei Lautsprecher außerhalb', () => {
    const m = structuredClone(DEFAULT_ROOM);
    m.room = { ...room };
    m.shape = { slopes: [{ side: 'left', knee: 0.8, depth: 2 }], cutouts: [] };
    const r = computeSpeakers(m);
    // keine Reflexion an der linken Wand oberhalb von 0,8 m, keine an der flachen Decke über der Schräge
    for (const f of r.reflections) {
      if (f.surface === 'left') expect(f.point.z).toBeLessThanOrEqual(0.8 + 1e-6);
      if (f.surface === 'ceiling' && !f.slope) expect(f.point.y).toBeGreaterThanOrEqual(2 - 1e-6);
    }
    expect(r.reflections.some((f) => f.slope === 'left')).toBe(true);
    expect(r.outside).toEqual([]);
    // von Hand in die Schräge gesetzt: links an der Wand auf 2 m Höhe (Decke dort 0,8 m)
    m.speakers.overrides[r.speakers[0].id] = { x: 2, y: 0.1, z: 2 };
    expect(computeSpeakers(m).outside).toEqual([r.speakers[0].id]);
  });
});
