/** Pro-Bericht einer Variante: Kopf mit Logo und Firma, Kunde, Notiz, Übersicht, Draufsicht. PDF über den Druckdialog. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { PRO_UI } from '../../i18n/pro-ui';
import { path } from '../../i18n/routes';
import { SPEAKERS_UI } from '../../i18n/speakers-ui';
import { WIZARD_UI } from '../../i18n/wizard-ui';
import { seatSpreadFromSim } from '../../lib/fdtd';
import type { Lang } from '../../lib/format';
import { api, datumAnzeige, idsAusHash, type Konto, type RaumKopf } from '../../lib/pro';
import { sanitizeRoom, type RoomModel } from '../../lib/room';
import { isBox } from '../../lib/shape';
import { savePro, saveRoom } from '../../lib/storage';
import { wizardSummary } from '../../lib/wizard';
import { units } from '../../state/room';
import { SpeakerTopView } from '../SpeakerViews';
import { SummaryCards } from '../SummaryCards';
import { useBassSim } from '../useBassSim';
import { Meldung, MitKonto, ProNav } from './shared';

export default function ProReport({ lang }: { lang: Lang }) {
  return (
    <MitKonto lang={lang}>
      {(k) => (
        <>
          <div class="no-print"><ProNav lang={lang} konto={k} aktiv="other" /></div>
          <Laden lang={lang} k={k} />
        </>
      )}
    </MitKonto>
  );
}

function Laden({ lang, k }: { lang: Lang; k: Konto }) {
  const t = PRO_UI[lang];
  const [d, setD] = useState<{ kopf: RaumKopf; m: RoomModel } | null>(null);
  const [logo, setLogo] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [keiner, setKeiner] = useState(false);
  useEffect(() => {
    const [id] = idsAusHash(location.hash, 1);
    if (!id) return setKeiner(true);
    api<{ kopf: RaumKopf; raum: unknown }>('raeume', 'laden', { id }).then((a) =>
      a.ok ? setD({ kopf: a.daten.kopf, m: sanitizeRoom(a.daten.raum) }) : setFehler(a.fehler),
    );
    if (k.hatLogo) api<{ bild: string | null }>('konto', 'logo').then((a) => a.ok && setLogo(a.daten.bild));
  }, []);
  if (keiner) return <p class="hint">{t.reportNone}</p>;
  if (fehler) return <Meldung t={t} fehler={fehler} />;
  if (!d) return <p class="hint">{t.loading}</p>;
  return <Bericht lang={lang} k={k} kopf={d.kopf} m={d.m} logo={logo} />;
}

function Bericht({ lang, k, kopf, m, logo }: { lang: Lang; k: Konto; kopf: RaumKopf; m: RoomModel; logo: string | null }) {
  const t = PRO_UI[lang];
  const tw = WIZARD_UI[lang];
  const ts0 = SPEAKERS_UI[lang];
  const u = units.value;
  const sum = useMemo(() => wizardSummary(m), [m]);
  const box = isBox(m);
  const sim = useBassSim(m, !box);
  const simSpread = sim.result && sim.status === 'done' ? seatSpreadFromSim(sim.result) : null;
  const sp = sum.speakersResult;
  const ts = sp.format === 'auro' ? { ...ts0, names: { ...ts0.names, ...ts0.auroNames } } : ts0;
  const mlp = Math.max(0, sp.seats.findIndex((s) => s.seat.isMlp));
  const firma = k.berichtFirma || k.firma;

  const imRechner = () => {
    saveRoom(m);
    savePro({ angemeldet: true, offen: { id: kopf.id, version: kopf.version, name: kopf.name, variante: kopf.variante, kunde: kopf.kunde } });
    location.href = path('wizard', lang);
  };

  return (
    <article class="pro-report">
      {(logo || firma) && (
        <header class="rep-head">
          {logo && <img class="rep-logo" src={logo} alt={firma || ''} />}
          {firma && <p class="rep-firma">{firma}</p>}
        </header>
      )}
      <h2 class="rep-title">{kopf.name}</h2>
      <p class="rep-meta">
        {kopf.kunde && <span>{t.reportCustomer}: <strong>{kopf.kunde}</strong></span>}
        <span>{t.reportVariant} {kopf.variante}</span>
        <span>{t.reportAsOf}: {datumAnzeige(kopf.geaendert, lang)}</span>
      </p>
      {kopf.notiz.trim() && (
        <section class="rep-notiz">
          <h3>{t.reportNotes}</h3>
          <p>{kopf.notiz}</p>
        </section>
      )}
      <div class="wiz-sum">
        <SummaryCards m={m} sum={sum} lang={lang} units={u} simSpread={simSpread} box={box} links={false} />
      </div>
      <figure class="rep-fig">
        <figcaption>{t.reportTopView}</figcaption>
        <SpeakerTopView m={m} r={sp} selected={mlp} lang={lang} units={u} t={ts} />
      </figure>
      <p class="hint">{tw.disclaimer}</p>
      <p class="hint rep-made">{t.reportMade} · plan-my-cinema.com</p>
      <div class="tools no-print">
        <button type="button" class="btn primary" onClick={() => window.print()}>{t.reportPrint}</button>
        <button type="button" class="btn" onClick={imRechner}>{t.reportOpen}</button>
        <a class="btn" href={path('proRooms', lang)}>{t.reportBack}</a>
      </div>
      <p class="hint no-print">{t.reportPrintHint}</p>
    </article>
  );
}
