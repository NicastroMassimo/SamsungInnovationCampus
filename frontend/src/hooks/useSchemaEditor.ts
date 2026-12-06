/**
 * STATO DELL'EDITOR
 * -----------------
 * Carica uno schema da IndexedDB e offre:
 *   - apply(recipe):   applica una modifica (vedi services/schema-ops.ts)
 *   - undo / redo:     annulla e ripristina (fino a 100 passi)
 *   - autosalvataggio: dopo 600 ms di inattività la versione corrente va in IndexedDB
 *
 * Le modifiche continue (scrivere in una riga, spostare più nodi insieme) usano
 * `{ history: false }` dopo la prima, così Annulla torna indietro di un passo intero.
 */
import { produce } from 'immer';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { StudySchema } from '../domain/study-schema';
import type { Recipe } from '../services/schema-ops';
import { schemaRepository } from '../repositories/schema-repository';

const MAX_HISTORY = 100;
const AUTOSAVE_DELAY_MS = 600;

export type SaveStatus = 'saved' | 'saving' | 'unsaved' | 'error';

interface EditorState {
  schema: StudySchema;
  past: StudySchema[];
  future: StudySchema[];
}

export interface SchemaEditor {
  schema: StudySchema;
  initialAiSchema: StudySchema;
  apply: (recipe: Recipe, options?: { history?: boolean }) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  saveStatus: SaveStatus;
  /** Salva subito (usato prima del "Salva e aggiorna il mio stile"). */
  flush: () => Promise<void>;
  /** Dopo l'apprendimento: lo schema corrente diventa la nuova base del diff. */
  rebaseInitial: () => Promise<void>;
}

export function useSchemaEditor(schemaId: string): { editor: SchemaEditor | null; notFound: boolean } {
  const [state, setState] = useState<EditorState | null>(null);
  const [initial, setInitial] = useState<StudySchema | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<StudySchema | null>(null);

  // Caricamento iniziale
  useEffect(() => {
    let cancelled = false;
    setState(null);
    setNotFound(false);
    schemaRepository.get(schemaId).then((record) => {
      if (cancelled) return;
      if (!record) {
        setNotFound(true);
        return;
      }
      setState({ schema: record.current, past: [], future: [] });
      setInitial(record.initialAiSchema);
      latest.current = record.current;
    });
    return () => {
      cancelled = true;
    };
  }, [schemaId]);

  const persist = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (!latest.current) return;
    setSaveStatus('saving');
    try {
      await schemaRepository.saveCurrent(latest.current);
      setSaveStatus('saved');
    } catch {
      setSaveStatus('error');
    }
  }, []);

  const scheduleSave = useCallback(
    (schema: StudySchema) => {
      latest.current = schema;
      setSaveStatus('unsaved');
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void persist(), AUTOSAVE_DELAY_MS);
    },
    [persist],
  );

  // Salva le modifiche in sospeso quando si esce dall'editor
  useEffect(
    () => () => {
      if (timer.current) void persist();
    },
    [persist],
  );

  const apply = useCallback(
    (recipe: Recipe, options?: { history?: boolean }) => {
      setState((prev) => {
        if (!prev) return prev;
        const next = produce(prev.schema, (draft) => {
          recipe(draft);
          draft.updatedAt = new Date().toISOString();
        });
        scheduleSave(next);
        if (options?.history === false) return { ...prev, schema: next };
        return { schema: next, past: [...prev.past, prev.schema].slice(-MAX_HISTORY), future: [] };
      });
    },
    [scheduleSave],
  );

  const undo = useCallback(() => {
    setState((prev) => {
      if (!prev || prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      scheduleSave(previous);
      return { schema: previous, past: prev.past.slice(0, -1), future: [prev.schema, ...prev.future] };
    });
  }, [scheduleSave]);

  const redo = useCallback(() => {
    setState((prev) => {
      if (!prev || prev.future.length === 0) return prev;
      const [next, ...rest] = prev.future;
      scheduleSave(next);
      return { schema: next, past: [...prev.past, prev.schema], future: rest };
    });
  }, [scheduleSave]);

  const rebaseInitial = useCallback(async () => {
    await persist();
    await schemaRepository.rebaseInitial(schemaId);
    if (latest.current) setInitial(structuredClone(latest.current));
  }, [persist, schemaId]);

  if (!state || !initial) return { editor: null, notFound };

  return {
    notFound,
    editor: {
      schema: state.schema,
      initialAiSchema: initial,
      apply,
      undo,
      redo,
      canUndo: state.past.length > 0,
      canRedo: state.future.length > 0,
      saveStatus,
      flush: persist,
      rebaseInitial,
    },
  };
}
