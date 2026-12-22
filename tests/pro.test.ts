import { describe, expect, it } from 'vitest';
import { api, datumAnzeige, euroAnzeige, idsAusHash, logoPruefen, ordneRaeume, type RaumKopf } from '../src/lib/pro';
import { loadPro, savePro, type KeyValueStore } from '../src/lib/storage';

const kopf = (id: number, gruppe: number, kunde: string, name: string, variante: 'A' | 'B' | 'C', geaendert = '2026-12-01 10:00:00'): RaumKopf =>
  ({ id, gruppe, kunde, name, variante, notiz: '', geaendert, version: 1 });

describe('ordneRaeume', () => {
  it('ordnet nach Kunde (leer zuletzt), Raum und Variante', () => {
    const r = ordneRaeume([
      kopf(5, 1, 'Familie Becker', 'Keller Kino', 'B', '2026-12-05 08:00:00'),
      kopf(1, 1, 'Familie Becker', 'Keller Kino', 'A'),
      kopf(7, 7, '', 'Mein Kino', 'A'),
      kopf(3, 3, 'Anders', 'Wohnzimmer', 'A'),
      kopf(9, 9, 'Familie Becker', 'Dachboden', 'A'),
    ]);
    expect(r.map((k) => k.kunde)).toEqual(['Anders', 'Familie Becker', '']);
    expect(r[1].raeume.map((g) => g.name)).toEqual(['Dachboden', 'Keller Kino']);
    expect(r[1].raeume[1].varianten.map((v) => v.variante)).toEqual(['A', 'B']);
    // jüngste Änderung der Gruppe = neueste Variante
    expect(r[1].raeume[1].geaendert).toBe('2026-12-05 08:00:00');
  });
  it('Groß-/Kleinschreibung und Umlaute beim Sortieren', () => {
    const r = ordneRaeume([kopf(1, 1, 'zander', 'a', 'A'), kopf(2, 2, 'Ärzte', 'a', 'A'), kopf(3, 3, 'Bauer', 'a', 'A')]);
    expect(r.map((k) => k.kunde)).toEqual(['Ärzte', 'Bauer', 'zander']);
  });
  it('leere Liste', () => expect(ordneRaeume([])).toEqual([]));
});

describe('api', () => {
  it('schickt JSON-POST mit X-PMC und liefert Daten', async () => {
    let gesehen: { url: string; init: RequestInit } | null = null;
    const r = await api('konto', 'ich', { a: 1 }, async (url, init) => {
      gesehen = { url, init };
      return { status: 200, json: async () => ({ ok: true, konto: null }) };
    });
    expect(r).toEqual({ ok: true, daten: { ok: true, konto: null } });
    expect(gesehen!.url).toBe('/api/konto.php?aktion=ich');
    expect(gesehen!.init.method).toBe('POST');
    expect((gesehen!.init.headers as Record<string, string>)['X-PMC']).toBe('1');
    expect(gesehen!.init.body).toBe('{"a":1}');
  });
  it('Fehler des Servers mit Zusatzangaben', async () => {
    const r = await api('raeume', 'anlegen', {}, async () => ({ status: 400, json: async () => ({ fehler: 'zuVieleRaeume', max: 200 }) }));
    expect(r).toEqual({ ok: false, fehler: 'zuVieleRaeume', http: 400, mehr: { max: 200 } });
  });
  it('Netzfehler und kaputte Antwort', async () => {
    expect(await api('konto', 'ich', {}, async () => { throw new Error('offline'); })).toMatchObject({ ok: false, fehler: 'netz' });
    expect(await api('konto', 'ich', {}, async () => ({ status: 500, json: async () => { throw new Error('html'); } }))).toMatchObject({ ok: false, fehler: 'antwort', http: 500 });
  });
});

describe('Hilfen', () => {
  it('datumAnzeige: Datenbankzeit ist UTC', () => {
    expect(datumAnzeige('2027-12-17', 'de')).toBe('17.12.2027');
    expect(datumAnzeige('2027-12-17', 'en')).toBe('17/12/2027');
    expect(datumAnzeige(null, 'de')).toBe('');
  });
  it('logoPruefen: PNG/JPEG bis 500 KB', () => {
    expect(logoPruefen({ type: 'image/png', size: 500_000 })).toBe('ok');
    expect(logoPruefen({ type: 'image/png', size: 500_001 })).toBe('gross');
    expect(logoPruefen({ type: 'image/gif', size: 10 })).toBe('format');
  });
});

describe('Pro-Merker im Browser', () => {
  const mem = (): KeyValueStore & { data: Record<string, string> } => {
    const data: Record<string, string> = {};
    return { data, getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v; } };
  };
  it('speichert und lädt, prüft den geöffneten Raum', () => {
    const s = mem();
    savePro({ angemeldet: true, offen: { id: 3, version: 2, name: 'Kino', variante: 'B', kunde: 'X' } }, s);
    expect(loadPro(s)?.offen).toEqual({ id: 3, version: 2, name: 'Kino', variante: 'B', kunde: 'X' });
    s.data['pmc-pro'] = JSON.stringify({ angemeldet: true, offen: { id: -1, version: 1 } });
    expect(loadPro(s)).toEqual({ angemeldet: true, offen: null });
    s.data['pmc-pro'] = 'kaputt';
    expect(loadPro(s)).toBeNull();
    savePro(null, s);
    expect(loadPro(s)).toBeNull();
  });
});

describe('idsAusHash', () => {
  it('liest eine ID für den Bericht', () => {
    expect(idsAusHash('#id=5', 1)).toEqual([5]);
  });
  it('liest bis zu drei IDs für den Vergleich, ohne Doppelte und Unsinn', () => {
    expect(idsAusHash('#ids=3,1,3,x,-2,0,7,9', 3)).toEqual([3, 1, 7]);
  });
  it('leer ohne Anker', () => {
    expect(idsAusHash('', 3)).toEqual([]);
  });
});

describe('euroAnzeige', () => {
  it('formatiert Cent als Euro', () => {
    expect(euroAnzeige(11900, 'de').replace(/\s/g, ' ')).toBe('119,00 €');
    expect(euroAnzeige(-11900, 'de').replace(/\s/g, ' ')).toBe('-119,00 €');
    expect(euroAnzeige(11900, 'en')).toBe('€119.00');
  });
});
