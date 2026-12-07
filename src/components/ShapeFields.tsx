/** Eingabe der Raumform (gemeinsames Raummodell) – Assistent, Leinwand, Raummoden, Lautsprecher. */
import { SHAPE_UI } from '../i18n/shape-ui';
import { fmtNum, type Lang } from '../lib/format';
import { MAX_CUTOUTS, SLOPE_SIDES, isBox, shapeArea, type SlopeSide } from '../lib/shape';
import { room, units, updateRoom } from '../state/room';
import { NumberField } from './NumberField';

export function ShapeFields({ lang }: { lang: Lang }) {
  const t = SHAPE_UI[lang];
  const m = room.value;
  const u = units.value;
  const free = SLOPE_SIDES.filter((s) => !m.shape.slopes.some((x) => x.side === s));
  const a = shapeArea(m.room, m.shape);
  const area = u === 'imperial' ? `${fmtNum(a.floor / 0.09290304, 0, lang)} ft²` : `${fmtNum(a.floor, 1, lang)} m²`;
  const vol = u === 'imperial' ? `${fmtNum(a.volume / 0.0283168, 0, lang)} ft³` : `${fmtNum(a.volume, 1, lang)} m³`;
  const H = m.room.height;
  return (
    <fieldset>
      <legend>{t.legend}</legend>
      <p class="hint">{t.intro}</p>
      {m.shape.slopes.map((s, i) => (
        <div class="sub-card" key={s.side}>
          <div class="head">
            <span>{t.slope}</span>
            <button type="button" class="btn small ghost" onClick={() => updateRoom((d) => void d.shape.slopes.splice(i, 1))}>{t.remove}</button>
          </div>
          <div class="f">
            <label for={`sl${i}-side`}>{t.side}</label>
            <select id={`sl${i}-side`} value={s.side} onChange={(e) => updateRoom((d) => void (d.shape.slopes[i].side = (e.target as HTMLSelectElement).value as SlopeSide))}>
              {[s.side, ...free].map((v) => (
                <option key={v} value={v}>{t.sides[v]}</option>
              ))}
            </select>
          </div>
          <div class="row2">
            <NumberField id={`sl${i}-knee`} label={t.knee} value={s.knee} onChange={(v) => updateRoom((d) => void (d.shape.slopes[i].knee = v!))} lang={lang} units={u} kind="cm" min={0} max={H} />
            <NumberField id={`sl${i}-depth`} label={t.depth} value={s.depth} onChange={(v) => updateRoom((d) => void (d.shape.slopes[i].depth = v!))} lang={lang} units={u} kind="cm" min={0.1} max={s.side === 'left' || s.side === 'right' ? m.room.width : m.room.length} />
          </div>
        </div>
      ))}
      {m.shape.slopes.length > 0 && <p class="hint">{t.slopeHint}</p>}
      {m.shape.cutouts.map((c, i) => (
        <div class="sub-card" key={`c${i}`}>
          <div class="head">
            <span>{t.cutout(i + 1)}</span>
            <button type="button" class="btn small ghost" onClick={() => updateRoom((d) => void d.shape.cutouts.splice(i, 1))}>{t.remove}</button>
          </div>
          <div class="row2">
            <NumberField id={`cu${i}-x`} label={t.cutX} value={c.x} onChange={(v) => updateRoom((d) => void (d.shape.cutouts[i].x = v!))} lang={lang} units={u} kind="cm" min={0} max={m.room.length} />
            <NumberField id={`cu${i}-y`} label={t.cutY} value={c.y} onChange={(v) => updateRoom((d) => void (d.shape.cutouts[i].y = v!))} lang={lang} units={u} kind="cm" min={0} max={m.room.width} />
          </div>
          <div class="row2">
            <NumberField id={`cu${i}-l`} label={t.cutL} value={c.length} onChange={(v) => updateRoom((d) => void (d.shape.cutouts[i].length = v!))} lang={lang} units={u} kind="cm" min={0.1} max={m.room.length} />
            <NumberField id={`cu${i}-w`} label={t.cutW} value={c.width} onChange={(v) => updateRoom((d) => void (d.shape.cutouts[i].width = v!))} lang={lang} units={u} kind="cm" min={0.1} max={m.room.width} />
          </div>
        </div>
      ))}
      {m.shape.cutouts.length > 0 && <p class="hint">{t.cutHint}</p>}
      <div class="presets">
        {free.length > 0 && (
          <button type="button" class="btn small" onClick={() => updateRoom((d) => void d.shape.slopes.push({ side: free[0], knee: Math.min(1.2, d.room.height), depth: Math.min(1.5, free[0] === 'left' || free[0] === 'right' ? d.room.width : d.room.length) }))}>
            {t.addSlope}
          </button>
        )}
        {m.shape.cutouts.length < MAX_CUTOUTS && (
          <button
            type="button"
            class="btn small"
            onClick={() =>
              updateRoom((d) => {
                // Standard: Ecke hinten rechts, ein Viertel der Länge × ein Drittel der Breite
                const l = Math.round(d.room.length * 25) / 100;
                const w = Math.round(d.room.width * 33) / 100;
                d.shape.cutouts.push({ x: d.room.length - l, y: d.room.width - w, length: l, width: w });
              })
            }
          >
            {t.addCutout}
          </button>
        )}
      </div>
      {!isBox(m) && (
        <>
          <p class="hint">{t.area(area, vol)}</p>
          <p class="hint">{t.notBox}</p>
        </>
      )}
    </fieldset>
  );
}
