/** Fasst Rechner 3 (Lautsprecher-Planer) für ein Raummodell zusammen. */
import guidelines from '../../data/speaker-guidelines.json';
import type { RoomModel, SpeakerId, SpeakerPos } from './room';
import { seatPoint } from './modes-calc';
import { speedOfSound } from './modes';
import { LAYOUT_CHANNELS, autoPlace, azimuthDeg, channelRule, distance3d, elevationDeg, isAuro, rate, trueElevationDeg, type ChannelRule, type Status } from './speakers';
import { ceilingAt, insideRoom, type RoomShape, type SlopeSide } from './shape';
import { SURFACES, reflectionDelay, reflectionPoint, seatPositions, sightlines, surfaceAxes, surfacePlane, type Seat } from './seating';

const WORST: Record<Status, number> = { ok: 0, warn: 1, bad: 2 };

/** Bewertung eines Lautsprechers von einem bestimmten Platz aus. */
export function evaluateFrom(rule: ChannelRule, listener: SpeakerPos, pos: SpeakerPos) {
  const azimuth = azimuthDeg(listener, pos);
  const distance = distance3d(listener, pos);
  if (rule.measure === 'height') {
    // Auro-Höhenlautsprecher: echte Elevation und Azimut müssen beide passen, es zählt die schlechtere Bewertung
    const elevation = trueElevationDeg(listener, pos);
    const sEl = rate(elevation, rule.range);
    const sAz = rate(Math.abs(azimuth), rule.azRange!);
    return { azimuth, elevation, value: elevation, status: WORST[sAz] > WORST[sEl] ? sAz : sEl, distance };
  }
  const elevation = elevationDeg(listener, pos);
  const value = rule.measure === 'azimuth' ? Math.abs(azimuth) : elevation;
  return { azimuth, elevation, value, status: rate(value, rule.range, rule.extended), distance };
}

export const SPEAKER_INSET = 0.15;
/** Abstand der Lautsprecher zum Bildrand ohne AT-Tuch (eigene Festlegung). */
export const SCREEN_EDGE_GAP = 0.15;

/**
 * Ohne akustisch transparentes Tuch: L/R in der Leinwandebene so weit außen, dass sie mindestens SCREEN_EDGE_GAP neben dem
 * Bildrand stehen (Dolby-Richtung bleibt, wenn sie schon außerhalb liegt); C mittig unter der Leinwand, bei zu wenig Platz darüber.
 */
export function placeFrontWithoutAt(id: SpeakerId, auto: SpeakerPos, m: RoomModel): SpeakerPos {
  const W = m.room.width;
  const yc = W / 2;
  const half = m.screen.width / 2;
  const x = Math.max(SPEAKER_INSET, m.screen.wallGap);
  if (id === 'C') {
    const bottom = m.screen.bottomEdge;
    const top = bottom + m.screen.width / m.screen.aspect;
    const below = bottom - SCREEN_EDGE_GAP;
    const z = below >= 0.3 ? below : Math.min(m.room.height - SPEAKER_INSET, top + SCREEN_EDGE_GAP);
    return { x, y: yc, z };
  }
  const side = auto.y < yc ? -1 : 1;
  const need = half + SCREEN_EDGE_GAP;
  const off = Math.max(Math.abs(auto.y - yc), need);
  const y = Math.min(W - SPEAKER_INSET, Math.max(SPEAKER_INSET, yc + side * off));
  return { x, y, z: auto.z };
}
/** Lautsprecher näher als das an einer Fläche gelten als dort montiert (eigene Festlegung, ≈ 2 × Wandabstand der Automatik). */
export const REFLECTION_MIN_GAP = 0.3;

export interface SpeakerResult {
  id: SpeakerId;
  rule: ChannelRule;
  pos: SpeakerPos;
  manual: boolean;
  azimuth: number;
  elevation: number;
  /** geprüfter Wert: |Azimut| bzw. Elevation */
  value: number;
  status: Status;
  distance: number;
}

export interface Reflection {
  id: SpeakerId;
  group: ChannelRule['group'];
  surface: (typeof SURFACES)[number];
  /** gesetzt, wenn der Punkt auf einer Dachschräge liegt (surface ist dann 'ceiling') */
  slope?: SlopeSide;
  point: SpeakerPos;
  /** Umweg gegenüber dem Direktschall in m */
  extra: number;
  /** Bereich über alle Plätze in den beiden Flächen-Achsen (bei Schrägen: x und y) */
  area: { a: { min: number; max: number }; b: { min: number; max: number } };
  /** nur bei Schrägen: Höhenbereich */
  zSpan?: { min: number; max: number };
}

/**
 * Erstreflexion an einer Dachschräge (Spiegelquellen-Verfahren wie an den ebenen Flächen).
 * Ebene der Schräge in der Schnittebene (u = Abstand zur Wand, z): durch (0 | Kniestock) und (Tiefe | Raumhöhe).
 * Normale in den Raum: n = (H − Kniestock, −Tiefe) / Länge. Der Hörer wird an der Ebene gespiegelt, die Verbindung
 * Lautsprecher → Spiegelbild schneidet die Ebene im Reflexionspunkt. Gültig nur, wenn der Punkt auf der Schräge liegt
 * (0 ≤ u ≤ Tiefe, dort ist sie die Decke) und nicht in einer Aussparung.
 */
export function slopeReflection(spk: SpeakerPos, lis: SpeakerPos, sl: { side: SlopeSide; knee: number; depth: number }, room: { length: number; width: number; height: number }, shape: RoomShape): SpeakerPos | null {
  const H = room.height;
  const len = Math.hypot(H - sl.knee, sl.depth);
  if (len < 1e-9) return null;
  const nu = (H - sl.knee) / len;
  const nz = -sl.depth / len;
  const u = (q: SpeakerPos) => (sl.side === 'left' ? q.y : sl.side === 'right' ? room.width - q.y : sl.side === 'front' ? q.x : room.length - q.x);
  const dist = (q: SpeakerPos) => u(q) * nu + (q.z - sl.knee) * nz;
  const ds = dist(spk);
  const dl = dist(lis);
  if (ds < REFLECTION_MIN_GAP || dl <= 0) return null;
  const t = ds / (ds + dl);
  const p = { x: spk.x + (lis.x - spk.x) * t, y: spk.y + (lis.y - spk.y) * t, z: spk.z + (lis.z - spk.z) * t };
  // auf der Ebene: z aus u bestimmen (t ist für Lautsprecher → Spiegelbild, nicht → Hörer; daher aus der Spiegelung neu rechnen)
  const mirror = { u: u(lis) - 2 * dl * nu, z: lis.z - 2 * dl * nz };
  const pu = u(spk) + (mirror.u - u(spk)) * t;
  const pz = spk.z + (mirror.z - spk.z) * t;
  // die Koordinate längs der Wand ändert sich bei der Spiegelung nicht → aus p übernehmen
  const along = sl.side === 'left' || sl.side === 'right' ? { y: sl.side === 'left' ? pu : room.width - pu, x: p.x } : { x: sl.side === 'front' ? pu : room.length - pu, y: p.y };
  const q = { x: along.x, y: along.y, z: pz };
  if (pu < -1e-6 || pu > sl.depth + 1e-6) return null;
  if (q.x < 0 || q.x > room.length || q.y < 0 || q.y > room.width) return null;
  // dort muss diese Schräge die Decke sein (keine andere niedriger) und keine Aussparung liegen
  if (Math.abs(ceilingAt(room, shape, q.x, q.y) - q.z) > 0.01) return null;
  if (!insideRoom(room, shape, { ...q, z: q.z - 0.01 })) return null;
  return q;
}

export function placementInput(m: RoomModel) {
  const mlp = seatPoint(m);
  return {
    room: m.room,
    mlp,
    frontPlaneX: Math.max(SPEAKER_INSET, m.screen.wallGap / 2),
    listenerZ: m.speakers.listenerHeight ?? m.seat.eyeHeight,
    inset: SPEAKER_INSET,
    shape: m.shape,
  };
}

export function computeSpeakers(m: RoomModel) {
  const input = placementInput(m);
  const { mlp } = input;
  const layout = m.speakers.layout;
  const speakers: SpeakerResult[] = LAYOUT_CHANNELS[layout].map((id) => {
    const rule = channelRule(id, layout);
    const manualPos = m.speakers.overrides[id];
    const auto = autoPlace(rule, input);
    const pos = manualPos ?? (!m.speakers.atScreen && (id === 'L' || id === 'C' || id === 'R') ? placeFrontWithoutAt(id, auto, m) : auto);
    const e = evaluateFrom(rule, mlp, pos);
    return { id, rule, pos, manual: !!manualPos, ...e };
  });

  const listener = speakers.filter((s) => s.rule.measure === 'azimuth');
  const overhead = speakers.filter((s) => s.rule.measure === 'elevation');
  const front = speakers.filter((s) => s.id === 'L' || s.id === 'R');
  const rearish = speakers.filter((s) => s.rule.group === 'rear' || s.rule.group === 'surround');
  const frontZ = front.length ? Math.max(...front.map((s) => s.pos.z)) : input.listenerZ;
  const rearZ = rearish.length ? Math.max(...rearish.map((s) => s.pos.z)) : frontZ;
  const overZ = overhead.length ? Math.min(...overhead.map((s) => s.pos.z)) : null;
  const dists = listener.map((s) => s.distance);
  const counts = { ok: 0, warn: 0, bad: 0 } as Record<Status, number>;
  for (const s of speakers) counts[s.status]++;

  // Alle Plätze: Bewertung je Lautsprecher und Platz
  const seats = seatPositions(m).map((seat: Seat) => {
    const results = speakers.map((sp) => ({ id: sp.id, ...evaluateFrom(sp.rule, seat.pos, sp.pos) }));
    const c = { ok: 0, warn: 0, bad: 0 } as Record<Status, number>;
    for (const x of results) c[x.status]++;
    return { seat, results, counts: c };
  });
  /** schlechteste Bewertung je Lautsprecher über alle Plätze */
  const worstBySpeaker = Object.fromEntries(
    speakers.map((sp) => [sp.id, seats.reduce<Status>((w, st) => {
      const x = st.results.find((r) => r.id === sp.id)!.status;
      return WORST[x] > WORST[w] ? x : w;
    }, 'ok')]),
  ) as Record<string, Status>;

  // Erstreflexionen aller Lautsprecher an allen sechs Raumflächen (bei Schrägen zusätzlich an den Schrägflächen):
  // Punkt für den MLP und Bereich über alle Plätze. Punkte, die nicht auf einer echten Fläche liegen
  // (Wand über dem Kniestock, Decke über der Schräge, in einer Aussparung), fallen weg.
  const seatList = seats.map((st) => st.seat.pos);
  const onSurface = (p: SpeakerPos, surface: (typeof SURFACES)[number]) => {
    // 1 cm in den Raum hinein prüfen, damit der Rand einer Aussparung oder Schräge eindeutig ist
    const q = { ...p };
    const { axis, plane } = surfacePlane(surface, m.room);
    q[axis] += plane === 0 ? 0.01 : -0.01;
    return insideRoom(m.room, m.shape, q, 1e-6);
  };
  const flat = speakers.flatMap((sp) =>
    SURFACES.flatMap((surface) => {
      const { axis, plane } = surfacePlane(surface, m.room);
      // Lautsprecher an oder dicht vor dieser Fläche: Reflexion fällt mit dem Lautsprecher zusammen → keine Absorberstelle
      if (Math.abs(sp.pos[axis] - plane) < REFLECTION_MIN_GAP) return [];
      const p = reflectionPoint(sp.pos, mlp, surface, m.room);
      if (!p || !onSurface(p, surface)) return [];
      const [a, b] = surfaceAxes(surface);
      const pts = seatList.map((lis) => reflectionPoint(sp.pos, lis, surface, m.room)).filter((q): q is SpeakerPos => q !== null && onSurface(q, surface));
      const span = (k: 'x' | 'y' | 'z') => ({ min: Math.min(...pts.map((q) => q[k])), max: Math.max(...pts.map((q) => q[k])) });
      return [{ id: sp.id, group: sp.rule.group, surface, point: p, extra: reflectionDelay(sp.pos, mlp, p), area: { a: span(a), b: span(b) } } as Reflection];
    }),
  );
  const sloped = speakers.flatMap((sp) =>
    m.shape.slopes.flatMap((sl) => {
      const p = slopeReflection(sp.pos, mlp, sl, m.room, m.shape);
      if (!p) return [];
      const pts = seatList.map((lis) => slopeReflection(sp.pos, lis, sl, m.room, m.shape)).filter((q): q is SpeakerPos => q !== null);
      const span = (k: 'x' | 'y' | 'z') => ({ min: Math.min(...pts.map((q) => q[k])), max: Math.max(...pts.map((q) => q[k])) });
      return [{ id: sp.id, group: sp.rule.group, surface: 'ceiling', slope: sl.side, point: p, extra: reflectionDelay(sp.pos, mlp, p), area: { a: span('x'), b: span('y') }, zSpan: span('z') } as Reflection];
    }),
  );
  const reflections = [...flat, ...sloped];

  /** Lautsprecher, die nicht in der Luft des Raums stehen (z. B. von Hand in eine Schräge oder Aussparung gesetzt) */
  const outside = speakers.filter((sp) => !insideRoom(m.room, m.shape, sp.pos, 0.01)).map((sp) => sp.id);

  return {
    mlp,
    speakers,
    counts,
    seats,
    worstBySpeaker,
    reflections,
    outside,
    sightlines: sightlines(m),
    format: isAuro(layout) ? ('auro' as const) : ('dolby' as const),
    checks: {
      /** Dolby G S. 6: hintere Lautsprecher höchstens 1,25 × Höhe der Front */
      rearHeightFactor: !isAuro(layout) && frontZ > 0 ? rearZ / frontZ : null,
      rearHeightMax: guidelines.listenerLevel.rearMaxHeightFactor,
      /** Dolby G S. 7: Overheads 2–3 × Höhe der Ohrhöhen-Lautsprecher */
      overheadFactor: !isAuro(layout) && overZ != null && frontZ > 0 ? overZ / frontZ : null,
      overheadRange: guidelines.overheadMountHeightFactor,
      /** Unterschied der Abstände zum MLP (Ohrhöhe): gleiche Abstände sind Ideal, sonst Laufzeitkorrektur im AVR */
      distanceSpread: dists.length ? Math.max(...dists) - Math.min(...dists) : 0,
    },
  };
}

export type SpeakersResult = ReturnType<typeof computeSpeakers>;

/**
 * Laufzeit und Pegel am Platz `seatIndex`, wenn der AV-Receiver auf den Hauptsitzplatz eingemessen ist.
 * Der AVR gleicht Laufzeit und Pegel aller Lautsprecher für den MLP an. An einem anderen Platz bleibt je Lautsprecher:
 *   Δt = (d_Platz − d_MLP) / c   (positiv = kommt später an als am MLP abgeglichen)
 *   ΔL = 20 · log10(d_MLP / d_Platz)   (Abstandsgesetz im Freifeld, positiv = lauter)
 * Raumreflexionen sind nicht berücksichtigt – sie verringern die Pegelunterschiede in der Praxis.
 */
export function seatTiming(m: RoomModel, r: SpeakersResult, seatIndex: number) {
  const c = speedOfSound(m.acoustics.temperatureC);
  const seat = r.seats[seatIndex] ?? r.seats[0];
  const rows = r.speakers.map((sp) => {
    const d = seat.results.find((x) => x.id === sp.id)!.distance;
    const dMlp = sp.distance;
    return { id: sp.id, distance: d, delayMs: (d / c) * 1000, dtMs: ((d - dMlp) / c) * 1000, dDb: 20 * Math.log10(dMlp / d) };
  });
  const span = (k: 'dtMs' | 'dDb') => (rows.length ? Math.max(...rows.map((x) => x[k])) - Math.min(...rows.map((x) => x[k])) : 0);
  return { c, rows, dtSpan: span('dtMs'), dbSpan: span('dDb') };
}
