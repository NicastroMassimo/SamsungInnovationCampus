/**
 * TESTO ORIGINALE ACCANTO ALLO SCHEMA
 * -----------------------------------
 * - Modalità "assistenza alla costruzione": le parole suggerite dall'AI sono
 *   evidenziate; un clic le aggiunge allo schema. Quelle già usate restano
 *   segnate con ✓, così si vede cosa manca.
 * - In ogni modalità: si può selezionare un pezzo di testo con il mouse (o il
 *   dito) e aggiungerlo allo schema con un pulsante.
 * Lo studente decide sempre cosa tenere e dove metterlo.
 */
import { useMemo, useState } from 'react';
import type { StudySchema } from '../../domain/study-schema';

interface Props {
  schema: StudySchema;
  onAdd: (text: string, sourceIndex: number) => void;
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

/** Divide il paragrafo in pezzi normali e pezzi suggeriti, cercando i suggerimenti in ordine. */
function splitByCandidates(text: string, candidates: string[]): { text: string; candidate: boolean }[] {
  const parts: { text: string; candidate: boolean }[] = [];
  let cursor = 0;
  const lower = text.toLowerCase();
  for (const c of candidates) {
    const at = lower.indexOf(c.toLowerCase(), cursor);
    if (at < 0) continue;
    if (at > cursor) parts.push({ text: text.slice(cursor, at), candidate: false });
    parts.push({ text: text.slice(at, at + c.length), candidate: true });
    cursor = at + c.length;
  }
  if (cursor < text.length) parts.push({ text: text.slice(cursor), candidate: false });
  return parts;
}

export function SourcePanel({ schema, onAdd }: Props) {
  const [selection, setSelection] = useState<{ text: string; sourceIndex: number } | null>(null);
  const used = useMemo(() => new Set(schema.elements.flatMap((e) => e.text.split('\t').map(norm))), [schema.elements]);

  if (schema.sources.length === 0) return <p className="text-ink-soft">Questo schema non ha un testo originale collegato.</p>;

  const captureSelection = (sourceIndex: number) => {
    const text = window.getSelection()?.toString().replace(/\s+/g, ' ').trim() ?? '';
    setSelection(text ? { text, sourceIndex } : null);
  };

  return (
    <div className="flex flex-col gap-3">
      {schema.mode === 'assist' && (
        <p className="text-sm text-ink-soft">
          Le parole <mark className="rounded bg-target px-1">evidenziate</mark> sono suggerimenti: cliccale per metterle nello schema. Puoi anche selezionare
          altre parti del testo.
        </p>
      )}
      {selection && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-accent bg-accent-soft p-2">
          <span className="min-w-0 flex-1 truncate">«{selection.text}»</span>
          <button
            type="button"
            className="rounded-lg bg-accent px-3 py-1.5 font-semibold text-accent-ink"
            onClick={() => {
              onAdd(selection.text, selection.sourceIndex);
              setSelection(null);
              window.getSelection()?.removeAllRanges();
            }}
          >
            ➕ Aggiungi allo schema
          </button>
        </div>
      )}
      {schema.sources.map((source, i) => (
        <p key={i} className="leading-[var(--app-line-height)]" onMouseUp={() => captureSelection(i)} onTouchEnd={() => captureSelection(i)}>
          {splitByCandidates(source.text, source.candidates).map((part, j) =>
            part.candidate ? (
              <button
                key={j}
                type="button"
                onClick={() => onAdd(part.text, i)}
                title="Aggiungi allo schema"
                className={`mx-px rounded px-0.5 ${used.has(norm(part.text)) ? 'bg-accent-soft line-through decoration-accent/60' : 'bg-target hover:outline hover:outline-2 hover:outline-accent'}`}
              >
                {used.has(norm(part.text)) && <span aria-label="già nello schema">✓ </span>}
                {part.text}
              </button>
            ) : (
              <span key={j}>{part.text}</span>
            ),
          )}
        </p>
      ))}
    </div>
  );
}
