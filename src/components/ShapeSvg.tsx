/** Raumform in Draufsicht und Seitenansicht: Dachschrägen (Bereich unter der Schräge) und Aussparungen (schraffiert). */
import type { RoomModel } from '../lib/room';
import { ceilingAt } from '../lib/shape';

const HATCH = 'pmc-hatch';

function Hatch() {
  return (
    <defs>
      <pattern id={HATCH} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="8" height="8" fill="var(--bg)" />
        <line x1="0" y1="0" x2="0" y2="8" stroke="var(--line-strong)" stroke-width="2" />
      </pattern>
    </defs>
  );
}

/** Draufsicht. `sx`: x ab Stirnwand → Bild, `sy`: y ab linker Wand → Bild. */
export function TopShape({ m, sx, sy }: { m: RoomModel; sx: (x: number) => number; sy: (y: number) => number }) {
  const { length: L, width: W } = m.room;
  if (!m.shape.slopes.length && !m.shape.cutouts.length) return null;
  const box = (x0: number, x1: number, y0: number, y1: number) => ({
    x: Math.min(sx(x0), sx(x1)),
    y: Math.min(sy(y0), sy(y1)),
    w: Math.abs(sx(x1) - sx(x0)),
    h: Math.abs(sy(y1) - sy(y0)),
  });
  return (
    <g>
      <Hatch />
      {m.shape.slopes.map((s) => {
        const d = s.depth;
        const [x0, x1, y0, y1] = s.side === 'left' ? [0, L, 0, d] : s.side === 'right' ? [0, L, W - d, W] : s.side === 'front' ? [0, d, 0, W] : [L - d, L, 0, W];
        const b = box(x0, x1, y0, y1);
        // gestrichelte Linie dort, wo die volle Höhe erreicht ist
        const line = s.side === 'left' ? [0, d, L, d] : s.side === 'right' ? [0, W - d, L, W - d] : s.side === 'front' ? [d, 0, d, W] : [L - d, 0, L - d, W];
        return (
          <g key={s.side}>
            <rect x={b.x} y={b.y} width={b.w} height={b.h} fill="var(--warn)" opacity="0.08" />
            <line x1={sx(line[0])} y1={sy(line[1])} x2={sx(line[2])} y2={sy(line[3])} stroke="var(--warn)" stroke-width="1.5" stroke-dasharray="6 4" opacity="0.8" />
          </g>
        );
      })}
      {m.shape.cutouts.map((c, i) => {
        const b = box(c.x, c.x + c.length, c.y, c.y + c.width);
        return <rect key={`c${i}`} x={b.x} y={b.y} width={b.w} height={b.h} fill={`url(#${HATCH})`} stroke="var(--line-strong)" stroke-width="2" />;
      })}
    </g>
  );
}

/** Seitenansicht als Schnitt bei y = `yAt` (meist der Hauptsitzplatz). `sx`: x → Bild, `sz`: Höhe → Bild. */
export function SideShape({ m, sx, sz, yAt }: { m: RoomModel; sx: (x: number) => number; sz: (z: number) => number; yAt: number }) {
  const { length: L, height: H } = m.room;
  if (!m.shape.slopes.length && !m.shape.cutouts.length) return null;
  const n = 60;
  const pts: string[] = [];
  let low = false;
  for (let i = 0; i <= n; i++) {
    const x = (L * i) / n;
    const c = ceilingAt(m.room, m.shape, x, yAt);
    if (c < H - 1e-6) low = true;
    pts.push(`${sx(x)},${sz(c)}`);
  }
  const cuts = m.shape.cutouts.filter((c) => yAt > c.y && yAt < c.y + c.width);
  return (
    <g>
      <Hatch />
      {low && <polygon points={`${sx(0)},${sz(H)} ${pts.join(' ')} ${sx(L)},${sz(H)}`} fill={`url(#${HATCH})`} stroke="var(--line-strong)" stroke-width="2" />}
      {cuts.map((c, i) => (
        <rect key={i} x={sx(c.x)} y={sz(H)} width={sx(c.x + c.length) - sx(c.x)} height={sz(0) - sz(H)} fill={`url(#${HATCH})`} stroke="var(--line-strong)" stroke-width="2" />
      ))}
    </g>
  );
}
