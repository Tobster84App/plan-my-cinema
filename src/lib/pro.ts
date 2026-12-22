/**
 * Plan My Cinema Pro – Anbindung an die PHP-Schnittstelle unter /api/ und reine Hilfsfunktionen.
 * Anfragen nur als JSON-POST mit Kopfzeile X-PMC: 1 (der Server lehnt alles andere ab).
 * Das Sitzungs-Cookie setzt erst die Anmeldung; ohne Anmeldung wird nichts gespeichert.
 */
export type Zugang = 'voll' | 'export' | 'keiner';
export type KontoStatus = 'unbestaetigt' | 'frei' | 'wartet' | 'aktiv' | 'gesperrt';

export interface Konto {
  email: string;
  name: string;
  firma: string;
  strasse: string;
  plz: string;
  ort: string;
  land: string;
  ustid: string;
  sprache: 'de' | 'en';
  status: KontoStatus;
  rolle: 'kunde' | 'admin';
  lizenzBis: string | null;
  test: boolean;
  zugang: Zugang;
  gekuendigt: boolean;
  berichtFirma: string;
  hatLogo: boolean;
  /** bezahlt, Pro startet erst nach der Widerrufsfrist */
  startetAm?: string | null;
}

export interface RaumKopf {
  id: number;
  gruppe: number;
  kunde: string;
  name: string;
  variante: 'A' | 'B' | 'C';
  notiz: string;
  geaendert: string;
  version: number;
}

export type Endpunkt = 'konto' | 'raeume' | 'verwaltung' | 'bestellung' | 'erklaerung';
export type ApiErgebnis<T> = { ok: true; daten: T } | { ok: false; fehler: string; http: number; mehr: Record<string, unknown> };

type FetchFn = (url: string, init: RequestInit) => Promise<{ status: number; json(): Promise<unknown> }>;

export async function api<T = Record<string, unknown>>(
  endpunkt: Endpunkt,
  aktion: string,
  body: Record<string, unknown> = {},
  f: FetchFn = (u, i) => fetch(u, i),
): Promise<ApiErgebnis<T>> {
  let status = 0;
  try {
    const r = await f(`/api/${endpunkt}.php?aktion=${encodeURIComponent(aktion)}`, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', 'X-PMC': '1' },
      body: JSON.stringify(body),
    });
    status = r.status;
    const d = (await r.json()) as Record<string, unknown>;
    if (status >= 200 && status < 300 && d && d.ok === true) return { ok: true, daten: d as T };
    const { fehler, ...mehr } = d ?? {};
    return { ok: false, fehler: typeof fehler === 'string' ? fehler : 'unbekannt', http: status, mehr };
  } catch {
    return { ok: false, fehler: status ? 'antwort' : 'netz', http: status, mehr: {} };
  }
}

/* ---------- Räume nach Kunde und Raum ordnen ---------- */

export interface RaumGruppe {
  gruppe: number;
  name: string;
  kunde: string;
  varianten: RaumKopf[];
  geaendert: string;
}
export interface KundenGruppe {
  kunde: string;
  raeume: RaumGruppe[];
}

const vergleich = (a: string, b: string) => a.localeCompare(b, 'de', { sensitivity: 'base' });

/** Kunden alphabetisch, „ohne Kunde“ (leer) zuletzt; Räume alphabetisch; Varianten A, B, C. */
export function ordneRaeume(liste: RaumKopf[]): KundenGruppe[] {
  const gruppen = new Map<number, RaumGruppe>();
  for (const r of liste) {
    let g = gruppen.get(r.gruppe);
    if (!g) {
      g = { gruppe: r.gruppe, name: r.name, kunde: r.kunde, varianten: [], geaendert: r.geaendert };
      gruppen.set(r.gruppe, g);
    }
    g.varianten.push(r);
    if (r.geaendert > g.geaendert) g.geaendert = r.geaendert;
  }
  const kunden = new Map<string, RaumGruppe[]>();
  for (const g of gruppen.values()) {
    g.varianten.sort((a, b) => a.variante.localeCompare(b.variante));
    // Name des Raums = Name der ersten Variante
    g.name = g.varianten[0].name;
    const k = g.kunde.trim();
    kunden.set(k, [...(kunden.get(k) ?? []), g]);
  }
  return [...kunden.entries()]
    .sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : vergleich(a, b)))
    .map(([kunde, raeume]) => ({ kunde, raeume: raeume.sort((a, b) => vergleich(a.name, b.name) || a.gruppe - b.gruppe) }));
}

/** Datum aus der Datenbank (UTC, „YYYY-MM-DD HH:MM:SS“) als Tag in Ortszeit. */
export function datumAnzeige(iso: string | null, lang: 'de' | 'en'): string {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(lang === 'de' ? 'de-DE' : 'en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** Logo-Datei prüfen, bevor sie verschickt wird (der Server prüft noch einmal). */
export function logoPruefen(datei: { type: string; size: number }): 'ok' | 'format' | 'gross' {
  if (datei.type !== 'image/png' && datei.type !== 'image/jpeg') return 'format';
  if (datei.size > 500_000) return 'gross';
  return 'ok';
}

/** Raum-IDs aus dem Adressanker lesen: „#id=5“ oder „#ids=1,2,3“ → eindeutige positive Ganzzahlen, höchstens max. */
export function idsAusHash(hash: string, max: number): number[] {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const roh = (p.get('ids') ?? p.get('id') ?? '').split(',');
  const ids: number[] = [];
  for (const r of roh) {
    if (!/^\d{1,10}$/.test(r.trim())) continue;
    const n = Number(r.trim());
    if (n > 0 && !ids.includes(n)) ids.push(n);
    if (ids.length >= max) break;
  }
  return ids;
}

/** Bestellung bzw. Rechnung, wie der Server sie meldet (Beträge in Cent, Storno negativ). */
export interface Bestellung {
  id: number;
  nummer: string;
  art: 'neu' | 'verlaengerung' | 'storno';
  datum: string;
  faellig: string | null;
  brutto: number;
  status: 'offen' | 'bezahlt' | 'storniert' | 'erledigt';
  bezahltAm: string | null;
  von: string | null;
  bis: string | null;
  stornoZu: number | null;
  /** Kunde hat sofortigen Beginn vor Ablauf der Widerrufsfrist verlangt */
  sofort: boolean;
}
export interface BestellInfo {
  fehlt: string[];
  preis: { brutto: number; netto: number; ust: number; satz: number } | null;
  art: { art: 'neu' | 'verlaengerung'; von: string | null; bis: string | null };
  offen: Bestellung | null;
  zahlungszielTage: number;
  kleinunternehmer: boolean;
  widerrufTage: number;
}

/** Cent als Eurobetrag: 11900 → „119,00 €“ (de) bzw. „€119.00“ (en). */
export function euroAnzeige(cent: number, lang: 'de' | 'en'): string {
  return new Intl.NumberFormat(lang === 'de' ? 'de-DE' : 'en-IE', { style: 'currency', currency: 'EUR' }).format(cent / 100);
}

/** Base64-PDF vom Server als Datei speichern (im Browser). */
export function pdfSpeichern(base64: string, name: string): void {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
