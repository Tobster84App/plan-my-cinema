/** Übersichtskarten „alles auf einen Blick“: Assistent (Schritt 6) und Pro-Bericht. */
import type { ComponentChildren } from 'preact';
import { LEVELS_UI } from '../i18n/levels-ui';
import { path, type PageId } from '../i18n/routes';
import { SHAPE_UI } from '../i18n/shape-ui';
import { UI } from '../i18n/ui';
import { WIZARD_UI } from '../i18n/wizard-ui';
import { fmtInches, fmtLength, fmtNum, type Lang } from '../lib/format';
import type { RoomModel } from '../lib/room';
import type { Status } from '../lib/speakers';
import type { UnitSystem } from '../lib/units';
import type { WizardSummary } from '../lib/wizard';
import { ASPECTS, PROJECTORS, aspectValue } from './screen-options';
import { STATUS_COLOR, STATUS_ICON } from './SpeakerViews';

export const Pill = ({ s, text }: { s: Status; text: string }) => (
  <span class="pill" style={{ color: STATUS_COLOR[s] }}>{text}</span>
);

export const Verdict = ({ s, text }: { s: Status; text: string }) => (
  <p class="verdict" style={{ color: STATUS_COLOR[s] }}>
    <span aria-hidden="true">{STATUS_ICON[s]} </span>
    {text}
  </p>
);

/** Knappste Reserve über alle Pegelgruppen und den Subwoofer */
export function worstReserve(sum: WizardSummary): { id: string; reserve: number } | null {
  const all = [...sum.levelsResult.rows.map((x) => ({ id: x.id, reserve: x.reserve })), ...(sum.sub.count ? [{ id: 'Sub', reserve: sum.sub.reserve }] : [])];
  return all.reduce<{ id: string; reserve: number } | null>((a, x) => (!a || x.reserve < a.reserve ? x : a), null);
}

interface Props {
  m: RoomModel;
  sum: WizardSummary;
  lang: Lang;
  units: UnitSystem;
  /** Platzunterschied aus der Simulation (nicht rechteckige Räume), null = läuft noch */
  simSpread: number | null;
  box: boolean;
  /** Links „Im Detail“ zu den Rechnern zeigen */
  links: boolean;
}

export function SummaryCards({ m, sum, lang, units, simSpread, box, links }: Props) {
  const tw = WIZARD_UI[lang];
  const tg = UI[lang];
  const tl = LEVELS_UI[lang];
  const f = (v: number) => fmtLength(v, units, lang);
  const db = (v: number) => `${fmtNum(v, 1, lang)} dB`;
  const r = sum.screen;
  const sp = sum.speakersResult;
  const selected = PROJECTORS.find((p) => p.id === m.projector.modelId);
  const worst = worstReserve(sum);
  const Block = (title: string, s: Status | null, page: PageId | null, children: ComponentChildren) => (
    <div class="card" key={title}>
      <div class="wiz-sum-head">
        <h2>{title}</h2>
        {s && <Pill s={s} text={tw.status[s]} />}
      </div>
      {children}
      {links && page && <p class="hint no-print"><a href={path(page, lang)}>{tw.inDetail} →</a></p>}
    </div>
  );
  return (
    <div class="cards">
      {Block(tw.sumRoom, sum.status.room, null, <>
        <p>{tw.roomLine(f(m.room.length), f(m.room.width), f(m.room.height))}</p>
        <p>{tw.seatsLine(m.seating.rows, m.seating.seatsPerRow)} · {tw.seatDistance}: {f(m.seat.distance)}</p>
        {sum.screen.issues.map((i) => <p key={i} class="hint err">{tg.issues[i]}</p>)}
        {m.seating.rows > 1 && <p class="hint">{sum.detail.sight === 'ok' ? tw.sightOk : tw.sightBad}</p>}
      </>)}
      {Block(tw.sumScreen, sum.status.screen, 'screen', <>
        <p>{tw.screenLine(f(r.geo.width), fmtInches(r.geo.diagonal, lang))} · {ASPECTS.find((a) => String(a.v) === aspectValue(m.screen.aspect))?.[lang] ?? ''}</p>
        <p>{selected ? tw.projLine(`${selected.manufacturer} ${selected.model}`, f(m.projector.distance)) : `${tw.projManual} · ${f(m.projector.distance)}`}</p>
        <p>{fmtNum(r.fl, 1, lang)} fL · {tw.angleLine(`${fmtNum(r.angle, 0, lang)}°`)}</p>
        <Verdict s={sum.detail.throw} text={{ ok: tg.throwOk, tooClose: tg.throwTooClose, tooFar: tg.throwTooFar }[r.throwStatus]} />
        {sum.detail.shift !== 'ok' && <Verdict s={sum.detail.shift} text={[r.shift.vStatus, r.shift.hStatus].includes('outside') ? tg.shiftOutside : tg.shiftUnknown} />}
        {sum.detail.brightness !== 'ok' && <Verdict s="bad" text={tg.rDim} />}
      </>)}
      {Block(tw.sumBass, null, 'modes', <>
        <p>{tw.bassLine(sum.modes.subs.length, tw.bassHow[m.bass.mode])}</p>
        {sum.modes.seats.length > 1 && box && <p>{tw.modesLine(db(sum.modes.spread.mean))}</p>}
        {sum.modes.seats.length > 1 && !box && <p>{simSpread != null ? tw.modesLine(db(simSpread)) : SHAPE_UI[lang].simRunning('')}</p>}
        <p class="hint">{tw.bassNote}</p>
      </>)}
      {Block(tw.sumSpeakers, sum.status.speakers, 'speakers', <>
        <p>{m.speakers.layout} · {tw.speakerCount(sp.speakers.length)}</p>
        <p>{tw.spkResult(sp.counts.ok, sp.speakers.length)}</p>
      </>)}
      {Block(tw.sumLevels, sum.status.levels, 'levels', <>
        <p>{sum.status.levels === 'ok' ? tw.levelsOk : worst ? tw.levelsWorst(worst.id, db(worst.reserve)) : ''}</p>
        <p class="hint">{tl.calSpl}: {db(m.levels.calSpl)}</p>
      </>)}
    </div>
  );
}
