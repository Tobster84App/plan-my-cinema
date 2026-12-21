/** Varianten nebeneinander: wichtigste Werte je Variante, Unterschiede markiert. */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { PRO_UI } from '../../i18n/pro-ui';
import { path } from '../../i18n/routes';
import { WIZARD_UI } from '../../i18n/wizard-ui';
import { fmtInches, fmtLength, fmtNum, type Lang } from '../../lib/format';
import { api, idsAusHash, type RaumKopf } from '../../lib/pro';
import { sanitizeRoom, type RoomModel } from '../../lib/room';
import { isBox } from '../../lib/shape';
import type { Status } from '../../lib/speakers';
import type { UnitSystem } from '../../lib/units';
import { wizardSummary, type WizardSummary } from '../../lib/wizard';
import { units } from '../../state/room';
import { ASPECTS, PROJECTORS, aspectValue } from '../screen-options';
import { STATUS_COLOR, STATUS_ICON } from '../SpeakerViews';
import { worstReserve } from '../SummaryCards';
import { Meldung, MitKonto, ProNav } from './shared';

interface Spalte { kopf: RaumKopf; m: RoomModel; sum: WizardSummary }
/** Eine Zeile: Text je Variante, optional Bewertung */
interface Zeile { label: string; werte: { text: string; s?: Status }[] }

export default function ProCompare({ lang }: { lang: Lang }) {
  return (
    <MitKonto lang={lang}>
      {(k) => (
        <>
          <ProNav lang={lang} konto={k} aktiv="other" />
          <Laden lang={lang} />
        </>
      )}
    </MitKonto>
  );
}

function Laden({ lang }: { lang: Lang }) {
  const t = PRO_UI[lang];
  const [spalten, setSpalten] = useState<Spalte[] | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [keiner, setKeiner] = useState(false);
  useEffect(() => {
    const ids = idsAusHash(location.hash, 3);
    if (ids.length < 2) return setKeiner(true);
    Promise.all(ids.map((id) => api<{ kopf: RaumKopf; raum: unknown }>('raeume', 'laden', { id }))).then((alle) => {
      const f = alle.find((a) => !a.ok);
      if (f && !f.ok) return setFehler(f.fehler);
      setSpalten(alle.flatMap((a) => {
        if (!a.ok) return [];
        const m = sanitizeRoom(a.daten.raum);
        return [{ kopf: a.daten.kopf, m, sum: wizardSummary(m) }];
      }));
    });
  }, []);
  if (keiner) return <p class="hint">{t.compareNone} <a href={path('proRooms', lang)}>{t.navRooms}</a></p>;
  if (fehler) return <Meldung t={t} fehler={fehler} />;
  if (!spalten) return <p class="hint">{t.loading}</p>;
  return <Tabelle lang={lang} spalten={spalten} u={units.value} />;
}

function zeilen(lang: Lang, u: UnitSystem, sp: Spalte[]): { gruppe: string; zeilen: Zeile[] }[] {
  const t = PRO_UI[lang];
  const c = t.cmp;
  const tw = WIZARD_UI[lang];
  const f = (v: number) => fmtLength(v, u, lang);
  const db = (v: number) => `${fmtNum(v, 1, lang)} dB`;
  const z = (label: string, fn: (x: Spalte) => { text: string; s?: Status } | string): Zeile => ({
    label,
    werte: sp.map((x) => {
      const r = fn(x);
      return typeof r === 'string' ? { text: r } : r;
    }),
  });
  const st = (s: Status) => ({ text: tw.status[s], s });
  return [
    { gruppe: c.room, zeilen: [
      z(c.size, ({ m }) => tw.roomLine(f(m.room.length), f(m.room.width), f(m.room.height))),
      z(c.seats, ({ m }) => tw.seatsLine(m.seating.rows, m.seating.seatsPerRow)),
      z(c.seatDistance, ({ m }) => f(m.seat.distance)),
      z(c.status, ({ sum }) => st(sum.status.room)),
    ] },
    { gruppe: c.screen, zeilen: [
      z(c.width, ({ sum }) => f(sum.screen.geo.width)),
      z(c.diagonal, ({ sum }) => fmtInches(sum.screen.geo.diagonal, lang)),
      z(c.aspect, ({ m }) => ASPECTS.find((a) => String(a.v) === aspectValue(m.screen.aspect))?.[lang] ?? ''),
      z(c.projector, ({ m }) => {
        const p = PROJECTORS.find((x) => x.id === m.projector.modelId);
        return p ? `${p.manufacturer} ${p.model}` : t.cmpManual;
      }),
      z(c.throw, ({ m, sum }) => ({ text: f(m.projector.distance), s: sum.detail.throw })),
      z(c.brightness, ({ sum }) => ({ text: `${fmtNum(sum.screen.fl, 1, lang)} fL`, s: sum.detail.brightness })),
      z(c.angle, ({ sum }) => ({ text: `${fmtNum(sum.screen.angle, 0, lang)}°`, s: sum.detail.angle })),
      z(c.status, ({ sum }) => st(sum.status.screen)),
    ] },
    { gruppe: c.bass, zeilen: [
      z(c.subs, ({ m, sum }) => tw.bassLine(sum.modes.subs.length, tw.bassHow[m.bass.mode])),
      z(c.spread, ({ m, sum }) => (sum.modes.seats.length < 2 ? '–' : isBox(m) ? db(sum.modes.spread.mean) : t.cmpSimOnly)),
    ] },
    { gruppe: c.speakers, zeilen: [
      z(c.layout, ({ m, sum }) => `${m.speakers.layout} · ${tw.speakerCount(sum.speakersResult.speakers.length)}`),
      z(c.placed, ({ sum }) => `${sum.speakersResult.counts.ok} / ${sum.speakersResult.speakers.length}`),
      z(c.status, ({ sum }) => st(sum.status.speakers)),
    ] },
    { gruppe: c.levels, zeilen: [
      z(c.tightest, ({ sum }) => {
        const w = worstReserve(sum);
        return w ? `${w.id}: ${db(w.reserve)}` : '–';
      }),
      z(c.calSpl, ({ m }) => db(m.levels.calSpl)),
      z(c.status, ({ sum }) => st(sum.status.levels)),
    ] },
  ];
}

function Zelle({ w, anders }: { w: { text: string; s?: Status }; anders: boolean }): ComponentChildren {
  return (
    <td class={anders ? 'diff' : undefined}>
      {w.s && <span aria-hidden="true" style={{ color: STATUS_COLOR[w.s] }}>{STATUS_ICON[w.s]} </span>}
      {w.text}
    </td>
  );
}

function Tabelle({ lang, spalten, u }: { lang: Lang; spalten: Spalte[]; u: UnitSystem }) {
  const t = PRO_UI[lang];
  return (
    <section class="pro-compare">
      <p class="hint">{t.compareLead}</p>
      <div class="cmp-scroll">
        <table class="cmp">
          <thead>
            <tr>
              <th scope="col"><span class="sr-only">{t.cmp.room}</span></th>
              {spalten.map(({ kopf }) => (
                <th scope="col" key={kopf.id}>
                  {kopf.name}
                  <span class="pro-pill">{t.reportVariant} {kopf.variante}</span>
                  {kopf.kunde && <small>{kopf.kunde}</small>}
                </th>
              ))}
            </tr>
          </thead>
          {zeilen(lang, u, spalten).map((g) => (
            <tbody key={g.gruppe}>
              <tr class="grp"><th scope="rowgroup" colSpan={spalten.length + 1}><span>{g.gruppe}</span></th></tr>
              {g.zeilen.map((z) => {
                const anders = new Set(z.werte.map((w) => `${w.text}|${w.s ?? ''}`)).size > 1;
                return (
                  <tr key={g.gruppe + z.label}>
                    <th scope="row">{z.label}</th>
                    {z.werte.map((w, i) => <Zelle key={i} w={w} anders={anders} />)}
                  </tr>
                );
              })}
            </tbody>
          ))}
          <tbody>
            <tr>
              <th scope="row">{t.reportNotes}</th>
              {spalten.map(({ kopf }) => <td key={kopf.id} class="cmp-notiz">{kopf.notiz || '–'}</td>)}
            </tr>
            <tr class="no-print">
              <th scope="row" />
              {spalten.map(({ kopf }) => (
                <td key={kopf.id}><a href={`${path('proReport', lang)}#id=${kopf.id}`}>{t.pageTitles.proReport} →</a></td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <div class="tools no-print">
        <button type="button" class="btn" onClick={() => window.print()}>{t.reportPrint}</button>
        <a class="btn" href={path('proRooms', lang)}>{t.reportBack}</a>
      </div>
    </section>
  );
}
