/**
 * CASELLA DI TESTO RICCO
 * ----------------------
 * Una casella in cui si scrive come in Word e si può dare un formato diverso a singole
 * lettere o parole (selezionandole e usando la barra "Testo"). È usata dalle righe della
 * pagina, dai riquadri della tela e dalle celle delle tabelle.
 *
 * Come funziona, in breve:
 *  - il contenuto si disegna da testo + pezzi formattati (`toHtml`);
 *  - mentre si scrive, il browser modifica la casella e noi la rileggiamo (`fromDom`),
 *    senza ridisegnarla: così il cursore non salta;
 *  - quando il testo cambia da fuori (annulla, un pulsante della barra...), la casella
 *    viene ridisegnata e il cursore rimesso dov'era;
 *  - incollare inserisce solo testo semplice (niente formati strani da altri programmi);
 *  - il TAB e gli "a capo" sono caratteri del testo (la casella usa `white-space: pre-wrap`).
 */
import { useLayoutEffect, useRef, type CSSProperties, type FocusEvent, type KeyboardEvent } from 'react';
import type { TextMark } from '../../domain/study-schema';
import { adjustMarks, fromDom, getOffsets, setOffsets, toHtml } from '../../services/rich-text';

interface Props {
  text: string;
  marks?: TextMark[];
  editable?: boolean;
  /** 'em' nella pagina (proporzionata al foglio), 'px' sulla tela e nelle tabelle. */
  unit?: 'px' | 'em';
  className?: string;
  style?: CSSProperties;
  dataId?: string;
  label?: string;
  spellCheck?: boolean;
  autoFocus?: boolean;
  onChange?: (text: string, marks: TextMark[]) => void;
  onKeyDown?: (e: KeyboardEvent<HTMLDivElement>, caret: { start: number; end: number }) => void;
  onFocus?: () => void;
  onBlur?: (e: FocusEvent<HTMLDivElement>) => void;
  /** La selezione dentro la casella (per applicare un formato solo a quella parte). */
  onSelect?: (start: number, end: number) => void;
  /** Ctrl+B, Ctrl+I, Ctrl+U: grassetto, corsivo, sottolineato sulla selezione. */
  onShortcut?: (key: 'bold' | 'italic' | 'underline', start: number, end: number) => void;
}

const SHORTCUTS: Record<string, 'bold' | 'italic' | 'underline'> = { b: 'bold', i: 'italic', u: 'underline' };

const sameMarks = (a: TextMark[], b: TextMark[]) => JSON.stringify(a) === JSON.stringify(b);

export function RichLine({
  text,
  marks = [],
  editable = false,
  unit = 'px',
  className = '',
  style,
  dataId,
  label,
  spellCheck = false,
  autoFocus = false,
  onChange,
  onKeyDown,
  onFocus,
  onBlur,
  onSelect,
  onShortcut,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);

  // Ridisegna solo se la casella non mostra già questo testo con questi formati
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const shown = fromDom(el);
    if (shown.text === text && sameMarks(shown.marks, marks)) return;
    const caret = document.activeElement === el ? getOffsets(el) : null;
    el.innerHTML = toHtml(text, marks, unit);
    if (caret) setOffsets(el, Math.min(caret.start, text.length), Math.min(caret.end, text.length));
  });

  useLayoutEffect(() => {
    if (autoFocus && ref.current) {
      ref.current.focus();
      setOffsets(ref.current, text.length);
    }
    // solo all'apertura
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const report = () => {
    const el = ref.current;
    const sel = el && getOffsets(el);
    if (sel) onSelect?.(sel.start, sel.end);
  };

  /** Inserisce testo semplice al cursore (per incollare e per TAB/a capo). */
  const insertPlain = (insert: string) => {
    const el = ref.current;
    const sel = el && getOffsets(el);
    if (!el || !sel) return;
    const current = fromDom(el);
    const next = current.text.slice(0, sel.start) + insert + current.text.slice(sel.end);
    const nextMarks = adjustMarks(current.text, next, current.marks) ?? [];
    el.innerHTML = toHtml(next, nextMarks, unit);
    setOffsets(el, sel.start + insert.length);
    onChange?.(next, nextMarks);
  };

  return (
    <div
      ref={ref}
      data-id={dataId}
      data-unit={unit}
      role="textbox"
      aria-label={label}
      aria-multiline="true"
      contentEditable={editable}
      suppressContentEditableWarning
      spellCheck={spellCheck}
      lang="it"
      tabIndex={editable ? 0 : undefined}
      style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', ...style }}
      className={`outline-none ${className}`}
      onInput={() => {
        const el = ref.current;
        if (!el) return;
        // Se il browser ha messo "a capo" con <div> o <br>, rileggendo diventano caratteri di testo
        const { text: t, marks: m } = fromDom(el);
        onChange?.(t, m);
      }}
      onPaste={(e) => {
        e.preventDefault();
        insertPlain(e.clipboardData.getData('text/plain').replace(/\r\n?/g, '\n'));
      }}
      onKeyDown={(e) => {
        const el = ref.current;
        const caret = (el && getOffsets(el)) ?? { start: 0, end: 0 };
        // Le scorciatoie del browser metterebbero <b>/<i>/<u> che non verrebbero salvati: le gestiamo noi
        const shortcut = (e.ctrlKey || e.metaKey) && !e.altKey ? SHORTCUTS[e.key.toLowerCase()] : undefined;
        if (shortcut) {
          e.preventDefault();
          onShortcut?.(shortcut, caret.start, caret.end);
          return;
        }
        onKeyDown?.(e, caret);
        if (e.defaultPrevented) return;
        // Maiusc+Invio: a capo dentro lo stesso elemento
        if (e.key === 'Enter' && e.shiftKey) {
          e.preventDefault();
          insertPlain('\n');
        }
      }}
      onKeyUp={report}
      onMouseUp={report}
      onSelect={report}
      onFocus={onFocus}
      onBlur={onBlur}
    />
  );
}

/** Inserisce del testo semplice nella casella che contiene il cursore (es. il TAB dalla barra). */
export function insertIntoRichLine(el: HTMLElement, insert: string, onChange: (text: string, marks: TextMark[]) => void) {
  const sel = getOffsets(el);
  if (!sel) return;
  const current = fromDom(el);
  const next = current.text.slice(0, sel.start) + insert + current.text.slice(sel.end);
  const nextMarks = adjustMarks(current.text, next, current.marks) ?? [];
  el.innerHTML = toHtml(next, nextMarks, el.dataset.unit === 'em' ? 'em' : 'px');
  setOffsets(el, sel.start + insert.length);
  onChange(next, nextMarks);
}
