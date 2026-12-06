/** Auswahllisten für Leinwand und Beamer – genutzt von Rechner 1 und vom Assistenten. */
import projectorData from '../../data/projectors.json';
import { validateProjectors } from '../lib/projectors';

export const ASPECTS = [
  { v: 16 / 9, de: '16:9 (1,78:1)', en: '16:9 (1.78:1)' },
  { v: 2, de: '2,00:1 (Univisium)', en: '2.00:1 (Univisium)' },
  { v: 2.35, de: '2,35:1 Cinemascope', en: '2.35:1 CinemaScope' },
  { v: 2.39, de: '2,39:1', en: '2.39:1' },
  { v: 2.4, de: '2,40:1', en: '2.40:1' },
];

export const PROJECTORS = validateProjectors(projectorData).valid;
export const MANUFACTURERS = [...new Set(PROJECTORS.map((p) => p.manufacturer))].sort();

/** Wert für das Auswahlfeld: nächstliegendes Seitenverhältnis der Liste */
export const aspectValue = (a: number) => String(ASPECTS.find((x) => Math.abs(x.v - a) < 0.005)?.v ?? a);
