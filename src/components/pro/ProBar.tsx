/**
 * Pro-Leiste im Rechner: zeigt, welcher Raum aus dem Konto geöffnet ist, und speichert ihn.
 * Erscheint nur, wenn im Browser der Pro-Merker liegt (nach der Anmeldung); sonst wird nichts geladen und nichts gesendet.
 */
import { useEffect, useRef, useState } from 'preact/hooks';
import { fehlerText, PRO_UI } from '../../i18n/pro-ui';
import { path } from '../../i18n/routes';
import type { Lang } from '../../lib/format';
import { api, type RaumKopf } from '../../lib/pro';
import { sanitizeRoom } from '../../lib/room';
import { loadPro, loadRoom, savePro, type ProMerker, type ProOffen } from '../../lib/storage';
import { isSample, replaceRoom, room } from '../../state/room';

const offenAus = (k: RaumKopf): ProOffen => ({ id: k.id, version: k.version, name: k.name, variante: k.variante, kunde: k.kunde });

export default function ProBar({ lang }: { lang: Lang }) {
  const t = PRO_UI[lang];
  const [merker, setMerker] = useState<ProMerker | null>(null);
  const [geaendert, setGeaendert] = useState(false);
  const [gespeichert, setGespeichert] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [konflikt, setKonflikt] = useState(false);
  const [neu, setNeu] = useState<{ name: string; kunde: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const ersterRaum = useRef<string | null>(null);

  useEffect(() => setMerker(loadPro()), []);
  // Änderungen am Raum merken. Vergleich mit dem gespeicherten Stand im Browser (so wurde der Raum geöffnet);
  // der Beispielraum vor dem Laden zählt nicht.
  useEffect(() => {
    if (!merker?.offen) return;
    if (ersterRaum.current === null) ersterRaum.current = JSON.stringify(loadRoom() ?? room.value);
    return room.subscribe((m) => {
      if (isSample.value) return;
      setGeaendert(JSON.stringify(m) !== ersterRaum.current);
    });
  }, [merker?.offen?.id]);

  if (!merker) return null;
  const offen = merker.offen;
  const setOffen = (o: ProOffen | null) => {
    const m: ProMerker = { angemeldet: true, offen: o };
    savePro(m);
    setMerker(m);
  };
  const fertig = () => {
    ersterRaum.current = JSON.stringify(room.value);
    setGeaendert(false);
    setGespeichert(new Date().toLocaleTimeString(lang === 'de' ? 'de-DE' : 'en-GB', { hour: '2-digit', minute: '2-digit' }));
  };
  const fehlerAus = (code: string) => {
    if (code === 'nichtAngemeldet') { savePro(null); setFehler('sitzung'); return; }
    if (code === 'konflikt') { setKonflikt(true); return; }
    if (code === 'unbekannt') { setOffen(null); }
    setFehler(code);
  };

  const speichern = async (version?: number) => {
    if (!offen) return;
    setBusy(true); setFehler(null);
    const a = await api<{ kopf: RaumKopf }>('raeume', 'speichern', { id: offen.id, version: version ?? offen.version, raum: room.value });
    setBusy(false);
    if (!a.ok) return fehlerAus(a.fehler);
    setKonflikt(false);
    setOffen(offenAus(a.daten.kopf));
    fertig();
  };
  const ueberschreiben = async () => {
    if (!offen) return;
    const l = await api<{ kopf: RaumKopf }>('raeume', 'laden', { id: offen.id });
    if (!l.ok) return fehlerAus(l.fehler);
    await speichern(l.daten.kopf.version);
  };
  const neuLaden = async () => {
    if (!offen) return;
    const l = await api<{ kopf: RaumKopf; raum: unknown }>('raeume', 'laden', { id: offen.id });
    if (!l.ok) return fehlerAus(l.fehler);
    replaceRoom(sanitizeRoom(l.daten.raum));
    setOffen(offenAus(l.daten.kopf));
    setKonflikt(false);
    fertig();
  };
  const anlegen = async (gruppe?: number) => {
    setBusy(true); setFehler(null);
    const body = gruppe ? { gruppe, name: offen?.name ?? '', raum: room.value } : { name: neu?.name ?? '', kunde: neu?.kunde ?? '', raum: room.value };
    const a = await api<{ kopf: RaumKopf }>('raeume', 'anlegen', body);
    setBusy(false);
    if (!a.ok) return fehlerAus(a.fehler);
    setNeu(null);
    setOffen(offenAus(a.daten.kopf));
    fertig();
  };
  const gruppeVon = async (): Promise<number | null> => {
    if (!offen) return null;
    const l = await api<{ kopf: RaumKopf }>('raeume', 'laden', { id: offen.id });
    if (!l.ok) { fehlerAus(l.fehler); return null; }
    return l.daten.kopf.gruppe;
  };

  const titel = offen ? [offen.kunde, offen.name, `${t.variant} ${offen.variante}`].filter(Boolean).join(' · ') : t.barNotSaved;
  return (
    <section class="pro-bar" aria-label="Plan My Cinema Pro">
      <p>
        <span class="pro-badge">{t.pro}</span> {offen && <span class="hint">{t.barOpen}</span>} <strong>{titel}</strong>
        {offen && (geaendert ? <span class="hint"> · {t.barUnsaved}</span> : gespeichert && <span class="hint"> · {t.barSavedAt(gespeichert)}</span>)}
      </p>
      {fehler === 'sitzung' ? (
        <p class="hint err">{t.barSessionEnd} <a href={path('proLogin', lang)}>{t.loginBtn}</a></p>
      ) : (
        fehler && <p class="hint err">{fehlerText(t, fehler)}</p>
      )}
      {konflikt && (
        <div class="tools">
          <span class="hint err">{t.barConflict}</span>
          <button class="btn small" type="button" onClick={ueberschreiben}>{t.barOverwrite}</button>
          <button class="btn small" type="button" onClick={neuLaden}>{t.barReload}</button>
        </div>
      )}
      {neu ? (
        <form class="tools" onSubmit={(e) => { e.preventDefault(); anlegen(); }}>
          <input type="text" required maxLength={150} placeholder={t.roomName} aria-label={t.roomName} value={neu.name} onInput={(e) => setNeu({ ...neu, name: (e.target as HTMLInputElement).value })} />
          <input type="text" maxLength={150} placeholder={t.customer} aria-label={t.customer} value={neu.kunde} onInput={(e) => setNeu({ ...neu, kunde: (e.target as HTMLInputElement).value })} />
          <button class="btn primary small" type="submit" disabled={busy}>{t.save}</button>
          <button class="btn ghost small" type="button" onClick={() => setNeu(null)}>{t.cancel}</button>
        </form>
      ) : (
        <div class="tools">
          {offen ? (
            <>
              <button class="btn primary small" type="button" disabled={busy} onClick={() => speichern()}>{t.barSave}</button>
              <button class="btn small" type="button" disabled={busy} onClick={async () => { const g = await gruppeVon(); if (g) anlegen(g); }}>{t.barNewVariant}</button>
              <a class="btn small" href={`${path('proReport', lang)}#id=${offen.id}`}>{t.report}</a>
              <button class="btn ghost small" type="button" onClick={() => setOffen(null)}>{t.barClose}</button>
            </>
          ) : (
            <button class="btn primary small" type="button" onClick={() => setNeu({ name: '', kunde: '' })}>{t.barSaveAs}</button>
          )}
          <a class="btn ghost small" href={path('proRooms', lang)}>{t.navRooms}</a>
        </div>
      )}
    </section>
  );
}
