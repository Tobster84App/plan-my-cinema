/** Assistent „Kino planen“ (Preact-Insel): führt Einsteiger Schritt für Schritt durch alle Rechner. Nutzt das gemeinsame Raummodell. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { LEVELS_UI } from '../i18n/levels-ui';
import { MODES_UI } from '../i18n/modes-ui';
import { path, type PageId } from '../i18n/routes';
import { SPEAKERS_UI } from '../i18n/speakers-ui';
import { UI } from '../i18n/ui';
import { WIZARD_UI } from '../i18n/wizard-ui';
import { fmtInches, fmtLength, fmtNum, type Lang } from '../lib/format';
import { speedOfSound } from '../lib/modes';
import { seatSpread } from '../lib/modes-calc';
import { applyProjector } from '../lib/projectors';
import { AURO_LAYOUTS, DOLBY_LAYOUTS, LEVEL_GROUPS, LIMITS, type LevelGroup, type LevelGroupSpec, type SensBasis, type SpeakerLayout, type Subwoofer } from '../lib/room';
import { LAYOUT_CHANNELS } from '../lib/speakers';
import type { Status } from '../lib/speakers';
import { groupsEqual, levelGroupOf, linkGroups } from '../lib/levels';
import { channelRule } from '../lib/speakers';
import { isBox } from '../lib/shape';
import { seatSpreadFromSim } from '../lib/fdtd';
import { SHAPE_UI } from '../i18n/shape-ui';
import { SimResults } from './SimResults';
import { useBassSim } from './useBassSim';
import { SUB_PRESET_IDS, subPreset, suggestProjectorDistance, suggestScreenWidth, wizardSummary, type SubPresetId } from '../lib/wizard';
import { initBrowserState, isSample, room, units, updateRoom } from '../state/room';
import { ShapeFields } from './ShapeFields';
import { NumberField } from './NumberField';
import { SpeakerPicker } from './SpeakerPicker';
import { SideView, TopView } from './RoomViews';
import { RoomTools } from './RoomTools';
import { ASPECTS, MANUFACTURERS, PROJECTORS, aspectValue } from './screen-options';
import { SeatingFields } from './SeatingFields';
import { DragBar, STATUS_COLOR, STATUS_ICON, SpeakerTopView } from './SpeakerViews';
import { useSpeakerDrag } from './useSpeakerDrag';

const STEPS = 6;
const PARAM = 'schritt';

const Pill = ({ s, text }: { s: Status; text: string }) => (
  <span class="pill" style={{ color: STATUS_COLOR[s] }}>{text}</span>
);

/** Auswahlknopf im Stil der Rechner (hervorgehoben, wenn gewählt) */
const Choice = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ComponentChildren }) => (
  <button type="button" class="btn small" aria-pressed={on} style={on ? { borderColor: 'var(--info)', color: 'var(--fg)' } : undefined} onClick={onClick}>
    {children}
  </button>
);

const Verdict = ({ s, text }: { s: Status; text: string }) => (
  <p class="verdict" style={{ color: STATUS_COLOR[s] }}>
    <span aria-hidden="true">{STATUS_ICON[s]} </span>
    {text}
  </p>
);

const sameSubs = (a: Subwoofer[], b: Subwoofer[]) => a.length === b.length && a.every((s, i) => Math.abs(s.x - b[i].x) < 0.01 && Math.abs(s.y - b[i].y) < 0.01);

export default function Wizard({ lang }: { lang: Lang }) {
  const tw = WIZARD_UI[lang];
  const tg = UI[lang];
  const tm = MODES_UI[lang];
  const tl = LEVELS_UI[lang];
  const ts0 = SPEAKERS_UI[lang];
  const [step, setStepRaw] = useState(0);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    initBrowserState();
    try {
      const s = Number(new URLSearchParams(location.search).get(PARAM));
      if (Number.isInteger(s) && s >= 1 && s <= STEPS) setStepRaw(s - 1);
    } catch {
      /* ignorieren */
    }
  }, []);

  const setStep = (s: number) => {
    setStepRaw(s);
    try {
      const url = new URL(location.href);
      url.searchParams.set(PARAM, String(s + 1));
      history.replaceState(null, '', url.pathname + url.search);
    } catch {
      /* ignorieren */
    }
    top.current?.scrollIntoView({ block: 'start' });
    // Fokus auf die Schrittüberschrift, damit Screenreader den neuen Schritt ansagen
    setTimeout(() => top.current?.querySelector<HTMLElement>('h2')?.focus(), 0);
  };

  const m = room.value;
  const u = units.value;
  const sum = useMemo(() => wizardSummary(m), [m]);
  const spDrag = useSpeakerDrag(m, sum.speakersResult);
  // „Alle Lautsprecher gleich“ (Schritt Pegel)
  const [split, setSplit] = useState<true | null>(null);
  const linked = split === null && groupsEqual(m.levels.groups);
  const box = isBox(m);
  const sim = useBassSim(m, !box && (step === 2 || step === 5));
  const simSpread = sim.result && sim.status === 'done' ? seatSpreadFromSim(sim.result) : null;
  const f = (v: number) => fmtLength(v, u, lang);
  const db = (v: number) => `${fmtNum(v, 1, lang)} dB`;
  const ts = sum.speakersResult.format === 'auro' ? { ...ts0, names: { ...ts0.names, ...ts0.auroNames } } : ts0;
  const L = LIMITS;

  return (
    <div class="wiz" ref={top}>
      <ol class="wiz-steps" aria-label={tw.stepOf(step + 1, STEPS)}>
        {tw.steps.map((name, i) => (
          <li key={name}>
            <button type="button" aria-current={i === step ? 'step' : undefined} onClick={() => setStep(i)}>
              <span class="n">{i + 1}</span>
              <span class="t">{name}</span>
            </button>
          </li>
        ))}
      </ol>
      <h2 class="wiz-title" tabIndex={-1}>
        <small>{tw.stepOf(step + 1, STEPS)}</small>
        {tw.steps[step]}
      </h2>

      {step === 0 && StepRoom()}
      {step === 1 && StepScreen()}
      {step === 2 && StepBass()}
      {step === 3 && StepSpeakers()}
      {step === 4 && StepLevels()}
      {step === 5 && StepSummary()}

      <div class="wiz-nav">
        {step > 0 ? (
          <button type="button" class="btn" onClick={() => setStep(step - 1)}>← {tw.back}</button>
        ) : (
          <span />
        )}
        {step < STEPS - 1 ? (
          <button type="button" class="btn primary" onClick={() => setStep(step + 1)}>
            {step === STEPS - 2 ? tw.toSummary : tw.next} →
          </button>
        ) : (
          <button type="button" class="btn" onClick={() => setStep(0)}>{tw.restart}</button>
        )}
      </div>
    </div>
  );

  /* ---------- Schritte (Closures über m, u, sum, Texte) ---------- */

  function Sample() {
    return <p class="sample" aria-live="polite">{isSample.value ? tg.sample : tg.saved}</p>;
  }

  function DetailLink(page: PageId) {
    return (
      <p class="hint">
        <a href={path(page, lang)}>{tw.inDetail} „{({ screen: tg.navScreen, modes: tg.navModes, speakers: tg.navSpeakers, levels: tg.navLevels } as Record<string, string>)[page]}“</a>
      </p>
    );
  }

  function StepRoom() {
    const sight = sum.detail.sight;
    const rowsIssue = sum.screen.issues.includes('rowsBehindBackWall') || sum.screen.issues.includes('seatBehindBackWall');
    return (
      <div class="calc">
        <form class="panel" onSubmit={(e) => e.preventDefault()} autoComplete="off">
          {Sample()}
          <p class="hint">{tw.s1Intro}</p>
          <fieldset>
            <legend>{tg.gRoom}</legend>
            <NumberField id="room-l" label={tg.roomLength} value={m.room.length} onChange={(v) => updateRoom((d) => void (d.room.length = v!))} lang={lang} units={u} kind="m" min={L.roomLength[0]} max={L.roomLength[1]} />
            <div class="row2">
              <NumberField id="room-w" label={tg.roomWidth} value={m.room.width} onChange={(v) => updateRoom((d) => void (d.room.width = v!))} lang={lang} units={u} kind="m" min={L.roomWidth[0]} max={L.roomWidth[1]} />
              <NumberField id="room-h" label={tg.roomHeight} value={m.room.height} onChange={(v) => updateRoom((d) => void (d.room.height = v!))} lang={lang} units={u} kind="m" min={L.roomHeight[0]} max={L.roomHeight[1]} />
            </div>
          </fieldset>
          <ShapeFields lang={lang} />
          <fieldset>
            <legend>{tw.gSeats}</legend>
            <NumberField id="seat" label={tw.seatDistance} value={m.seat.distance} onChange={(v) => updateRoom((d) => void (d.seat.distance = v!))} lang={lang} units={u} kind="m" min={L.seatDistance[0]} max={L.seatDistance[1]} hint={tw.seatDistanceHint} />
            <NumberField id="eye" label={tg.eyeHeight} value={m.seat.eyeHeight} onChange={(v) => updateRoom((d) => void (d.seat.eyeHeight = v!))} lang={lang} units={u} kind="cm" min={L.eyeHeight[0]} max={L.eyeHeight[1]} />
          </fieldset>
          <SeatingFields lang={lang} />
        </form>
        <section class="results" aria-live="polite">
          {rowsIssue && <div class="alert" role="alert"><p>{tw.rowsTooLong}</p></div>}
          {m.seating.rows > 1 && (
            <div class="card">
              <h2>{ts.gSeating}</h2>
              <Verdict s={sight} text={sight === 'ok' ? tw.sightOk : tw.sightBad} />
            </div>
          )}
          <figure class="plan">
            <figcaption>{tg.topView}</figcaption>
            <TopView m={m} r={sum.screen} lang={lang} units={u} t={tg} />
          </figure>
          {!isBox(m) && (
            <figure class="plan">
              <figcaption>{tg.sideView}</figcaption>
              <SideView m={m} r={sum.screen} lang={lang} units={u} t={tg} />
            </figure>
          )}
          {DetailLink('speakers')}
        </section>
      </div>
    );
  }

  function StepScreen() {
    const r = sum.screen;
    const sw = suggestScreenWidth(m);
    const sd = suggestProjectorDistance(m);
    const selected = PROJECTORS.find((p) => p.id === m.projector.modelId);
    const angleText = { narrow: tg.aNarrow, smpte: tg.aSmpte, thx: tg.aThx, wide: tg.aWide }[r.angleRating];
    const throwText = { ok: tg.throwOk, tooClose: tg.throwTooClose, tooFar: tg.throwTooFar }[r.throwStatus];
    const shiftList = [r.shift.vStatus, r.shift.hStatus];
    const shiftText = shiftList.includes('outside') ? tg.shiftOutside : shiftList.includes('unknown') ? tg.shiftUnknown : tg.shiftOk;
    const brightText = { dim: tg.rDim, reference: tg.rReference, bright: tg.rBright, hdr: tg.rHdr }[r.brightness];
    return (
      <div class="calc">
        <form class="panel" onSubmit={(e) => e.preventDefault()} autoComplete="off">
          {Sample()}
          <p class="hint">{tw.s2Intro}</p>
          <fieldset>
            <legend>{tw.gScreen}</legend>
            <div class="f">
              <label for="aspect">{tg.aspect}</label>
              <select id="aspect" value={aspectValue(m.screen.aspect)} onChange={(e) => updateRoom((d) => void (d.screen.aspect = Number((e.target as HTMLSelectElement).value)))}>
                {ASPECTS.map((a) => (
                  <option value={String(a.v)} key={a.v}>{a[lang]}</option>
                ))}
              </select>
            </div>
            <div class="f">
              <button type="button" class="btn" onClick={() => updateRoom((d) => void (d.screen.width = Math.round(sw.width * 100) / 100))}>
                {tw.suggestWidth(f(Math.round(sw.width * 100) / 100))}
              </button>
              <p class="hint">{sw.limited ? tw.suggestWidthLimited : tw.suggestWidthHint}</p>
            </div>
            <NumberField id="scr-w" label={tg.width} value={m.screen.width} onChange={(v) => updateRoom((d) => void (d.screen.width = v!))} lang={lang} units={u} kind="cm" min={L.screenWidth[0]} max={L.screenWidth[1]} />
            <NumberField id="bottom" label={tg.bottomEdge} value={m.screen.bottomEdge} onChange={(v) => updateRoom((d) => void (d.screen.bottomEdge = v!))} lang={lang} units={u} kind="cm" min={L.bottomEdge[0]} max={L.bottomEdge[1]} />
            <details class="more">
              <summary>{tw.details}</summary>
              <NumberField id="gap" label={tg.wallGap} value={m.screen.wallGap} onChange={(v) => updateRoom((d) => void (d.screen.wallGap = v!))} lang={lang} units={u} kind="cm" min={L.wallGap[0]} max={L.wallGap[1]} />
              <div class="row2">
                <NumberField id="gain" label={tg.gain} value={m.screen.gain} onChange={(v) => updateRoom((d) => void (d.screen.gain = v!))} lang={lang} min={L.gain[0]} max={L.gain[1]} />
                <NumberField id="loss" label={tg.fabricLoss} value={m.screen.fabricLossPct} unit="%" digits={0} onChange={(v) => updateRoom((d) => void (d.screen.fabricLossPct = v!))} lang={lang} min={L.fabricLossPct[0]} max={L.fabricLossPct[1]} />
              </div>
              <p class="hint">{tg.fabricLossHint}</p>
            </details>
          </fieldset>

          <fieldset>
            <legend>{tw.gProjector}</legend>
            <div class="f">
              <label for="proj">{tg.projModel}</label>
              <select
                id="proj"
                value={m.projector.modelId ?? ''}
                onChange={(e) => {
                  const id = (e.target as HTMLSelectElement).value;
                  const p = PROJECTORS.find((x) => x.id === id);
                  if (p) updateRoom((d) => Object.assign(d, applyProjector(d, p)));
                  else updateRoom((d) => void (d.projector.modelId = null));
                }}
              >
                <option value="">{tg.projManual}</option>
                {MANUFACTURERS.map((mf) => (
                  <optgroup label={mf} key={mf}>
                    {PROJECTORS.filter((p) => p.manufacturer === mf).map((p) => (
                      <option value={p.id} key={p.id}>{p.model}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <p class="hint">{tw.projPick}</p>
              {selected && (
                <p class="hint">
                  <a href={selected.source} rel="noopener nofollow" target="_blank">{tg.projSource} {selected.manufacturer}</a> · {tg.projAsOf} {selected.asOf}
                </p>
              )}
            </div>
            {!selected && (
              <>
                <NumberField id="lm" label={tg.lumens} value={m.projector.lumens} unit="lm" digits={0} onChange={(v) => updateRoom((d) => void (d.projector.lumens = v!))} lang={lang} min={L.lumens[0]} max={L.lumens[1]} />
                <div class="row2">
                  <NumberField id="trmin" label={tg.throwMin} value={m.projector.throwMin} unit=":1" onChange={(v) => updateRoom((d) => void (d.projector.throwMin = v!))} lang={lang} min={L.throwRatio[0]} max={L.throwRatio[1]} />
                  <NumberField id="trmax" label={tg.throwMax} value={m.projector.throwMax} unit=":1" onChange={(v) => updateRoom((d) => void (d.projector.throwMax = v!))} lang={lang} min={L.throwRatio[0]} max={L.throwRatio[1]} />
                </div>
                <p class="hint">{tg.throwHint}</p>
              </>
            )}
            <div class="f">
              {sd ? (
                <>
                  <button type="button" class="btn" onClick={() => updateRoom((d) => void (d.projector.distance = Math.round(sd.distance * 100) / 100))}>
                    {tw.suggestDist(f(Math.round(sd.distance * 100) / 100))}
                  </button>
                  <p class="hint">{tw.suggestDistHint(f(sd.min), f(sd.max))}</p>
                </>
              ) : (
                <p class="hint err">{tw.suggestDistNone}</p>
              )}
            </div>
            <NumberField id="pdist" label={tg.projDistance} value={m.projector.distance} onChange={(v) => updateRoom((d) => void (d.projector.distance = v!))} lang={lang} units={u} kind="m" min={L.projDistance[0]} max={L.projDistance[1]} />
            <NumberField id="lensh" label={tg.lensHeight} value={m.projector.lensHeight} onChange={(v) => updateRoom((d) => void (d.projector.lensHeight = v!))} lang={lang} units={u} kind="cm" min={L.lensHeight[0]} max={L.lensHeight[1]} hint={tw.lensHeightHint} />
            <details class="more">
              <summary>{tw.details}</summary>
              <NumberField id="poff" label={tg.projOffset} value={m.projector.offsetY} onChange={(v) => updateRoom((d) => void (d.projector.offsetY = v!))} lang={lang} units={u} kind="cm" min={L.offset[0]} max={L.offset[1]} />
              <div class="row2">
                {(['up', 'down', 'left', 'right'] as const).map((k) => (
                  <NumberField key={k} id={`sh-${k}`} label={tg.shiftDir[k]} value={m.projector.shift[k]} nullable unit="%" digits={0} onChange={(v) => updateRoom((d) => void (d.projector.shift[k] = v))} lang={lang} min={L.shift[0]} max={L.shift[1]} />
                ))}
              </div>
              <p class="hint">{tg.shiftUnitHint}</p>
            </details>
          </fieldset>
        </form>

        <section class="results" aria-live="polite">
          <div class="cards">
            <div class="card">
              <h2>{tg.kBrightness}</h2>
              <p class="wiz-big">{fmtNum(r.fl, 1, lang)} fL <small>{fmtNum(r.nits, 0, lang)} nits</small></p>
              <Verdict s={sum.detail.brightness} text={brightText} />
            </div>
            <div class="card">
              <h2>{tg.cSeat}</h2>
              <p class="wiz-big">{fmtNum(r.angle, 0, lang)}°</p>
              <Verdict s={sum.detail.angle} text={angleText} />
            </div>
            <div class="card">
              <h2>{tg.cThrow}</h2>
              <p class="wiz-big">{f(r.throwDist.min)} – {f(r.throwDist.max)}</p>
              <Verdict s={sum.detail.throw} text={throwText} />
            </div>
            <div class="card">
              <h2>{tg.cShift}</h2>
              <Verdict s={sum.detail.shift} text={shiftText} />
            </div>
          </div>
          <figure class="plan">
            <figcaption>{tg.sideView}</figcaption>
            <SideView m={m} r={sum.screen} lang={lang} units={u} t={tg} />
          </figure>
          {DetailLink('screen')}
        </section>
      </div>
    );
  }

  function StepBass() {
    const c = speedOfSound(m.acoustics.temperatureC);
    const seats = sum.modes.seats.map((s) => s.pos);
    const multi = seats.length > 1;
    const labels: Record<SubPresetId, string> = { frontCorner: tm.pFrontCorner, frontMid: tm.pFrontMid, frontBack: tm.pFrontBack, fourMid: tm.pFourMid, fourCorners: tm.pFourCorners };
    const presets = SUB_PRESET_IDS.map((id) => {
      const subs = subPreset(id, m.room);
      const sp = seatSpread(m.room, c, subs, seats);
      return { id, subs, score: multi ? sp.mean : sp.level, sp };
    });
    const isArray = m.bass.mode !== 'free';
    const count = isArray ? 0 : m.subs.length;
    const pick = (n: number) => {
      const list = presets.filter((p) => p.subs.length === n);
      // ohne Quader keine Vergleichswerte: erste Aufstellung der Schnellauswahl
      const best = box ? [...list].sort((a, b) => a.score - b.score)[0] : list[0];
      updateRoom((d) => {
        d.bass.mode = 'free';
        d.subs = best.subs.map((s) => ({ ...s }));
      });
    };
    const options = presets.filter((p) => p.subs.length === count);
    const bestId = box && options.length ? options.reduce((a, b) => (b.score < a.score ? b : a)).id : null;
    return (
      <div class="calc">
        <form class="panel" onSubmit={(e) => e.preventDefault()} autoComplete="off">
          {Sample()}
          <p class="hint">{tw.s3Intro}</p>
          <fieldset>
            <legend>{tw.howMany}</legend>
            <div class="presets" role="group" aria-label={tw.howMany}>
              {[1, 2, 4].map((n) => (
                <Choice key={n} on={count === n} onClick={() => pick(n)}>{tw.count(n)}</Choice>
              ))}
              <Choice on={isArray} onClick={() => updateRoom((d) => void (d.bass.mode = d.bass.mode === 'free' ? 'sba' : d.bass.mode))}>{tw.array}</Choice>
            </div>
          </fieldset>
          {!isArray && options.length > 0 && (
            <fieldset>
              <legend>{tw.where}</legend>
              <div class="presets" role="group" aria-label={tw.where}>
                {options.map((p) => (
                  <Choice key={p.id} on={sameSubs(m.subs, p.subs)} onClick={() => updateRoom((d) => void (d.subs = p.subs.map((s) => ({ ...s }))))}>
                    {labels[p.id]}
                    {box && (
                      <span style={{ color: 'var(--muted)' }}>
                        {multi && `\u00a0· ${tm.presetSpread(db(p.sp.mean))}`}{'\u00a0· '}{tm.presetLevel(db(p.sp.level))}
                      </span>
                    )}
                    {p.id === bestId && options.length > 1 && <span style={{ color: 'var(--ok)' }}>{'\u00a0· '}{tw.best}</span>}
                  </Choice>
                ))}
              </div>
              <p class="hint">{box ? `${tw.compareHint} ${multi ? tm.presetSpreadHint : tm.presetLevelHint}` : SHAPE_UI[lang].noPresetValues}</p>
            </fieldset>
          )}
          {isArray && (
            <fieldset>
              <legend>{tm.bassMode}</legend>
              <p class="hint">{tw.arrayHint}</p>
              <div class="presets" role="group" aria-label={tm.bassMode}>
                {(['sba', 'dba'] as const).map((bm) => (
                  <Choice key={bm} on={m.bass.mode === bm} onClick={() => updateRoom((d) => void (d.bass.mode = bm))}>{tm.bassModes[bm]}</Choice>
                ))}
              </div>
              <p class="hint">{m.bass.mode === 'sba' ? tm.sbaHint : tm.dbaHint}</p>
              <div class="row2">
                <NumberField id="arr-c" label={tm.arrayCols} value={m.bass.cols} digits={0} unit="" onChange={(v) => updateRoom((d) => void (d.bass.cols = Math.round(v!)))} lang={lang} min={L.arrayCols[0]} max={L.arrayCols[1]} />
                <NumberField id="arr-r" label={tm.arrayRows} value={m.bass.rows} digits={0} unit="" onChange={(v) => updateRoom((d) => void (d.bass.rows = Math.round(v!)))} lang={lang} min={L.arrayRows[0]} max={L.arrayRows[1]} />
              </div>
              <p class="hint">{tw.arrayCount(sum.modes.subs.length)}</p>
            </fieldset>
          )}
        </form>
        <section class="results" aria-live="polite">
          {box ? (
            <div class="card">
              <h2>{tw.sumBass}</h2>
              <p class="wiz-big">{tw.count(sum.modes.subs.length)}</p>
              {multi && <p class="hint">{tw.modesLine(db(sum.modes.spread.mean))}</p>}
              <p class="hint">{tm.levelMean(db(sum.modes.spread.level))}</p>
              <p class="hint">{tw.bassNote}</p>
            </div>
          ) : (
            <SimResults sim={sim} seats={sum.modes.seats} lang={lang} />
          )}
          {DetailLink('modes')}
        </section>
      </div>
    );
  }

  function StepSpeakers() {
    const sp = sum.speakersResult;
    const mlpIndex = Math.max(0, sp.seats.findIndex((s) => s.seat.isMlp));
    const n = sp.speakers.length;
    return (
      <div class="calc">
        <form class="panel" onSubmit={(e) => e.preventDefault()} autoComplete="off">
          {Sample()}
          <p class="hint">{tw.s4Intro}</p>
          {sp.outside.length > 0 && <div class="alert" role="alert"><p>{ts.outsideRoom(sp.outside.join(', '))}</p></div>}
          <fieldset>
            <legend>{ts.gLayout}</legend>
            <div class="f">
              <label for="layout">{ts.layout}</label>
              <select id="layout" value={m.speakers.layout} onChange={(e) => updateRoom((d) => void (d.speakers.layout = (e.target as HTMLSelectElement).value as SpeakerLayout))}>
                {([['dolby', DOLBY_LAYOUTS], ['auro', AURO_LAYOUTS]] as const).map(([g, list]) => (
                  <optgroup key={g} label={ts.layoutGroups[g]}>
                    {list.map((l) => (
                      <option key={l} value={l}>{l} – {tw.speakerCount(LAYOUT_CHANNELS[l].length)}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <p class="hint">{ts.layoutHint}</p>
            </div>
            <div class="f">
              <span class="lbl">{ts.atScreen}</span>
              <div class="presets" role="group" aria-label={ts.atScreen}>
                {([true, false] as const).map((v) => (
                  <Choice key={String(v)} on={m.speakers.atScreen === v} onClick={() => updateRoom((d) => void (d.speakers.atScreen = v))}>{v ? ts.atYes : ts.atNo}</Choice>
                ))}
              </div>
              <p class="hint">{ts.atHint}</p>
            </div>
          </fieldset>
        </form>
        <section class="results" aria-live="polite">
          <div class="card">
            <h2>{tw.sumSpeakers}</h2>
            <p class="wiz-big" style={{ color: STATUS_COLOR[sum.detail.speakers] }}>{tw.spkResult(sp.counts.ok, n)}</p>
            <p class="hint">{tw.spkHint}</p>
          </div>
          <figure class="plan">
            <figcaption>{ts.topView}</figcaption>
            <p class="hint">{ts.dragHint}</p>
            <SpeakerTopView m={m} r={sp} selected={mlpIndex} lang={lang} units={u} t={ts} drag={spDrag} />
            <DragBar r={sp} res={sp.seats[mlpIndex].results} drag={spDrag} t={ts} />
          </figure>
          {DetailLink('speakers')}
        </section>
      </div>
    );
  }

  function GroupFields(id: string, legend: string, spec: LevelGroupSpec, ampLabel: string, set: (fn: (s: LevelGroupSpec) => void) => void) {
    return (
      <fieldset key={id}>
        <legend>{legend}</legend>
        <SpeakerPicker id={`${id}-pick`} lang={lang} kind={id === 'sub' ? 'sub' : 'main'} spec={spec} set={set} />
        <div class="row2">
          <NumberField id={`${id}-sens`} label={tl.sens} value={spec.sens} unit="dB" digits={1} onChange={(v) => set((s) => void (s.sens = v!))} lang={lang} min={L.sens[0]} max={L.sens[1]} />
          <div class="f">
            <label for={`${id}-basis`}>{tl.basis}</label>
            <select id={`${id}-basis`} value={spec.basis} onChange={(e) => set((s) => void (s.basis = (e.target as HTMLSelectElement).value as SensBasis))}>
              <option value="2v83">{tl.basis283}</option>
              <option value="1w">{tl.basis1w}</option>
            </select>
          </div>
        </div>
        <div class="row2">
          {spec.basis === '2v83' && <NumberField id={`${id}-imp`} label={tl.impedance} value={spec.impedance} unit="Ω" digits={1} onChange={(v) => set((s) => void (s.impedance = v!))} lang={lang} min={L.impedance[0]} max={L.impedance[1]} />}
          <NumberField id={`${id}-amp`} label={ampLabel} value={spec.amp} unit="W" digits={0} onChange={(v) => set((s) => void (s.amp = v!))} lang={lang} min={L.amp[0]} max={L.amp[1]} />
        </div>
        {spec.basis === '1w' && <p class="hint">{tl.impNotNeeded}</p>}
      </fieldset>
    );
  }

  function StepLevels() {
    const lv = sum.levelsResult;
    const used = new Set<LevelGroup>(LAYOUT_CHANNELS[m.speakers.layout].map((id) => levelGroupOf(channelRule(id, m.speakers.layout).group)));
    const rows = [...lv.rows.map((r) => ({ id: r.id, name: ts.names[r.id as keyof typeof ts.names] ?? r.id, reserve: r.reserve, status: r.status })), ...(sum.sub.count ? [{ id: 'Sub', name: tw.sumBass, reserve: sum.sub.reserve, status: sum.sub.status }] : [])];
    return (
      <div class="calc">
        <form class="panel" onSubmit={(e) => e.preventDefault()} autoComplete="off">
          {Sample()}
          <p class="hint">{tw.s5Intro}</p>
          <div class="switch-row">
            <button type="button" role="switch" aria-checked={linked} class={`toggle${linked ? ' on' : ''}`} onClick={() => (linked ? setSplit(true) : (setSplit(null), updateRoom((d) => void (d.levels.groups = linkGroups(d.levels.groups)))))}>
              <span class="knob" />
            </button>
            <span>
              <b>{tl.allSame}</b>
              <span class="hint" style={{ display: 'block' }}>{linked ? tl.allSameOn : tl.allSameOff}</span>
            </span>
          </div>
          {linked
            ? GroupFields('all', tl.gAll, m.levels.groups.front, tl.amp, (fn) => updateRoom((d) => LEVEL_GROUPS.forEach((g) => fn(d.levels.groups[g]))))
            : LEVEL_GROUPS.filter((g) => used.has(g)).map((g) => GroupFields(g, tl.groups[g], m.levels.groups[g], tl.amp, (fn) => updateRoom((d) => fn(d.levels.groups[g]))))}
          {!linked && <p class="hint">{tw.sameForGroup}</p>}
          {GroupFields('sub', tl.gSub, m.levels.sub, tl.ampSub, (fn) => updateRoom((d) => fn(d.levels.sub)))}
          <details class="more">
            <summary>{tw.details}</summary>
            <NumberField id="cal" label={tl.calSpl} value={m.levels.calSpl} unit="dB" digits={1} onChange={(v) => updateRoom((d) => void (d.levels.calSpl = v!))} lang={lang} min={L.calSpl[0]} max={L.calSpl[1]} hint={tl.calHint} />
            <NumberField id="lfe" label={tl.lfeBoost} value={m.levels.lfeBoost} unit="dB" digits={1} onChange={(v) => updateRoom((d) => void (d.levels.lfeBoost = v!))} lang={lang} min={L.lfeBoost[0]} max={L.lfeBoost[1]} hint={tl.lfeHint} />
          </details>
        </form>
        <section class="results" aria-live="polite">
          <div class="card">
            <h2>{tw.reserveTitle}</h2>
            <ul class="wiz-list">
              {rows.map((r) => (
                <li key={r.id}>
                  <span><span aria-hidden="true" style={{ color: STATUS_COLOR[r.status] }}>{STATUS_ICON[r.status]} </span>{r.name} ({r.id})</span>
                  <span style={{ color: STATUS_COLOR[r.status] }}>{Number.isFinite(r.reserve) ? `${r.reserve > 0.05 ? '+' : ''}${db(r.reserve)}` : '–'}</span>
                </li>
              ))}
            </ul>
          </div>
          {DetailLink('levels')}
        </section>
      </div>
    );
  }

  function StepSummary() {
    const r = sum.screen;
    const sp = sum.speakersResult;
    const selected = PROJECTORS.find((p) => p.id === m.projector.modelId);
    const worst = [...sum.levelsResult.rows.map((x) => ({ id: x.id, reserve: x.reserve })), ...(sum.sub.count ? [{ id: 'Sub', reserve: sum.sub.reserve }] : [])].reduce<{ id: string; reserve: number } | null>((a, x) => (!a || x.reserve < a.reserve ? x : a), null);
    const Block = (title: string, s: Status | null, page: PageId | null, children: ComponentChildren) => (
      <div class="card" key={title}>
        <div class="wiz-sum-head">
          <h2>{title}</h2>
          {s && <Pill s={s} text={tw.status[s]} />}
        </div>
        {children}
        {page && <p class="hint no-print"><a href={path(page, lang)}>{tw.inDetail} →</a></p>}
      </div>
    );
    return (
      <div class="wiz-sum">
        <p class="hint">{tw.s6Intro}</p>
        {isSample.value && <p class="sample">{tw.sampleNote}</p>}
        <div class="cards">
          {Block(tw.sumRoom, sum.status.room, null, <>
            <p>{tw.roomLine(f(m.room.length), f(m.room.width), f(m.room.height))}</p>
            <p>{tw.seatsLine(m.seating.rows, m.seating.seatsPerRow)} · {tw.seatDistance}: {f(m.seat.distance)}</p>
            {sum.screen.issues.map((i) => <p key={i} class="hint err">{tg.issues[i]}</p>)}
            {m.seating.rows > 1 && <p class="hint">{sum.detail.sight === 'ok' ? tw.sightOk : tw.sightBad}</p>}
          </>)}
          {Block(tw.sumScreen, sum.status.screen, "screen", <>
            <p>{tw.screenLine(f(r.geo.width), fmtInches(r.geo.diagonal, lang))} · {ASPECTS.find((a) => String(a.v) === aspectValue(m.screen.aspect))?.[lang] ?? ''}</p>
            <p>{selected ? tw.projLine(`${selected.manufacturer} ${selected.model}`, f(m.projector.distance)) : `${tw.projManual} · ${f(m.projector.distance)}`}</p>
            <p>{fmtNum(r.fl, 1, lang)} fL · {tw.angleLine(`${fmtNum(r.angle, 0, lang)}°`)}</p>
            <Verdict s={sum.detail.throw} text={{ ok: tg.throwOk, tooClose: tg.throwTooClose, tooFar: tg.throwTooFar }[r.throwStatus]} />
            {sum.detail.shift !== 'ok' && <Verdict s={sum.detail.shift} text={[r.shift.vStatus, r.shift.hStatus].includes('outside') ? tg.shiftOutside : tg.shiftUnknown} />}
            {sum.detail.brightness !== 'ok' && <Verdict s="bad" text={tg.rDim} />}
          </>)}
          {Block(tw.sumBass, null, "modes", <>
            <p>{tw.bassLine(sum.modes.subs.length, tw.bassHow[m.bass.mode])}</p>
            {sum.modes.seats.length > 1 && box && <p>{tw.modesLine(db(sum.modes.spread.mean))}</p>}
            {sum.modes.seats.length > 1 && !box && <p>{simSpread != null ? tw.modesLine(db(simSpread)) : SHAPE_UI[lang].simRunning('')}</p>}
            <p class="hint">{tw.bassNote}</p>
          </>)}
          {Block(tw.sumSpeakers, sum.status.speakers, "speakers", <>
            <p>{m.speakers.layout} · {tw.speakerCount(sp.speakers.length)}</p>
            <p>{tw.spkResult(sp.counts.ok, sp.speakers.length)}</p>
          </>)}
          {Block(tw.sumLevels, sum.status.levels, "levels", <>
            <p>{sum.status.levels === 'ok' ? tw.levelsOk : worst ? tw.levelsWorst(worst.id, db(worst.reserve)) : ''}</p>
            <p class="hint">{tl.calSpl}: {db(m.levels.calSpl)}</p>
          </>)}
        </div>
        <div class="tools no-print">
          <button type="button" class="btn" onClick={() => window.print()}>{tw.print}</button>
        </div>
        <div class="no-print">
          <RoomTools lang={lang} />
        </div>
        <p class="hint">
          {tw.disclaimer} <a href={path('methods', lang)}>{tw.methods}</a>
        </p>
      </div>
    );
  }
}
