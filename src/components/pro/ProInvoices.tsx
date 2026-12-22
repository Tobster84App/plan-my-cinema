/** Rechnungen: Liste im Konto, PDF-Knopf, Bestellungen in der Verwaltung (Zahlung erhalten, Storno). */
import { useEffect, useState } from 'preact/hooks';
import { PRO_UI } from '../../i18n/pro-ui';
import type { Lang } from '../../lib/format';
import { api, datumAnzeige, euroAnzeige, pdfSpeichern, type Bestellung } from '../../lib/pro';
import { Meldung } from './shared';

export function RechnungLaden({ lang, b }: { lang: Lang; b: Bestellung }) {
  const t = PRO_UI[lang];
  const [fehler, setFehler] = useState<string | null>(null);
  const laden = async () => {
    const a = await api<{ pdf: string; name: string }>('bestellung', 'pdf', { id: b.id });
    if (!a.ok) return setFehler(a.fehler);
    pdfSpeichern(a.daten.pdf, a.daten.name);
  };
  return (
    <>
      <button type="button" class="btn small" onClick={laden} aria-label={`${t.invoiceDownload} ${b.nummer}`}>{t.invoiceDownload}</button>
      <Meldung t={t} fehler={fehler} />
    </>
  );
}

const heute = () => new Date().toISOString().slice(0, 10);

function Zeile({ lang, b, mehr }: { lang: Lang; b: Bestellung; mehr?: preact.ComponentChildren }) {
  const t = PRO_UI[lang];
  const ueberfaellig = b.status === 'offen' && b.faellig !== null && b.faellig < heute();
  return (
    <li class="pro-invoice">
      <div class="pro-invoice-head">
        <strong>{b.nummer}</strong>
        <span class={`pro-pill st-${b.status}`}>{ueberfaellig ? t.overdue : t.invoiceStatus[b.status]}</span>
      </div>
      <p class="hint">
        {datumAnzeige(b.datum, lang)} · {t.invoiceArt[b.art]} · {euroAnzeige(b.brutto, lang)}
        {b.status === 'offen' && b.faellig && <> · {t.dueOn} {datumAnzeige(b.faellig, lang)}</>}
        {b.von && b.bis && b.status === 'bezahlt' && <> · {datumAnzeige(b.von, lang)}–{datumAnzeige(b.bis, lang)}</>}
      </p>
      {mehr}
      <div class="tools"><RechnungLaden lang={lang} b={b} /></div>
    </li>
  );
}

export function MeineRechnungen({ lang }: { lang: Lang }) {
  const t = PRO_UI[lang];
  const [liste, setListe] = useState<Bestellung[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  useEffect(() => { api<{ rechnungen: Bestellung[] }>('bestellung', 'rechnungen').then((a) => (a.ok ? setListe(a.daten.rechnungen) : setFehler(a.fehler))); }, []);
  return (
    <section class="pro-form">
      <h2>{t.invoices}</h2>
      <Meldung t={t} fehler={fehler} />
      {liste && (liste.length ? <ul class="pro-invoices">{liste.map((b) => <Zeile key={b.id} lang={lang} b={b} />)}</ul> : <p class="hint">{t.invoicesNone}</p>)}
    </section>
  );
}

type AdminBestellung = Bestellung & { email: string; name: string; firma: string; kontoId: number | null };

export function Bestellungen({ lang, geaendert }: { lang: Lang; geaendert: () => void }) {
  const t = PRO_UI[lang];
  const [liste, setListe] = useState<AdminBestellung[] | null>(null);
  const [fehlt, setFehlt] = useState<string[]>([]);
  const [fehler, setFehler] = useState<string | null>(null);
  const [am, setAm] = useState<Record<number, string>>({});
  const laden = () => api<{ bestellungen: AdminBestellung[]; fehlt: string[] }>('bestellung', 'liste').then((a) => {
    if (!a.ok) return setFehler(a.fehler);
    setListe(a.daten.bestellungen);
    setFehlt(a.daten.fehlt);
  });
  useEffect(() => { laden(); }, []);
  const aktion = async (aktion: 'bezahlt' | 'stornieren', b: AdminBestellung) => {
    if (aktion === 'stornieren' && !confirm(b.status === 'bezahlt' ? t.cancelPaidConfirm : t.cancelConfirm)) return;
    const a = await api('bestellung', aktion, { id: b.id, am: am[b.id] ?? heute() });
    if (!a.ok) return setFehler(a.fehler);
    setFehler(null);
    laden();
    geaendert();
  };
  return (
    <section class="pro-form">
      <h2>{t.ordersTitle}</h2>
      {fehlt.length > 0 && <p class="hint">{t.orderMissing} {fehlt.map((f) => t.orderMissingNames[f] ?? f).join(', ')}</p>}
      <Meldung t={t} fehler={fehler} />
      {liste && !liste.length && <p class="hint">{t.ordersNone}</p>}
      {liste && liste.length > 0 && (
        <ul class="pro-invoices">
          {liste.map((b) => (
            <Zeile key={b.id} lang={lang} b={b} mehr={
              <>
                <p class="hint">{b.name}{b.firma && ` · ${b.firma}`} · {b.email}</p>
                {b.status === 'offen' && b.art !== 'storno' && (
                  <div class="tools">
                    <label class="pro-paid">
                      {t.paidOn}{' '}
                      <input type="date" value={am[b.id] ?? heute()} max={heute()} onInput={(e) => setAm({ ...am, [b.id]: (e.target as HTMLInputElement).value })} />
                    </label>
                    <button type="button" class="btn small primary" onClick={() => aktion('bezahlt', b)}>{t.paidBtn}</button>
                    <button type="button" class="btn small danger" onClick={() => aktion('stornieren', b)}>{t.cancelBtn}</button>
                  </div>
                )}
                {b.status === 'bezahlt' && (
                  <div class="tools">
                    <button type="button" class="btn small danger" onClick={() => aktion('stornieren', b)}>{t.cancelBtn}</button>
                  </div>
                )}
                {b.art !== 'storno' && b.status !== 'storniert' && <p class="hint">{b.sofort ? t.startNow : t.startLater}</p>}
              </>
            } />
          ))}
        </ul>
      )}
    </section>
  );
}
