/** Verwaltung (nur Inhaber): Konten ansehen, freischalten, sperren, Notiz, löschen. */
import { useEffect, useState } from 'preact/hooks';
import { PRO_UI } from '../../i18n/pro-ui';
import type { Lang } from '../../lib/format';
import { api, datumAnzeige } from '../../lib/pro';
import { Bestellungen } from './ProInvoices';
import { Meldung, MitKonto, ProNav } from './shared';

interface Zeile {
  id: number; email: string; name: string; firma: string; strasse: string; plz: string; ort: string; land: string;
  status: string; rolle: string; test: boolean; lizenz_bis: string | null; erstellt: string; letzte_anmeldung: string | null;
  notiz: string; raeume: number; zugang: string;
}

/** Heute + 12 Monate als YYYY-MM-DD (Vorschlag für „Freischalten bis“). */
function inEinemJahr(): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + 1);
  return d.toISOString().slice(0, 10);
}

export default function ProAdmin({ lang }: { lang: Lang }) {
  const t = PRO_UI[lang];
  return (
    <MitKonto lang={lang}>
      {(k) => (
        <>
          <ProNav lang={lang} konto={k} aktiv="admin" />
          {k.rolle === 'admin' ? <Verwaltung lang={lang} /> : <Meldung t={t} fehler="keinRecht" />}
        </>
      )}
    </MitKonto>
  );
}

function Verwaltung({ lang }: { lang: Lang }) {
  const [stand, setStand] = useState(0);
  return (
    <>
      <Bestellungen lang={lang} geaendert={() => setStand(stand + 1)} />
      <Liste key={stand} lang={lang} />
    </>
  );
}

function Liste({ lang }: { lang: Lang }) {
  const t = PRO_UI[lang];
  const [zeilen, setZeilen] = useState<Zeile[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const laden = () => api<{ konten: Zeile[] }>('verwaltung', 'liste').then((a) => (a.ok ? setZeilen(a.daten.konten) : setFehler(a.fehler)));
  useEffect(() => { laden(); }, []);
  const aendern = async (body: Record<string, unknown>) => {
    const a = await api('verwaltung', 'aendern', body);
    if (!a.ok) return setFehler(a.fehler);
    setFehler(null);
    laden();
  };
  if (!zeilen) return fehler ? <Meldung t={t} fehler={fehler} /> : <p class="hint">{t.loading}</p>;
  // Wartende zuerst, dann nach Anlagedatum (Server liefert neueste zuerst)
  const sortiert = [...zeilen].sort((a, b) => Number(b.status === 'wartet') - Number(a.status === 'wartet'));
  return (
    <section class="pro-admin">
      <Meldung t={t} fehler={fehler} />
      {sortiert.length === 0 && <p class="hint">{t.adminEmpty}</p>}
      {sortiert.map((z) => <Karte key={z.id} lang={lang} z={z} aendern={aendern} />)}
    </section>
  );
}

function Karte({ lang, z, aendern }: { lang: Lang; z: Zeile; aendern: (b: Record<string, unknown>) => void }) {
  const t = PRO_UI[lang];
  const [bis, setBis] = useState(inEinemJahr());
  const [mail, setMail] = useState(true);
  const [test, setTest] = useState(false);
  const [notiz, setNotiz] = useState(z.notiz);
  const statusText = z.rolle === 'admin' ? t.statusAdmin : z.status === 'aktiv' && z.lizenz_bis ? `${t.statusNames.aktiv} ${t.until} ${datumAnzeige(z.lizenz_bis, lang)}` : t.statusNames[z.status] ?? z.status;
  const adresse = [z.strasse, [z.plz, z.ort].filter(Boolean).join(' '), z.land].filter(Boolean).join(', ');
  return (
    <article class="card pro-konto">
      <p>
        <span class={`pro-pill st-${z.status}`}>{statusText}</span>
        {z.test && <span class="pro-pill">{t.testAccess}</span>} <strong>{z.name}</strong>{z.firma && `, ${z.firma}`}
      </p>
      <p class="hint">
        {z.email}{adresse && ` · ${adresse}`}<br />
        {t.created} {datumAnzeige(z.erstellt, lang)}
        {z.letzte_anmeldung && ` · ${t.lastLogin} ${datumAnzeige(z.letzte_anmeldung, lang)}`} · {t.rooms}: {z.raeume}
      </p>
      {z.rolle !== 'admin' && (
        <>
          {z.status !== 'unbestaetigt' && z.status !== 'gesperrt' && (
            <div class="tools">
              <input type="date" value={bis} aria-label={`${t.activate} ${t.until}`} onInput={(e) => setBis((e.target as HTMLInputElement).value)} />
              <label class="check"><input type="checkbox" checked={mail} onChange={(e) => setMail((e.target as HTMLInputElement).checked)} /> {t.activateMail}</label>
              <label class="check"><input type="checkbox" checked={test} onChange={(e) => setTest((e.target as HTMLInputElement).checked)} /> {t.testAccess}</label>
              <button class="btn primary small" type="button" onClick={() => aendern({ id: z.id, aktion: 'freischalten', bis, mail, test })}>{t.activate}</button>
            </div>
          )}
          <div class="tools">
            <input type="text" value={notiz} maxLength={500} aria-label={t.note} placeholder={t.note} onInput={(e) => setNotiz((e.target as HTMLInputElement).value)} />
            <button class="btn small" type="button" onClick={() => aendern({ id: z.id, aktion: 'notiz', notiz })}>{t.save}</button>
            {z.status === 'gesperrt'
              ? <button class="btn small" type="button" onClick={() => aendern({ id: z.id, aktion: 'entsperren' })}>{t.unblock}</button>
              : <button class="btn small" type="button" onClick={() => aendern({ id: z.id, aktion: 'sperren' })}>{t.block}</button>}
            <button class="btn small danger" type="button" onClick={() => confirm(t.removeConfirm) && aendern({ id: z.id, aktion: 'loeschen' })}>{t.remove}</button>
          </div>
        </>
      )}
    </article>
  );
}
