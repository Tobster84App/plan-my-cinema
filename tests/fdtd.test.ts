import { describe, expect, it } from 'vitest';
import { responsePeaks, seatSpreadFromSim, simulateBass } from '../src/lib/fdtd';
import { EMPTY_SHAPE } from '../src/lib/shape';

const c = 343;
const room = { length: 6, width: 4, height: 2.5 };
const T60 = 0.5;
const tau = T60 / 6.908;

/**
 * Sollwert: exakte Lösung für den schallharten Quader als Modensumme (Wellengleichung, Eigenfunktionen cos·cos·cos):
 *   P(ω) ∝ Σ ψn(Quelle)·ψn(Platz) / (Λn · (ωn² − ω̃²)),  ω̃ = ω − i/τ (gleiche Dämpfung wie in der Simulation)
 *   ψn = cos(aπx/L)·cos(bπy/B)·cos(dπz/H),  Λn = Π (½ für Ordnung > 0, sonst 1),  fn = c/2·√((a/L)² + (b/B)² + (d/H)²)
 * Moden bis 400 Hz. Verglichen wird die Form der Kurve (gleicher Mittelwert), weil die Simulation auf 0 dB normiert.
 */
function modal(s: { x: number; y: number; z: number }, r: { x: number; y: number; z: number }, freqs: number[]) {
  const { length: L, width: W, height: H } = room;
  const modes: { wn: number; g: number }[] = [];
  for (let a = 0; a < 40; a++)
    for (let b = 0; b < 30; b++)
      for (let d = 0; d < 20; d++) {
        const fn = (c / 2) * Math.hypot(a / L, b / W, d / H);
        if (fn > 400) continue;
        const psi = (q: typeof s) => Math.cos((a * Math.PI * q.x) / L) * Math.cos((b * Math.PI * q.y) / W) * Math.cos((d * Math.PI * q.z) / H);
        modes.push({ wn: 2 * Math.PI * fn, g: (psi(s) * psi(r)) / ((a ? 0.5 : 1) * (b ? 0.5 : 1) * (d ? 0.5 : 1)) });
      }
  return freqs.map((f) => {
    const w = 2 * Math.PI * f;
    let re = 0;
    let im = 0;
    for (const m of modes) {
      // ω̃² = (ω − i/τ)² = ω² − 1/τ² − 2iω/τ
      const dr = m.wn ** 2 - (w * w - 1 / tau ** 2);
      const di = (2 * w) / tau;
      const den = dr * dr + di * di;
      re += (m.g * dr) / den;
      im -= (m.g * di) / den;
    }
    return 10 * Math.log10(re * re + im * im);
  });
}

describe('Bass-Simulation (FDTD)', () => {
  // Quelle und Platz auf Zellmitten des 15-cm-Rasters (Raster 40 × 27 × 17: hx = 0,15, hy = 0,1481, hz = 0,1471)
  const h = { x: 6 / 40, y: 4 / 27, z: 2.5 / 17 };
  const at = (i: number, j: number, k: number) => ({ x: (i + 0.5) * h.x, y: (j + 0.5) * h.y, z: (k + 0.5) * h.z });
  const s = at(1, 13, 1);
  const r = at(25, 17, 8);
  const res = simulateBass({ room, shape: EMPTY_SHAPE, c, sources: [s], receivers: [r], t60: T60 });

  it('Quader: Frequenzgang wie die exakte Lösung', () => {
    expect(res.h.x).toBeCloseTo(h.x, 9);
    const ref = modal(s, r, res.freqs);
    for (const [lo, hi, limit] of [[15, 100, 0.6], [100, 150, 1.5]] as const) {
      const ix = res.freqs.map((f, i) => (f >= lo && f < hi ? i : -1)).filter((i) => i >= 0);
      const off = ix.reduce((a, i) => a + res.db[0][i] - ref[i], 0) / ix.length;
      const mean = ix.reduce((a, i) => a + Math.abs(res.db[0][i] - ref[i] - off), 0) / ix.length;
      expect(mean, `${lo}–${hi} Hz`).toBeLessThan(limit);
    }
  });

  it('Quader: erste Spitze bei der Längsmode c/2L = 28,58 Hz', () => {
    const pk = responsePeaks(res.freqs, res.db[0]);
    expect(Math.abs(pk[0].f - 343 / 12)).toBeLessThan(1);
  });

  it('mehrere Plätze: Spanne, Quelle in Wand wird in den Raum gesetzt', () => {
    const shape = { slopes: [{ side: 'left' as const, knee: 1.2, depth: 1.5 }], cutouts: [{ x: 4.5, y: 2.7, length: 1.5, width: 1.3 }] };
    const sim = simulateBass({ room, shape, c, sources: [{ x: 5.7, y: 3.7, z: 0.25 }, { x: 0.3, y: 2, z: 0.25 }], receivers: [{ x: 3.8, y: 1.3, z: 1.2 }, { x: 3.8, y: 2.7, z: 1.2 }], fmax: 120, df: 1 });
    expect(sim.cells).toBeLessThan(40 * 27 * 17);
    expect(sim.db.every((row) => row.every(Number.isFinite))).toBe(true);
    expect(seatSpreadFromSim(sim)).toBeGreaterThan(0);
  });
});
