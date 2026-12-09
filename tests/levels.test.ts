import { describe, expect, it } from 'vitest';
import { computeLevels, levelAtDistance, levelGroupOf, levelNeededAt, powerFor, refPower, splAt, subLevels } from '../src/lib/levels';
import { DEFAULT_ROOM, sanitizeRoom } from '../src/lib/room';
import { computeSpeakers } from '../src/lib/speakers-calc';

describe('Pegel & Verstärker', () => {
  it('Bezugsleistung: 1 W/1 m → 1 W; 2,83 V an 4 Ω → 2,83²/4 = 2,0022 W; an 8 Ω → 1,0011 W', () => {
    expect(refPower('1w', 4)).toBe(1);
    expect(refPower('2v83', 4)).toBeCloseTo(2.002225, 6);
    expect(refPower('2v83', 8)).toBeCloseTo(1.0011125, 7);
  });
  it('88 dB (2,83 V), 8 Ω, 100 W, 3 m: 88 + 10·log10(100/1,0011) − 20·log10(3) = 98,45 dB', () => {
    expect(splAt(88, '2v83', 8, 100, 3)).toBeCloseTo(98.4527, 3);
  });
  it('102 dB in 4 m mit 88 dB (2,83 V) an 4 Ω: 2,0022 · 10^((102 − 88 + 12,041)/10) = 804,7 W', () => {
    expect(powerFor(102, 88, '2v83', 4, 4)).toBeCloseTo(804.698, 2);
  });
  it('Leistung und Pegel sind invers: splAt(powerFor(L)) = L', () => {
    expect(splAt(90, '1w', 6, powerFor(101.3, 90, '1w', 6, 2.7), 2.7)).toBeCloseTo(101.3, 9);
  });
  it('Gruppen: L/C/R = Front, Wides/Surround/Rear = Surround, Overheads = Höhe', () => {
    expect(levelGroupOf('front')).toBe('front');
    expect(['wide', 'surround', 'rear'].map((g) => levelGroupOf(g as never))).toEqual(['surround', 'surround', 'surround']);
    expect(levelGroupOf('overhead')).toBe('height');
  });
  it('Ziel = Kalibrierpegel + 20 dB; C (MLP 4,2 m, Lautsprecher bei x = 0,2 → 4,0 m) mit Beispielwerten: Reserve = 88 + 10·log10(100/1,0011) − 20·log10(4) − 102', () => {
    const m = structuredClone(DEFAULT_ROOM);
    const r = computeLevels(m, computeSpeakers(m));
    expect(r.target).toBe(102);
    const c = r.rows.find((x) => x.id === 'C')!;
    expect(c.distance).toBeCloseTo(4.0, 6);
    // 88 + 19,9952 − 12,0412 − 102 = −6,046 dB
    expect(c.reserve).toBeCloseTo(-6.046, 2);
    expect(c.status).toBe('bad');
  });
  it('Import: v7 → v8 mit Beispielwerten, Werte begrenzt', () => {
    expect(sanitizeRoom({ version: 7 }).levels).toEqual(DEFAULT_ROOM.levels);
    const r = sanitizeRoom({ ...DEFAULT_ROOM, levels: { calSpl: 120, groups: { front: { sens: 50, basis: 'x', impedance: 1, amp: 99999 } } } });
    expect(r.levels.calSpl).toBe(90);
    expect(r.levels.groups.front).toEqual({ sens: 70, basis: '2v83', impedance: 2, amp: 5000, modelId: null });
  });
  it('Subwoofer: 2 Subs je 4 m, 88 dB (2,83 V, 8 Ω), 500 W: je 102,944 dB, phasengleich +6,02 → 108,964 dB; Ziel 82 + 20 + 10 = 112 → Reserve −3,036 dB', () => {
    const m = structuredClone(DEFAULT_ROOM);
    m.levels.sub = { sens: 88, basis: '2v83', impedance: 8, amp: 500, modelId: null };
    const mlp = { x: 4, y: 0, z: 0 };
    const r = subLevels(m, [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }], mlp);
    expect(r.target).toBe(112);
    expect(r.count).toBe(2);
    expect(r.maxSpl).toBeCloseTo(108.9643, 3);
    expect(r.reserve).toBeCloseTo(-3.0357, 3);
    // nötige Leistung je Sub: 10^((112 − 81,9746)/10) = 1005,9 W
    expect(r.required).toBeCloseTo(1005.87, 1);
  });
  it('DBA: nur das vordere Array zählt (Rückwand verpolt und verzögert)', () => {
    const m = structuredClone(DEFAULT_ROOM);
    const front = { x: 0, y: 0, z: 0 };
    const r = subLevels(m, [front, { x: 6, y: 0, z: 0, gain: -1, delay: 0.0175 }], { x: 4, y: 0, z: 0 });
    expect(r.count).toBe(1);
  });
  it('LFE-Anhebung einstellbar, Import begrenzt auf 0–15 dB', () => {
    expect(sanitizeRoom({ ...DEFAULT_ROOM, levels: { ...DEFAULT_ROOM.levels, lfeBoost: 30 } }).levels.lfeBoost).toBe(15);
    expect(sanitizeRoom({ version: 7 }).levels.lfeBoost).toBe(10);
  });
});

describe('Abstandsgesetz (Rückrechnung)', () => {
  it('85 dB in 1 m → am Platz in 3,5 m: 85 − 20·log10(3,5) = 85 − 10,881 = 74,119 dB', () => {
    expect(levelAtDistance(85, 1, 3.5)).toBeCloseTo(74.119, 3);
  });
  it('rückwärts: 85 dB am Platz in 3,5 m → 85 + 10,881 = 95,881 dB in 1 m', () => {
    expect(levelNeededAt(85, 3.5, 1)).toBeCloseTo(95.881, 3);
  });
  it('Abstandsverdopplung 2 m → 4 m: −20·log10(2) = −6,021 dB', () => {
    expect(levelAtDistance(90, 2, 4)).toBeCloseTo(83.979, 3);
  });
  it('gleicher Abstand: kein Unterschied; hin und zurück ergibt den Ausgangswert', () => {
    expect(levelAtDistance(85, 1, 1)).toBe(85);
    expect(levelNeededAt(levelAtDistance(92, 1, 4.2), 4.2, 1)).toBeCloseTo(92, 9);
  });
  it('näher als Messabstand: lauter (0,5 m bei Bezug 1 m: +6,021 dB)', () => {
    expect(levelAtDistance(85, 1, 0.5)).toBeCloseTo(91.021, 3);
  });
});

describe('Alle Lautsprecher gleich', () => {
  it('erkennt gleiche Gruppen und übernimmt Front für alle', async () => {
    const { groupsEqual, linkGroups } = await import('../src/lib/levels');
    const a = { sens: 88, basis: '2v83' as const, impedance: 8, amp: 100, modelId: null };
    const g = { front: { ...a }, surround: { ...a }, height: { ...a, sens: 86 } };
    expect(groupsEqual(g)).toBe(false);
    const l = linkGroups(g);
    expect(groupsEqual(l)).toBe(true);
    expect(l.height.sens).toBe(88);
    l.height.sens = 90; // Kopien, keine gemeinsamen Objekte
    expect(l.front.sens).toBe(88);
  });
});
