import { describe, expect, it } from 'vitest';
import data from '../data/speakers.json';
import { DEFAULT_ROOM, ROOM_MODEL_VERSION, sanitizeRoom } from '../src/lib/room';
import { applySpeaker, isPickable, manufacturersOf, matchesPick, modelsOf, toPick, validateSpeakers, type SpeakerPick } from '../src/lib/speakerdb';
import { GET } from '../src/pages/data/speakers.json';

describe('data/speakers.json', () => {
  const { valid, errors } = validateSpeakers(data);
  it('alle Einträge gültig, mit Quelle und Datum', () => {
    expect(errors).toEqual([]);
    expect(valid.length).toBeGreaterThanOrEqual(1000);
  });
  it('nur Herstellerquellen (Produktseite bzw. Datenblatt-Server des Herstellers); Händler nur gekennzeichnet', () => {
    const hosts = new Set(valid.filter((e) => !e.sourceKind).flatMap((e) => [e.source, e.sourceDoc].filter(Boolean).map((u) => new URL(u!).hostname)));
    const allowed = /(^|\.)(canton\.de|kef\.com|bowerswilkins\.com|monitoraudio\.com|magnat\.de|teufel\.de|dali-speakers\.com|dynaudio\.com|elac\.com|heco-audio\.de|nubert\.de|klipsch\.com|jamo\.com|polkaudio\.com|focal\.com|focal-naim\.com|svsound\.com)$|^d2um2qdswy1tb0\.cloudfront\.net$/;
    expect([...hosts].filter((h) => !allowed.test(h))).toEqual([]);
  });
  it('Händlerquellen nur für blockierende Hersteller: HIFI-REGLER (JBL, Wharfedale), justhifi (Q Acoustics), immer mit Hinweis', () => {
    const r = valid.filter((e) => e.sourceKind === 'retailer');
    expect(r.length).toBeGreaterThan(40);
    const ok = (e: (typeof r)[number]) =>
      (e.source.startsWith('https://www.hifi-regler.de/') && ['JBL', 'Wharfedale'].includes(e.manufacturer) && e.notes?.includes('HIFI-REGLER')) ||
      (e.source.startsWith('https://www.justhifi.de/') && e.manufacturer === 'Q Acoustics' && e.notes?.includes('justhifi'));
    expect(r.filter((e) => !ok(e)).map((e) => e.id)).toEqual([]);
  });
  it('Archivkopien nur für Quadral, nur von web.archive.org mit quadral.com, alle ausgelaufen, mit Hinweis', () => {
    const r = valid.filter((e) => e.sourceKind === 'archive');
    expect(r.length).toBeGreaterThan(100);
    const ok = (e: (typeof r)[number]) =>
      e.manufacturer === 'Quadral' && /^https:\/\/web\.archive\.org\/web\/\d{14}\/https:\/\/(www\.)?quadral\.com\//.test(e.source) && e.discontinued && e.notes?.includes('Archivkopie');
    expect(r.filter((e) => !ok(e)).map((e) => e.id)).toEqual([]);
  });
  it('Stichprobe Quadral Ascent 650 (Archivkopie 2002): „Wirkungsgrad (dB/1W/1m): 87“, „Für Verstärker (Ohm): 4...8“ → 4 Ω', () => {
    const e = valid.find((x) => x.id === 'quadral-ascent-650')!;
    expect(e.sensitivity).toEqual({ value: 87, basis: '1w' });
    expect(e.impedance).toBe(4);
    expect(e.impedanceText).toBe('4...8');
    expect(toPick(e).a).toBe(true);
  });
  it('Stichprobe Q Acoustics 3050c (justhifi.de): „Empfindlichkeit (1 m, 2,83 Vrms @ 1 kHz): 90,0 dB“, 6 Ω', () => {
    const e = valid.find((x) => x.id === 'q-acoustics-3050c')!;
    expect(e.sensitivity).toEqual({ value: 90, basis: '2v83' });
    expect(e.impedance).toBe(6);
  });
  it('Stichprobe JBL Stage 260F (hifi-regler.de): „Empfindlichkeit @ 1M, 2.83V: 90dB“, „Nominale Impedanz: 6 Ohm“', () => {
    const e = valid.find((x) => x.id === 'jbl-stage-260f')!;
    expect(e.sensitivity).toEqual({ value: 90, basis: '2v83' });
    expect(e.impedance).toBe(6);
    expect(toPick(e).r).toBe(true);
  });
  it('Stichprobe Dynaudio Emit 20 wie auf dynaudio.com: 86 dB (2,83 V/1 m), 6 Ω', () => {
    const e = valid.find((x) => x.id === 'dynaudio-emit-20')!;
    expect(e.sensitivity).toEqual({ value: 86, basis: '2v83' });
    expect(e.impedance).toBe(6);
    expect(e.source).toBe('https://dynaudio.com/home-audio/emit/emit-20');
  });
  it('Stichprobe Dynaudio Excite X44 (ausgelaufen): 89 dB, 4 Ω', () => {
    const e = valid.find((x) => x.id === 'dynaudio-excite-x44')!;
    expect(e.sensitivity?.value).toBe(89);
    expect(e.impedance).toBe(4);
    expect(e.discontinued).toBe(true);
  });
});

describe('validateSpeakers', () => {
  const ok = { id: 'x-a', manufacturer: 'X', model: 'A', type: 'floor', sensitivity: { value: 88, basis: '2v83' }, impedance: 8, active: false, discontinued: false, source: 'https://x.example/a', asOf: '2026-12-07' };
  it('meldet fehlerhafte Einträge, behält gültige', () => {
    const r = validateSpeakers({ speakers: [ok, { ...ok }, { ...ok, id: 'x-b', source: 'http://x' }, { ...ok, id: 'x-c', sensitivity: { value: 300, basis: '1w' } }, { ...ok, id: 'x-d', type: 'soundbar' }] });
    expect(r.valid.map((e) => e.id)).toEqual(['x-a']);
    expect(r.errors).toHaveLength(4);
  });
});

const P = (o: Partial<SpeakerPick>): SpeakerPick => ({ id: 'x', m: 'X', n: 'A', t: 'floor', s: 88, b: '2v83', i: 8, src: 'https://x.example', asOf: '2026-12-07', ...o });

describe('Auswahlliste', () => {
  const list = [P({ id: 'b-10', m: 'B', n: 'Modell 10' }), P({ id: 'b-9', m: 'B', n: 'Modell 9' }), P({ id: 'b-alt', m: 'B', n: 'Alt 1', d: true }), P({ id: 'a-sub', m: 'A', n: 'S1', t: 'sub' }), P({ id: 'c-1', m: 'C', n: 'C1', t: 'center' })];
  it('Hersteller je Art: Subwoofer getrennt von den übrigen', () => {
    expect(manufacturersOf(list, 'main')).toEqual(['B', 'C']);
    expect(manufacturersOf(list, 'sub')).toEqual(['A']);
  });
  it('Modelle: aktuelle vor ausgelaufenen, Zahlen natürlich sortiert (9 vor 10)', () => {
    expect(modelsOf(list, 'B', 'main').map((p) => p.id)).toEqual(['b-9', 'b-10', 'b-alt']);
  });
  it('aktive Lautsprecher und Einträge ohne Empfindlichkeit sind nicht wählbar', () => {
    const { valid } = validateSpeakers(data);
    const picks = valid.filter(isPickable);
    expect(picks.every((e) => e.sensitivity && !e.active)).toBe(true);
    expect(picks.length).toBeGreaterThan(800);
    expect(toPick(valid.find((x) => x.id === 'dynaudio-emit-20')!)).toMatchObject({ m: 'Dynaudio', n: 'Emit 20', s: 86, b: '2v83', i: 6 });
  });
  it('Endpunkt /data/speakers.json liefert nur wählbare Einträge', async () => {
    const body = await GET().json();
    expect(body.version).toBe(1);
    expect(body.speakers.length).toBe(validateSpeakers(data).valid.filter(isPickable).length);
  });
});

describe('applySpeaker', () => {
  const spec = { sens: 85, basis: '1w' as const, impedance: 6, amp: 150, modelId: null };
  it('übernimmt Empfindlichkeit, Bezug, Impedanz und id; Verstärker bleibt', () => {
    const r = applySpeaker(spec, P({ id: 'x-a', s: 90.5, b: '2v83', i: 4 }));
    expect(r.spec).toEqual({ sens: 90.5, basis: '2v83', impedance: 4, amp: 150, modelId: 'x-a' });
    expect(r.missing).toEqual([]);
    expect(matchesPick(r.spec, P({ id: 'x-a', s: 90.5, b: '2v83', i: 4 }))).toBe(true);
  });
  it('fehlender Bezug / fehlende Impedanz: alter Wert bleibt, wird gemeldet', () => {
    const r = applySpeaker(spec, P({ s: 89, b: null, i: null }));
    expect(r.spec).toMatchObject({ sens: 89, basis: '1w', impedance: 6 });
    expect(r.missing).toEqual(['basis', 'impedance']);
  });
  it('von Hand geänderte Werte werden erkannt', () => {
    const p = P({ s: 88, b: '2v83', i: 8 });
    expect(matchesPick({ ...spec, sens: 88, basis: '2v83', impedance: 8 }, p)).toBe(true);
    expect(matchesPick({ ...spec, sens: 87, basis: '2v83', impedance: 8 }, p)).toBe(false);
  });
});

describe('Raummodell v13: modelId', () => {
  it('Standard null; gültige id bleibt, ungültige wird null', () => {
    expect(ROOM_MODEL_VERSION).toBe(13);
    expect(DEFAULT_ROOM.levels.groups.front.modelId).toBeNull();
    const raw = structuredClone(DEFAULT_ROOM) as any;
    raw.levels.groups.front.modelId = 'dynaudio-emit-20';
    raw.levels.sub.modelId = '<script>';
    const r = sanitizeRoom(raw);
    expect(r.levels.groups.front.modelId).toBe('dynaudio-emit-20');
    expect(r.levels.sub.modelId).toBeNull();
  });
  it('v12 ohne modelId wird migriert, Werte bleiben', () => {
    const raw = structuredClone(DEFAULT_ROOM) as any;
    raw.version = 12;
    delete raw.levels.groups.front.modelId;
    raw.levels.groups.front.sens = 91;
    const r = sanitizeRoom(raw);
    expect(r.version).toBe(13);
    expect(r.levels.groups.front).toMatchObject({ sens: 91, modelId: null });
  });
});
