/** Gemeinsame Bausteine der Pro-Seiten: Konto laden, Navigation, Meldungen, Eingabefelder. */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { fehlerText, PRO_UI, type ProDict } from '../../i18n/pro-ui';
import { path } from '../../i18n/routes';
import type { Lang } from '../../lib/format';
import { api, type Konto } from '../../lib/pro';
import { loadPro, savePro } from '../../lib/storage';

export type KontoZustand = { stand: 'laedt' } | { stand: 'aus'; fehler?: string } | { stand: 'an'; konto: Konto; registrierung: boolean };

/** Fragt den Server, wer angemeldet ist. Hält den Merker im Browser mit dem Server in Einklang. */
export function useKonto(): [KontoZustand, (k: Konto) => void] {
  const [z, setZ] = useState<KontoZustand>({ stand: 'laedt' });
  useEffect(() => {
    api<{ konto: Konto | null; registrierung: boolean }>('konto', 'ich').then((r) => {
      if (r.ok && r.daten.konto) {
        if (!loadPro()) savePro({ angemeldet: true, offen: null });
        setZ({ stand: 'an', konto: r.daten.konto, registrierung: r.daten.registrierung });
      } else {
        if (r.ok) savePro(null);
        setZ({ stand: 'aus', fehler: r.ok ? undefined : r.fehler });
      }
    });
  }, []);
  return [z, (konto) => setZ((alt) => (alt.stand === 'an' ? { ...alt, konto } : alt))];
}

export async function abmelden(lang: Lang) {
  await api('konto', 'abmelden');
  savePro(null);
  location.href = path('proLogin', lang);
}

export function ProNav({ lang, konto, aktiv }: { lang: Lang; konto: Konto; aktiv: 'rooms' | 'account' | 'admin' | 'other' }) {
  const t = PRO_UI[lang];
  return (
    <nav class="pro-nav" aria-label="Plan My Cinema Pro">
      <span class="pro-badge">{t.pro}</span>
      <a href={path('proRooms', lang)} aria-current={aktiv === 'rooms' ? 'page' : undefined}>{t.navRooms}</a>
      <a href={path('proAccount', lang)} aria-current={aktiv === 'account' ? 'page' : undefined}>{t.navAccount}</a>
      {konto.rolle === 'admin' && <a href={path('proAdmin', lang)} aria-current={aktiv === 'admin' ? 'page' : undefined}>{t.navAdmin}</a>}
      <button type="button" class="linkish" onClick={() => abmelden(lang)}>{t.logout}</button>
    </nav>
  );
}

export function Meldung({ t, fehler, ok }: { t: ProDict; fehler?: string | null; ok?: string | null }) {
  if (fehler) return <p class="contact-msg err" role="alert">{fehlerText(t, fehler)}</p>;
  if (ok) return <p class="contact-msg ok" role="status">{ok}</p>;
  return null;
}

export function Feld(props: {
  id: string;
  label: string;
  value: string;
  onInput: (v: string) => void;
  type?: 'text' | 'email' | 'password';
  required?: boolean;
  autocomplete?: string;
  maxLength?: number;
  hint?: string;
}) {
  return (
    <div class="f">
      <label for={props.id}>{props.label}</label>
      <input
        id={props.id}
        {...({ type: props.type ?? 'text' } as { type: 'text' })}
        value={props.value}
        required={props.required}
        autocomplete={props.autocomplete}
        maxLength={props.maxLength ?? 200}
        onInput={(e) => props.onInput((e.target as HTMLInputElement).value)}
      />
      {props.hint && <p class="hint">{props.hint}</p>}
    </div>
  );
}

/** Rahmen für Seiten, die eine Anmeldung brauchen. */
export function MitKonto({ lang, children }: { lang: Lang; children: (k: Konto, setKonto: (k: Konto) => void) => ComponentChildren }) {
  const t = PRO_UI[lang];
  const [z, setKonto] = useKonto();
  if (z.stand === 'laedt') return <p class="hint">{t.loading}</p>;
  if (z.stand === 'aus') {
    return (
      <div class="pro-form">
        <Meldung t={t} fehler={z.fehler === 'nichtEingerichtet' || z.fehler === 'netz' ? z.fehler : 'nichtAngemeldet'} />
        <p><a class="btn primary" href={path('proLogin', lang)}>{t.loginBtn}</a></p>
      </div>
    );
  }
  return <>{children(z.konto, setKonto)}</>;
}
