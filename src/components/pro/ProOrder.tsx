/** Pro bestellen bzw. verlängern: Preis, Laufzeit, Rechnungsanschrift, Zustimmungen, Bestellbutton. Rechtstexte sind Entwürfe. */
import { useEffect, useState } from 'preact/hooks';
import { PRO_UI } from '../../i18n/pro-ui';
import { path } from '../../i18n/routes';
import type { Lang } from '../../lib/format';
import { api, datumAnzeige, euroAnzeige, type BestellInfo, type Bestellung, type Konto } from '../../lib/pro';
import { RechnungLaden } from './ProInvoices';
import { Feld, Meldung, MitKonto, ProNav } from './shared';

export default function ProOrder({ lang }: { lang: Lang }) {
  const t = PRO_UI[lang];
  return (
    <MitKonto lang={lang}>
      {(k, setK) => (
        <>
          <ProNav lang={lang} konto={k} aktiv="account" />
          {k.rolle === 'admin' ? <Admin lang={lang} /> : <Laden lang={lang} k={k} setK={setK} />}
          <p class="hint"><a href={path('proAccount', lang)}>← {t.navAccount}</a></p>
        </>
      )}
    </MitKonto>
  );
}

// Der Verwalter bestellt nicht selbst, sieht aber, was für das Öffnen noch fehlt
function Admin({ lang }: { lang: Lang }) {
  const t = PRO_UI[lang];
  const [info, setInfo] = useState<BestellInfo | null>(null);
  useEffect(() => { api<BestellInfo>('bestellung', 'info').then((a) => a.ok && setInfo(a.daten)); }, []);
  if (!info) return <p class="hint">{t.loading}</p>;
  if (!info.fehlt.length) return <section class="card pro-status"><strong>{t.orderAdmin}</strong></section>;
  return <Geschlossen lang={lang} fehlt={info.fehlt} admin />;
}

function Geschlossen({ lang, fehlt, admin }: { lang: Lang; fehlt: string[]; admin: boolean }) {
  const t = PRO_UI[lang];
  return (
    <section class="card pro-status">
      <strong>{t.orderClosed}</strong>
      {admin && fehlt.length > 0 && (
        <p class="hint">{t.orderMissing} {fehlt.map((f) => t.orderMissingNames[f] ?? f).join(', ')}</p>
      )}
    </section>
  );
}

function Laden({ lang, k, setK }: { lang: Lang; k: Konto; setK: (k: Konto) => void }) {
  const t = PRO_UI[lang];
  const [info, setInfo] = useState<BestellInfo | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  useEffect(() => { api<BestellInfo>('bestellung', 'info').then((a) => (a.ok ? setInfo(a.daten) : setFehler(a.fehler))); }, []);
  if (fehler) return <Meldung t={t} fehler={fehler} />;
  if (!info) return <p class="hint">{t.loading}</p>;
  if (info.offen) return <Offen lang={lang} b={info.offen} />;
  if (info.fehlt.length || !info.preis) return <Geschlossen lang={lang} fehlt={info.fehlt} admin={false} />;
  return <Formular lang={lang} k={k} info={info} fertig={(b) => { setK({ ...k, status: k.status === 'frei' ? 'wartet' : k.status }); setInfo({ ...info, offen: b }); }} />;
}

function Offen({ lang, b }: { lang: Lang; b: Bestellung }) {
  const t = PRO_UI[lang];
  return (
    <section class="card pro-status" role="status">
      <strong>{t.orderDone}</strong>
      <p>{t.orderOpen(b.nummer, euroAnzeige(b.brutto, lang), datumAnzeige(b.faellig, lang))}</p>
      <div><RechnungLaden lang={lang} b={b} /></div>
    </section>
  );
}

function Formular({ lang, k, info, fertig }: { lang: Lang; k: Konto; info: BestellInfo; fertig: (b: Bestellung) => void }) {
  const t = PRO_UI[lang];
  const p = info.preis!;
  const [f, setF] = useState({ name: k.name, firma: k.firma, strasse: k.strasse, plz: k.plz, ort: k.ort, ustid: k.ustid ?? '' });
  const [bedingungen, setBedingungen] = useState(false);
  const [sofort, setSofort] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof f) => (v: string) => { setF({ ...f, [key]: v }); setFehler(null); };
  const neu = info.art.art === 'neu';
  const senden = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    const a = await api<{ bestellung: Bestellung }>('bestellung', 'bestellen', { ...f, land: 'Deutschland', bedingungen, sofort });
    setBusy(false);
    if (!a.ok) return setFehler(a.fehler);
    fertig(a.daten.bestellung);
  };
  return (
    <form class="pro-form" onSubmit={senden}>
      <section class="card pro-order-box">
        <h2>{neu ? t.orderTitle : t.orderRenewTitle}</h2>
        <p class="pro-price">{t.orderPrice(euroAnzeige(p.brutto, lang), p.satz)}</p>
        <p>{t.orderLead}</p>
        <p>{neu ? t.orderPeriodNew : t.orderPeriodRenew(datumAnzeige(info.art.von, lang), datumAnzeige(info.art.bis, lang))}</p>
        <p class="hint">{t.orderPay(info.zahlungszielTage)}</p>
      </section>
      <h2>{t.orderAddress}</h2>
      <Feld id="o-name" label={t.name} value={f.name} onInput={set('name')} required maxLength={150} autocomplete="name" />
      <Feld id="o-firma" label={t.company} value={f.firma} onInput={set('firma')} maxLength={150} autocomplete="organization" />
      <Feld id="o-strasse" label={t.street} value={f.strasse} onInput={set('strasse')} required maxLength={150} autocomplete="street-address" />
      <div class="row2">
        <Feld id="o-plz" label={t.zip} value={f.plz} onInput={set('plz')} required maxLength={5} autocomplete="postal-code" />
        <Feld id="o-ort" label={t.city} value={f.ort} onInput={set('ort')} required maxLength={100} autocomplete="address-level2" />
      </div>
      <p class="hint">{t.country}: {t.orderCountryDe}</p>
      <Feld id="o-ustid" label={t.vatId} value={f.ustid} onInput={set('ustid')} maxLength={20} />
      <label class="check">
        <input type="checkbox" checked={bedingungen} onChange={(e) => setBedingungen((e.target as HTMLInputElement).checked)} required />
        <span>
          {t.orderTerms[0]} <a href={path('proTerms', lang)} target="_blank">{t.orderTerms[1]}</a> {t.orderTerms[2]}{' '}
          <a href={path('proWithdrawal', lang)} target="_blank">{t.orderTerms[3]}</a>{lang === 'de' ? ' ' : ''}{t.orderTerms[4]}
        </span>
      </label>
      <label class="check">
        <input type="checkbox" checked={sofort} onChange={(e) => setSofort((e.target as HTMLInputElement).checked)} />
        <span>{t.orderStart}</span>
      </label>
      {!sofort && <p class="hint">{t.orderStartHint(info.widerrufTage)}</p>}
      <Meldung t={t} fehler={fehler} />
      <p class="pro-price-sum">{t.orderPrice(euroAnzeige(p.brutto, lang), p.satz)}</p>
      <div><button class="btn primary" type="submit" disabled={busy}>{t.orderBtn}</button></div>
    </form>
  );
}
