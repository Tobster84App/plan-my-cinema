/** Ergebnis der Bass-Simulation: Frequenzgang je Platz, Berge/Täler, Unterschied zwischen den Plätzen. */
import { useState } from 'preact/hooks';
import { SHAPE_UI } from '../i18n/shape-ui';
import { SPEAKERS_UI } from '../i18n/speakers-ui';
import { responsePeaks, seatSpreadFromSim, type BassSimResult } from '../lib/fdtd';
import { fmtNum, type Lang } from '../lib/format';
import type { Seat } from '../lib/seating';
import type { BassSimState } from './useBassSim';
import { useWidth } from './useWidth';

function SimChart({ r, sel, lang, title }: { r: BassSimResult; sel: number; lang: Lang; title: string }) {
  const [ref, W] = useWidth();
  const H = 230, L = 46, R = 10, T = 10, B = 28;
  const fMin = r.freqs[0], fMax = r.freqs[r.freqs.length - 1];
  const all = r.db.flat();
  const top = Math.min(30, Math.ceil(Math.max(...all) / 10) * 10);
  const bot = Math.max(-40, Math.floor(Math.min(...all) / 10) * 10);
  const x = (f: number) => L + ((Math.log10(f) - Math.log10(fMin)) / (Math.log10(fMax) - Math.log10(fMin))) * (W - L - R);
  const y = (d: number) => T + ((top - Math.max(bot, Math.min(top, d))) / (top - bot)) * (H - T - B);
  const ticks = (W < 480 ? [20, 30, 50, 80, 120] : [15, 20, 30, 40, 50, 60, 80, 100, 120, 150]).filter((f) => f >= fMin && f <= fMax);
  const yt: number[] = [];
  for (let d = bot; d <= top; d += 10) yt.push(d);
  const path = (row: number[]) => row.map((d, i) => `${i ? 'L' : 'M'}${x(r.freqs[i]).toFixed(1)},${y(d).toFixed(1)}`).join('');
  return (
    <div ref={ref}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} role="img" aria-label={title}>
        <g class="grid">
          {yt.map((d) => (
            <g key={d}>
              <line x1={L} x2={W - R} y1={y(d)} y2={y(d)} />
              <text x={L - 6} y={y(d) + 4} text-anchor="end">{d === 0 ? '0 dB' : d}</text>
            </g>
          ))}
          {ticks.map((f) => (
            <g key={f}>
              <line x1={x(f)} x2={x(f)} y1={T} y2={H - B} />
              <text x={x(f)} y={H - 8} text-anchor="middle">{f === ticks[ticks.length - 1] ? `${fmtNum(f, 0, lang)} Hz` : f}</text>
            </g>
          ))}
        </g>
        {r.db.map((row, i) => (i === sel ? null : <path key={i} d={path(row)} fill="none" stroke="var(--muted)" stroke-width="1" opacity="0.45" />))}
        {r.db[sel] && <path d={path(r.db[sel])} fill="none" stroke="var(--info)" stroke-width="2.2" />}
      </svg>
    </div>
  );
}

export function SimResults({ sim, seats, lang }: { sim: BassSimState; seats: Seat[]; lang: Lang }) {
  const t = SHAPE_UI[lang];
  const ts = SPEAKERS_UI[lang];
  const [selRaw, setSel] = useState<number | null>(null);
  const r = sim.result;
  const mlp = Math.max(0, seats.findIndex((s) => s.isMlp));
  const sel = selRaw != null && r && selRaw < r.db.length ? selRaw : mlp;
  const name = (i: number) => (seats[i]?.isMlp ? ts.mlpLabel : seats[i] ? ts.seatLabel(seats[i].row, seats[i].index) : '');
  const hz = (f: number) => `${fmtNum(f, f < 100 ? 1 : 0, lang)} Hz`;
  const busy = sim.status === 'waiting' || sim.status === 'running';
  const peaks = r ? responsePeaks(r.freqs, r.db[sel] ?? [], 4).slice(0, 6) : [];
  const dips = r ? responsePeaks(r.freqs, (r.db[sel] ?? []).map((v) => -v), 6).slice(0, 6) : [];
  return (
    <figure class="chart">
      <h2>{t.simTitle}</h2>
      <p class="sub">{t.simWhy}</p>
      <p class="sub">{t.simSub}</p>
      {busy && (
        <p class="hint" role="status">
          {t.simRunning(`${fmtNum(sim.progress * 100, 0, lang)} %`)}
          <progress max={1} value={sim.progress} style={{ width: '100%', display: 'block', marginTop: '4px' }} />
        </p>
      )}
      {sim.status === 'error' && <p class="hint err">{t.simError}</p>}
      {r && (
        <div style={{ opacity: busy ? 0.5 : 1 }}>
          {r.db.length > 1 && (
            <div class="f">
              <span class="lbl">{t.simFor}</span>
              <div class="presets" role="group" aria-label={t.simFor}>
                {r.db.map((_, i) => (
                  <button type="button" key={i} class="btn small" aria-pressed={i === sel} style={i === sel ? { borderColor: 'var(--info)', color: 'var(--fg)' } : undefined} onClick={() => setSel(i)}>
                    {name(i)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <SimChart r={r} sel={sel} lang={lang} title={t.simTitle} />
          <p class="hint">{t.simPeaks}: {peaks.length ? peaks.map((p) => hz(p.f)).join(' · ') : t.simNone}</p>
          <p class="hint">{t.simDips}: {dips.length ? dips.map((p) => hz(p.f)).join(' · ') : t.simNone}</p>
          {r.db.length > 1 && <p>{t.simSpread(`${fmtNum(seatSpreadFromSim(r), 1, lang)} dB`)}</p>}
        </div>
      )}
      <p class="sub">{t.simNote}</p>
    </figure>
  );
}
