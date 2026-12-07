/**
 * Bass-Simulation für Räume, die kein Quader sind (Rechner 2 ab Raummodell v12).
 *
 * Verfahren: FDTD (Finite Differenzen im Zeitbereich) auf einem versetzten Gitter (Druck in den Zellen,
 * Schnelle auf den Zellflächen), linearisierte Schallwellengleichung:
 *   ∂u/∂t = −(1/ρ) ∇p,   ∂p/∂t = −ρc² ∇·u
 * Wände (auch Schrägen und Aussparungen) sind schallhart: Schnelle auf Flächen zwischen Luft und Wand = 0.
 * Schrägen werden als Treppe aus Zellen angenähert. Stabilitätsgrenze (Courant):  c·Δt ≤ 1 / √(1/Δx² + 1/Δy² + 1/Δz²).
 * Quelle: Wikipedia (engl.) „Finite-difference time-domain method“; Schema wie Yee (1966), übertragen auf Akustik.
 *
 * Dämpfung: Die Antwort wird mit e^(−t/τ) gewichtet, τ = T60 / 6,908 (60 dB Abfall nach T60). Das entspricht gleicher
 * Dämpfung aller Moden. T60 ist eine Annahme (eigene Festlegung), kein Messwert des Raums.
 *
 * Ausgabe: Pegel je Platz und Frequenz für eine Quelle mit konstanter Volumenbeschleunigung (Subwoofer im geschlossenen
 * Gehäuse oberhalb seiner Resonanz: im Freifeld ein gerader Frequenzgang). 0 dB = Mittelwert über alle Plätze und Frequenzen.
 * Geprüft gegen die exakte Lösung des Quaders (Modensumme) in tests/fdtd.test.ts.
 */
import type { Point, Source } from './modes';
import { inCutout, ceilingAt, type RoomShape } from './shape';

type Dims = { length: number; width: number; height: number };

export interface BassSimInput {
  room: Dims;
  shape: RoomShape;
  /** Schallgeschwindigkeit in m/s */
  c: number;
  sources: Source[];
  receivers: Point[];
  /** Zielgröße der Gitterzellen in m (wird je Richtung so angepasst, dass die Raummaße genau aufgehen) */
  grid?: number;
  fmin?: number;
  fmax?: number;
  df?: number;
  /** angenommene Nachhallzeit für die Dämpfung in s */
  t60?: number;
}

/** Standardwerte (eigene Festlegungen): 15-cm-Raster, 15–150 Hz, 0,5 Hz Schritte, T60 = 0,5 s. */
export const BASS_SIM_DEFAULTS = { grid: 0.15, fmin: 15, fmax: 150, df: 0.5, t60: 0.5 } as const;

export interface BassSimResult {
  freqs: number[];
  /** dB je Platz (Reihenfolge wie receivers) und Frequenz */
  db: number[][];
  cells: number;
  steps: number;
  /** tatsächliche Zellgröße je Richtung */
  h: { x: number; y: number; z: number };
}

/** Liegt die Zellmitte in Luft? */
const airAt = (room: Dims, shape: RoomShape, x: number, y: number, z: number) => !inCutout(shape, x, y) && z < ceilingAt(room, shape, x, y);

export function simulateBass(input: BassSimInput, onProgress?: (fraction: number) => void): BassSimResult {
  const o = { ...BASS_SIM_DEFAULTS, ...input };
  const { room, shape, c } = input;
  const nx = Math.max(2, Math.round(room.length / o.grid));
  const ny = Math.max(2, Math.round(room.width / o.grid));
  const nz = Math.max(2, Math.round(room.height / o.grid));
  const hx = room.length / nx;
  const hy = room.width / ny;
  const hz = room.height / nz;
  const sx = nx;
  const sxy = nx * ny;
  const N = nx * ny * nz;

  const air = new Uint8Array(N);
  let cells = 0;
  for (let k = 0, n = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++, n++) {
        if (airAt(room, shape, (i + 0.5) * hx, (j + 0.5) * hy, (k + 0.5) * hz)) {
          air[n] = 1;
          cells++;
        }
      }
  // offene Flächen: u?[n] liegt zwischen Zelle n und ihrer Nachbarzelle auf der kleineren Seite
  const ox = new Uint8Array(N);
  const oy = new Uint8Array(N);
  const oz = new Uint8Array(N);
  for (let k = 0, n = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++, n++) {
        if (!air[n]) continue;
        if (i > 0 && air[n - 1]) ox[n] = 1;
        if (j > 0 && air[n - sx]) oy[n] = 1;
        if (k > 0 && air[n - sxy]) oz[n] = 1;
      }

  /** Zelle eines Punkts; liegt sie nicht in Luft, die nächstgelegene Luftzelle (Quelle an der Schräge o. Ä.) */
  const cellOf = (q: Point): number => {
    const ci = Math.min(nx - 1, Math.max(0, Math.floor(q.x / hx)));
    const cj = Math.min(ny - 1, Math.max(0, Math.floor(q.y / hy)));
    const ck = Math.min(nz - 1, Math.max(0, Math.floor(q.z / hz)));
    const n0 = (ck * ny + cj) * nx + ci;
    if (air[n0]) return n0;
    let best = -1;
    let bd = Infinity;
    for (let k = 0, n = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++, n++) {
          if (!air[n]) continue;
          const d = ((i - ci) * hx) ** 2 + ((j - cj) * hy) ** 2 + ((k - ck) * hz) ** 2;
          if (d < bd) {
            bd = d;
            best = n;
          }
        }
    return best;
  };

  const dt = 0.99 / (c * Math.sqrt(1 / hx ** 2 + 1 / hy ** 2 + 1 / hz ** 2));
  const Cx = (c * dt) / hx;
  const Cy = (c * dt) / hy;
  const Cz = (c * dt) / hz;
  const tau = o.t60 / 6.908;
  // Laufzeit: bis die Dämpfung 60 dB erreicht hat, plus größte Quellenverzögerung und Anlauf des Pulses
  const sig = 1 / (2 * Math.PI * o.fmax * 0.75);
  const t0 = 6 * sig;
  const maxDelay = Math.max(0, ...input.sources.map((s) => s.delay ?? 0));
  const steps = Math.ceil((o.t60 + maxDelay + 2 * t0) / dt);

  const src = input.sources.map((s) => ({ n: cellOf(s), gain: s.gain ?? 1, delay: s.delay ?? 0 }));
  const rec = input.receivers.map(cellOf);
  const p = new Float32Array(N);
  const ux = new Float32Array(N);
  const uy = new Float32Array(N);
  const uz = new Float32Array(N);
  const R = rec.length;
  const out = new Float32Array(steps * R);
  /** Quellsignal: Ableitung eines Gaußpulses (mittelwertfrei, sonst steigt der Druck im geschlossenen Raum an) */
  const pulse = (t: number) => {
    const a = (t - t0) / sig;
    return -a * Math.exp(-0.5 * a * a);
  };
  const report = Math.max(1, Math.floor(steps / 50));

  for (let s = 0; s < steps; s++) {
    for (let n = 0; n < N; n++) {
      if (ox[n]) ux[n] -= Cx * (p[n] - p[n - 1]);
      if (oy[n]) uy[n] -= Cy * (p[n] - p[n - sx]);
      if (oz[n]) uz[n] -= Cz * (p[n] - p[n - sxy]);
    }
    for (let k = 0, n = 0; k < nz; k++)
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++, n++) {
          if (!air[n]) continue;
          const ddx = (i + 1 < nx ? ux[n + 1] : 0) - ux[n];
          const ddy = (j + 1 < ny ? uy[n + sx] : 0) - uy[n];
          const ddz = (k + 1 < nz ? uz[n + sxy] : 0) - uz[n];
          p[n] -= Cx * ddx + Cy * ddy + Cz * ddz;
        }
    const t = s * dt;
    for (const q of src) p[q.n] += q.gain * pulse(t - q.delay);
    for (let r = 0; r < R; r++) out[s * R + r] = p[rec[r]];
    if (onProgress && s % report === 0) onProgress((s / steps) * 0.9);
  }

  // Frequenzgang je Platz: DFT der gedämpften Antwort ÷ DFT des Pulses (ohne Verzögerung), ÷ ω (konstante Volumenbeschleunigung)
  const freqs: number[] = [];
  for (let f = o.fmin; f <= o.fmax + 1e-9; f += o.df) freqs.push(Math.round(f * 1000) / 1000);
  const db: number[][] = Array.from({ length: R }, () => new Array<number>(freqs.length));
  const damp = new Float32Array(steps);
  for (let s = 0; s < steps; s++) damp[s] = Math.exp(-(s * dt) / tau);
  const re = new Float64Array(R);
  const im = new Float64Array(R);
  freqs.forEach((f, fi) => {
    const w = 2 * Math.PI * f * dt;
    const cw = Math.cos(w);
    const sw = Math.sin(w);
    let cr = 1;
    let ci = 0;
    let pr = 0;
    let pi = 0;
    re.fill(0);
    im.fill(0);
    for (let s = 0; s < steps; s++) {
      const e = damp[s];
      for (let r = 0; r < R; r++) {
        const v = out[s * R + r] * e;
        re[r] += v * cr;
        im[r] -= v * ci;
      }
      const g = pulse(s * dt);
      pr += g * cr;
      pi -= g * ci;
      // Drehzeiger e^{iωs·dt} weiterdrehen
      const nr = cr * cw - ci * sw;
      ci = cr * sw + ci * cw;
      cr = nr;
    }
    const pm = pr * pr + pi * pi;
    for (let r = 0; r < R; r++) db[r][fi] = 10 * Math.log10((re[r] * re[r] + im[r] * im[r]) / pm) - 20 * Math.log10(f);
    if (onProgress && fi % 20 === 0) onProgress(0.9 + (0.1 * fi) / freqs.length);
  });
  // 0 dB = Mittelwert über alle Plätze und Frequenzen
  let sum = 0;
  let cnt = 0;
  for (const row of db) for (const v of row) if (Number.isFinite(v)) (sum += v), cnt++;
  const mean = cnt ? sum / cnt : 0;
  for (const row of db) for (let i = 0; i < row.length; i++) row[i] -= mean;
  onProgress?.(1);
  return { freqs, db, cells, steps, h: { x: hx, y: hy, z: hz } };
}

/** Deutliche Spitzen (mindestens `prominence` dB über der Umgebung) eines Frequenzgangs. */
export function responsePeaks(freqs: number[], db: number[], prominence = 3): { f: number; db: number }[] {
  const out: { f: number; db: number }[] = [];
  for (let i = 1; i < db.length - 1; i++) {
    if (!(db[i] > db[i - 1] && db[i] >= db[i + 1])) continue;
    let l = db[i];
    for (let j = i - 1; j >= 0 && db[j] <= db[i]; j--) l = Math.min(l, db[j]);
    let r = db[i];
    for (let j = i + 1; j < db.length && db[j] <= db[i]; j++) r = Math.min(r, db[j]);
    if (db[i] - Math.max(l, r) >= prominence) out.push({ f: freqs[i], db: db[i] });
  }
  return out;
}

/**
 * Unterschied zwischen den Plätzen: je Frequenz Spanne (lautester − leisester Platz), gemittelt über den Bereich.
 * Entspricht der „mittleren Spanne“ aus Rechner 2, hier aus dem simulierten Frequenzgang.
 */
export function seatSpreadFromSim(r: BassSimResult, fmax = 120): number {
  if (r.db.length < 2) return 0;
  let sum = 0;
  let n = 0;
  r.freqs.forEach((f, i) => {
    if (f > fmax) return;
    const v = r.db.map((row) => row[i]);
    sum += Math.max(...v) - Math.min(...v);
    n++;
  });
  return n ? sum / n : 0;
}
