/** Startet die Bass-Simulation im Web Worker, sobald sich Raum, Subs oder Plätze ändern (verzögert, ältere Läufe werden abgebrochen). */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { BassSimInput, BassSimResult } from '../lib/fdtd';
import { speedOfSound } from '../lib/modes';
import { bassSources } from '../lib/modes-calc';
import type { RoomModel } from '../lib/room';
import { seatPositions } from '../lib/seating';

export type BassSimState = { status: 'off' | 'waiting' | 'running' | 'done' | 'error'; progress: number; result: BassSimResult | null };

export function simInput(m: RoomModel): BassSimInput {
  const c = speedOfSound(m.acoustics.temperatureC);
  return { room: m.room, shape: m.shape, c, sources: bassSources(m, c), receivers: seatPositions(m).map((s) => s.pos) };
}

const DEBOUNCE_MS = 500;

export function useBassSim(m: RoomModel, enabled: boolean): BassSimState {
  const [st, setSt] = useState<BassSimState>({ status: 'off', progress: 0, result: null });
  const worker = useRef<Worker | null>(null);
  const runId = useRef(0);
  const key = enabled ? JSON.stringify(simInput(m)) : '';

  useEffect(() => {
    if (!enabled) {
      setSt({ status: 'off', progress: 0, result: null });
      return;
    }
    if (typeof Worker === 'undefined') {
      setSt({ status: 'error', progress: 0, result: null });
      return;
    }
    setSt((s) => ({ ...s, status: 'waiting', progress: 0 }));
    const id = ++runId.current;
    const timer = setTimeout(() => {
      // laufende Rechnung abbrechen: Worker beenden und neu starten
      worker.current?.terminate();
      const w = new Worker(new URL('../workers/bass-sim.worker.ts', import.meta.url), { type: 'module' });
      worker.current = w;
      w.onmessage = (e: MessageEvent<{ id: number; progress?: number; result?: BassSimResult; error?: string }>) => {
        if (e.data.id !== runId.current) return;
        if (e.data.result) setSt({ status: 'done', progress: 1, result: e.data.result });
        else if (e.data.error) setSt({ status: 'error', progress: 0, result: null });
        else if (e.data.progress != null) setSt((s) => ({ ...s, status: 'running', progress: e.data.progress! }));
      };
      w.onerror = () => setSt({ status: 'error', progress: 0, result: null });
      w.postMessage({ id, input: JSON.parse(key) });
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [key, enabled]);

  useEffect(() => () => worker.current?.terminate(), []);
  return st;
}
