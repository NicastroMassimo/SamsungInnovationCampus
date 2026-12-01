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
 *  - mentre si scrive, chi usa la casella può ridisegnarla ancora con un testo "in ritardo"
 *    (quello di una lettera fa: succede sulla tela). Quel testo non si mostra, altrimenti il
 *    cursore tornerebbe indietro e le lettere uscirebbero al contrario; se però il testo nuovo
 *    non arriva subito, era un cambio vero (es. Annulla) e si mostra;
 *  - incollare inserisce solo testo semplice (niente formati strani da altri programmi);
 *  - il TAB e gli "a capo" sono caratteri del testo (la casella usa `white-space: pre-wrap`).
 */
import { useLayoutEffect, useRef, type CSSProperties, type FocusEvent, type KeyboardEvent } from 'react';
import type { TextMark } from '../../domain/study-schema';
import { checkLastWord, shouldTriggerLiveCorrect } from '../../services/auto-correct';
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
  autoCorrect?: boolean;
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
  autoCorrect = false,
  autoFocus = false,
  onChange,
  onKeyDown,
  onFocus,
  onBlur,
  onSelect,
  onShortcut,
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  /** I testi passati da questa casella mentre si scrive, dal più vecchio (servono a riconoscere quelli in ritardo). */
  const typed = useRef<string[]>([]);
  const latest = useRef({ text, marks });
  latest.current = { text, marks };

  const redraw = (el: HTMLDivElement, t: string, m: TextMark[]) => {
    const caret = document.activeElement === el ? getOffsets(el) : null;
    el.innerHTML = toHtml(t, m, unit);
    if (caret) setOffsets(el, Math.min(caret.start, t.length), Math.min(caret.end, t.length));
  };
  const remember = (t: string) => {
    if (typed.current[typed.current.length - 1] !== t) typed.current = [...typed.current, t].slice(-50);
  };

  // Ridisegna solo se la casella non mostra già questo testo con questi formati
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const shown = fromDom(el);
    if (shown.text === text && sameMarks(shown.marks, marks)) return;
    const stale =
      document.activeElement === el && typed.current.includes(text) && typed.current.indexOf(text) < typed.current.lastIndexOf(shown.text);
    if (!stale) {
      redraw(el, text, marks);
      return;
    }
    // Testo in ritardo: si aspetta un attimo quello nuovo; se non arriva era un cambio vero (es. Annulla)
    const timer = setTimeout(() => {
      const now = fromDom(el);
      const want = latest.current;
      if (now.text !== want.text || !sameMarks(now.marks, want.marks)) redraw(el, want.text, want.marks);
    }, 300);
    return () => clearTimeout(timer);
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!autoFocus || !el) return;
    const focusAtEnd = () => {
      el.focus();
      setOffsets(el, fromDom(el).text.length);
    };
    focusAtEnd();
    // Sulla tela il clic che apre la casella fa poi prendere il fuoco al riquadro o al pulsante "+":
    // subito dopo lo si riporta qui, così si può scrivere senza cliccare di nuovo
    const timer = setTimeout(() => document.activeElement !== el && focusAtEnd(), 0);
    return () => clearTimeout(timer);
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
    remember(next);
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
        const prev = latest.current.text;
        // Se il browser ha messo "a capo" con <div> o <br>, rileggendo diventano caratteri di testo
        const { text: t, marks: m } = fromDom(el);
        remember(t);
        onChange?.(t, m);
        const caret = getOffsets(el);
        if (autoCorrect && caret && shouldTriggerLiveCorrect(prev, t, caret.start)) {
          void checkLastWord(t, caret.start).then((fix) => {
            const box = ref.current;
            if (!fix || !box || document.activeElement !== box) return;
            const cur = fromDom(box);
            if (cur.text.slice(fix.at, fix.at + fix.before.length) !== fix.before) return;
            const next = cur.text.slice(0, fix.at) + fix.after + cur.text.slice(fix.at + fix.before.length);
            const nextMarks = adjustMarks(cur.text, next, cur.marks) ?? [];
            const nowCaret = getOffsets(box);
            const delta = fix.after.length - fix.before.length;
            box.innerHTML = toHtml(next, nextMarks, unit);
            if (nowCaret) setOffsets(box, Math.max(0, nowCaret.start + delta), Math.max(0, nowCaret.end + delta));
            remember(next);
            onChange?.(next, nextMarks);
          });
        }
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
      onFocus={() => {
        // Si ricomincia a contare da quello che si vede ora
        typed.current = ref.current ? [fromDom(ref.current).text] : [];
        onFocus?.();
      }}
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
