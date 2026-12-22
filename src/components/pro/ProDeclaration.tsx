/**
 * „Verträge hier kündigen“ (§ 312k BGB) und Online-Widerruf (§ 356a BGB, Muster Anlage 1 EGBGB) – ohne Anmeldung.
 * Ist jemand angemeldet, werden Name und E-Mail vorbelegt. Nach dem Absenden: Eingangszeit und Text zum Drucken/Speichern
 * (§ 312k Abs. 3 BGB), Bestätigung per E-Mail kommt vom Server.
 */
import { useEffect, useState } from 'preact/hooks';
import { PRO_UI } from '../../i18n/pro-ui';
import type { Lang } from '../../lib/format';
import { api, type Konto } from '../../lib/pro';
import { Feld, Meldung } from './shared';

export default function ProDeclaration({ lang, modus }: { lang: Lang; modus: 'kuendigen' | 'widerrufen' }) {
  const t = PRO_UI[lang];
  const d = t.decl;
  const [f, setF] = useState({ name: '', email: '', vertrag: '', grund: '', zeitpunkt: '', bestellt: '' });
  const [ausser, setAusser] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [fertig, setFertig] = useState<{ eingang: string; text: string } | null>(null);
  useEffect(() => {
    api<{ konto: Konto | null }>('konto', 'ich').then((a) => {
      if (a.ok && a.daten.konto) setF((v) => ({ ...v, name: v.name || a.daten.konto!.name, email: v.email || a.daten.konto!.email }));
    });
  }, []);
  const set = (k: keyof typeof f) => (v: string) => { setF({ ...f, [k]: v }); setFehler(null); };
  const senden = async (e: Event) => {
    e.preventDefault();
    setBusy(true);
    const body = modus === 'kuendigen'
      ? { name: f.name, email: f.email, vertrag: f.vertrag, kuendigungsart: ausser ? 'ausserordentlich' : 'ordentlich', grund: f.grund, zeitpunkt: f.zeitpunkt, sprache: lang }
      : { name: f.name, email: f.email, vertrag: f.vertrag, bestellt: f.bestellt, sprache: lang };
    const a = await api<{ eingang: string; text: string }>('erklaerung', modus, body);
    setBusy(false);
    if (!a.ok) return setFehler(a.fehler);
    setFertig(a.daten);
  };

  if (fertig) {
    return (
      <section class="card pro-status" role="status">
        <strong>{modus === 'kuendigen' ? d.doneCancel : d.doneRevoke}</strong>
        <p>{d.received(fertig.eingang)}</p>
        <pre class="pro-decl-text">{fertig.text}</pre>
        <p class="no-print"><button type="button" class="btn" onClick={() => window.print()}>{d.print}</button></p>
      </section>
    );
  }
  return (
    <form class="pro-form" onSubmit={senden}>
      <p>{modus === 'kuendigen' ? d.cancelLead : d.revokeLead}</p>
      {modus === 'widerrufen' && <p class="card pro-decl-text">{d.revokeText}</p>}
      <Feld id="e-name" label={t.name} value={f.name} onInput={set('name')} required maxLength={150} autocomplete="name" />
      <Feld id="e-email" label={t.email} type="email" value={f.email} onInput={set('email')} required autocomplete="email" />
      <Feld id="e-vertrag" label={d.contract} value={f.vertrag} onInput={set('vertrag')} maxLength={100} />
      {modus === 'kuendigen' ? (
        <>
          <fieldset class="f">
            <legend>{d.kind}</legend>
            <label class="check"><input type="radio" name="art" checked={!ausser} onChange={() => setAusser(false)} /> <span>{d.ordinary}</span></label>
            <label class="check"><input type="radio" name="art" checked={ausser} onChange={() => setAusser(true)} /> <span>{d.extraordinary}</span></label>
          </fieldset>
          {ausser && (
            <div class="f">
              <label for="e-grund">{d.reason}</label>
              <textarea id="e-grund" required maxLength={1000} rows={3} value={f.grund} onInput={(e) => set('grund')((e.target as HTMLTextAreaElement).value)} />
            </div>
          )}
          <div class="f">
            <label for="e-wann">{d.when}</label>
            <input id="e-wann" type="date" value={f.zeitpunkt} onInput={(e) => set('zeitpunkt')((e.target as HTMLInputElement).value)} />
          </div>
        </>
      ) : (
        <div class="f">
          <label for="e-bestellt">{d.ordered}</label>
          <input id="e-bestellt" type="date" value={f.bestellt} onInput={(e) => set('bestellt')((e.target as HTMLInputElement).value)} />
        </div>
      )}
      <Meldung t={t} fehler={fehler} />
      <div><button class="btn primary" type="submit" disabled={busy}>{modus === 'kuendigen' ? d.cancelBtn : d.revokeBtn}</button></div>
    </form>
  );
}
