/** Rechner 4: Pegel & Verstärker (Preact-Insel). Nutzt Lautsprecher-Positionen und MLP aus dem gemeinsamen Raummodell. */
import { useEffect, useMemo, useState } from 'preact/hooks';
import { LEVELS_UI } from '../i18n/levels-ui';
import { SPEAKERS_UI } from '../i18n/speakers-ui';
import { UI } from '../i18n/ui';
import { path } from '../i18n/routes';
import { fmtLength, fmtNum, type Lang } from '../lib/format';
import type { UnitSystem } from '../lib/units';
import { computeLevels, DOLBY_CAL_RANGE, groupsEqual, linkGroups, levelAtDistance, levelNeededAt, subLevels } from '../lib/levels';
import { bassSources, seatPoint } from '../lib/modes-calc';
import { speedOfSound } from '../lib/modes';
import { DEFAULT_ROOM, LEVEL_GROUPS, LIMITS, type LevelGroupSpec, type SensBasis, type SpeakerId } from '../lib/room';
import { computeSpeakers } from '../lib/speakers-calc';
import { initBrowserState, isSample, room, units, updateRoom } from '../state/room';
import { NumberField } from './NumberField';
import { SpeakerPicker } from './SpeakerPicker';
import { RoomTools } from './RoomTools';
import { More, TopResult } from './More';
import { STATUS_COLOR, STATUS_ICON } from './SpeakerViews';

export default function LevelCalculator({ lang }: { lang: Lang }) {
  const t = LEVELS_UI[lang];
  const ts = SPEAKERS_UI[lang];
  const tg = UI[lang];
  useEffect(() => initBrowserState(), []);
  const m = room.value;
  const u = units.value;
  const sp = useMemo(() => computeSpeakers(m), [m]);
  const r = useMemo(() => computeLevels(m, sp), [m, sp]);
  const db = (v: number, signed = false) => `${signed && v > 0.05 ? '+' : ''}${fmtNum(v, 1, lang)} dB`;
  const watts = (v: number) => `${fmtNum(v, v < 10 ? 1 : 0, lang)} W`;
  const sub = useMemo(() => subLevels(m, bassSources(m, speedOfSound(m.acoustics.temperatureC)), seatPoint(m)), [m]);
  const subRow = sub.count ? { id: 'Sub', reserve: sub.reserve, status: sub.status } : null;
  const w = [r.worst, subRow].filter((x): x is NonNullable<typeof x> => !!x).reduce<{ id: string; reserve: number; status: 'ok' | 'warn' | 'bad' } | null>((a, x) => (!a || x.reserve < a.reserve ? x : a), null);

  // „Alle Lautsprecher gleich“: an, solange alle Gruppen gleich sind, außer der Nutzer hat es ausgeschaltet
  const [split, setSplit] = useState<true | null>(null);
  const linked = split === null && groupsEqual(m.levels.groups);
  function GroupBlock(id: string, legend: string, s: LevelGroupSpec, set: (fn: (x: LevelGroupSpec) => void) => void) {
    return (
      <fieldset key={id}>
        <legend>{legend}</legend>
        <SpeakerPicker id={`${id}-pick`} lang={lang} kind="main" spec={s} set={set} />
        <div class="row2">
          <NumberField id={`${id}-sens`} label={t.sens} value={s.sens} unit="dB" digits={1} onChange={(v) => set((x) => void (x.sens = v!))} lang={lang} min={LIMITS.sens[0]} max={LIMITS.sens[1]} />
          <div class="f">
            <label for={`${id}-basis`}>{t.basis}</label>
            <select id={`${id}-basis`} value={s.basis} onChange={(e) => set((x) => void (x.basis = (e.target as HTMLSelectElement).value as SensBasis))}>
              <option value="2v83">{t.basis283}</option>
              <option value="1w">{t.basis1w}</option>
            </select>
          </div>
        </div>
        {/* Impedanz geht nur bei 2,83 V in die Rechnung ein (2,83² / Z = Leistung beim Messen) */}
        <div class="row2">
          {s.basis === '2v83' && <NumberField id={`${id}-imp`} label={t.impedance} value={s.impedance} unit="Ω" digits={1} onChange={(v) => set((x) => void (x.impedance = v!))} lang={lang} min={LIMITS.impedance[0]} max={LIMITS.impedance[1]} />}
          <NumberField id={`${id}-amp`} label={t.amp} value={s.amp} unit="W" digits={0} onChange={(v) => set((x) => void (x.amp = v!))} lang={lang} min={LIMITS.amp[0]} max={LIMITS.amp[1]} />
        </div>
        {s.basis === '1w' && <p class="hint">{t.impNotNeeded}</p>}
      </fieldset>
    );
  }
  const heroText = !w ? '' : w.status === 'ok' ? t.heroOk : w.status === 'warn' ? t.heroWarn(w.id, db(w.reserve)) : t.heroBad(w.id, db(-w.reserve));

  return (
    <div class="calc">
      <form class="panel" onSubmit={(e) => e.preventDefault()} autoComplete="off">
        <p class="sample" aria-live="polite">{isSample.value ? tg.sample : tg.saved}</p>
        <TopResult k={`${tg.resultK} · ${fmtNum(r.target, 1, lang)} dB`} link={tg.toResult}>
          <span style={w ? { color: STATUS_COLOR[w.status] } : undefined}>{heroText}</span>
        </TopResult>
        <fieldset>
          <legend>{t.gTarget}</legend>
          <NumberField id="cal" label={t.calSpl} value={m.levels.calSpl} unit="dB" digits={1} onChange={(v) => updateRoom((d) => void (d.levels.calSpl = v!))} lang={lang} min={LIMITS.calSpl[0]} max={LIMITS.calSpl[1]} hint={t.calHint} />
        </fieldset>
        <div class="switch-row">
          <button type="button" role="switch" aria-checked={linked} class={`toggle${linked ? ' on' : ''}`} onClick={() => (linked ? setSplit(true) : (setSplit(null), updateRoom((d) => void (d.levels.groups = linkGroups(d.levels.groups)))))}>
            <span class="knob" />
          </button>
          <span>
            <b>{t.allSame}</b>
            <span class="hint" style={{ display: 'block' }}>{linked ? t.allSameOn : t.allSameOff}</span>
          </span>
        </div>
        {linked
          ? GroupBlock('all', t.gAll, m.levels.groups.front, (fn) => updateRoom((d) => LEVEL_GROUPS.forEach((g) => fn(d.levels.groups[g]))))
          : LEVEL_GROUPS.map((g) => GroupBlock(g, t.groups[g], m.levels.groups[g], (fn) => updateRoom((d) => fn(d.levels.groups[g]))))}
        <p class="hint">{t.groupHint} <a href={path('speakers', lang)}>{t.planner}</a></p>
        <fieldset>
          <legend>{t.gSub}</legend>
          <SpeakerPicker id="sub-pick" lang={lang} kind="sub" spec={m.levels.sub} set={(fn) => updateRoom((d) => fn(d.levels.sub))} />
          <div class="row2">
            <NumberField id="sub-sens" label={t.sens} value={m.levels.sub.sens} unit="dB" digits={1} onChange={(v) => updateRoom((d) => void (d.levels.sub.sens = v!))} lang={lang} min={LIMITS.sens[0]} max={LIMITS.sens[1]} />
            <div class="f">
              <label for="sub-basis">{t.basis}</label>
              <select id="sub-basis" value={m.levels.sub.basis} onChange={(e) => updateRoom((d) => void (d.levels.sub.basis = (e.target as HTMLSelectElement).value as SensBasis))}>
                <option value="2v83">{t.basis283}</option>
                <option value="1w">{t.basis1w}</option>
              </select>
            </div>
          </div>
          <div class="row2">
            {m.levels.sub.basis === '2v83' && <NumberField id="sub-imp" label={t.impedance} value={m.levels.sub.impedance} unit="Ω" digits={1} onChange={(v) => updateRoom((d) => void (d.levels.sub.impedance = v!))} lang={lang} min={LIMITS.impedance[0]} max={LIMITS.impedance[1]} />}
            <NumberField id="sub-amp" label={t.ampSub} value={m.levels.sub.amp} unit="W" digits={0} onChange={(v) => updateRoom((d) => void (d.levels.sub.amp = v!))} lang={lang} min={LIMITS.amp[0]} max={LIMITS.amp[1]} />
          </div>
          {m.levels.sub.basis === '1w' && <p class="hint">{t.impNotNeeded}</p>}
          <p class="hint">{t.subCount(sub.count, t.bassModes[m.bass.mode])} <a href={path('modes', lang)}>{t.subsLink}</a></p>
        </fieldset>
        <More title={tg.more} sub={t.moreList} changed={m.levels.lfeBoost !== DEFAULT_ROOM.levels.lfeBoost ? tg.moreChanged : undefined}>
          <NumberField id="lfe" label={t.lfeBoost} value={m.levels.lfeBoost} unit="dB" digits={1} onChange={(v) => updateRoom((d) => void (d.levels.lfeBoost = v!))} lang={lang} min={LIMITS.lfeBoost[0]} max={LIMITS.lfeBoost[1]} hint={t.lfeHint} />
        </More>
        <More title={tg.saveShare}>
          <RoomTools lang={lang} />
        </More>
      </form>

      <section class="results" id="results" aria-live="polite" aria-atomic="false">
        <div class="hero">
          <span class="k">{m.speakers.layout} · {t.kTarget}</span>
          <div class="big">
            <span class="v">
              {fmtNum(r.target, 1, lang)}
              <small>dB</small>
            </span>
            <span class="alt" style={w ? { color: STATUS_COLOR[w.status] } : undefined}>
              {heroText}
            </span>
          </div>
          <p class="hint" style={{ margin: 0 }}>
            {fmtNum(m.levels.calSpl, 1, lang)} dB + 20 dB · Dolby {DOLBY_CAL_RANGE.min}–{DOLBY_CAL_RANGE.max} dB
          </p>
        </div>

        <More title={t.qMore}>
          <QuickDistance lang={lang} u={u} roomDist={sp.speakers.find((s) => s.id === 'C')?.distance ?? sp.speakers[0]?.distance ?? null} />
        </More>

        <figure class="chart">
          <h2>{t.tableTitle}</h2>
          <div class="tbl-wrap">
            <table class="data">
              <thead>
                <tr>
                  <th>{t.thSpk}</th>
                  <th>{t.thGroup}</th>
                  <th>{t.thDist}</th>
                  <th>{t.thNeed}</th>
                  <th>{t.thMax}</th>
                  <th>{t.thReserve}</th>
                </tr>
              </thead>
              <tbody>
                {r.rows.map((x) => (
                  <tr key={x.id}>
                    <td><b>{x.id}</b> <span style={{ color: 'var(--muted)' }}>{(sp.format === 'auro' ? ts.auroNames[x.id as SpeakerId] : undefined) ?? ts.names[x.id as SpeakerId]}</span></td>
                    <td>{t.groups[x.group]}</td>
                    <td class="num">{fmtLength(x.distance, u, lang)}</td>
                    <td class="num">{watts(x.required)}</td>
                    <td class="num">{db(x.maxSpl)}</td>
                    <td class="num" style={{ color: STATUS_COLOR[x.status] }}>
                      {STATUS_ICON[x.status]} {db(x.reserve, true)} · {t.status[x.status]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p class="sub">{t.tableNote}</p>
        </figure>

        <div class="card">
          <h2>{t.subTitle}</h2>
          {!sub.count ? (
            <p class="hint">{t.subNone}</p>
          ) : (
            <dl>
              <dt>{t.subTarget}</dt>
              <dd>{db(sub.target)} ({fmtNum(m.levels.calSpl, 1, lang)} + 20 + {fmtNum(m.levels.lfeBoost, 1, lang)} dB)</dd>
              <dt>{t.subMax}</dt>
              <dd>{db(sub.maxSpl)}</dd>
              <dt>{t.subNeed}</dt>
              <dd>{watts(sub.required)}</dd>
              <dt>{t.thReserve}</dt>
              <dd style={{ color: STATUS_COLOR[sub.status] }}>
                {STATUS_ICON[sub.status]} {db(sub.reserve, true)} · {t.status[sub.status]}
              </dd>
            </dl>
          )}
          <p class="sub">{t.subNote}</p>
        </div>
      </section>
    </div>
  );
}

/** Schnellrechner Abstandsgesetz: unabhängig vom gespeicherten Raum, Werte nur in der Seite (nicht gespeichert). */
function QuickDistance({ lang, u, roomDist }: { lang: Lang; u: UnitSystem; roomDist: number | null }) {
  const t = LEVELS_UI[lang];
  const [mode, setMode] = useState<'seat' | 'spk'>('seat');
  const [level, setLevel] = useState(85);
  const [ref, setRef] = useState(1);
  const [dist, setDist] = useState<number | null>(null);
  const d = dist ?? roomDist ?? 3;
  const result = mode === 'seat' ? levelAtDistance(level, ref, d) : levelNeededAt(level, d, ref);
  const loss = 20 * Math.log10(d / ref);
  const db = (v: number) => `${fmtNum(v, 1, lang)} dB`;
  return (
    <div class="card">
      <h2>{t.qTitle}</h2>
      <p class="hint" style={{ margin: 0 }}>{t.qIntro}</p>
      <div class="presets" role="group" aria-label={t.qTitle}>
        {(['seat', 'spk'] as const).map((k) => (
          <button type="button" key={k} class="btn small" aria-pressed={mode === k} style={mode === k ? { borderColor: 'var(--info)', color: 'var(--fg)' } : undefined} onClick={() => setMode(k)}>
            {t.qModes[k]}
          </button>
        ))}
      </div>
      <div class="row2">
        <NumberField id="q-level" label={mode === 'seat' ? t.qLevelSpk : t.qLevelSeat} value={level} unit="dB" digits={1} onChange={(v) => setLevel(v!)} lang={lang} min={0} max={150} />
        <NumberField id="q-ref" label={t.qRef} value={ref} onChange={(v) => setRef(v!)} lang={lang} units={u} kind="m" min={0.1} max={50} />
      </div>
      <p class="sub">{t.qRefHint}</p>
      <NumberField id="q-dist" label={t.qDist} value={d} onChange={(v) => setDist(v!)} lang={lang} units={u} kind="m" min={0.1} max={50} />
      {roomDist != null && (
        <p class="sub">
          {t.qFromRoom(fmtLength(roomDist, u, lang))}
          {dist != null && Math.abs(dist - roomDist) > 1e-6 && (
            <>
              {' '}
              <button type="button" class="btn small" onClick={() => setDist(null)}>{t.qUseRoom}</button>
            </>
          )}
        </p>
      )}
      <dl>
        <dt>{mode === 'seat' ? t.qResSeat : t.qResSpk(fmtLength(ref, u, lang))}</dt>
        <dd style={{ fontSize: '22px', color: 'var(--beam)' }}>
          <b>{db(result)}</b>
        </dd>
      </dl>
      <p class="sub">{loss >= 0 ? t.qLoss(db(loss)) : ''} {t.qNote}</p>
    </div>
  );
}
