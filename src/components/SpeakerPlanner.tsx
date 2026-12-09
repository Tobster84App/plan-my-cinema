/** Rechner 3: Lautsprecher-Planer Dolby Atmos und Auro-3D (Preact-Insel). */
import { Fragment } from 'preact';
import { useEffect, useMemo, useState } from 'preact/hooks';
import { SPEAKERS_UI } from '../i18n/speakers-ui';
import { UI } from '../i18n/ui';
import { fmtLength, fmtNum, fmtSmallLength, type Lang } from '../lib/format';
import { AURO_LAYOUTS, DEFAULT_ROOM, DOLBY_LAYOUTS, LIMITS, type SpeakerId, type SpeakerLayout } from '../lib/room';
import { computeSpeakers, seatTiming } from '../lib/speakers-calc';
import { computeAiming } from '../lib/aiming';
import { LEVEL_GROUPS } from '../lib/room';
import { initBrowserState, isSample, room, units, updateRoom } from '../state/room';
import { ShapeFields } from './ShapeFields';
import { NumberField } from './NumberField';
import { RoomTools } from './RoomTools';
import { SeatingFields } from './SeatingFields';
import { REFL_GROUPS, STATUS_COLOR, STATUS_ICON, SpeakerSideView, SpeakerTopView, inReflGroup, DragBar, type ReflGroup } from './SpeakerViews';
import { useSpeakerDrag } from './useSpeakerDrag';
import { Fold, More, TopResult } from './More';
import { seatKey, surfaceAxes } from '../lib/seating';

export default function SpeakerPlanner({ lang }: { lang: Lang }) {
  const t0 = SPEAKERS_UI[lang];
  const tg = UI[lang];
  useEffect(() => initBrowserState(), []);
  const m = room.value;
  const u = units.value;
  const r = useMemo(() => computeSpeakers(m), [m]);
  const drag = useSpeakerDrag(m, r);
  // Bei Auro heißen Lrs/Rrs „Back“ (Lb/Rb)
  const t = r.format === 'auro' ? { ...t0, names: { ...t0.names, ...t0.auroNames } } : t0;
  const fmtName = t.layoutGroups[r.format];
  const [editing, setEditing] = useState<SpeakerId | null>(null);
  const mlpIndex = Math.max(0, r.seats.findIndex((x) => x.seat.isMlp));
  const [selRaw, setSel] = useState<number | null>(null);
  const sel = selRaw != null && selRaw < r.seats.length ? selRaw : mlpIndex;
  const seatRes = r.seats[sel];
  const cnt = seatRes.counts;
  const seatName = seatRes.seat.isMlp ? t.mlpLabel : t.seatLabel(seatRes.seat.row, seatRes.seat.index);
  const timing = useMemo(() => seatTiming(m, r, sel), [m, r, sel]);
  const aiming = useMemo(() => computeAiming(m, r), [m, r]);
  const [coneId, setConeId] = useState<string | null>(null);
  const coneRow = aiming.rows.find((x) => x.id === coneId) ?? null;
  const seatLabelOf = (i: number) => {
    const st = r.seats[i]?.seat;
    return !st ? '' : st.isMlp ? t.mlpLabel : t.seatLabel(st.row, st.index);
  };
  const ms = (v: number, signed = false) => `${signed && v > 0.005 ? '+' : ''}${fmtNum(v, 2, lang)} ms`;
  const dbs = (v: number) => `${v > 0.005 ? '+' : ''}${fmtNum(v, 1, lang)} dB`;
  const resOf = (id: SpeakerId) => seatRes.results.find((x) => x.id === id)!;
  const f = (v: number) => fmtLength(v, u, lang);
  const [reflGroup, setReflGroup] = useState<ReflGroup>('side');
  const [reflId, setReflId] = useState<string | null>(null);
  const refl = { group: reflGroup, id: reflId != null && r.speakers.some((s) => s.id === reflId) ? reflId : null };
  const reflRows = r.reflections.filter((x) => inReflGroup(x.surface, refl.group) && (refl.id == null || x.id === refl.id));
  type St = 'ok' | 'warn' | 'bad';
  const worst = (l: St[]): St => (l.includes('bad') ? 'bad' : l.includes('warn') ? 'warn' : 'ok');
  const badge = (st: St) => <b style={{ color: STATUS_COLOR[st] }}>{STATUS_ICON[st]} {t[st]}</b>;
  const ck = r.checks;
  const checksOk =
    (ck.rearHeightFactor == null || ck.rearHeightFactor <= ck.rearHeightMax + 1e-9) &&
    (ck.overheadFactor == null || (ck.overheadFactor >= ck.overheadRange.min - 1e-9 && ck.overheadFactor <= ck.overheadRange.max + 1e-9));
  const range = (a: { min: number; max: number }) => (a.max - a.min < 0.005 ? f(a.min) : `${f(a.min)} – ${f(a.max)}`);
  const setSeatPos = (key: 'x' | 'y', v: number) =>
    updateRoom((d) => {
      const k = seatKey(seatRes.seat.row, seatRes.seat.index);
      const cur = d.seating.overrides[k] ?? { x: seatRes.seat.pos.x, y: seatRes.seat.pos.y };
      d.seating.overrides[k] = { ...cur, [key]: v };
    });
  const deg = (v: number) => `${fmtNum(v, 0, lang)}°`;
  const rangeTxt = (q: { min: number; max: number }) => (q.min === q.max ? deg(q.min) : `${fmtNum(q.min, 0, lang)}–${deg(q.max)}`);
  const n = r.speakers.length;
  // Hinweis „von dir geändert“ am eingeklappten Bereich, damit dort nichts vergessen wird
  const D = DEFAULT_ROOM;
  const advChanged =
    JSON.stringify([m.speakers.atScreen, m.speakers.listenerHeight, m.screen.wallGap, m.shape, m.seat.offsetY, m.seat.eyeHeight, m.seating, m.speakers.aim, m.speakers.dispersion, m.speakers.dispersionOverrides]) !==
    JSON.stringify([D.speakers.atScreen, D.speakers.listenerHeight, D.screen.wallGap, D.shape, D.seat.offsetY, D.seat.eyeHeight, D.seating, D.speakers.aim, D.speakers.dispersion, D.speakers.dispersionOverrides]);

  const setPos = (id: SpeakerId, key: 'x' | 'y' | 'z', v: number) =>
    updateRoom((d) => {
      const cur = r.speakers.find((s) => s.id === id)!.pos;
      d.speakers.overrides[id] = { ...cur, ...(d.speakers.overrides[id] ?? {}), [key]: v };
    });


  return (
    <div class="calc">
      <form class="panel" onSubmit={(e) => e.preventDefault()} autoComplete="off">
        <p class="sample" aria-live="polite">{isSample.value ? tg.sample : tg.saved}</p>
        <TopResult k={`${tg.resultK} · ${m.speakers.layout}`} link={tg.toResult}>
          <span style={{ color: 'var(--ok)' }}>{t.summary(cnt.ok, n)}</span>
          {cnt.warn > 0 && <> · <span style={{ color: 'var(--warn)' }}>{cnt.warn} {t.warn}</span></>}
          {cnt.bad > 0 && <> · <span style={{ color: 'var(--bad)' }}>{cnt.bad} {t.bad}</span></>}
        </TopResult>

        <fieldset>
          <legend>{t.gLayout}</legend>
          <div class="f">
            <label for="layout">{t.layout}</label>
            <select id="layout" value={m.speakers.layout} onChange={(e) => updateRoom((d) => void (d.speakers.layout = (e.target as HTMLSelectElement).value as SpeakerLayout))}>
              {([['dolby', DOLBY_LAYOUTS], ['auro', AURO_LAYOUTS]] as const).map(([g, list]) => (
                <optgroup key={g} label={t.layoutGroups[g]}>
                  {list.map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </optgroup>
              ))}
            </select>
            <p class="hint">{t.layoutHint}</p>
          </div>
        </fieldset>

        <fieldset>
          <legend>{t.gRoom}</legend>
          <NumberField id="room-l" label={tg.roomLength} value={m.room.length} onChange={(v) => updateRoom((d) => void (d.room.length = v!))} lang={lang} units={u} kind="m" min={LIMITS.roomLength[0]} max={LIMITS.roomLength[1]} />
          <div class="row2">
            <NumberField id="room-w" label={tg.roomWidth} value={m.room.width} onChange={(v) => updateRoom((d) => void (d.room.width = v!))} lang={lang} units={u} kind="m" min={LIMITS.roomWidth[0]} max={LIMITS.roomWidth[1]} />
            <NumberField id="room-h" label={tg.roomHeight} value={m.room.height} onChange={(v) => updateRoom((d) => void (d.room.height = v!))} lang={lang} units={u} kind="m" min={LIMITS.roomHeight[0]} max={LIMITS.roomHeight[1]} />
          </div>
        </fieldset>

        <fieldset>
          <legend>{t.gSeat}</legend>
          <NumberField id="seat" label={tg.seatDistance} value={m.seat.distance} onChange={(v) => updateRoom((d) => void (d.seat.distance = v!))} lang={lang} units={u} kind="m" min={LIMITS.seatDistance[0]} max={LIMITS.seatDistance[1]} />
        </fieldset>

        <More title={tg.more} sub={t.moreList} changed={advChanged ? tg.moreChanged : undefined}>
          <fieldset>
            <legend>{t.gScreenEar}</legend>
            <div class="f">
              <span class="lbl">{t.atScreen}</span>
              <div class="presets" role="group" aria-label={t.atScreen}>
                {([true, false] as const).map((v) => (
                  <button type="button" key={String(v)} class="btn small" aria-pressed={m.speakers.atScreen === v} style={m.speakers.atScreen === v ? { borderColor: 'var(--info)', color: 'var(--fg)' } : undefined} onClick={() => updateRoom((d) => void (d.speakers.atScreen = v))}>
                    {v ? t.atYes : t.atNo}
                  </button>
                ))}
              </div>
              <p class="hint">{t.atHint}</p>
            </div>
            <NumberField id="lh" label={t.listenerHeight} value={m.speakers.listenerHeight} nullable onChange={(v) => updateRoom((d) => void (d.speakers.listenerHeight = v))} lang={lang} units={u} kind="cm" min={0.2} max={3} hint={t.listenerHeightHint} />
            <NumberField id="gap" label={tg.wallGap} value={m.screen.wallGap} onChange={(v) => updateRoom((d) => void (d.screen.wallGap = v!))} lang={lang} units={u} kind="cm" min={LIMITS.wallGap[0]} max={LIMITS.wallGap[1]} />
          </fieldset>
          <ShapeFields lang={lang} />
          <fieldset>
            <legend>{t.gSeatMore}</legend>
            <div class="row2">
              <NumberField id="seat-off" label={t.seatOffset} value={m.seat.offsetY} onChange={(v) => updateRoom((d) => void (d.seat.offsetY = v!))} lang={lang} units={u} kind="cm" min={LIMITS.offset[0]} max={LIMITS.offset[1]} />
              <NumberField id="ear" label={tg.eyeHeight} value={m.seat.eyeHeight} onChange={(v) => updateRoom((d) => void (d.seat.eyeHeight = v!))} lang={lang} units={u} kind="cm" min={LIMITS.eyeHeight[0]} max={LIMITS.eyeHeight[1]} />
            </div>
          </fieldset>
          <SeatingFields lang={lang} />
          <fieldset>
            <legend>{t.gAim}</legend>
            <div class="f">
              <span class="lbl">{t.aimTarget}</span>
              <div class="presets" role="group" aria-label={t.aimTarget}>
                {(['mlp', 'center'] as const).map((a) => (
                  <button type="button" key={a} class="btn small" aria-pressed={m.speakers.aim === a} style={m.speakers.aim === a ? { borderColor: 'var(--info)', color: 'var(--fg)' } : undefined} onClick={() => updateRoom((d) => void (d.speakers.aim = a))}>
                    {a === 'mlp' ? t.aimMlp : t.aimCenter}
                  </button>
                ))}
              </div>
            </div>
            {LEVEL_GROUPS.map((g) => (
              <NumberField key={g} id={`disp-${g}`} label={t.dispersion[g]} value={m.speakers.dispersion[g]} unit="°" digits={0} onChange={(v) => updateRoom((d) => void (d.speakers.dispersion[g] = v!))} lang={lang} min={LIMITS.dispersion[0]} max={LIMITS.dispersion[1]} />
            ))}
            <p class="hint">{t.dispersionHint}</p>
          </fieldset>
        </More>
        <More title={tg.saveShare}>
          <RoomTools lang={lang} />
        </More>
      </form>

      <a class="mini" href="#results" aria-hidden="true" tabIndex={-1}>
        <span>{m.speakers.layout}</span>
        <span style={{ color: 'var(--ok)' }}>✓ {cnt.ok}</span>
        <span style={{ color: 'var(--warn)' }}>! {cnt.warn}</span>
        <span style={{ color: 'var(--bad)' }}>✕ {cnt.bad}</span>
      </a>

      <section class="results" id="results" aria-live="polite" aria-atomic="false">
        <div class="hero">
          <span class="k">{r.format === 'auro' ? m.speakers.layout.replace('Auro', 'Auro-3D') : `${m.speakers.layout} · Dolby Atmos`}{r.seats.length > 1 ? ` · ${seatName}` : ''}</span>
          <div class="big">
            <span class="v">
              {cnt.ok}
              <small>/ {n}</small>
            </span>
            <span class="alt">{t.summary(cnt.ok, n)}</span>
          </div>
          <div class="legend">
            {(['ok', 'warn', 'bad'] as const).map((s) => (
              <span key={s}>
                <b style={{ color: STATUS_COLOR[s] }}>{STATUS_ICON[s]}</b> {cnt[s]} {t[s]}
              </span>
            ))}
          </div>
        </div>

        {r.outside.length > 0 && (
          <div class="alert" role="alert">
            <p>{t.outsideRoom(r.outside.join(', '))}</p>
          </div>
        )}

        <figure class="chart">
          <h2>{t.topView}</h2>
          <p class="hint">{t.dragHint}</p>
          <SpeakerTopView m={m} r={r} selected={sel} refl={refl} cone={coneRow} lang={lang} units={u} t={t} drag={drag} />
          <DragBar r={r} res={seatRes.results} drag={drag} t={t} />
          <div class="legend">
            <span><i class="swatch" style={{ background: 'var(--info)', borderRadius: '50%' }} />{t.legendMlp}</span>
            <span><i class="swatch" style={{ background: 'var(--fg)' }} />{t.legendScreen}</span>
            <span><i class="swatch" style={{ background: 'var(--ok)', borderRadius: '50%' }} />{lang === 'de' ? 'Ohrhöhe' : 'Ear level'}</span>
            <span><i class="swatch" style={{ border: '2px solid var(--ok)', background: 'transparent' }} />Overhead</span>
          </div>
        </figure>

        <figure class="chart">
          <h2>{t.sideView}</h2>
          <p class="hint">{t.dragSideHint}</p>
          <SpeakerSideView m={m} r={r} selected={sel} refl={refl} lang={lang} units={u} t={t} drag={drag} />
        </figure>

        <figure class="chart">
          <h2>{t.tableTitle}</h2>
          {r.seats.length > 1 && (
            <div class="f">
              <span class="lbl">{t.viewFrom}</span>
              <div class="presets" role="group" aria-label={t.viewFrom}>
                {r.seats.map((st, i) => (
                  <button type="button" key={i} class="btn small" aria-pressed={i === sel} style={i === sel ? { borderColor: 'var(--info)', color: 'var(--fg)' } : undefined} onClick={() => setSel(i)}>
                    {st.seat.isMlp ? t.mlpLabel : t.seatLabel(st.seat.row, st.seat.index)}
                    {' '}
                    <span style={{ color: st.counts.bad ? 'var(--bad)' : st.counts.warn ? 'var(--warn)' : 'var(--ok)' }}>
                      {st.counts.bad ? '✕' : st.counts.warn ? '!' : '✓'}
                    </span>
                  </button>
                ))}
              </div>
              {seatRes.seat.isMlp ? (
                <p class="hint">{t.mlpMoveHint}</p>
              ) : (
                <details style={{ marginTop: '8px' }} open={seatRes.seat.moved}>
                  <summary>
                    {t.moveSeat} ({seatName}){seatRes.seat.moved ? ` · ${t.seatMoved}` : ''}
                  </summary>
                  <div class="row2" style={{ maxWidth: '420px', marginTop: '8px' }}>
                    <NumberField id="seat-x" label={t.seatX} value={seatRes.seat.pos.x} onChange={(v) => setSeatPos('x', v!)} lang={lang} units={u} kind="cm" min={0} max={m.room.length} />
                    <NumberField id="seat-y" label={t.seatY} value={seatRes.seat.pos.y} onChange={(v) => setSeatPos('y', v!)} lang={lang} units={u} kind="cm" min={0} max={m.room.width} />
                  </div>
                  <p class="hint">{t.moveHint}</p>
                  {seatRes.seat.moved && (
                    <button type="button" class="btn small ghost" onClick={() => updateRoom((d) => void delete d.seating.overrides[seatKey(seatRes.seat.row, seatRes.seat.index)])}>
                      {t.seatReset}
                    </button>
                  )}
                </details>
              )}
            </div>
          )}
          <div class="tbl-wrap">
            <table class="data">
              <thead>
                <tr>
                  <th>{t.thSpk}</th>
                  <th>{t.thAngle}</th>
                  <th>{t.thRange(fmtName)}</th>
                  <th>{t.thStatus}</th>
                  {r.seats.length > 1 && <th>{t.thAll}</th>}
                  <th>{t.thDist}</th>
                  <th>{t.thPos}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {r.speakers.map((s) => (
                  <Fragment key={s.id}>
                    <tr>
                      <td>
                        <b>{s.id}</b> <span style={{ color: 'var(--muted)' }}>{t.names[s.id]}</span>
                      </td>
                      <td class="num">
                        {s.rule.measure === 'azimuth' ? `${t.az} ${deg(resOf(s.id).azimuth)}` : `${t.el} ${deg(resOf(s.id).elevation)}`}
                        {s.rule.measure === 'height' && <><br />{`${t.az} ${deg(resOf(s.id).azimuth)}`}</>}
                      </td>
                      <td class="num">
                        {rangeTxt(s.rule.range)}
                        {s.rule.azRange && <><br />{`${t.az} ${rangeTxt(s.rule.azRange)}`}</>}
                      </td>
                      <td style={{ color: STATUS_COLOR[resOf(s.id).status] }}>
                        {STATUS_ICON[resOf(s.id).status]} {t[resOf(s.id).status]}
                      </td>
                      {r.seats.length > 1 && (
                        <td style={{ color: STATUS_COLOR[r.worstBySpeaker[s.id]] }} title={t.seatSummary(r.seats.length)}>
                          {STATUS_ICON[r.worstBySpeaker[s.id]]}
                        </td>
                      )}
                      <td class="num">{f(resOf(s.id).distance)}</td>
                      <td class="num">
                        {f(s.pos.x)} · {f(s.pos.y)} · {f(s.pos.z)} <span style={{ color: 'var(--muted)' }}>({s.manual ? t.manual : t.auto})</span>
                      </td>
                      <td>
                        <button type="button" class="btn small" aria-expanded={editing === s.id} onClick={() => setEditing(editing === s.id ? null : s.id)}>
                          {editing === s.id ? t.done : t.edit}
                        </button>
                      </td>
                    </tr>
                    {editing === s.id && (
                      <tr>
                        <td colSpan={8} style={{ whiteSpace: 'normal' }}>
                          <div class="row3" style={{ maxWidth: '520px' }}>
                            <NumberField id={`${s.id}-x`} label={t.x} value={s.pos.x} onChange={(v) => setPos(s.id, 'x', v!)} lang={lang} units={u} kind="cm" min={0} max={m.room.length} />
                            <NumberField id={`${s.id}-y`} label={t.y} value={s.pos.y} onChange={(v) => setPos(s.id, 'y', v!)} lang={lang} units={u} kind="cm" min={0} max={m.room.width} />
                            <NumberField id={`${s.id}-z`} label={t.z} value={s.pos.z} onChange={(v) => setPos(s.id, 'z', v!)} lang={lang} units={u} kind="cm" min={0} max={m.room.height} />
                          </div>
                          <div style={{ maxWidth: '260px', marginTop: '8px' }}>
                            <NumberField id={`${s.id}-disp`} label={t.ownDispersion} value={m.speakers.dispersionOverrides[s.id] ?? null} nullable unit="°" digits={0} onChange={(v) => updateRoom((d) => void (v == null ? delete d.speakers.dispersionOverrides[s.id] : (d.speakers.dispersionOverrides[s.id] = v)))} lang={lang} min={LIMITS.dispersion[0]} max={LIMITS.dispersion[1]} hint={t.ownDispersionHint} />
                          </div>
                          {s.manual && (
                            <button type="button" class="btn small ghost" style={{ marginTop: '8px' }} onClick={() => updateRoom((d) => void delete d.speakers.overrides[s.id])}>
                              {t.reset}
                            </button>
                          )}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <p class="sub">{t.tolNote[r.format]}</p>
          {r.speakers.some((s) => s.id === 'C' && s.status !== 'ok') && <p class="sub">{t.cNote(fmtName)}</p>}
        </figure>

        <Fold title={t.aimTitle} badge={badge(worst(aiming.rows.map((a) => a.status)))}>
          <div class="tbl-wrap">
            <table class="data">
              <thead>
                <tr>
                  <th>{t.thSpk}</th>
                  <th>{t.thToe}</th>
                  <th>{t.thTilt}</th>
                  <th>{t.thDisp}</th>
                  <th>{t.thCover}</th>
                </tr>
              </thead>
              <tbody>
                {aiming.rows.map((a) => (
                  <tr key={a.id}>
                    <td><b>{a.id}</b> <span style={{ color: 'var(--muted)' }}>{t.names[a.id as SpeakerId]}</span></td>
                    <td class="num">{a.toeIn == null ? '–' : deg(a.toeIn)}</td>
                    <td class="num">{a.overhead ? (a.facesDown ? t.down : t.fromVertical(deg(a.tilt))) : Math.abs(a.tilt) < 0.5 ? '0°' : t.tiltUpDown(deg(Math.abs(a.tilt)), a.tilt < 0)}</td>
                    <td class="num">±{fmtNum(a.half, 0, lang)}°{a.own && <span style={{ color: 'var(--muted)' }}> ({t.own})</span>}</td>
                    <td style={{ color: STATUS_COLOR[a.status] }}>
                      {STATUS_ICON[a.status]} {a.status === 'ok' ? t.coverAll : a.outside ? t.coverOutside(a.outside) : t.coverWorst(seatLabelOf(a.worstIdx), deg(a.seats[a.worstIdx].off))}
                      {a.status !== 'ok' && a.outside > 0 && <span style={{ color: 'var(--muted)' }}> · {t.coverWorst(seatLabelOf(a.worstIdx), deg(a.seats[a.worstIdx].off))}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div class="f" style={{ maxWidth: '320px' }}>
            <label for="cone-sel">{t.coneFor}</label>
            <select id="cone-sel" value={coneId ?? ''} onChange={(e) => setConeId((e.target as HTMLSelectElement).value || null)}>
              <option value="">{t.coneNone}</option>
              {aiming.rows.map((a) => (
                <option key={a.id} value={a.id}>{a.id} · {t.names[a.id as SpeakerId]}</option>
              ))}
            </select>
          </div>
          <p class="sub">{t.aimNote}</p>
        </Fold>

        <Fold title={t.timeTitle(seatName)}>
          <p class="hint">{seatRes.seat.isMlp ? t.timeMlpNote : t.timeSeatSummary(ms(timing.dtSpan), `${fmtNum(timing.dbSpan, 1, lang)} dB`)}</p>
          <div class="tbl-wrap">
            <table class="data">
              <thead>
                <tr>
                  <th>{t.thSpk}</th>
                  <th>{t.thDist}</th>
                  <th>{t.thDelay}</th>
                  {!seatRes.seat.isMlp && <th>{t.thDt}</th>}
                  {!seatRes.seat.isMlp && <th>{t.thDl}</th>}
                </tr>
              </thead>
              <tbody>
                {timing.rows.map((x) => (
                  <tr key={x.id}>
                    <td><b>{x.id}</b> <span style={{ color: 'var(--muted)' }}>{t.names[x.id as SpeakerId]}</span></td>
                    <td class="num">{f(x.distance)}</td>
                    <td class="num">{ms(x.delayMs)}</td>
                    {!seatRes.seat.isMlp && <td class="num">{ms(x.dtMs, true)}</td>}
                    {!seatRes.seat.isMlp && <td class="num">{dbs(x.dDb)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p class="sub">{t.timeNote}</p>
        </Fold>

        <Fold kind="card" title={t.sightTitle} badge={r.sightlines.length ? badge(worst(r.sightlines.map((sl) => sl.status))) : undefined}>
          {r.sightlines.length === 0 ? (
            <p class="hint">{t.sightSingle}</p>
          ) : (
            <ul class="hints">
              {r.sightlines.map((sl) => (
                <li key={sl.row} style={{ color: STATUS_COLOR[sl.status] }}>
                  {STATUS_ICON[sl.status]} {t.sightRow(sl.row)}
                  {m.seating.seatsPerRow > 1 && ` (${t.sightWorst(t.seatLabel(sl.row, sl.index))})`}: {t.sightC(fmtSmallLength(sl.c, u, lang))}
                  {sl.status !== 'ok' && <span style={{ color: 'var(--muted)' }}> · {t.sightNeed(f(sl.requiredEyeZ))}</span>}
                </li>
              ))}
            </ul>
          )}
          <p class="sub">{t.sightNote}</p>
        </Fold>

        <Fold title={t.reflTitle}>
          <div class="row2" style={{ maxWidth: '520px' }}>
            <div class="f">
              <label for="refl-g">{t.reflFilter}</label>
              <select id="refl-g" value={reflGroup} onChange={(e) => setReflGroup((e.target as HTMLSelectElement).value as ReflGroup)}>
                {REFL_GROUPS.map((g) => (
                  <option key={g} value={g}>{t.reflGroups[g]}</option>
                ))}
              </select>
            </div>
            <div class="f">
              <label for="refl-id">{t.thSpk}</label>
              <select id="refl-id" value={refl.id ?? ''} onChange={(e) => setReflId((e.target as HTMLSelectElement).value || null)}>
                <option value="">{lang === 'de' ? 'alle' : 'all'}</option>
                {r.speakers.map((sp) => (
                  <option key={sp.id} value={sp.id}>{sp.id} · {t.names[sp.id]}</option>
                ))}
              </select>
            </div>
          </div>
          {reflRows.length === 0 ? (
            <p class="hint">{t.reflNone}</p>
          ) : (
            <div class="tbl-wrap">
              <table class="data">
                <thead>
                  <tr>
                    <th>{t.thSpk}</th>
                    {reflGroup === 'side' && <th>{t.thSurface}</th>}
                    <th>{t.thPoint}</th>
                    {r.seats.length > 1 && <th>{t.thArea}</th>}
                    <th>{t.thExtra}</th>
                  </tr>
                </thead>
                <tbody>
                  {reflRows.map((x) => {
                    const [a, b] = surfaceAxes(x.surface);
                    return (
                      <tr key={`${x.id}${x.surface}${x.slope ?? ''}`}>
                        <td><b>{x.id}</b>{x.slope && <span class="sub"> · {t.slopeSurface(x.slope)}</span>}</td>
                        {reflGroup === 'side' && <td>{t.surfaces[x.surface]}</td>}
                        <td>{`${f(x.point[a])} ${t.axisLabel[a]}, ${f(x.point[b])} ${t.axisLabel[b]}${x.slope ? `, ${f(x.point.z)} ${t.axisLabel.z}` : ''}`}</td>
                        {r.seats.length > 1 && <td>{`${range(x.area.a)} ${t.axisLabel[a]}, ${range(x.area.b)} ${t.axisLabel[b]}${x.zSpan ? `, ${range(x.zSpan)} ${t.axisLabel.z}` : ''}`}</td>}
                        <td class="num">{f(x.extra)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p class="sub">{t.reflNote}</p>
        </Fold>

        <Fold kind="card" title={t.checksTitle} badge={badge(checksOk ? 'ok' : 'warn')}>
          <ul class="hints">
            {r.checks.rearHeightFactor != null && (
              <li style={{ color: r.checks.rearHeightFactor <= r.checks.rearHeightMax + 1e-9 ? undefined : 'var(--warn)' }}>
                {t.rearHeight(fmtNum(r.checks.rearHeightFactor, 2, lang), fmtNum(r.checks.rearHeightMax, 2, lang))}
              </li>
            )}
            {r.format === 'auro' && <li>{t.auroCheck}</li>}
            {r.checks.overheadFactor != null && (
              <li
                style={{
                  color:
                    r.checks.overheadFactor >= r.checks.overheadRange.min - 1e-9 && r.checks.overheadFactor <= r.checks.overheadRange.max + 1e-9 ? undefined : 'var(--warn)',
                }}
              >
                {t.overheadHeight(fmtNum(r.checks.overheadFactor, 2, lang), String(r.checks.overheadRange.min), String(r.checks.overheadRange.max))}
              </li>
            )}
            {r.checks.distanceSpread > 0.3 && <li>{t.distanceSpread(f(r.checks.distanceSpread))}</li>}
          </ul>
        </Fold>
      </section>
    </div>
  );
}
