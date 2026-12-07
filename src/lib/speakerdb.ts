/**
 * Lautsprecher-Datenbank: Typen, Prüfung, kompakte Auswahlliste und Übernahme in die Pegel-Daten.
 * Daten von Herstellerseiten (data/speakers.json, je Modell Quelle und Abrufdatum); gekennzeichnete Ausnahmen: Händler, Webarchiv.
 */
import type { LevelGroupSpec, SensBasis } from './room';

export type SpeakerType = 'floor' | 'bookshelf' | 'center' | 'surround' | 'height' | 'satellite' | 'onwall' | 'inwall' | 'inceiling' | 'sub';
export const SPEAKER_TYPES: readonly SpeakerType[] = ['floor', 'bookshelf', 'center', 'surround', 'height', 'satellite', 'onwall', 'inwall', 'inceiling', 'sub'];

export interface SpeakerEntry {
  id: string;
  manufacturer: string;
  model: string;
  type: SpeakerType;
  /** basis null = Hersteller nennt nicht, ob 1 W oder 2,83 V */
  sensitivity: { value: number; basis: SensBasis | null } | null;
  impedance: number | null;
  impedanceText?: string;
  ampRecommended?: { min: number | null; max: number | null };
  powerRms?: number;
  freq?: { min: number; max: number };
  maxSpl?: number;
  active: boolean;
  discontinued: boolean;
  successor?: string;
  notes?: string;
  source: string;
  /** retailer = Werte von einem Händler; archive = Archivkopie (Internet Archive) einer nicht mehr vorhandenen Herstellerseite */
  sourceKind?: 'retailer' | 'archive';
  sourceDoc?: string;
  asOf: string;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isUrl = (v: unknown) => typeof v === 'string' && /^https:\/\/\S+$/.test(v);

/** Gibt nur gültige Einträge zurück; ungültige werden mit Grund gemeldet. */
export function validateSpeakers(data: unknown): { valid: SpeakerEntry[]; errors: string[] } {
  const errors: string[] = [];
  const valid: SpeakerEntry[] = [];
  const list = (data as { speakers?: unknown })?.speakers;
  if (!Array.isArray(list)) return { valid, errors: ['speakers fehlt oder ist kein Array'] };
  const ids = new Set<string>();
  list.forEach((p: any, i) => {
    const where = `#${i} (${p?.id ?? '?'})`;
    if (typeof p?.id !== 'string' || !/^[a-z0-9-]+$/.test(p.id)) return errors.push(`${where}: id ungültig`);
    if (ids.has(p.id)) return errors.push(`${where}: id doppelt`);
    if (typeof p.manufacturer !== 'string' || !p.manufacturer || typeof p.model !== 'string' || !p.model) return errors.push(`${where}: Hersteller/Modell fehlt`);
    if (!SPEAKER_TYPES.includes(p.type)) return errors.push(`${where}: type ungültig`);
    const s = p.sensitivity;
    if (s !== null && (!isNum(s?.value) || s.value < 70 || s.value > 110 || ![null, '1w', '2v83'].includes(s.basis))) return errors.push(`${where}: sensitivity ungültig`);
    if (p.impedance !== null && (!isNum(p.impedance) || p.impedance <= 0)) return errors.push(`${where}: impedance ungültig`);
    if (typeof p.active !== 'boolean' || typeof p.discontinued !== 'boolean') return errors.push(`${where}: active/discontinued fehlt`);
    if (!isUrl(p.source)) return errors.push(`${where}: source muss https-URL sein`);
    if (p.sourceKind !== undefined && p.sourceKind !== 'retailer' && p.sourceKind !== 'archive') return errors.push(`${where}: sourceKind ungültig`);
    if (p.sourceDoc !== undefined && !isUrl(p.sourceDoc)) return errors.push(`${where}: sourceDoc muss https-URL sein`);
    if (typeof p.asOf !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(p.asOf)) return errors.push(`${where}: asOf muss JJJJ-MM-TT sein`);
    ids.add(p.id);
    valid.push(p as SpeakerEntry);
  });
  return { valid, errors };
}

/** Kompakter Eintrag für die Auswahl im Browser (nur, was die Auswahl braucht). */
export interface SpeakerPick {
  id: string;
  /** Hersteller */
  m: string;
  /** Modell */
  n: string;
  t: SpeakerType;
  /** Empfindlichkeit in dB */
  s: number;
  /** Bezug; null = vom Hersteller nicht angegeben */
  b: SensBasis | null;
  /** Nennimpedanz in Ω; null = vom Hersteller nicht angegeben */
  i: number | null;
  /** vom Hersteller als ausgelaufen gekennzeichnet */
  d?: true;
  src: string;
  /** Quelle ist ein Händler, nicht der Hersteller */
  r?: true;
  /** Quelle ist eine Archivkopie der Herstellerseite */
  a?: true;
  doc?: string;
  asOf: string;
  note?: string;
}

export type PickKind = 'main' | 'sub';

/**
 * Auswählbar ist nur, was der Pegel-Rechner verwenden kann: passive Lautsprecher mit Empfindlichkeit.
 * Aktive Subwoofer haben einen eingebauten Verstärker und meist keine Empfindlichkeit – sie fehlen deshalb.
 */
export function isPickable(e: SpeakerEntry): boolean {
  return !!e.sensitivity && !e.active;
}

export function toPick(e: SpeakerEntry): SpeakerPick {
  const p: SpeakerPick = { id: e.id, m: e.manufacturer, n: e.model, t: e.type, s: e.sensitivity!.value, b: e.sensitivity!.basis, i: e.impedance, src: e.source, asOf: e.asOf };
  if (e.discontinued) p.d = true;
  if (e.sourceDoc) p.doc = e.sourceDoc;
  if (e.sourceKind === 'retailer') p.r = true;
  if (e.sourceKind === 'archive') p.a = true;
  if (e.notes) p.note = e.notes;
  return p;
}

const fitsKind = (p: SpeakerPick, kind: PickKind) => (kind === 'sub' ? p.t === 'sub' : p.t !== 'sub');
const byText = (a: string, b: string) => a.localeCompare(b, 'de', { numeric: true, sensitivity: 'base' });

/** Hersteller mit mindestens einem passenden Modell, alphabetisch. */
export function manufacturersOf(list: readonly SpeakerPick[], kind: PickKind): string[] {
  return [...new Set(list.filter((p) => fitsKind(p, kind)).map((p) => p.m))].sort(byText);
}

/** Modelle eines Herstellers: aktuelle zuerst, dann ausgelaufene, jeweils nach Name (Zahlen natürlich sortiert). */
export function modelsOf(list: readonly SpeakerPick[], manufacturer: string, kind: PickKind): SpeakerPick[] {
  return list
    .filter((p) => p.m === manufacturer && fitsKind(p, kind))
    .sort((a, b) => Number(!!a.d) - Number(!!b.d) || byText(a.n, b.n));
}

export interface ApplyResult {
  spec: LevelGroupSpec;
  /** Werte, die der Hersteller nicht nennt – bleiben wie vorher und sollten geprüft werden */
  missing: ('basis' | 'impedance')[];
}

/** Übernimmt Empfindlichkeit, Bezug und Impedanz. Verstärkerleistung bleibt (gehört zum Verstärker, nicht zum Lautsprecher). */
export function applySpeaker(spec: LevelGroupSpec, p: SpeakerPick): ApplyResult {
  const missing: ApplyResult['missing'] = [];
  if (p.b === null) missing.push('basis');
  if (p.i === null) missing.push('impedance');
  return {
    spec: { ...spec, sens: p.s, basis: p.b ?? spec.basis, impedance: p.i ?? spec.impedance, modelId: p.id },
    missing,
  };
}

/** true, wenn die Werte noch zum gewählten Modell passen (sonst wurden sie von Hand geändert). */
export function matchesPick(spec: LevelGroupSpec, p: SpeakerPick): boolean {
  return spec.sens === p.s && (p.b === null || spec.basis === p.b) && (p.i === null || spec.impedance === p.i);
}
