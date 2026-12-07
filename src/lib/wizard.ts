/**
 * Assistent „Kino planen“: Vorschläge für Einsteiger und Zusammenfassung aller Rechner.
 * Reine Funktionen, keine eigenen Formeln außer den Vorschlagsregeln – die Bewertung kommt aus den Rechnern 1–4.
 */
import type { RoomModel, Subwoofer } from './room';
import { ANGLE_LIMITS_DEG, isScope, projectedImage, screenGeometry, throwRange } from './screen';
import { computeScreen } from './screen-calc';
import { computeSpeakers } from './speakers-calc';
import { computeLevels, subLevels } from './levels';
import { bassSources, computeModes, seatPoint } from './modes-calc';
import { speedOfSound } from './modes';
import type { Status } from './speakers';

/** Vorschlag Bildbreite: Blickwinkel 36° vom Hauptsitzplatz (Wert von THX, dort vom entferntesten Sitz; eigene Festlegung: Bezug MLP). */
export const SUGGEST_ANGLE_DEG = ANGLE_LIMITS_DEG.thx;

/**
 * Bildbreite für den Blickwinkel α im Sitzabstand d:  b = 2 · d · tan(α / 2).
 * Begrenzt auf die Raumbreite und auf die Höhe zwischen Bildunterkante und Decke (Bildhöhe = b / Seitenverhältnis).
 */
export function suggestScreenWidth(m: RoomModel, angleDeg = SUGGEST_ANGLE_DEG): { width: number; ideal: number; limited: boolean } {
  const ideal = 2 * m.seat.distance * Math.tan((angleDeg * Math.PI) / 360);
  const maxByHeight = Math.max(0, m.room.height - m.screen.bottomEdge) * m.screen.aspect;
  const max = Math.min(m.room.width, maxByHeight);
  const width = Math.min(ideal, max);
  return { width, ideal, limited: ideal > max + 1e-9 };
}

/**
 * Vorschlag Beamer-Abstand: Mitte des Bereichs, in dem der Zoom das Bild füllt und der Beamer noch im Raum steht
 * (Leinwandebene bis Rückwand). null = kein solcher Bereich (Zoombereich passt nicht in den Raum).
 */
export function suggestProjectorDistance(m: RoomModel): { distance: number; min: number; max: number } | null {
  const geo = screenGeometry(m.screen.width, m.screen.aspect);
  const method = isScope(m.screen.aspect) ? m.projector.scopeMethod : 'zoom';
  const img = projectedImage(geo, m.screen.aspect, method);
  const t = throwRange(m.projector.throwMin, m.projector.throwMax, img.throwWidth);
  const min = Math.max(t.min, 0.1);
  const max = Math.min(t.max, m.room.length - m.screen.wallGap);
  if (min > max + 1e-9) return null;
  return { distance: (min + max) / 2, min, max };
}

/** Abstand Sub-Membran ↔ Wand für die Schnellauswahl (Annahme, kein Normwert). */
export const SUB_WALL_GAP = 0.3;
const SUB_Z = 0.25;

export type SubPresetId = 'frontCorner' | 'frontMid' | 'frontBack' | 'fourMid' | 'fourCorners';
export const SUB_PRESET_IDS: readonly SubPresetId[] = ['frontCorner', 'frontMid', 'frontBack', 'fourMid', 'fourCorners'];

/** Aufstellungen der Schnellauswahl (Rechner 2). Koordinaten wie im Raummodell: ab Stirnwand, ab linker Wand. */
export function subPreset(id: SubPresetId, room: { length: number; width: number }): Subwoofer[] {
  const { length: L, width: W } = room;
  const g = SUB_WALL_GAP;
  const s = (x: number, y: number): Subwoofer => ({ x, y, z: SUB_Z });
  switch (id) {
    case 'frontCorner':
      return [s(g, g)];
    case 'frontMid':
      return [s(g, W / 2)];
    case 'frontBack':
      return [s(g, W / 2), s(L - g, W / 2)];
    case 'fourMid':
      return [s(g, W / 2), s(L - g, W / 2), s(L / 2, g), s(L / 2, W - g)];
    case 'fourCorners':
      return [s(g, g), s(g, W - g), s(L - g, g), s(L - g, W - g)];
  }
}

const WORST: Record<Status, number> = { ok: 0, warn: 1, bad: 2 };
const worstOf = (...s: Status[]): Status => s.reduce((a, b) => (WORST[b] > WORST[a] ? b : a), 'ok');

/**
 * Ampel je Schritt für die Übersicht. Grenzen und Bewertungen stammen unverändert aus den Rechnern.
 * Bass bekommt keine Ampel: Rechner 2 zeigt Werte zum Vergleichen, aber keine Grenze für „gut“.
 */
export function wizardSummary(m: RoomModel) {
  const scr = computeScreen(m);
  const sp = computeSpeakers(m);
  const lv = computeLevels(m, sp);
  const modes = computeModes(m);
  const sub = subLevels(m, bassSources(m, speedOfSound(m.acoustics.temperatureC)), seatPoint(m));

  const brightness: Status = scr.brightness === 'dim' ? 'bad' : 'ok';
  const throwS: Status = scr.throwStatus === 'ok' ? 'ok' : 'bad';
  const angle: Status = scr.angleRating === 'narrow' || scr.angleRating === 'wide' ? 'warn' : 'ok';
  const shiftList = [scr.shift.vStatus, scr.shift.hStatus];
  const shift: Status = shiftList.includes('outside') ? 'bad' : shiftList.includes('unknown') ? 'warn' : 'ok';
  const sight: Status = sp.sightlines.reduce<Status>((a, x) => worstOf(a, Number.isFinite(x.c) ? x.status : 'bad'), 'ok');
  const room: Status = scr.issues.length ? 'bad' : 'ok';
  const speakers: Status = sp.counts.bad || sp.outside.length ? 'bad' : sp.counts.warn ? 'warn' : 'ok';
  const levelRows = [...lv.rows.map((r) => r.status), ...(sub.count ? [sub.status] : [])];
  const levels: Status = worstOf(...levelRows);

  return {
    screen: scr,
    speakersResult: sp,
    levelsResult: lv,
    modes,
    sub,
    status: {
      room: worstOf(room, sight),
      screen: worstOf(brightness, throwS, angle, shift),
      speakers,
      levels,
    },
    detail: { brightness, throw: throwS, angle, shift, sight, room, speakers, levels },
  };
}
export type WizardSummary = ReturnType<typeof wizardSummary>;
