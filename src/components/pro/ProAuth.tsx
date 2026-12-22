/** Anmelden, Konto anlegen, E-Mail bestätigen, Passwort neu setzen. */
import { useEffect, useState } from 'preact/hooks';
import { PRO_UI } from '../../i18n/pro-ui';
import { path } from '../../i18n/routes';
import type { Lang } from '../../lib/format';
import { api, type Konto } from '../../lib/pro';
import { savePro } from '../../lib/storage';
import { Feld, Meldung } from './shared';

type Modus = 'login' | 'register' | 'confirm' | 'password';

function token(): string {
  const h = typeof location !== 'undefined' ? location.hash.slice(1) : '';
  return /^[a-f0-9]{64}$/.test(h) ? h : '';
}

export default function ProAuth({ lang, modus }: { lang: Lang; modus: Modus }) {
  if (modus === 'login') return <Login lang={lang} />;
  if (modus === 'register') return <Register lang={lang} />;
  if (modus === 'confirm') return <Confirm lang={lang} />;
  return <Password lang={lang} />;
}

function Vergessen({ lang, start = '' }: { lang: Lang; start?: string }) {
  const t = PRO_UI[lang];
  const [email, setEmail] = useState(start);
  const [r, setR] = useState<{ ok?: string; fehler?: string }>({});
  const [busy, setBusy] = useState(false);
  const senden = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    const a = await api('konto', 'passwort-vergessen', { email });
    setBusy(false);
    setR(a.ok ? { ok: t.forgotDone } : { fehler: a.fehler });
  };
  return (
    <form class="pro-form" onSubmit={senden}>
      <h2>{t.forgotTitle}</h2>
      <Feld id="pv-email" label={t.email} type="email" value={email} onInput={setEmail} required autocomplete="email" />
      <Meldung t={t} {...r} />
      <div><button class="btn" type="submit" disabled={busy}>{t.forgotBtn}</button></div>
    </form>
  );
}

function Login({ lang }: { lang: Lang }) {
  const t = PRO_UI[lang];
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [fehler, setFehler] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [vergessen, setVergessen] = useState(false);
  const senden = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    const r = await api<{ konto: Konto }>('konto', 'anmelden', { email, passwort: pw });
    setBusy(false);
    if (!r.ok) return setFehler(r.fehler);
    savePro({ angemeldet: true, offen: null });
    location.href = path('proRooms', lang);
  };
  return (
    <>
      <form class="pro-form" onSubmit={senden}>
        <Feld id="l-email" label={t.email} type="email" value={email} onInput={setEmail} required autocomplete="email" />
        <Feld id="l-pw" label={t.password} type="password" value={pw} onInput={setPw} required autocomplete="current-password" />
        <Meldung t={t} fehler={fehler} />
        <div class="tools">
          <button class="btn primary" type="submit" disabled={busy}>{t.loginBtn}</button>
          <button class="btn ghost" type="button" onClick={() => setVergessen(!vergessen)}>{t.forgot}</button>
        </div>
        <p class="hint">{t.loginNote}</p>
        <p class="hint">{t.noAccount} <a href={path('proRegister', lang)}>{t.createAccount}</a></p>
      </form>
      {vergessen && <Vergessen lang={lang} start={email} />}
    </>
  );
}

function Register({ lang }: { lang: Lang }) {
  const t = PRO_UI[lang];
  const [offen, setOffen] = useState<boolean | null>(null);
  const [f, setF] = useState({ name: '', firma: '', strasse: '', plz: '', ort: '', land: lang === 'de' ? 'Deutschland' : '', email: '', passwort: '' });
  const [zustimmung, setZustimmung] = useState(false);
  const [r, setR] = useState<{ ok?: string; fehler?: string }>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    api<{ registrierung: boolean }>('konto', 'ich').then((a) => setOffen(a.ok ? a.daten.registrierung : false));
  }, []);
  const set = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  const senden = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    const a = await api('konto', 'registrieren', { ...f, zustimmung, sprache: lang });
    setBusy(false);
    setR(a.ok ? { ok: t.registerDone } : { fehler: a.fehler });
  };
  if (offen === null) return <p class="hint">{t.loading}</p>;
  if (!offen) return <p class="contact-msg">{t.registerClosed}</p>;
  if (r.ok) return <Meldung t={t} ok={r.ok} />;
  return (
    <form class="pro-form" onSubmit={senden}>
      <p>{t.registerLead}</p>
      <Feld id="r-name" label={t.name} value={f.name} onInput={set('name')} required autocomplete="name" maxLength={100} />
      <Feld id="r-firma" label={t.company} value={f.firma} onInput={set('firma')} autocomplete="organization" maxLength={150} />
      <Feld id="r-strasse" label={`${t.street} (${t.optional})`} value={f.strasse} onInput={set('strasse')} autocomplete="street-address" maxLength={150} />
      <div class="row2">
        <Feld id="r-plz" label={t.zip} value={f.plz} onInput={set('plz')} autocomplete="postal-code" maxLength={20} />
        <Feld id="r-ort" label={t.city} value={f.ort} onInput={set('ort')} autocomplete="address-level2" maxLength={100} />
      </div>
      <Feld id="r-land" label={t.country} value={f.land} onInput={set('land')} autocomplete="country-name" maxLength={100} />
      <Feld id="r-email" label={t.email} type="email" value={f.email} onInput={set('email')} required autocomplete="email" />
      <Feld id="r-pw" label={t.passwordNew} type="password" value={f.passwort} onInput={set('passwort')} required autocomplete="new-password" />
      <label class="check">
        <input type="checkbox" checked={zustimmung} onChange={(e) => setZustimmung((e.target as HTMLInputElement).checked)} required />
        <span>
          {t.consentA} <a href={path('proTerms', lang)}>{t.terms}</a> {t.consentB} <a href={path('privacy', lang)}>{t.privacy}</a>{lang === 'de' ? ' ' : ''}{t.consentC}
        </span>
      </label>
      <Meldung t={t} fehler={r.fehler} />
      <div><button class="btn primary" type="submit" disabled={busy}>{t.registerBtn}</button></div>
    </form>
  );
}

function Confirm({ lang }: { lang: Lang }) {
  const t = PRO_UI[lang];
  const [r, setR] = useState<{ ok?: string; fehler?: string } | null>(null);
  useEffect(() => {
    const tok = token();
    if (!tok) return setR({ fehler: 'linkUngueltig' });
    api('konto', 'bestaetigen', { token: tok }).then((a) => setR(a.ok ? { ok: t.confirmDone } : { fehler: a.fehler }));
    try { history.replaceState(null, '', location.pathname); } catch { /* ignorieren */ }
  }, []);
  if (!r) return <p class="hint">{t.loading}</p>;
  return (
    <div class="pro-form">
      <Meldung t={t} {...r} />
      <p><a class="btn primary" href={path('proLogin', lang)}>{t.loginBtn}</a></p>
    </div>
  );
}

function Password({ lang }: { lang: Lang }) {
  const t = PRO_UI[lang];
  // Link erst nach dem Einhängen lesen: Server-HTML und erste Darstellung im Browser müssen gleich sein
  const [tok, setTok] = useState<string | null>(null);
  const [pw, setPw] = useState('');
  const [r, setR] = useState<{ ok?: string; fehler?: string }>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const x = token();
    setTok(x);
    if (x) try { history.replaceState(null, '', location.pathname); } catch { /* ignorieren */ }
  }, []);
  if (tok === null) return <p class="hint">{t.loading}</p>;
  if (!tok) return <Vergessen lang={lang} />;
  const senden = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    const a = await api('konto', 'passwort-neu', { token: tok, passwort: pw });
    setBusy(false);
    setR(a.ok ? { ok: t.passwordDone } : { fehler: a.fehler });
  };
  if (r.ok) return (
    <div class="pro-form">
      <Meldung t={t} ok={r.ok} />
      <p><a class="btn primary" href={path('proLogin', lang)}>{t.loginBtn}</a></p>
    </div>
  );
  return (
    <form class="pro-form" onSubmit={senden}>
      <Feld id="pn-pw" label={t.passwordNew} type="password" value={pw} onInput={setPw} required autocomplete="new-password" />
      <Meldung t={t} fehler={r.fehler} />
      <div><button class="btn primary" type="submit" disabled={busy}>{t.passwordBtn}</button></div>
    </form>
  );
}
