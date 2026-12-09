/** Eingeklappter Bereich „Mehr Einstellungen“ bzw. „Speichern & teilen“. */
import type { ComponentChildren } from 'preact';

export function More({ title, sub, changed, children }: { title: string; sub?: string; changed?: string; children: ComponentChildren }) {
  return (
    <details class="adv">
      <summary>
        <span>{title}</span>
        {changed && <span class="chg"> · {changed}</span>}
        {sub && <small>{sub}</small>}
      </summary>
      <div class="adv-body">{children}</div>
    </details>
  );
}

/** Kurzes Ergebnis über dem Formular – nur auf schmalen Bildschirmen, wo das Ergebnis sonst erst unter dem Formular kommt. */
export function TopResult({ k, children, link }: { k: string; children: ComponentChildren; link: string }) {
  return (
    <div class="top-res" aria-hidden="true">
      <span class="k">{k}</span>
      <div class="top-v">{children}</div>
      <a href="#results" tabIndex={-1}>{link}</a>
    </div>
  );
}

/** Eingeklapptes Ergebnis-Kästchen. `badge` (✓/!/✕ mit Wort) steht in der Überschrift, damit eine Warnung auch zugeklappt sichtbar bleibt. */
export function Fold({ title, badge, kind = 'chart', children }: { title: string; badge?: ComponentChildren; kind?: 'chart' | 'card'; children: ComponentChildren }) {
  return (
    <details class={`fold ${kind}`}>
      <summary>
        <h2>{title}</h2>
        {badge && <span class="fold-badge">{badge}</span>}
      </summary>
      <div class="fold-body">{children}</div>
    </details>
  );
}
