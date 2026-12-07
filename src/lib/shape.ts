/**
 * Raumform (ab Raummodell v12): Quader mit Dachschrägen und ausgesparten Bereichen.
 * Koordinaten wie bei Subs/Lautsprechern: x ab Stirnwand (Leinwandwand), y ab linker Wand, z Höhe.
 * Die Raummaße (room.length/width/height) sind die äußersten Maße; Schrägen und Aussparungen nehmen davon etwas weg.
 */
import type { RoomModel } from './room';

export type SlopeSide = 'left' | 'right' | 'front' | 'back';
export const SLOPE_SIDES: readonly SlopeSide[] = ['left', 'right', 'front', 'back'];

/** Dachschräge an einer Wand: an der Wand `knee` hoch (Kniestock), volle Raumhöhe ab `depth` Abstand von der Wand. */
export interface Slope {
  side: SlopeSide;
  knee: number;
  depth: number;
}

/** Ausgesparter Bereich im Grundriss über die volle Höhe (Ecke für L-Form, Schacht, Säule), Lage ab Stirnwand/linker Wand. */
export interface Cutout {
  x: number;
  y: number;
  length: number;
  width: number;
}

export interface RoomShape {
  slopes: Slope[];
  cutouts: Cutout[];
}

export const MAX_CUTOUTS = 3;
export const EMPTY_SHAPE: RoomShape = { slopes: [], cutouts: [] };

/** Abstand eines Punkts im Grundriss zur Wand der Schräge. */
function distToWall(side: SlopeSide, x: number, y: number, room: { length: number; width: number }): number {
  switch (side) {
    case 'left':
      return y;
    case 'right':
      return room.width - y;
    case 'front':
      return x;
    case 'back':
      return room.length - x;
  }
}

type Dims = { length: number; width: number; height: number };

/** Deckenhöhe über dem Punkt (x, y): linear von Kniestock bis volle Höhe, bei mehreren Schrägen die niedrigste. */
export function ceilingAt(room: Dims, shape: RoomShape, x: number, y: number): number {
  let h = room.height;
  for (const s of shape.slopes) {
    const d = distToWall(s.side, x, y, room);
    if (d < s.depth) h = Math.min(h, s.knee + ((room.height - s.knee) * Math.max(0, d)) / s.depth);
  }
  return h;
}

/** Liegt (x, y) in einer Aussparung? (Rand zählt nicht dazu.) */
export const inCutout = (shape: RoomShape, x: number, y: number): boolean =>
  shape.cutouts.some((c) => x > c.x + 1e-9 && x < c.x + c.length - 1e-9 && y > c.y + 1e-9 && y < c.y + c.width - 1e-9);

/** Liegt der Punkt im Raum (Luft)? `tol` erlaubt Punkte knapp an Wand oder Decke. */
export function insideRoom(room: Dims, shape: RoomShape, p: { x: number; y: number; z: number }, tol = 1e-6): boolean {
  if (p.x < -tol || p.y < -tol || p.z < -tol || p.x > room.length + tol || p.y > room.width + tol) return false;
  if (inCutout(shape, p.x, p.y)) return false;
  return p.z <= ceilingAt(room, shape, p.x, p.y) + tol;
}

/** Raum ohne Schräge und Aussparung → die Formel für Quader gilt. */
export const isBox = (m: Pick<RoomModel, 'shape'>): boolean => m.shape.slopes.length === 0 && m.shape.cutouts.length === 0;

/**
 * Grundfläche und Luftvolumen, numerisch auf einem 5-cm-Raster (genau genug für die Anzeige).
 */
export function shapeArea(room: Dims, shape: RoomShape, step = 0.05): { floor: number; volume: number } {
  const nx = Math.max(1, Math.round(room.length / step));
  const ny = Math.max(1, Math.round(room.width / step));
  const hx = room.length / nx;
  const hy = room.width / ny;
  let floor = 0;
  let volume = 0;
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++) {
      const x = (i + 0.5) * hx;
      const y = (j + 0.5) * hy;
      if (inCutout(shape, x, y)) continue;
      floor += hx * hy;
      volume += hx * hy * ceilingAt(room, shape, x, y);
    }
  return { floor, volume };
}

const num = (v: unknown, def: number, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Bereinigt die Raumform: je Wand höchstens eine Schräge, höchstens MAX_CUTOUTS Aussparungen, Werte im Raum. */
export function sanitizeShape(v: unknown, room: Dims): RoomShape {
  const o = obj(v);
  const slopes: Slope[] = [];
  for (const raw of Array.isArray(o.slopes) ? o.slopes : []) {
    const s = obj(raw);
    if (!(SLOPE_SIDES as readonly string[]).includes(s.side as string)) continue;
    const side = s.side as SlopeSide;
    if (slopes.some((x) => x.side === side)) continue;
    const span = side === 'left' || side === 'right' ? room.width : room.length;
    slopes.push({ side, knee: num(s.knee, 1.2, 0, room.height), depth: num(s.depth, 1.5, 0.1, span) });
  }
  const cutouts: Cutout[] = [];
  for (const raw of (Array.isArray(o.cutouts) ? o.cutouts : []).slice(0, MAX_CUTOUTS)) {
    const c = obj(raw);
    const x = num(c.x, 0, 0, room.length);
    const y = num(c.y, 0, 0, room.width);
    cutouts.push({ x, y, length: num(c.length, 1, 0.1, room.length - x), width: num(c.width, 1, 0.1, room.width - y) });
  }
  return { slopes, cutouts };
}
