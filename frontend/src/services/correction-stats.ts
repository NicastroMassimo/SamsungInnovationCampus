/**
 * QUANTO HA CORRETTO LO STUDENTE?
 * -------------------------------
 * Confronta lo schema proposto dall'AI con quello attuale, elemento per elemento
 * (gli id restano gli stessi mentre si modifica):
 *  - aggiunti / tolti
 *  - cambiati: stesso elemento, testo o tipo diversi
 *  - spostati: stesso elemento, genitore o rientro diversi
 *
 * Il numero serve a due cose: dire allo studente cosa verrà imparato e misurare
 * le prove con gli studenti (quante correzioni servono per arrivare a uno schema buono).
 */
import type { CorrectionEntry } from '../domain/style-dna';
import type { StudySchema } from '../domain/study-schema';

export function countCorrections(initial: StudySchema, current: StudySchema): CorrectionEntry {
  const before = new Map(initial.elements.map((e) => [e.id, e]));
  const after = new Map(current.elements.map((e) => [e.id, e]));
  let added = 0;
  let changed = 0;
  let moved = 0;
  for (const [id, e] of after) {
    const old = before.get(id);
    if (!old) {
      added += 1;
      continue;
    }
    if (old.text !== e.text || old.kind !== e.kind) changed += 1;
    if ((old.parentId ?? null) !== (e.parentId ?? null) || (old.indent ?? 0) !== (e.indent ?? 0)) moved += 1;
  }
  const removed = [...before.keys()].filter((id) => !after.has(id)).length;
  return { schemaId: current.id, savedAt: new Date().toISOString(), added, removed, changed, moved };
}

export const totalCorrections = (c: CorrectionEntry) => c.added + c.removed + c.changed + c.moved;
