/**
 * Erzeugt dist/data/speakers.json: kompakte Auswahlliste für den Pegel-Rechner und den Assistenten.
 * Quelle: data/speakers.json (nur Herstellerangaben). Enthält nur passive Lautsprecher mit Empfindlichkeit.
 */
import data from '../../../data/speakers.json';
import { isPickable, toPick, validateSpeakers } from '../../lib/speakerdb';

export function GET() {
  const { valid, errors } = validateSpeakers(data);
  if (errors.length) throw new Error('data/speakers.json: ' + errors.join('; '));
  const list = valid.filter(isPickable).map(toPick);
  return new Response(JSON.stringify({ version: 1, speakers: list }), { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
