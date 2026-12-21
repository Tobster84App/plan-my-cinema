/** Meine Räume: nach Kunden geordnet, Varianten öffnen, anlegen, vergleichen, Notiz, Kunde, löschen. */
import { useEffect, useState } from 'preact/hooks';
import { PRO_UI } from '../../i18n/pro-ui';
import { path } from '../../i18n/routes';
import type { Lang } from '../../lib/format';
import { api, datumAnzeige, ordneRaeume, type Konto, type RaumKopf, type RaumGruppe } from '../../lib/pro';
import { DEFAULT_ROOM, sanitizeRoom } from '../../lib/room';
import { loadPro, loadRoom, savePro, saveRoom } from '../../lib/storage';
import { Meldung, MitKonto, ProNav } from './shared';

export default function ProRooms({ lang }: { lang: Lang }) {
  return (
    <MitKonto lang={lang}>
      {(k) => (
        <>
          <ProNav lang={lang} konto={k} aktiv="rooms" />
          <Liste lang={lang} k={k} />
        </>
      )}
    </MitKonto>
  );
}

interface Liste { raeume: RaumKopf[]; zugang: string; max: number }

function Liste({ lang, k }: { lang: Lang; k: Konto }) {
  const t = PRO_UI[lang];
  const [d, setD] = useState<Liste | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [wahl, setWahl] = useState<number[]>([]);
  const laden = () => api<Liste>('raeume', 'liste').then((a) => (a.ok ? setD(a.daten) : setFehler(a.fehler)));
  useEffect(() => { laden(); }, []);
  if (!d) return fehler ? <Meldung t={t} fehler={fehler} /> : <p class="hint">{t.loading}</p>;
  const schreiben = d.zugang === 'voll';
  const kunden = ordneRaeume(d.raeume);
  const anzahl = kunden.reduce((n, kg) => n + kg.raeume.length, 0);
  const umschalten = (id: number) => setWahl(wahl.includes(id) ? wahl.filter((x) => x !== id) : wahl.length < 3 ? [...wahl, id] : wahl);

  const oeffnen = async (r: RaumKopf) => {
    const a = await api<{ kopf: RaumKopf; raum: unknown }>('raeume', 'laden', { id: r.id });
    if (!a.ok) return setFehler(a.fehler);
    saveRoom(sanitizeRoom(a.daten.raum));
    const kp = a.daten.kopf;
    savePro({ angemeldet: true, offen: { id: kp.id, version: kp.version, name: kp.name, variante: kp.variante, kunde: kp.kunde } });
    location.href = path('wizard', lang);
  };
  const aktion = async (aktion: string, body: Record<string, unknown>) => {
    const a = await api('raeume', aktion, body);
    if (!a.ok) return setFehler(a.fehler);
    setFehler(null);
    if (aktion === 'loeschen' && loadPro()?.offen?.id === body.id) savePro({ angemeldet: true, offen: null });
    laden();
  };

  return (
    <section class="pro-rooms">
      <p class="hint">{t.roomsLead} {t.roomsCount(anzahl, d.max)}</p>
      {!schreiben && <p class="contact-msg">{k.zugang === 'keiner' ? fehlerKein(t) : t.exportOnly}</p>}
      <Meldung t={t} fehler={fehler} />
      {schreiben && <NeuerRaum lang={lang} oeffnen={oeffnen} setFehler={setFehler} />}
      {kunden.length === 0 && <p class="hint">{t.roomsEmpty}</p>}
      {kunden.map((kg) => (
        <div class="pro-kunde" key={kg.kunde}>
          <h2>{kg.kunde || t.noCustomer}</h2>
          {kg.raeume.map((g) => (
            <Raum key={g.gruppe} lang={lang} g={g} schreiben={schreiben} wahl={wahl} umschalten={umschalten} oeffnen={oeffnen} aktion={aktion} />
          ))}
        </div>
      ))}
      {anzahl > 0 && (
        <div class="pro-compare-bar">
          <a
            class={`btn ${wahl.length >= 2 ? 'primary' : ''}`}
            aria-disabled={wahl.length < 2}
            href={wahl.length >= 2 ? `${path('proCompare', lang)}#ids=${wahl.join(',')}` : undefined}
          >
            {t.compareSelected} ({wahl.length})
          </a>
          <span class="hint">{t.compareHint}</span>
        </div>
      )}
    </section>
  );
}
const fehlerKein = (t: typeof PRO_UI.de) => t.errors.keinZugang;

function NeuerRaum({ lang, oeffnen, setFehler }: { lang: Lang; oeffnen: (r: RaumKopf) => void; setFehler: (f: string | null) => void }) {
  const t = PRO_UI[lang];
  const [auf, setAuf] = useState(false);
  const [name, setName] = useState('');
  const [kunde, setKunde] = useState('');
  const [quelle, setQuelle] = useState<'aktuell' | 'beispiel'>('aktuell');
  const senden = async (e: Event) => {
    e.preventDefault();
    const raum = quelle === 'aktuell' ? loadRoom() ?? DEFAULT_ROOM : DEFAULT_ROOM;
    const a = await api<{ kopf: RaumKopf }>('raeume', 'anlegen', { name, kunde, raum });
    if (!a.ok) return setFehler(a.fehler);
    oeffnen(a.daten.kopf);
  };
  if (!auf) return <div><button class="btn primary" type="button" onClick={() => setAuf(true)}>+ {t.newRoom}</button></div>;
  return (
    <form class="pro-form card" onSubmit={senden}>
      <div class="f"><label for="nr-name">{t.roomName}</label><input id="nr-name" type="text" required maxLength={150} value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} /></div>
      <div class="f"><label for="nr-kunde">{t.customer}</label><input id="nr-kunde" type="text" maxLength={150} value={kunde} onInput={(e) => setKunde((e.target as HTMLInputElement).value)} /></div>
      <label class="check"><input type="radio" name="nr-q" checked={quelle === 'aktuell'} onChange={() => setQuelle('aktuell')} /> {t.newRoomFromCurrent}</label>
      <label class="check"><input type="radio" name="nr-q" checked={quelle === 'beispiel'} onChange={() => setQuelle('beispiel')} /> {t.newRoomEmpty}</label>
      <div class="tools">
        <button class="btn primary" type="submit">{t.create}</button>
        <button class="btn ghost" type="button" onClick={() => setAuf(false)}>{t.cancel}</button>
      </div>
    </form>
  );
}

function Raum(p: {
  lang: Lang; g: RaumGruppe; schreiben: boolean; wahl: number[]; umschalten: (id: number) => void;
  oeffnen: (r: RaumKopf) => void; aktion: (a: string, b: Record<string, unknown>) => void;
}) {
  const t = PRO_UI[p.lang];
  const { g } = p;
  const [kunde, setKunde] = useState<string | null>(null);
  return (
    <article class="card pro-raum">
      <p class="pro-raum-kopf">
        <strong>{g.name}</strong> <span class="hint">{t.changed} {datumAnzeige(g.geaendert, p.lang)}</span>
      </p>
      {g.varianten.map((v) => (
        <Variante key={v.id} {...p} v={v} />
      ))}
      {p.schreiben && (
        <div class="tools">
          {kunde === null ? (
            <button class="btn small ghost" type="button" onClick={() => setKunde(g.kunde)}>{t.customerChange}</button>
          ) : (
            <form class="tools" onSubmit={(e) => { e.preventDefault(); p.aktion('kunde', { id: g.varianten[0].id, kunde }); setKunde(null); }}>
              <input type="text" maxLength={150} aria-label={t.customer} value={kunde} onInput={(e) => setKunde((e.target as HTMLInputElement).value)} />
              <button class="btn small" type="submit">{t.save}</button>
            </form>
          )}
        </div>
      )}
    </article>
  );
}

function Variante(p: {
  lang: Lang; v: RaumKopf; schreiben: boolean; wahl: number[]; umschalten: (id: number) => void;
  oeffnen: (r: RaumKopf) => void; aktion: (a: string, b: Record<string, unknown>) => void;
}) {
  const t = PRO_UI[p.lang];
  const { v } = p;
  const [notiz, setNotiz] = useState(v.notiz);
  return (
    <div class="pro-variante">
      <label class="check">
        <input type="checkbox" checked={p.wahl.includes(v.id)} onChange={() => p.umschalten(v.id)} aria-label={`${t.compare} ${t.variant} ${v.variante}`} />
        <span class="pro-pill">{t.variant} {v.variante}</span>
      </label>
      <div class="tools">
        {p.schreiben && <button class="btn small primary" type="button" onClick={() => p.oeffnen(v)}>{t.open}</button>}
        <a class="btn small" href={`${path('proReport', p.lang)}#id=${v.id}`}>{t.report}</a>
        {p.schreiben && (
          <button class="btn small ghost danger" type="button" onClick={() => confirm(t.deleteVariantConfirm) && p.aktion('loeschen', { id: v.id })}>{t.deleteVariant}</button>
        )}
      </div>
      {p.schreiben && (
        <details class="pro-notiz">
          <summary>{t.notes}{v.notiz && ' ✓'}</summary>
          <form class="pro-form" onSubmit={(e) => { e.preventDefault(); p.aktion('notiz', { id: v.id, notiz }); }}>
            <textarea rows={4} maxLength={2000} value={notiz} onInput={(e) => setNotiz((e.target as HTMLTextAreaElement).value)} aria-label={t.notes} />
            <div><button class="btn small" type="submit">{t.save}</button></div>
          </form>
        </details>
      )}
    </div>
  );
}
