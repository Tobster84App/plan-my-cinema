/** Konto: Status, Angaben für Rechnung und Bericht, Logo, Datenexport, Passwort, Löschen. */
import { useEffect, useState } from 'preact/hooks';
import { PRO_UI } from '../../i18n/pro-ui';
import { path } from '../../i18n/routes';
import type { Lang } from '../../lib/format';
import { api, datumAnzeige, logoPruefen, type Konto } from '../../lib/pro';
import { savePro } from '../../lib/storage';
import { MeineRechnungen } from './ProInvoices';
import { Feld, Meldung, MitKonto, ProNav } from './shared';

export default function ProAccount({ lang }: { lang: Lang }) {
  return (
    <MitKonto lang={lang}>
      {(k, setK) => (
        <>
          <ProNav lang={lang} konto={k} aktiv="account" />
          <Status lang={lang} k={k} />
          {k.rolle !== 'admin' && <MeineRechnungen lang={lang} />}
          <Angaben lang={lang} k={k} setK={setK} />
          <Logo lang={lang} k={k} setK={setK} />
          <Daten lang={lang} />
          <PasswortAendern lang={lang} />
          {k.rolle !== 'admin' && <Loeschen lang={lang} />}
        </>
      )}
    </MitKonto>
  );
}

function Status({ lang, k }: { lang: Lang; k: Konto }) {
  const t = PRO_UI[lang];
  let titel: string;
  let notiz = '';
  if (k.rolle === 'admin') titel = t.statusAdmin;
  else if (k.zugang === 'voll') titel = `${t.statusActive} ${datumAnzeige(k.lizenzBis, lang)}`;
  else if (k.zugang === 'export') { titel = `${t.statusExport} ${datumAnzeige(k.lizenzBis, lang)}`; notiz = t.statusExportNote; }
  else if (k.status === 'wartet') titel = k.startetAm ? t.statusPaidLater(datumAnzeige(k.startetAm, lang)) : t.statusWaiting;
  else titel = t.statusNone;
  const link = k.rolle === 'admin' || k.status === 'wartet' ? null : k.zugang === 'voll' ? t.renewLink : t.orderLink;
  return (
    <section class="card pro-status">
      <strong>{titel}</strong>
      {notiz && <p class="hint">{notiz}</p>}
      {link && <p><a class={k.zugang === 'voll' ? 'btn' : 'btn primary'} href={path('proOrder', lang)}>{link}</a></p>}
    </section>
  );
}

function Angaben({ lang, k, setK }: { lang: Lang; k: Konto; setK: (k: Konto) => void }) {
  const t = PRO_UI[lang];
  const [f, setF] = useState({ name: k.name, firma: k.firma, strasse: k.strasse, plz: k.plz, ort: k.ort, land: k.land, berichtFirma: k.berichtFirma, sprache: k.sprache });
  const [r, setR] = useState<{ ok?: string; fehler?: string }>({});
  const set = (key: keyof typeof f) => (v: string) => { setF({ ...f, [key]: v }); setR({}); };
  const senden = async (e: Event) => {
    e.preventDefault();
    const a = await api<{ konto: Konto }>('konto', 'angaben', f);
    if (!a.ok) return setR({ fehler: a.fehler });
    setK(a.daten.konto);
    setR({ ok: t.saved });
  };
  return (
    <form class="pro-form" onSubmit={senden}>
      <h2>{t.details}</h2>
      <p class="hint">{t.email}: {k.email}</p>
      <Feld id="a-name" label={t.name} value={f.name} onInput={set('name')} required maxLength={100} autocomplete="name" />
      <Feld id="a-firma" label={t.company} value={f.firma} onInput={set('firma')} maxLength={150} autocomplete="organization" />
      <Feld id="a-strasse" label={t.street} value={f.strasse} onInput={set('strasse')} maxLength={150} autocomplete="street-address" />
      <div class="row2">
        <Feld id="a-plz" label={t.zip} value={f.plz} onInput={set('plz')} maxLength={20} autocomplete="postal-code" />
        <Feld id="a-ort" label={t.city} value={f.ort} onInput={set('ort')} maxLength={100} autocomplete="address-level2" />
      </div>
      <Feld id="a-land" label={t.country} value={f.land} onInput={set('land')} maxLength={100} autocomplete="country-name" />
      <div class="f">
        <label for="a-sprache">{t.language}</label>
        <select id="a-sprache" value={f.sprache} onChange={(e) => set('sprache')((e.target as HTMLSelectElement).value)}>
          <option value="de">Deutsch</option>
          <option value="en">English</option>
        </select>
      </div>
      <h2>{t.forReport}</h2>
      <Feld id="a-bf" label={t.reportCompany} value={f.berichtFirma} onInput={set('berichtFirma')} maxLength={150} hint={t.reportCompanyHint} />
      <Meldung t={t} {...r} />
      <div><button class="btn primary" type="submit">{t.save}</button></div>
    </form>
  );
}

function Logo({ lang, k, setK }: { lang: Lang; k: Konto; setK: (k: Konto) => void }) {
  const t = PRO_UI[lang];
  const [bild, setBild] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  useEffect(() => {
    if (k.hatLogo) api<{ bild: string | null }>('konto', 'logo').then((a) => a.ok && setBild(a.daten.bild));
  }, []);
  if (k.zugang !== 'voll') return <section class="pro-form"><p class="hint">{t.logoNeedsPro}</p></section>;
  const waehlen = (e: Event) => {
    const input = e.target as HTMLInputElement;
    const datei = input.files?.[0];
    input.value = '';
    if (!datei) return;
    const p = logoPruefen(datei);
    if (p !== 'ok') return setFehler(p === 'format' ? 'logoFormat' : 'logoGross');
    const leser = new FileReader();
    leser.onload = async () => {
      const daten = String(leser.result);
      const a = await api('konto', 'logo-setzen', { bild: daten });
      if (!a.ok) return setFehler(a.fehler);
      setFehler(null);
      setBild(daten);
      setK({ ...k, hatLogo: true });
    };
    leser.readAsDataURL(datei);
  };
  const entfernen = async () => {
    const a = await api('konto', 'logo-loeschen');
    if (!a.ok) return setFehler(a.fehler);
    setBild(null);
    setK({ ...k, hatLogo: false });
  };
  return (
    <section class="pro-form">
      <div class="f">
        <span class="lbl">{t.logo}</span>
        {bild && <img class="pro-logo" src={bild} alt="" />}
      </div>
      <Meldung t={t} fehler={fehler} />
      <div class="tools">
        <label class="btn">
          {t.logoChoose}
          <input type="file" accept="image/png,image/jpeg" hidden onChange={waehlen} />
        </label>
        {bild && <button class="btn ghost" type="button" onClick={entfernen}>{t.logoRemove}</button>}
      </div>
    </section>
  );
}

function Daten({ lang }: { lang: Lang }) {
  const t = PRO_UI[lang];
  const [fehler, setFehler] = useState<string | null>(null);
  const laden = async () => {
    const a = await api<{ export: unknown }>('raeume', 'export');
    if (!a.ok) return setFehler(a.fehler);
    const blob = new Blob([JSON.stringify(a.daten.export, null, 2)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `plan-my-cinema-pro-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
  return (
    <section class="pro-form">
      <h2>{t.data}</h2>
      <Meldung t={t} fehler={fehler} />
      <div><button class="btn" type="button" onClick={laden}>{t.exportAll}</button></div>
    </section>
  );
}

function PasswortAendern({ lang }: { lang: Lang }) {
  const t = PRO_UI[lang];
  const [alt, setAlt] = useState('');
  const [neu, setNeu] = useState('');
  const [r, setR] = useState<{ ok?: string; fehler?: string }>({});
  const senden = async (e: Event) => {
    e.preventDefault();
    const a = await api('konto', 'passwort-aendern', { passwortAlt: alt, passwort: neu });
    setR(a.ok ? { ok: t.passwordDone } : { fehler: a.fehler });
    if (a.ok) { setAlt(''); setNeu(''); }
  };
  return (
    <details class="pro-form">
      <summary>{t.changePassword}</summary>
      <form class="pro-form" onSubmit={senden}>
        <Feld id="pa-alt" label={t.passwordOld} type="password" value={alt} onInput={setAlt} required autocomplete="current-password" />
        <Feld id="pa-neu" label={t.passwordNew} type="password" value={neu} onInput={setNeu} required autocomplete="new-password" />
        <Meldung t={t} {...r} />
        <div><button class="btn" type="submit">{t.save}</button></div>
      </form>
    </details>
  );
}

function Loeschen({ lang }: { lang: Lang }) {
  const t = PRO_UI[lang];
  const [pw, setPw] = useState('');
  const [fehler, setFehler] = useState<string | null>(null);
  const senden = async (e: Event) => {
    e.preventDefault();
    const a = await api('konto', 'loeschen', { passwortAlt: pw });
    if (!a.ok) return setFehler(a.fehler);
    savePro(null);
    alert(t.deleted);
    location.href = path('home', lang);
  };
  return (
    <details class="pro-form danger">
      <summary>{t.deleteAccount}</summary>
      <form class="pro-form" onSubmit={senden}>
        <p class="hint">{t.deleteWarn}</p>
        <Feld id="del-pw" label={t.password} type="password" value={pw} onInput={setPw} required autocomplete="current-password" />
        <Meldung t={t} fehler={fehler} />
        <div><button class="btn danger" type="submit">{t.deleteBtn}</button></div>
      </form>
    </details>
  );
}
