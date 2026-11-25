import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { METHODS } from '../src/i18n/methods-data';

describe('Seite Rechenwege & Quellen', () => {
  const items = METHODS.flatMap((g) => g.items);
  it('jeder Eintrag hat DE- und EN-Text, Formel und Quelle', () => {
    for (const m of items) {
      expect(m.title.de && m.title.en && m.formula.de && m.formula.en).toBeTruthy();
      expect(m.sources.length).toBeGreaterThan(0);
    }
  });
  it('genannte Testdateien existieren', () => {
    for (const m of items.filter((x) => x.test)) expect(existsSync(`tests/${m.test}`), m.test).toBe(true);
  });
  it('eigene Festlegungen sind als solche gekennzeichnet und haben keine fremde Quelle', () => {
    for (const m of items.filter((x) => x.own)) expect(m.sources.every((s) => !s.href)).toBe(true);
  });
});
