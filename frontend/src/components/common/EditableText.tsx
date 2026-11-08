/**
 * TESTO MODIFICABILE CON UN CLIC (Zero Prompt-Loop)
 * -------------------------------------------------
 * - Clic (o Invio da tastiera) -> diventa una casella di testo
 * - Invio = salva, Esc = annulla, clic fuori = salva
 * - Maiusc+Invio = va a capo
 * Si scrive **parola** per il grassetto.
 */
import { useEffect, useRef, useState } from 'react';
import { RichText } from './RichText';

interface Props {
  value: string;
  onSave: (value: string) => void;
  /** Etichetta per lettori di schermo, es. "Ancora del blocco 1". */
  label: string;
  placeholder?: string;
  className?: string;
  /** Classe aggiuntiva per la casella in modifica (es. "nodrag" in React Flow). */
  editorClassName?: string;
  /** Classe per il contenitore esterno (larghezza dentro un layout flex). */
  wrapperClassName?: string;
}

export function EditableText({
  value,
  onSave,
  label,
  placeholder = 'Clicca per scrivere…',
  className = '',
  editorClassName = '',
  wrapperClassName = '',
}: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editing) setDraft(value);
  }, [value, editing]);

  useEffect(() => {
    if (editing && ref.current) {
      ref.current.focus();
      ref.current.select();
      autoResize(ref.current);
    }
  }, [editing]);

  const commit = () => {
    setEditing(false);
    const trimmed = draft.trim();
    if (trimmed !== value) onSave(trimmed);
  };

  if (editing) {
    return (
      <div className={wrapperClassName || 'w-full'}>
        <textarea
          ref={ref}
          aria-label={label}
          value={draft}
          rows={1}
          onChange={(e) => {
            setDraft(e.target.value);
            autoResize(e.target);
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setDraft(value);
              setEditing(false);
            }
          }}
          className={`nodrag w-full resize-none rounded-md border-2 border-accent bg-surface px-2 py-1 text-ink outline-none ${editorClassName}`}
        />
      </div>
    );
  }

  return (
    <div className={wrapperClassName || 'w-full'}>
      <button
        type="button"
        onClick={() => setEditing(true)}
        aria-label={`${label}: ${value || 'vuoto'}. Clicca per modificare`}
        title="Clicca per modificare"
        className={`w-full cursor-text rounded-md px-2 py-1 text-left hover:bg-surface-2/70 ${className}`}
      >
        {value ? <RichText text={value} /> : <span className="text-ink-soft opacity-70">{placeholder}</span>}
      </button>
    </div>
  );
}

function autoResize(el: HTMLTextAreaElement) {
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}
