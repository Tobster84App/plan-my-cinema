/** Web Worker: rechnet die Bass-Simulation im Hintergrund, damit die Seite bedienbar bleibt. */
import { simulateBass, type BassSimInput } from '../lib/fdtd';

self.onmessage = (e: MessageEvent<{ id: number; input: BassSimInput }>) => {
  const { id, input } = e.data;
  try {
    const result = simulateBass(input, (progress) => (self as unknown as Worker).postMessage({ id, progress }));
    (self as unknown as Worker).postMessage({ id, result });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, error: String(err) });
  }
};
