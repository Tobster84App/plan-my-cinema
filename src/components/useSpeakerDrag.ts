/** Lautsprecher in der Draufsicht/Seitenansicht ziehen: Zustand, Vorschläge und Schreiben ins Raummodell. */
import { useMemo, useState } from 'preact/hooks';
import type { RoomModel, SpeakerId } from '../lib/room';
import { computeSpeakers, type SpeakersResult } from '../lib/speakers-calc';
import { room, updateRoom } from '../state/room';
import type { DragOpts } from './SpeakerViews';

export function useSpeakerDrag(m: RoomModel, r: SpeakersResult): DragOpts & { reset: (id: SpeakerId) => void; resetAll: () => void } {
  // Vorschläge ohne eigene Verschiebungen (für „Vorschlag“ und „Zurück zum Vorschlag“)
  const auto = useMemo(() => {
    const src = Object.keys(m.speakers.overrides).length === 0 ? r : computeSpeakers({ ...m, speakers: { ...m.speakers, overrides: {} } });
    return Object.fromEntries(src.speakers.map((q) => [q.id, q.pos]));
  }, [m, r]);
  const [id, setId] = useState<SpeakerId | null>(null);
  return {
    active: id && r.speakers.some((q) => q.id === id) ? id : null,
    onPick: setId,
    auto,
    onMove: (sid, p) =>
      updateRoom((d) => {
        const cur = room.value.speakers.overrides[sid] ?? r.speakers.find((s) => s.id === sid)?.pos;
        if (cur) d.speakers.overrides[sid] = { ...cur, ...p };
      }),
    reset: (sid) => updateRoom((d) => void delete d.speakers.overrides[sid]),
    resetAll: () => updateRoom((d) => void (d.speakers.overrides = {})),
  };
}
