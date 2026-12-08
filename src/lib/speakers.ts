/**
 * Lautsprecher-Planer (Dolby Atmos Home und Auro-3D) – reine Funktionen.
 *
 * Werte Dolby: data/speaker-guidelines.json (freigegeben 2026-11-04, Quellen in docs/dolby-lautsprecherwinkel.md).
 * Werte Auro-3D: data/auro-guidelines.json (freigegeben 2026-11-26, Quelle in docs/auro-lautsprecherwinkel.md).
 * Auro-Höhenlautsprecher hängen an der Wand über der unteren Ebene: gleicher Azimut, echte Elevation 30° (25–40°).
 * Koordinaten wie bei Subs: x ab Stirnwand, y ab linker Wand, z Höhe. MLP = Hauptsitzplatz.
 *
 * Konventionen (wie in den Dolby-Unterlagen):
 *  Azimut: Draufsicht, 0° = Richtung Leinwandmitte, negativ = links, positiv = rechts.
 *  Elevation: Seitenansicht (Projektion auf die Längsachse), 0° = waagerecht nach vorn,
 *             90° = senkrecht über dem Kopf, 180° = waagerecht nach hinten.
 */
import guidelines from '../../data/speaker-guidelines.json';
import auro from '../../data/auro-guidelines.json';
import { AURO_LAYOUTS, SPEAKER_IDS, type SpeakerId, type SpeakerLayout, type SpeakerPos } from './room';
import { degToRad, radToDeg } from './units';
import { ceilingAt, type RoomShape } from './shape';

export interface Range {
  min: number;
  max: number;
}

type GuidelineKey = keyof typeof guidelines.channels;

/** Welcher Kanal in welchem Layout gegen welche Dolby-Vorgabe geprüft wird. */
export const LAYOUT_CHANNELS: Record<SpeakerLayout, SpeakerId[]> = {
  '5.1': ['L', 'C', 'R', 'Ls', 'Rs'],
  '5.1.2': ['L', 'C', 'R', 'Ls', 'Rs', 'Ltm', 'Rtm'],
  '5.1.4': ['L', 'C', 'R', 'Ls', 'Rs', 'Ltf', 'Rtf', 'Ltr', 'Rtr'],
  '7.1': ['L', 'C', 'R', 'Ls', 'Rs', 'Lrs', 'Rrs'],
  '7.1.2': ['L', 'C', 'R', 'Ls', 'Rs', 'Lrs', 'Rrs', 'Ltm', 'Rtm'],
  '7.1.4': ['L', 'C', 'R', 'Ls', 'Rs', 'Lrs', 'Rrs', 'Ltf', 'Rtf', 'Ltr', 'Rtr'],
  '9.1.2': ['L', 'C', 'R', 'Lw', 'Rw', 'Ls', 'Rs', 'Lrs', 'Rrs', 'Ltm', 'Rtm'],
  '9.1.4': ['L', 'C', 'R', 'Lw', 'Rw', 'Ls', 'Rs', 'Lrs', 'Rrs', 'Ltf', 'Rtf', 'Ltr', 'Rtr'],
  '9.1.6': ['L', 'C', 'R', 'Lw', 'Rw', 'Ls', 'Rs', 'Lrs', 'Rrs', 'Ltf', 'Rtf', 'Ltm', 'Rtm', 'Ltr', 'Rtr'],
  // Auro-3D (A Tabelle 1, S. 11). Lb/Rb heißen hier wie bei Dolby Lrs/Rrs.
  'Auro 9.1': ['L', 'C', 'R', 'Ls', 'Rs', 'HL', 'HR', 'HLs', 'HRs'],
  'Auro 10.1': ['L', 'C', 'R', 'Ls', 'Rs', 'HL', 'HR', 'HLs', 'HRs', 'T'],
  'Auro 11.1': ['L', 'C', 'R', 'Ls', 'Rs', 'HL', 'HR', 'HC', 'HLs', 'HRs', 'T'],
  'Auro 11.1 (7.1)': ['L', 'C', 'R', 'Ls', 'Rs', 'Lrs', 'Rrs', 'HL', 'HR', 'HLs', 'HRs'],
  'Auro 13.1': ['L', 'C', 'R', 'Ls', 'Rs', 'Lrs', 'Rrs', 'HL', 'HR', 'HC', 'HLs', 'HRs', 'T'],
};

export const isAuro = (layout: SpeakerLayout): boolean => (AURO_LAYOUTS as readonly string[]).includes(layout);
export type SpeakerFormat = 'dolby' | 'auro';
export const formatOf = (layout: SpeakerLayout): SpeakerFormat => (isAuro(layout) ? 'auro' : 'dolby');

export type SpeakerGroup = 'front' | 'wide' | 'surround' | 'rear' | 'overhead';

export interface ChannelRule {
  id: SpeakerId;
  group: SpeakerGroup;
  /**
   * 'azimuth' für Ohrhöhe, 'elevation' für Decke (Elevation in der Seitenansicht wie bei Dolby),
   * 'height' für Auro-Höhenlautsprecher an der Wand (echte Elevation über der Waagerechten, zusätzlich Azimut geprüft)
   */
  measure: 'azimuth' | 'elevation' | 'height';
  side: -1 | 0 | 1;
  /** Dolby-Bereich (Betrag beim Azimut) */
  range: Range;
  /** für die automatische Platzierung */
  target: number;
  /** erweiterter Gelb-Bereich, falls in den Quellen ausdrücklich genannt (L/R: G Abb. 3) */
  extended?: Range;
  /** nur 'height': Azimut-Bereich und Ziel-Azimut (wie die Lautsprecher darunter) */
  azRange?: Range;
  azTarget?: number;
  source: GuidelineKey | AuroKey;
}

type AuroKey = keyof typeof auro.channels;
const ac = (k: AuroKey) => auro.channels[k] as { azimuth?: { min?: number; max?: number; ideal: number }; elevation?: { min: number; max: number; ideal: number } };
const rangeOf = (a: { min?: number; max?: number; ideal: number }): Range => ({ min: a.min ?? a.ideal, max: a.max ?? a.ideal });

/** Auro-3D: Bereich min–max aus Tabelle 3 = grün, Ziel = Nennwert. */
function auroRule(id: SpeakerId): ChannelRule {
  const side: -1 | 0 | 1 = id === 'C' || id === 'HC' || id === 'T' ? 0 : id.startsWith('L') || id === 'HL' || id === 'HLs' ? -1 : 1;
  const az = (key: AuroKey, group: SpeakerGroup): ChannelRule => {
    const a = ac(key).azimuth!;
    return { id, group, measure: 'azimuth', side, range: rangeOf(a), target: a.ideal, source: key };
  };
  const height = (key: AuroKey): ChannelRule => {
    const a = ac(key).azimuth!;
    const e = ac(key).elevation!;
    return { id, group: 'overhead', measure: 'height', side, range: { min: e.min, max: e.max }, target: e.ideal, azRange: rangeOf(a), azTarget: a.ideal, source: key };
  };
  switch (id) {
    case 'L':
    case 'R':
      return az('LR', 'front');
    case 'C':
      return az('C', 'front');
    case 'Ls':
    case 'Rs':
      return az('LsRs', 'surround');
    case 'Lrs':
    case 'Rrs':
      return az('LbRb', 'rear');
    case 'HL':
    case 'HR':
      return height('HLHR');
    case 'HC':
      return height('HC');
    case 'HLs':
    case 'HRs':
      return height('HLsHRs');
    case 'T': {
      const e = ac('T').elevation!;
      return { id, group: 'overhead', measure: 'elevation', side: 0, range: { min: e.min, max: e.max }, target: e.ideal, source: 'T' };
    }
    default:
      throw new Error(`Kanal ${id} gibt es bei Auro-3D nicht`);
  }
}

const ch = (k: GuidelineKey) => guidelines.channels[k] as { azimuth?: { min?: number; max?: number; ideal?: number }; elevation?: { min: number; max: number; ideal: number }; tolerance?: Range };

/** Regel für einen Kanal im gewählten Layout. */
export function channelRule(id: SpeakerId, layout: SpeakerLayout): ChannelRule {
  if (isAuro(layout)) return auroRule(id);
  const side: -1 | 0 | 1 = id === 'C' ? 0 : id.startsWith('L') ? -1 : 1;
  const az = (key: GuidelineKey, group: SpeakerGroup, extended?: Range): ChannelRule => {
    const a = ch(key).azimuth!;
    const range = { min: a.min ?? a.ideal ?? 0, max: a.max ?? a.ideal ?? 0 };
    return { id, group, measure: 'azimuth', side, range, target: (range.min + range.max) / 2, extended, source: key };
  };
  const el = (key: GuidelineKey): ChannelRule => {
    const e = ch(key).elevation!;
    return { id, group: 'overhead', measure: 'elevation', side, range: { min: e.min, max: e.max }, target: e.ideal, source: key };
  };
  switch (id) {
    case 'C':
      return az('C', 'front');
    case 'L':
    case 'R':
      return az('LR', 'front', ch('LR').tolerance);
    case 'Lw':
    case 'Rw':
      return az('LwRw', 'wide');
    case 'Ls':
    case 'Rs':
      return az(layout === '5.1' ? 'LsRs_5.1' : layout.startsWith('5.1.') ? 'LsRs_5.1.x' : 'LsRs_7plus', 'surround');
    case 'Lrs':
    case 'Rrs':
      return az('LrsRrs', 'rear');
    case 'Ltf':
    case 'Rtf':
      return el('Ltf');
    case 'Ltr':
    case 'Rtr':
      return el('Ltr');
    case 'Ltm':
    case 'Rtm':
      return el(layout.endsWith('.6') ? 'Ltm_6' : 'Ltm_2');
    default:
      throw new Error(`Kanal ${id} gibt es bei Dolby Atmos nicht`);
  }
}

/* ---------- Winkel ---------- */

/** Azimut in Grad: 0 = Leinwand, negativ links, positiv rechts, ±180 hinten. */
export function azimuthDeg(mlp: SpeakerPos, p: SpeakerPos): number {
  const forward = mlp.x - p.x; // Richtung Leinwand positiv
  const right = p.y - mlp.y;
  return radToDeg(Math.atan2(right, forward));
}

/** Elevation in der Seitenansicht: 0 = vorn waagerecht, 90 = senkrecht oben, 180 = hinten waagerecht. */
export function elevationDeg(mlp: SpeakerPos, p: SpeakerPos): number {
  const forward = mlp.x - p.x;
  const up = p.z - mlp.z;
  return radToDeg(Math.atan2(up, forward));
}

/** Echte Elevation: Winkel über der Waagerechten, unabhängig von der Richtung (Auro-3D). */
export function trueElevationDeg(mlp: SpeakerPos, p: SpeakerPos): number {
  return radToDeg(Math.atan2(p.z - mlp.z, Math.hypot(p.x - mlp.x, p.y - mlp.y)));
}

export const distance3d = (a: SpeakerPos, b: SpeakerPos): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/* ---------- Ampel ---------- */

export type Status = 'ok' | 'warn' | 'bad';

/** Eigene Festlegung (keine Dolby-Vorgabe): bis 10° außerhalb = Gelb, darüber Rot. */
export const YELLOW_MARGIN_DEG = 10;

export function rate(value: number, range: Range, extended?: Range): Status {
  if (value >= range.min - 1e-9 && value <= range.max + 1e-9) return 'ok';
  const lo = Math.min(range.min, extended?.min ?? range.min) - YELLOW_MARGIN_DEG;
  const hi = Math.max(range.max, extended?.max ?? range.max);
  const hiYellow = extended ? hi : hi + YELLOW_MARGIN_DEG;
  return value >= lo && value <= hiYellow ? 'warn' : 'bad';
}

/* ---------- Automatische Platzierung ---------- */

export interface PlacementInput {
  room: { length: number; width: number; height: number };
  mlp: SpeakerPos;
  /** x-Ebene der Frontlautsprecher (hinter AT-Leinwand bzw. an der Stirnwand) */
  frontPlaneX: number;
  /** Höhe der Ohrhöhen-Lautsprecher */
  listenerZ: number;
  /** Abstand der Lautsprecher-Mitte zur Wand */
  inset: number;
  /** Raumform (Schrägen, Aussparungen); fehlt sie, gilt der Quader */
  shape?: RoomShape;
}

const hasShape = (i: PlacementInput): i is PlacementInput & { shape: RoomShape } =>
  !!i.shape && (i.shape.slopes.length > 0 || i.shape.cutouts.length > 0);

/** Platz für einen Lautsprecher: nicht näher als `inset` an einer Aussparung, Mitte mindestens `inset` unter der Decke. */
function fitsAt(i: PlacementInput & { shape: RoomShape }, x: number, y: number, z: number): boolean {
  const g = i.inset;
  if (i.shape.cutouts.some((c) => x > c.x - g && x < c.x + c.length + g && y > c.y - g && y < c.y + c.width + g)) return false;
  return z + g <= ceilingAt(i.room, i.shape, x, y) + 1e-9;
}

/**
 * Letzter freier Punkt auf dem Strahl p(t) zwischen t = 0 und tMax: in 1-cm-Schritten nach außen,
 * dann per Halbierung auf 1 mm genau. Ist schon der Start nicht frei, bleibt das Ergebnis bei tMax.
 */
function lastFree(tMax: number, free: (t: number) => boolean): number {
  if (!free(0)) return tMax;
  const step = 0.01;
  let ok = 0;
  for (let t = step; t < tMax; t += step) {
    if (!free(t)) {
      let lo = ok;
      let hi = t;
      while (hi - lo > 0.001) {
        const mid = (lo + hi) / 2;
        if (free(mid)) lo = mid;
        else hi = mid;
      }
      return lo;
    }
    ok = t;
  }
  return free(tMax) ? tMax : ok;
}

/**
 * Ohrhöhen-Lautsprecher: Schnittpunkt des Strahls vom MLP unter dem Ziel-Azimut
 * mit Frontebene, Seitenwänden oder Rückwand (jeweils um `inset` nach innen versetzt).
 */
export function placeOnWalls(az: number, i: PlacementInput): SpeakerPos {
  const a = degToRad(az);
  const dx = -Math.cos(a); // Richtung x (zur Leinwand negativ)
  const dy = Math.sin(a);
  const ts: number[] = [];
  if (dx < -1e-9) ts.push((i.frontPlaneX - i.mlp.x) / dx);
  if (dx > 1e-9) ts.push((i.room.length - i.inset - i.mlp.x) / dx);
  if (dy < -1e-9) ts.push((i.inset - i.mlp.y) / dy);
  if (dy > 1e-9) ts.push((i.room.width - i.inset - i.mlp.y) / dy);
  let t = Math.max(0, Math.min(...ts.filter((v) => v >= 0)));
  // Raumform: vor der ersten Schräge (Kopf zu niedrig) oder Aussparung auf dem Weg stehen bleiben
  if (hasShape(i)) {
    const sh = i;
    t = lastFree(t, (q) => fitsAt(sh, i.mlp.x + dx * q, i.mlp.y + dy * q, i.listenerZ));
  }
  return { x: i.mlp.x + dx * t, y: i.mlp.y + dy * t, z: i.listenerZ };
}

/**
 * Overhead an der Decke: Elevation in der Seitenansicht bestimmt x,
 * seitlich wie L/R bei ±30° (G S. 7), innerhalb des Raums.
 */
export function placeOverhead(elev: number, side: -1 | 0 | 1, i: PlacementInput): SpeakerPos {
  const z = i.room.height;
  const up = z - i.mlp.z;
  const x = Math.abs(elev - 90) < 1e-9 ? i.mlp.x : i.mlp.x - up / Math.tan(degToRad(elev));
  const lateral = Math.tan(degToRad(30)) * Math.max(0, i.mlp.x - i.frontPlaneX);
  const y = Math.min(i.room.width - i.inset, Math.max(i.inset, i.mlp.y + side * lateral));
  const xBox = Math.min(i.room.length - i.inset, Math.max(i.inset, x));
  if (!hasShape(i)) return { x: xBox, y, z };
  // Raumform: vom MLP unter der Elevation nach vorn (bzw. hinten) gehen, bis der Strahl die (schräge) Decke trifft
  const sh = i;
  const tan = Math.tan(degToRad(elev));
  const dir = Math.abs(elev - 90) < 1e-9 ? 0 : elev < 90 ? -1 : 1;
  const zAt = (xx: number) => (dir === 0 ? Infinity : i.mlp.z + (i.mlp.x - xx) * tan);
  const below = (q: number) => zAt(i.mlp.x + dir * q) < ceilingAt(i.room, sh.shape, i.mlp.x + dir * q, y);
  const q = dir === 0 || !below(0) ? 0 : lastFree(Math.abs(xBox - i.mlp.x), below);
  const xs = i.mlp.x + dir * q;
  return { x: xs, y, z: ceilingAt(i.room, sh.shape, xs, y) };
}

/**
 * Auro-Höhenlautsprecher: an der Wand über dem Lautsprecher darunter (gleicher Azimut), so hoch, dass die echte
 * Elevation dem Ziel entspricht. Reicht die Decke nicht, sitzt er knapp unter der Decke – die Ampel zeigt dann den kleineren Winkel.
 */
export function placeHeight(az: number, elev: number, i: PlacementInput): SpeakerPos {
  const base = placeOnWalls(az, i);
  const horiz = Math.hypot(base.x - i.mlp.x, base.y - i.mlp.y);
  const z = i.mlp.z + horiz * Math.tan(degToRad(elev));
  const top = i.shape ? ceilingAt(i.room, i.shape, base.x, base.y) : i.room.height;
  return { x: base.x, y: base.y, z: Math.min(top - i.inset, z) };
}

export function autoPlace(rule: ChannelRule, i: PlacementInput): SpeakerPos {
  // Dolby-Decke: ohne Seite (nur Auro-Top) mittig über dem Platz
  if (rule.measure === 'elevation') return placeOverhead(rule.target, rule.id === 'T' ? 0 : rule.side === 0 ? 1 : rule.side, i);
  if (rule.measure === 'height') return placeHeight(rule.side * (rule.azTarget ?? 0), rule.target, i);
  return placeOnWalls(rule.side * rule.target, i);
}

/** Partner auf der anderen Seite (Ltf ↔ Rtf, HL ↔ HR, HLs ↔ HRs); Mitte (C, HC, T) bleibt. */
export function mirrorId(id: SpeakerId): SpeakerId {
  const m = id.startsWith('HL') ? 'HR' + id.slice(2) : id.startsWith('HR') ? 'HL' + id.slice(2) : id.startsWith('L') ? 'R' + id.slice(1) : id.startsWith('R') ? 'L' + id.slice(1) : id;
  return (SPEAKER_IDS as readonly string[]).includes(m) ? (m as SpeakerId) : id;
}
