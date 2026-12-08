/** Draufsicht und Seitenansicht für den Lautsprecher-Planer (maßstäblich, Breite passt sich an). */
import { useRef, useState } from 'preact/hooks';
import { fmtLength, fmtNum, type Lang } from '../lib/format';
import type { RoomModel, SpeakerId, SpeakerPos } from '../lib/room';
import type { SpeakerResult, SpeakersResult } from '../lib/speakers-calc';
import { mirrorId, type Status } from '../lib/speakers';
import { surfaceAxes, surfacePlane, type Surface } from '../lib/seating';
import type { AimingResult } from '../lib/aiming';
import type { UnitSystem } from '../lib/units';
import type { SpeakersDict } from '../i18n/speakers-ui';
import { SideShape, TopShape } from './ShapeSvg';
import { useWidth } from './useWidth';

export const STATUS_COLOR: Record<Status, string> = { ok: 'var(--ok)', warn: 'var(--warn)', bad: 'var(--bad)' };
export const STATUS_ICON: Record<Status, string> = { ok: '✓', warn: '!', bad: '✕' };

export type ReflGroup = 'side' | 'ceiling' | 'floor' | 'front' | 'back';
export const REFL_GROUPS: readonly ReflGroup[] = ['side', 'ceiling', 'floor', 'front', 'back'];
export const inReflGroup = (s: Surface, g: ReflGroup) => (g === 'side' ? s === 'left' || s === 'right' : s === g);

type Refl = SpeakersResult['reflections'][number];
type Range = { min: number; max: number };

/** Absorberbereich als achsparalleler Quader (Ausdehnung 0 senkrecht zur Fläche). */
function reflBox(f: Refl, room: RoomModel['room']): Record<'x' | 'y' | 'z', Range> {
  const { axis, plane } = surfacePlane(f.surface, room);
  const [a, b] = surfaceAxes(f.surface);
  const box = { x: { min: 0, max: 0 }, y: { min: 0, max: 0 }, z: { min: 0, max: 0 } };
  box[axis] = { min: plane, max: plane };
  box[a] = f.area.a;
  box[b] = f.area.b;
  // Schräge: Bereich liegt schräg im Raum, die Höhe kommt aus dem eigenen Höhenbereich
  if (f.zSpan) box.z = f.zSpan;
  return box;
}

/** Bereich + MLP-Punkt einer Reflexion in einer 2D-Ansicht; dünne Bereiche werden mindestens 4 px breit gezeichnet. */
function ReflMark({ f, h, v, sx, sy, title }: { f: Refl; h: Range; v: Range; sx: (n: number) => number; sy: (n: number) => number; title: string }) {
  const MIN = 4;
  let x1 = Math.min(sx(h.min), sx(h.max));
  let x2 = Math.max(sx(h.min), sx(h.max));
  let y1 = Math.min(sy(v.min), sy(v.max));
  let y2 = Math.max(sy(v.min), sy(v.max));
  if (x2 - x1 < MIN) [x1, x2] = [(x1 + x2) / 2 - MIN / 2, (x1 + x2) / 2 + MIN / 2];
  if (y2 - y1 < MIN) [y1, y2] = [(y1 + y2) / 2 - MIN / 2, (y1 + y2) / 2 + MIN / 2];
  return (
    <g>
      <title>{title}</title>
      <rect x={x1} y={y1} width={x2 - x1} height={y2 - y1} fill="var(--beam)" fill-opacity="0.22" stroke="var(--beam)" stroke-width="1.5" />
      <text x={(x1 + x2) / 2} y={y1 - 4} text-anchor="middle" style={{ fill: 'var(--beam)', fontSize: '10px' }}>{f.id}</text>
    </g>
  );
}

function Diamond({ cx, cy }: { cx: number; cy: number }) {
  return <rect x={cx - 5} y={cy - 5} width="10" height="10" transform={`rotate(45 ${cx} ${cy})`} fill="var(--beam)" stroke="var(--panel)" stroke-width="1.5" />;
}

interface Props {
  m: RoomModel;
  r: SpeakersResult;
  /** Index des Platzes in r.seats, von dem aus bewertet wird */
  selected: number;
  /** angezeigte Reflexionen (Fläche und Kanal); ohne Angabe keine */
  refl?: { group: ReflGroup; id: string | null };
  /** Abstrahlkegel eines Lautsprechers (Draufsicht) */
  cone?: AimingResult['rows'][number] | null;
  lang: Lang;
  units: UnitSystem;
  t: SpeakersDict;
  /** Lautsprecher per Ziehen verschieben (ohne Angabe: nur Anzeige) */
  drag?: DragOpts;
}

export interface DragOpts {
  /** neue Lage in m (nur die gezogenen Achsen) */
  onMove: (id: SpeakerId, p: Partial<SpeakerPos>) => void;
  /** angetippter bzw. gezogener Lautsprecher */
  active: SpeakerId | null;
  onPick: (id: SpeakerId | null) => void;
  /** automatisch vorgeschlagene Lage (für den gestrichelten „Vorschlag“) */
  auto: Partial<Record<SpeakerId, SpeakerPos>>;
}

const cm = (v: number) => Math.round(v * 100) / 100;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Ziehen mit Maus, Finger oder Stift. Umrechnung Bildschirm → Raum über die Größe des SVG im Layout. */
function useSvgDrag(toRoom: (px: number, py: number) => { a: number; b: number }, move: (id: SpeakerId, a: number, b: number) => void, done: (id: SpeakerId) => void) {
  const svg = useRef<SVGSVGElement>(null);
  // gerade gezogener Lautsprecher: nur im Bild markieren; die Leiste darunter erscheint erst beim Loslassen,
  // sonst verschiebt sie das Bild während des Ziehens
  const [dragging, setDragging] = useState<SpeakerId | null>(null);
  const st = useRef<{ id: SpeakerId; da: number; db: number; pid: number } | null>(null);
  const frame = useRef(0);
  const top = useRef(0);
  const at = (e: PointerEvent) => {
    let r = svg.current!.getBoundingClientRect();
    // Ändert sich die Seite oberhalb (z. B. Hinweistext nach der ersten Änderung), rutscht das Bild weg: zurückscrollen,
    // damit der Lautsprecher unter dem Finger bleibt
    if (st.current && Math.abs(r.top - top.current) > 0.5) {
      window.scrollBy(0, r.top - top.current);
      r = svg.current!.getBoundingClientRect();
    }
    top.current = r.top;
    const vb = svg.current!.viewBox.baseVal;
    return toRoom(((e.clientX - r.left) * vb.width) / r.width, ((e.clientY - r.top) * vb.height) / r.height);
  };
  const start = (id: SpeakerId, a0: number, b0: number) => (e: PointerEvent) => {
    if (e.button !== 0 || !svg.current) return;
    e.preventDefault();
    top.current = svg.current.getBoundingClientRect().top;
    const p = at(e);
    st.current = { id, da: a0 - p.a, db: b0 - p.b, pid: e.pointerId };
    setDragging(id);
    try {
      svg.current.setPointerCapture(e.pointerId);
    } catch {
      /* ältere Browser */
    }
  };
  const onPointerMove = (e: PointerEvent) => {
    const d = st.current;
    if (!d || e.pointerId !== d.pid) return;
    e.preventDefault();
    const p = at(e);
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => move(d.id, p.a + d.da, p.b + d.db));
  };
  const end = (e: PointerEvent) => {
    if (!st.current || e.pointerId !== st.current.pid) return;
    const id = st.current.id;
    st.current = null;
    setDragging(null);
    done(id);
  };
  return { svg, start, dragging, svgProps: { onPointerMove, onPointerUp: end, onPointerCancel: end } };
}

/** Greiffläche + Markierung des aktiven Lautsprechers */
function Grab({ cx, cy, active, label, onDown, onPick }: { cx: number; cy: number; active: boolean; label: string; onDown: (e: PointerEvent) => void; onPick: () => void }) {
  return (
    <g>
      {active && <circle cx={cx} cy={cy} r="13" fill="none" stroke="var(--fg)" stroke-width="2" pointer-events="none" />}
      <circle
        cx={cx}
        cy={cy}
        r="18"
        fill="transparent"
        style={{ cursor: 'grab', touchAction: 'none' }}
        tabIndex={0}
        role="button"
        aria-label={label}
        onPointerDown={onDown}
        // SVG-Formen kennen touch-action nicht überall: Scrollen beim Greifen hier verhindern (Listener am Element ist nicht passiv)
        onTouchStart={(e) => e.preventDefault()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onPick();
          }
        }}
      />
    </g>
  );
}

const P = { l: 14, r: 14, t: 14, b: 30 };

function Marker({ s, cx, cy, t, lang, side = false }: { s: SpeakerResult; cx: number; cy: number; t: SpeakersDict; lang: Lang; side?: boolean }) {
  // Decke (Dolby) und Auro-Höhenlautsprecher an der Wand: als Quadrat
  const over = s.rule.measure !== 'azimuth';
  const angle = !over ? `${t.az} ${fmtNum(s.azimuth, 0, lang)}°` : s.rule.measure === 'height' ? `${t.el} ${fmtNum(s.elevation, 0, lang)}° · ${t.az} ${fmtNum(s.azimuth, 0, lang)}°` : `${t.el} ${fmtNum(s.elevation, 0, lang)}°`;
  return (
    <g>
      <title>{`${t.names[s.id]} (${s.id}) · ${angle} · ${t[s.status]}`}</title>
      {over ? (
        <rect x={cx - 8} y={cy - 8} width="16" height="16" rx="4" fill="var(--panel)" stroke={STATUS_COLOR[s.status]} stroke-width="2.5" />
      ) : (
        <circle cx={cx} cy={cy} r="8" fill={STATUS_COLOR[s.status]} stroke="var(--panel)" stroke-width="2" />
      )}
      {/* Overhead-Kürzel unter dem Symbol, damit es nicht mit Wandlautsprechern an derselben Stelle kollidiert */}
      <text x={cx} y={over && !side ? cy + 22 : cy - 12} text-anchor="middle" style={{ fill: 'var(--fg)', fontSize: '11px' }}>{s.id}</text>
    </g>
  );
}

export function SpeakerTopView({ m, r, selected, refl, cone, lang, units, t, drag }: Props) {
  const [ref, W] = useWidth();
  const P = { l: 14, r: 14, t: 18, b: 44 }; // unten Platz für Kürzel der Overheads + Achse
  const L = m.room.length;
  const Wr = m.room.width;
  const s = Math.min((W - P.l - P.r) / L, 420 / Wr);
  const H = Math.round(P.t + Wr * s + P.b);
  const x = (v: number) => P.l + v * s;
  // Leinwand links im Bild: Wer zur Leinwand schaut, hat die linke Wand unten → y ab linker Wand von unten auftragen
  const y = (v: number) => P.t + (Wr - v) * s;
  const sw = m.screen.width;
  const scrX = m.screen.wallGap;
  const step = units === 'imperial' ? 0.3048 * (L > 6 ? 4 : 2) : 1;
  const seat = r.seats[selected] ?? r.seats[0];
  const dz = useSvgDrag(
    (px, py) => ({ a: (px - P.l) / s, b: Wr - (py - P.t) / s }),
    (id, a, b) => drag?.onMove(id, { x: cm(clamp(a, 0, L)), y: cm(clamp(b, 0, Wr)) }),
    (id) => drag?.onPick(id),
  );
  const actId = dz.dragging ?? drag?.active;
  const act = actId ? r.speakers.find((q) => q.id === actId) : undefined;
  const ghost = act && drag?.auto[act.id];
  return (
    <div ref={ref}>
      <svg ref={dz.svg} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={t.svgTop} {...(drag ? dz.svgProps : {})}>
        <g class="grid">
          {Array.from({ length: Math.floor(L / step) + 1 }, (_, i) => i * step).map((v) => (
            <g key={v}>
              <line x1={x(v)} x2={x(v)} y1={y(0)} y2={y(Wr)} />
              <text x={x(v)} y={y(0) + 36} text-anchor="middle">{units === 'imperial' ? `${Math.round(v / 0.3048)} ft` : `${Math.round(v)} m`}</text>
            </g>
          ))}
        </g>
        <rect x={x(0)} y={y(Wr)} width={L * s} height={Wr * s} fill="none" stroke="var(--line-strong)" stroke-width="2" />
        <TopShape m={m} sx={x} sy={y} />
        <line x1={x(scrX)} x2={x(scrX)} y1={y(Wr / 2 - sw / 2)} y2={y(Wr / 2 + sw / 2)} stroke="var(--fg)" stroke-width="4" stroke-linecap="round" />
        {/* Erstreflexionen der gewählten Fläche: Bereich über alle Plätze (Draufsicht = x/y) und Punkt für den MLP */}
        {refl &&
          r.reflections
            .filter((f) => inReflGroup(f.surface, refl.group) && (refl.id == null || f.id === refl.id))
            .map((f) => {
              const b = reflBox(f, m.room);
              return (
                <g key={`rf${f.id}${f.surface}${f.slope ?? ''}`}>
                  <ReflMark f={f} h={b.x} v={b.y} sx={x} sy={y} title={`${f.id} → ${f.slope ? t.slopeSurface(f.slope) : t.surfaces[f.surface]}`} />
                  <Diamond cx={x(f.point.x)} cy={y(f.point.y)} />
                </g>
              );
            })}
        {/* Abstrahlkegel: nach unten zeigende Deckenlautsprecher als Kreis auf Ohrhöhe, sonst Keil in der Draufsicht */}
        {cone &&
          (() => {
            const sp = r.speakers.find((q) => q.id === cone.id);
            if (!sp) return null;
            const cx = x(sp.pos.x), cy = y(sp.pos.y);
            if (cone.facesDown) {
              const rad = Math.max(0, sp.pos.z - r.mlp.z) * Math.tan((cone.half * Math.PI) / 180) * s;
              return (
                <g>
                  <clipPath id="roomclip"><rect x={x(0)} y={y(Wr)} width={L * s} height={Wr * s} /></clipPath>
                  <circle clip-path="url(#roomclip)" cx={cx} cy={cy} r={rad} fill="var(--info)" fill-opacity="0.08" stroke="var(--info)" stroke-width="1.5" stroke-dasharray="5 4" />
                </g>
              );
            }
            const a = Math.atan2(cone.axis.y, cone.axis.x);
            const reach = Math.hypot(L, Wr) * s;
            const h = (cone.half * Math.PI) / 180;
            // y-Achse im Bild ist gespiegelt (linke Wand unten) → Winkel im Bild = −a
            const p1 = { x: cx + reach * Math.cos(-(a + h)), y: cy + reach * Math.sin(-(a + h)) };
            const p2 = { x: cx + reach * Math.cos(-(a - h)), y: cy + reach * Math.sin(-(a - h)) };
            const ax = { x: cx + reach * Math.cos(-a), y: cy + reach * Math.sin(-a) };
            return (
              <g>
                <clipPath id="roomclip"><rect x={x(0)} y={y(Wr)} width={L * s} height={Wr * s} /></clipPath>
                <g clip-path="url(#roomclip)">
                  <polygon points={`${cx},${cy} ${p1.x},${p1.y} ${p2.x},${p2.y}`} fill="var(--info)" fill-opacity="0.08" stroke="var(--info)" stroke-width="1" stroke-dasharray="5 4" />
                  <line x1={cx} y1={cy} x2={ax.x} y2={ax.y} stroke="var(--info)" stroke-width="1.5" />
                </g>
              </g>
            );
          })()}
        {r.speakers
          .filter((sp) => sp.rule.measure === 'azimuth')
          .map((sp) => {
            const res = seat.results.find((x) => x.id === sp.id)!;
            return <line key={`l${sp.id}`} x1={x(seat.seat.pos.x)} y1={y(seat.seat.pos.y)} x2={x(sp.pos.x)} y2={y(sp.pos.y)} stroke={STATUS_COLOR[res.status]} stroke-width="1" opacity="0.45" />;
          })}
        {/* Vorschlag: wo der Planer den gerade gewählten Lautsprecher hinstellen würde */}
        {act && ghost && Math.hypot(ghost.x - act.pos.x, ghost.y - act.pos.y) > 0.02 && (
          <g pointer-events="none">
            <line x1={x(ghost.x)} y1={y(ghost.y)} x2={x(act.pos.x)} y2={y(act.pos.y)} stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="4 4" />
            <circle cx={x(ghost.x)} cy={y(ghost.y)} r="8" fill="none" stroke="var(--muted)" stroke-width="1.5" stroke-dasharray="3 3" />
            <text x={x(ghost.x)} y={y(ghost.y) + 20} text-anchor="middle" style={{ fill: 'var(--muted)', fontSize: '10px' }}>{t.dragSuggestion}</text>
          </g>
        )}
        {r.speakers.map((sp) => (
          <Marker key={sp.id} s={{ ...sp, ...seat.results.find((x) => x.id === sp.id)! }} cx={x(sp.pos.x)} cy={y(sp.pos.y)} t={t} lang={lang} />
        ))}
        {drag &&
          r.speakers.map((sp) => (
            <Grab key={`g${sp.id}`} cx={x(sp.pos.x)} cy={y(sp.pos.y)} active={actId === sp.id} label={t.dragLabel(t.names[sp.id], sp.id)} onPick={() => drag.onPick(sp.id)} onDown={dz.start(sp.id, sp.pos.x, sp.pos.y)} />
          ))}
        {r.seats.map((st, i) => (
          <g key={`seat${i}`}>
            <title>{`${st.seat.isMlp ? t.mlpLabel : t.seatLabel(st.seat.row, st.seat.index)}${st.seat.moved ? ` (${t.seatMoved})` : ''}`}</title>
            <circle cx={x(st.seat.pos.x)} cy={y(st.seat.pos.y)} r={i === selected ? 7 : 5} fill={i === selected ? 'var(--info)' : 'var(--panel)'} stroke="var(--info)" stroke-width="2" />
          </g>
        ))}
        <text x={x(seat.seat.pos.x) + 10} y={y(seat.seat.pos.y) + 18} style={{ fill: 'var(--info)', fontSize: '11px' }}>
          {seat.seat.isMlp ? 'MLP' : t.seatLabel(seat.seat.row, seat.seat.index)}
        </text>
      </svg>
    </div>
  );
}

export function SpeakerSideView({ m, r, selected, refl, lang, units, t, drag }: Props) {
  const [ref, W] = useWidth();
  const L = m.room.length;
  const Hr = m.room.height;
  const s = (W - P.l - P.r) / L;
  const H = Math.round(P.t + Hr * s + P.b);
  const x = (v: number) => P.l + v * s;
  const z = (v: number) => P.t + (Hr - v) * s;
  const over = r.speakers.filter((sp) => sp.rule.measure !== 'azimuth');
  const ear = r.mlp.z;
  // L und R liegen übereinander: Ziehen verschiebt beide (Länge und Höhe), die Seite bleibt
  const dz = useSvgDrag(
    (px, py) => ({ a: (px - P.l) / s, b: Hr - (py - P.t) / s }),
    (id, a, b) => {
      const p = { x: cm(clamp(a, 0, L)), z: cm(clamp(b, 0, Hr)) };
      drag?.onMove(id, p);
      const mid = mirrorId(id);
      if (mid !== id && r.speakers.some((q) => q.id === mid)) drag?.onMove(mid, p);
    },
    (id) => drag?.onPick(id),
  );
  const actId = dz.dragging ?? drag?.active;
  return (
    <div ref={ref}>
      <svg ref={dz.svg} viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={t.svgSide} {...(drag ? dz.svgProps : {})}>
        <rect x={x(0)} y={z(Hr)} width={L * s} height={Hr * s} fill="none" stroke="var(--line-strong)" stroke-width="2" />
        <SideShape m={m} sx={x} sz={z} yAt={r.mlp.y} />
        <line x1={x(0)} x2={x(L)} y1={z(ear)} y2={z(ear)} stroke="var(--line)" stroke-dasharray="4 4" />
        <line x1={x(m.screen.wallGap)} x2={x(m.screen.wallGap)} y1={z(m.screen.bottomEdge)} y2={z(Math.min(Hr, m.screen.bottomEdge + m.screen.width / m.screen.aspect))} stroke="var(--fg)" stroke-width="4" stroke-linecap="round" />
        {/* je Seite nur einmal zeichnen (links), Seitenansicht projiziert L und R aufeinander */}
        {over
          .filter((sp) => sp.rule.side <= 0)
          .map((sp) => (
            <g key={sp.id}>
              <line x1={x(r.mlp.x)} y1={z(ear)} x2={x(sp.pos.x)} y2={z(sp.pos.z)} stroke={STATUS_COLOR[sp.status]} stroke-width="1.5" />
              <Marker s={sp} cx={x(sp.pos.x)} cy={z(sp.pos.z) + 9} t={t} lang={lang} side />
              <text x={x(sp.pos.x)} y={z(sp.pos.z) + 34} text-anchor="middle" style={{ fontSize: '11px' }}>{fmtNum(sp.elevation, 0, lang)}°</text>
              {drag && (
                <Grab cx={x(sp.pos.x)} cy={z(sp.pos.z) + 9} active={actId === sp.id || actId === mirrorId(sp.id)} label={t.dragLabel(t.names[sp.id], sp.id)} onPick={() => drag.onPick(sp.id)} onDown={dz.start(sp.id, sp.pos.x, sp.pos.z)} />
              )}
            </g>
          ))}
        {/* Sichtlinien der hinteren Reihen zur Bildunterkante */}
        {r.sightlines.map((sl) => {
          const rear = r.seats.find((st) => st.seat.row === sl.row)!.seat.pos;
          return <line key={`sl${sl.row}`} x1={x(rear.x)} y1={z(rear.z)} x2={x(m.screen.wallGap)} y2={z(m.screen.bottomEdge)} stroke={STATUS_COLOR[sl.status]} stroke-width="1.5" stroke-dasharray="5 4" />;
        })}
        {/* Erstreflexionen der gewählten Fläche: Seitenansicht = x/z (linke und rechte Wand liegen übereinander) */}
        {refl &&
          r.reflections
            .filter((f) => inReflGroup(f.surface, refl.group) && (refl.id == null || f.id === refl.id))
            .map((f) => {
              const b = reflBox(f, m.room);
              return (
                <g key={`rs${f.id}${f.surface}${f.slope ?? ''}`}>
                  <ReflMark f={f} h={b.x} v={b.z} sx={x} sy={z} title={`${f.id} → ${f.slope ? t.slopeSurface(f.slope) : t.surfaces[f.surface]}`} />
                  <Diamond cx={x(f.point.x)} cy={z(f.point.z)} />
                </g>
              );
            })}
        {r.seats.map((st, i) => {
          const p = st.seat.pos;
          return (
            <g key={`seat${i}`}>
              <line x1={x(p.x)} x2={x(p.x)} y1={z(p.z) + 7} y2={z(0)} stroke="var(--info)" stroke-width="2" opacity="0.35" />
              <circle cx={x(p.x)} cy={z(p.z)} r={i === selected ? 7 : 5} fill={i === selected ? 'var(--info)' : 'var(--panel)'} stroke="var(--info)" stroke-width="2" />
            </g>
          );
        })}
        <text x={x(0)} y={H - 8}>0</text>
        <text x={x(L)} y={H - 8} text-anchor="end">{fmtLength(L, units, lang)}</text>
        <text x={x(L) - 4} y={z(Hr) + 14} text-anchor="end">{fmtLength(Hr, units, lang)}</text>
      </svg>
    </div>
  );
}

/** Leiste unter der Draufsicht: gewählter Lautsprecher, Bewertung, zurück zum Vorschlag. */
export function DragBar({ r, res, drag, t }: { r: SpeakersResult; res: SpeakersResult['seats'][number]['results']; drag: DragOpts & { reset: (id: SpeakerId) => void; resetAll: () => void }; t: SpeakersDict }) {
  const sp = drag.active ? r.speakers.find((q) => q.id === drag.active) : undefined;
  const st = sp ? res.find((x) => x.id === sp.id) : undefined;
  if (sp && st)
    return (
      <div class="drag-bar" aria-live="polite">
        <span>
          <strong>{t.dragNow(t.names[sp.id], sp.id)}</strong> · <span style={{ color: STATUS_COLOR[st.status] }}>{STATUS_ICON[st.status]} {t[st.status]}</span>
          {sp.manual && <> · {t.manual}</>}
        </span>
        <span class="presets">
          {sp.manual && <button type="button" class="btn small" onClick={() => drag.reset(sp.id)}>↺ {t.dragBack}</button>}
          <button type="button" class="btn small ghost" onClick={() => drag.onPick(null)}>{t.done}</button>
        </span>
      </div>
    );
  if (r.speakers.some((q) => q.manual))
    return (
      <p style={{ margin: '6px 0 0' }}>
        <button type="button" class="btn small ghost" onClick={drag.resetAll}>↺ {t.dragAllBack}</button>
      </p>
    );
  return null;
}
