/** Auswahl Hersteller → Modell aus der Lautsprecher-Datenbank. Lädt die Liste erst, wenn sie gebraucht wird. */
import { useEffect, useState } from 'preact/hooks';
import { LEVELS_UI } from '../i18n/levels-ui';
import type { Lang } from '../lib/format';
import type { LevelGroupSpec } from '../lib/room';
import { applySpeaker, manufacturersOf, matchesPick, modelsOf, type PickKind, type SpeakerPick } from '../lib/speakerdb';

let cache: Promise<SpeakerPick[]> | null = null;
function loadList(): Promise<SpeakerPick[]> {
  cache ??= fetch('/data/speakers.json')
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((d: { speakers: SpeakerPick[] }) => d.speakers)
    .catch((e) => {
      cache = null; // beim nächsten Öffnen neu versuchen
      throw e;
    });
  return cache;
}

interface Props {
  id: string;
  lang: Lang;
  kind: PickKind;
  spec: LevelGroupSpec;
  set: (fn: (s: LevelGroupSpec) => void) => void;
}

export function SpeakerPicker({ id, lang, kind, spec, set }: Props) {
  const t = LEVELS_UI[lang];
  const [list, setList] = useState<SpeakerPick[] | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error'>('idle');
  const [open, setOpen] = useState(false);
  const [manu, setManu] = useState('');
  const chosen = list && spec.modelId ? list.find((p) => p.id === spec.modelId) ?? null : null;

  const load = () => {
    if (list || state === 'loading') return;
    setState('loading');
    loadList().then(
      (l) => {
        setList(l);
        setState('idle');
      },
      () => setState('error'),
    );
  };
  // Gespeicherte Auswahl anzeigen: Liste nur laden, wenn schon ein Modell gewählt war
  useEffect(() => {
    if (spec.modelId) load();
  }, [spec.modelId]);
  useEffect(() => {
    if (chosen && !manu) setManu(chosen.m);
  }, [chosen]);

  const date = (iso: string) => new Intl.DateTimeFormat(lang === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: lang === 'de' ? '2-digit' : 'short', year: 'numeric' }).format(new Date(iso + 'T12:00:00'));
  const pick = (mid: string) => {
    const p = list?.find((x) => x.id === mid);
    if (!p) return;
    set((s) => Object.assign(s, applySpeaker(s, p).spec));
  };

  return (
    <details class="more picker" open={open} onToggle={(e) => { const o = (e.currentTarget as HTMLDetailsElement).open; setOpen(o); if (o) load(); }}>
      <summary>{chosen ? t.pickChosen(`${chosen.m} ${chosen.n}`) : kind === 'sub' ? t.pickOpenSub : t.pickOpen}</summary>
      {state === 'loading' && <p class="hint">{t.pickLoading}</p>}
      {state === 'error' && <p class="hint">{t.pickError}</p>}
      {list && (
        <>
          <div class="f">
              <label for={`${id}-manu`}>{t.pickManu}</label>
              <select id={`${id}-manu`} value={manu} onChange={(e) => setManu((e.target as HTMLSelectElement).value)}>
                <option value="">{t.pickNone}</option>
                {manufacturersOf(list, kind).map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div class="f">
              <label for={`${id}-model`}>{t.pickModel}</label>
              <select id={`${id}-model`} value={chosen && chosen.m === manu ? chosen.id : ''} disabled={!manu} onChange={(e) => pick((e.target as HTMLSelectElement).value)}>
                <option value="">{t.pickNone}</option>
                {manu && modelsOf(list, manu, kind).map((p) => (
                  <option key={p.id} value={p.id}>{p.n} · {t.pickTypes[p.t] ?? p.t}{p.d ? ` (${t.pickDisc})` : ''}</option>
                ))}
              </select>
          </div>
          {chosen && (
            <div class="hint">
              <p style={{ margin: '0 0 4px' }}>
                <a href={chosen.src} target="_blank" rel="noopener noreferrer nofollow">{chosen.r ? t.pickSourceRetailer : chosen.a ? t.pickSourceArchive : t.pickSource}</a>
                {chosen.doc && <> · <a href={chosen.doc} target="_blank" rel="noopener noreferrer nofollow">{t.pickSheet}</a></>}
                {' · '}{t.pickAsOf(date(chosen.asOf))}
              </p>
              {chosen.b === null && <p style={{ margin: '0 0 4px', color: 'var(--warn)' }}>{t.pickNoBasis}</p>}
              {chosen.i === null && <p style={{ margin: '0 0 4px', color: 'var(--warn)' }}>{t.pickNoImp}</p>}
              {!matchesPick(spec, chosen) && <p style={{ margin: '0 0 4px', color: 'var(--warn)' }}>{t.pickEdited}</p>}
              {chosen.note && <p style={{ margin: '0 0 4px' }}>{t.pickNote}: {chosen.note}</p>}
              <button type="button" class="btn small" onClick={() => set((s) => void (s.modelId = null))}>{t.pickClear}</button>
            </div>
          )}
          <p class="sub">{kind === 'sub' ? `${t.pickHint} ${t.pickHintSub}` : t.pickHint}</p>
        </>
      )}
    </details>
  );
}
