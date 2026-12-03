/**
 * EDITOR DI TESTO "TIPO WORD"
 * ---------------------------
 * Per i tipi testuali: pagina a rientri, elenco puntato e numerato, graffe, Cornell.
 * Ogni riga è un elemento dello schema; si scrive direttamente sulla pagina.
 *
 *   Invio            nuova riga (divide la riga nel punto del cursore)
 *   Tab              a inizio riga: rientro a destra · in mezzo: spazio largo tra due gruppi
 *   Maiusc+Tab       rientro a sinistra
 *   Backspace        a inizio riga: toglie il rientro, poi unisce alla riga sopra
 *   ↑ ↓              all'inizio / alla fine della riga passano alla riga vicina
 *   Ctrl+B / I / U   grassetto, corsivo, sottolineato sulle lettere selezionate
 *
 * Formato: selezionando alcune lettere o parole, la barra "Testo" cambia solo quelle
 * (pezzi in `marks`); con delle righe selezionate (maniglia ⠿ o "☑ Tutte") cambia quelle righe;
 * senza nessuna selezione cambia TUTTO lo schema (`look` di ogni riga).
 *
 * Spostare le righe: si trascina la maniglia ⠿ a sinistra della riga (mouse o dito).
 * Un clic sulla maniglia seleziona la riga; Maiusc+clic seleziona un intervallo,
 * Ctrl+clic aggiunge o toglie una riga: trascinando, si spostano tutte le righe selezionate.
 *
 * La pagina è un FOGLIO, come in Word: larghezza massima fissa e centrata, e TUTTO
 * (carattere, rientri, spazi larghi) è misurato sulla larghezza del foglio (unità "cqw").
 * Così lo schema occupa il foglio nelle stesse proporzioni di un A4 (negli schemi di
 * Maria il carattere è circa il 2,3% della larghezza della pagina e il TAB circa il 6%),
 * e nelle anteprime strette tutto si rimpicciolisce senza uscire dal riquadro.
 * Con "A− / A+" lo studente ingrandisce o rimpicciolisce il foglio.
 */
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { insertIntoRichLine, RichLine } from './RichLine';
import { adjustMarks, applyStyle, getOffsets, markPatch, selectionLooks, setOffsets } from '../../services/rich-text';
import { readClipboard, writeClipboard } from '../../services/clipboard';
import { IconCopy, IconImage, IconPaste, IconScissors, IconTrash } from '../common/Icons';
import { getSchemaType } from '../../domain/catalog';
import type { Look, SchemaElement, StudySchema } from '../../domain/study-schema';
import { fontCss } from '../../domain/fonts';
import { useSettings } from '../../hooks/useSettings';
import { Dropdown, MenuItem, stepFontSizes, TextFormatBar } from './controls';
import {
  insertLine,
  mergeWithPrevious,
  moveLines,
  newId,
  removeElement,
  setLookMany,
  shiftIndent,
  splitLine,
  styleRange,
  updateElement,
  updateRich,
  type Recipe,
} from '../../services/schema-ops';
import { lineMarkers } from '../../services/text-markers';
import { continueList, isEmptyItem, listKindOf, toggleList, type ListKind } from '../../services/text-lists';
import { readImageFile } from './image-input';

type Apply = (recipe: Recipe, options?: { history?: boolean }) => void;

interface Props {
  schema: StudySchema;
  apply?: Apply;
  readOnly?: boolean;
  focusedId?: string | null;
  onFocusChange?: (id: string | null) => void;
}

// Un passo di rientro = 1/16 della larghezza della pagina (su un A4 è circa 1,3 cm, come un TAB di Pages/Word).
const INDENT_CQW = 6;
// Ogni TAB tra due gruppi di parole porta al prossimo "fermo" della STESSA griglia dei rientri
// (negli schemi di Maria i gruppi cadono esattamente su questa griglia, di solito 2-3 passi dopo).
const PAGE_STYLE: CSSProperties = { containerType: 'inline-size' };
/** Carattere proporzionale al foglio, mai sotto 0,8rem (leggibilità) né sopra 2,6rem. */
const fontStyle = (zoom: number): CSSProperties => ({ fontSize: `clamp(0.8rem, ${(2.1 * zoom).toFixed(2)}cqw, 2.6rem)` });
const ZOOM_KEY = 'schema-page-zoom';
const ZOOMS = [0.7, 0.8, 0.9, 1, 1.15, 1.3, 1.5];

/** Ingrandimento del foglio: preferenza di chi guarda, ricordata sul dispositivo (se possibile). */
function useZoom(): [number, (delta: 1 | -1) => void] {
  const [zoom, setZoom] = useState(() => {
    try {
      const saved = Number(localStorage.getItem(ZOOM_KEY));
      return ZOOMS.includes(saved) ? saved : 1;
    } catch {
      return 1;
    }
  });
  const step = (delta: 1 | -1) =>
    setZoom((z) => {
      const next = ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, ZOOMS.indexOf(z) + delta))];
      try {
        localStorage.setItem(ZOOM_KEY, String(next));
      } catch {
        /* archivio del browser non disponibile: lo zoom vale solo per ora */
      }
      return next;
    });
  return [zoom, step];
}
/**
 * Il rientro più profondo non deve mai spingere il testo fuori dal foglio. Se le righe più
 * rientrate andrebbero oltre il 60% della larghezza, il passo di TUTTA la pagina si
 * restringe in proporzione: la disposizione (chi sta più a destra di chi) resta la stessa,
 * cambia solo la scala. Lo stesso passo vale per i TAB tra i gruppi di parole.
 */
const MAX_INDENT_CQW = 60;
export function indentStep(elements: SchemaElement[]): number {
  const deepest = Math.max(0, ...elements.map((e) => e.indent ?? 0));
  return deepest * INDENT_CQW > MAX_INDENT_CQW ? MAX_INDENT_CQW / deepest : INDENT_CQW;
}
/**
 * Aspetto del testo di una riga. La dimensione scelta (in px, base 16) diventa una misura
 * relativa (em): così la riga resta proporzionata al foglio quando lo si ingrandisce.
 */
const lineStyle = (look: Look | undefined, step: number): CSSProperties => ({
  tabSize: `${step}cqw`,
  // Una parola più lunga dello spazio rimasto va a capo invece di uscire dal foglio
  overflowWrap: 'anywhere',
  fontFamily: fontCss(look?.font),
  fontSize: look?.fontSize ? `${look.fontSize / 16}em` : undefined,
  color: look?.textColor,
  textAlign: look?.align,
  lineHeight: look?.lineSpacing ? String(look.lineSpacing) : undefined,
  marginBottom: look?.lineSpacing && look.lineSpacing > 1 ? `${((look.lineSpacing - 1) * 0.45).toFixed(2)}em` : undefined,
});
const lookClasses = (look: Look | undefined) => `${look?.bold ? 'font-semibold' : ''} ${look?.italic ? 'italic' : ''} ${look?.underline ? 'underline' : ''}`;

/** Rientro di `steps` passi, ma sempre lasciando al testo almeno un quarto del foglio. */
const indentStyle = (steps: number, step: number): CSSProperties => ({ paddingLeft: `min(${(steps * step).toFixed(2)}cqw, 75cqw - 2rem)` });

const escId = (id: string) => (typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(id) : id.replace(/["\\]/g, '\\$&'));

interface Drag {
  ids: string[];
  startY: number;
  moved: boolean;
  /** Indice (nell'elenco completo) prima del quale verranno inserite le righe. */
  target: number;
}

export function TextEditor({ schema, apply, readOnly = false, focusedId = null, onFocusChange }: Props) {
  const marker = getSchemaType(schema.schemaType).marker ?? 'none';
  const markers = lineMarkers(schema);
  const step = indentStep(schema.elements);
  const [pendingFocus, setPendingFocus] = useState<{ id: string; caret: number; end?: number } | null>(null);
  // Le lettere selezionate nella riga in cui si scrive (resta anche se si clicca sulla barra)
  const [sel, setSel] = useState<{ id: string; start: number; end: number } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [sweeping, setSweeping] = useState(false);
  const [clipNotice, setClipNotice] = useState<string | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [zoom, stepZoom] = useZoom();
  const anchor = useRef<string | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);

  // Dopo una modifica che crea o toglie righe, porta il cursore dove serve
  useEffect(() => {
    if (!pendingFocus) return;
    const el = container.current?.querySelector<HTMLElement>(`[role="textbox"][data-id="${escId(pendingFocus.id)}"]`);
    if (el) {
      el.focus();
      setOffsets(el, pendingFocus.caret, pendingFocus.end ?? pendingFocus.caret);
      setPendingFocus(null);
    }
  });

  if (readOnly || !apply) return <ReadOnlyPage schema={schema} />;

  const elements = schema.elements;
  const index = (id: string) => elements.findIndex((e) => e.id === id);
  const focusLine = (id: string | undefined, caret: number | 'end') => {
    if (!id) return;
    const el = elements.find((e) => e.id === id);
    setPendingFocus({ id, caret: caret === 'end' ? (el?.text.length ?? 0) : caret });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>, el: SchemaElement, range: { start: number; end: number }) => {
    const caret = range.start;
    const noSelection = range.start === range.end;
    const i = index(el.id);
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      const before = el.text.slice(0, caret);
      if (isEmptyItem(before) && !el.text.slice(caret).trim()) {
        // Invio su una voce vuota: l'elenco finisce, la riga torna normale
        apply(updateElement(el.id, { text: '' }));
        return;
      }
      // Dentro un elenco la nuova riga parte già con "• " o con il numero successivo
      const marker = continueList(before)?.slice(1) ?? '';
      const id = newId('el');
      apply((d) => {
        splitLine(el.id, caret, id)(d);
        if (marker) {
          const created = d.elements.find((x) => x.id === id)!;
          updateElement(id, { text: marker + created.text })(d);
        }
      });
      setPendingFocus({ id, caret: marker.length });
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) apply(shiftIndent(el.id, -1));
      else if (caret === 0 && noSelection) apply(shiftIndent(el.id, 1));
      else {
        insertIntoRichLine(e.currentTarget, '\t', (text, marks) => apply(updateRich(el.id, text, marks)));
      }
    } else if (e.key === 'Backspace' && caret === 0 && noSelection) {
      e.preventDefault();
      if (!el.text && i > 0) {
        apply(removeElement(el.id));
        focusLine(elements[i - 1]?.id, 'end');
      } else if ((el.indent ?? 0) > 0) apply(shiftIndent(el.id, -1));
      else if (i > 0) {
        const prev = elements[i - 1];
        apply(mergeWithPrevious(el.id));
        setPendingFocus({ id: prev.id, caret: prev.text.length });
      }
    } else if (e.key === 'ArrowUp' && caret === 0 && i > 0) {
      e.preventDefault();
      focusLine(elements[i - 1].id, 'end');
    } else if (e.key === 'ArrowDown' && caret === el.text.length && i < elements.length - 1) {
      e.preventDefault();
      focusLine(elements[i + 1].id, 0);
    }
  };

  // ---------------------------------------------------------------------
  // Selezione e trascinamento delle righe
  // ---------------------------------------------------------------------

  /** Righe da spostare: la selezione se la riga ne fa parte, altrimenti la riga da sola. */
  const linesFor = (id: string) => (selected.includes(id) ? elements.filter((e) => selected.includes(e.id)).map((e) => e.id) : [id]);

  const select = (id: string, e: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => {
    if (e.shiftKey && anchor.current) {
      const [a, b] = [index(anchor.current), index(id)].sort((x, y) => x - y);
      setSelected(elements.slice(a, b + 1).map((el) => el.id));
      return;
    }
    anchor.current = id;
    if (e.ctrlKey || e.metaKey) setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
    else setSelected((s) => (s.length === 1 && s[0] === id ? [] : [id]));
  };

  /** Dove cadrebbero le righe se si lasciasse il dito/mouse all'altezza y. */
  const targetAt = (y: number): number => {
    const rows = [...(container.current?.querySelectorAll<HTMLElement>('[data-line-index]') ?? [])];
    for (const row of rows) {
      const box = row.getBoundingClientRect();
      if (y < box.top + box.height / 2) return Number(row.dataset.lineIndex);
    }
    return elements.length;
  };

  const onHandleDown = (e: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ ids: linesFor(id), startY: e.clientY, moved: false, target: index(id) });
  };
  const onHandleMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    if (!drag) return;
    const moved = drag.moved || Math.abs(e.clientY - drag.startY) > 6;
    setDrag({ ...drag, moved, target: moved ? targetAt(e.clientY) : drag.target });
  };
  const onHandleUp = (e: ReactPointerEvent<HTMLButtonElement>, id: string) => {
    if (!drag) return;
    if (drag.moved) apply(moveLines(drag.ids, drag.target));
    else select(id, e);
    setDrag(null);
  };

  /** Indice della riga sotto la coordinata verticale y (per selezionare più righe trascinando il mouse). */
  const rowAtY = (y: number): number => {
    const rows = [...(container.current?.querySelectorAll<HTMLElement>('[data-line-index]') ?? [])];
    if (!rows.length) return 0;
    for (const row of rows) {
      const box = row.getBoundingClientRect();
      if (y <= box.bottom) return Number(row.dataset.lineIndex);
    }
    return Number(rows[rows.length - 1].dataset.lineIndex);
  };

  /**
   * Selezione di più righe trascinando con il tasto sinistro:
   * - se si resta sulla stessa riga dentro il testo, il browser seleziona normalmente le parole;
   * - appena il mouse passa su un'altra riga (o trascina dal margine), si selezionano intere righe.
   */
  const onRowPointerDown = (e: ReactPointerEvent<HTMLDivElement>, startIdx: number) => {
    if (e.button !== 0 || e.pointerType === 'touch') return;
    const target = e.target as HTMLElement;
    if (target.closest('[data-drag-handle]') || target.closest('button')) return;
    const startedInText = Boolean(target.closest('[role="textbox"]'));
    const startY = e.clientY;
    let active = false;

    const onMove = (ev: PointerEvent) => {
      const curIdx = rowAtY(ev.clientY);
      if (!active && (curIdx !== startIdx || (!startedInText && Math.abs(ev.clientY - startY) > 6))) {
        active = true;
        setSweeping(true);
        setSel(null);
        window.getSelection()?.removeAllRanges();
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      }
      if (active) {
        window.getSelection()?.removeAllRanges();
        const lo = Math.min(startIdx, curIdx);
        const hi = Math.max(startIdx, curIdx);
        anchor.current = elements[startIdx]?.id ?? null;
        setSelected(elements.slice(lo, hi + 1).map((el) => el.id));
      }
    };

    const onEnd = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      if (active) setSweeping(false);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
  };

  const focused = focusedId ? elements.find((e) => e.id === focusedId) : undefined;
  /** Le frecce ↑ ↓ e i rientri della barra agiscono sulla selezione; senza selezione, sulla riga dove si scrive. */
  const toMove = selected.length ? elements.filter((e) => selected.includes(e.id)).map((e) => e.id) : focused ? [focused.id] : [];
  const shiftSelectedIndent = (delta: 1 | -1) => {
    if (!toMove.length) return;
    apply((d) => toMove.forEach((id) => shiftIndent(id, delta)(d)));
  };
  const moveBy = (delta: 1 | -1) => {
    if (!toMove.length) return;
    const first = index(toMove[0]);
    const last = index(toMove[toMove.length - 1]);
    apply(moveLines(toMove, delta < 0 ? Math.max(0, first - 1) : Math.min(elements.length, last + 2)));
  };

  // Elenchi: si applicano alle righe selezionate (con la maniglia) o, se non ce ne sono, alla riga dove si scrive.
  // Le righe sono trattate come un unico elenco, così la numerazione continua da una riga all'altra.
  const listTargets = elements.filter((e) => e.kind !== 'image' && (selected.length ? selected.includes(e.id) : e.id === focused?.id));
  const allLines = (kind: ListKind) => listTargets.length > 0 && listTargets.every((e) => listKindOf(e.text) === kind);
  const toggleLines = (kind: ListKind) => {
    if (!listTargets.length) return;
    // Se l'utente clicca "•" o "1." su una riga vuota, inseriamo subito "• " / "1. " e portiamo il cursore dopo
    if (listTargets.length === 1 && !listTargets[0].text.trim()) {
      const target = listTargets[0];
      const next = kind === 'bullet' ? '• ' : '1. ';
      apply(updateElement(target.id, { text: next }));
      setPendingFocus({ id: target.id, caret: next.length });
      return;
    }
    const joined = toggleList(listTargets.map((e) => e.text).join('\n'), kind).split('\n');
    apply((d) =>
      listTargets.forEach((e, i) => {
        const line = joined[i] ?? '';
        const keep = isEmptyItem(line) ? line : line.trimEnd();
        updateElement(e.id, { text: keep })(d);
      }),
    );
  };

  const notifyClip = (msg: string) => {
    setClipNotice(msg);
    window.setTimeout(() => setClipNotice((cur) => (cur === msg ? null : cur)), 2000);
  };

  /** Serializza un elenco di righe come testo semplice con rientri a TAB. */
  const serializeLines = (targets: SchemaElement[]) =>
    targets
      .filter((e) => e.kind !== 'image')
      .map((e) => `${'\t'.repeat(Math.max(0, e.indent ?? 0))}${e.text}`)
      .join('\n');

  /** Copia le lettere selezionate, oppure le righe scelte, oppure la riga attiva / tutto lo schema. */
  const copySelectedLines = async () => {
    const plain = part
      ? part.el.text.slice(part.start, part.end)
      : selected.length
        ? serializeLines(elements.filter((e) => selected.includes(e.id)))
        : focused && focused.kind !== 'image' && focused.text
          ? focused.text
          : serializeLines(elements);
    if (!plain) return;
    await writeClipboard(plain);
    notifyClip('Copiato');
  };

  /** Taglia le lettere selezionate, oppure le righe selezionate, oppure la riga attiva. */
  const cutSelection = async () => {
    if (part) {
      const cutText = part.el.text.slice(part.start, part.end);
      if (!cutText) return;
      await writeClipboard(cutText);
      const nextText = part.el.text.slice(0, part.start) + part.el.text.slice(part.end);
      const nextMarks = adjustMarks(part.el.text, nextText, part.el.marks) ?? [];
      apply(updateRich(part.el.id, nextText, nextMarks));
      setSel(null);
      setPendingFocus({ id: part.el.id, caret: part.start });
      notifyClip('Tagliato');
      return;
    }
    const ids = selected.length ? selected : focused ? [focused.id] : [];
    if (!ids.length) return;
    const plain = serializeLines(elements.filter((e) => ids.includes(e.id)));
    if (plain) await writeClipboard(plain);
    ids.forEach((id, i) => apply(removeElement(id), { history: i === 0 }));
    setSelected([]);
    notifyClip('Tagliato');
  };

  /** Incolla dal sistema (o dall'ultimo testo copiato in marIA) al cursore o come nuove righe. */
  const pasteFromClipboard = async () => {
    const raw = await readClipboard();
    if (!raw) {
      notifyClip('Nessun testo negli appunti');
      return;
    }
    const lines = raw.split('\n');
    if (lines.length === 1 && focused && focused.kind !== 'image') {
      const box = container.current?.querySelector<HTMLElement>(`[role="textbox"][data-id="${escId(focused.id)}"]`);
      const live = box && document.activeElement === box ? getOffsets(box) : null;
      const start = live ? live.start : sel && sel.id === focused.id ? Math.min(sel.start, focused.text.length) : focused.text.length;
      const end = live ? live.end : sel && sel.id === focused.id ? Math.min(sel.end, focused.text.length) : start;
      const nextText = focused.text.slice(0, start) + lines[0] + focused.text.slice(end);
      const nextMarks = adjustMarks(focused.text, nextText, focused.marks) ?? [];
      apply(updateRich(focused.id, nextText, nextMarks));
      setSel(null);
      setPendingFocus({ id: focused.id, caret: start + lines[0].length });
      notifyClip('Incollato');
      return;
    }
    // Incolla più righe (o senza riga attiva): crea una riga per ciascuna preservando eventuali TAB iniziali
    const parsed = lines
      .map((line) => {
        const match = /^(\t*)(.*)$/.exec(line);
        return { tabs: match ? match[1].length : 0, text: match ? match[2] : line };
      })
      .filter((l) => l.text.length > 0);
    if (!parsed.length) return;
    const baseIndent = focused?.indent ?? 0;
    let afterId: string | null = focused?.id ?? elements[elements.length - 1]?.id ?? null;
    let lastId = '';
    let lastLen = 0;
    apply((d) => {
      for (const item of parsed) {
        const id = newId('el');
        insertLine(afterId, { id, text: item.text }, Math.max(0, item.tabs || baseIndent))(d);
        afterId = id;
        lastId = id;
        lastLen = item.text.length;
      }
    });
    if (lastId) setPendingFocus({ id: lastId, caret: lastLen });
    notifyClip('Incollato');
  };

  const addLine = () => {
    const id = newId('el');
    apply(insertLine(focused?.id ?? elements[elements.length - 1]?.id ?? null, { id }));
    setPendingFocus({ id, caret: 0 });
  };
  const addImage = async (file: File) => {
    const imageData = await readImageFile(file);
    apply(insertLine(focused?.id ?? elements[elements.length - 1]?.id ?? null, { kind: 'image', imageData, text: file.name }));
  };
  const toggleKind = (kind: 'question' | 'title') => focused && apply(updateElement(focused.id, { kind: focused.kind === kind ? 'text' : kind }));
  /**
   * Pulsante "(?)": se lo studente ha selezionato una parola o una frase col mouse,
   * trasforma SOLO quella parte in "(parola?)" colorata come domanda (o la riporta normale).
   * Senza selezione, segna l'intera riga come domanda.
   */
  const toggleQuestion = () => {
    if (!focused) return;
    if (!part) {
      toggleKind('question');
      return;
    }
    const raw = part.el.text.slice(part.start, part.end);
    const trimmed = raw.trim();
    if (!trimmed) return;
    const leadLen = raw.indexOf(trimmed);
    const lead = raw.slice(0, leadLen);
    const trail = raw.slice(leadLen + trimmed.length);
    const isWrapped = trimmed.startsWith('(') && trimmed.endsWith(')');
    const replacement = isWrapped
      ? trimmed.slice(1, -1).replace(/\?$/, '').trim()
      : `(${trimmed.endsWith('?') ? trimmed : `${trimmed}?`})`;
    const nextText = part.el.text.slice(0, part.start) + lead + replacement + trail + part.el.text.slice(part.end);
    const nextStart = part.start + lead.length;
    const nextEnd = nextStart + replacement.length;
    const adjusted = adjustMarks(part.el.text, nextText, part.el.marks);
    const nextMarks = applyStyle(nextText, adjusted, nextStart, nextEnd, { textColor: isWrapped ? undefined : '#8a5300' });
    apply(updateRich(part.el.id, nextText, nextMarks));
    setPendingFocus({ id: part.el.id, caret: nextStart, end: nextEnd });
  };
  const insertGap = () => {
    if (!focused) return;
    const box = container.current?.querySelector<HTMLElement>(`[role="textbox"][data-id="${escId(focused.id)}"]`);
    if (box) insertIntoRichLine(box, '\t', (text, marks) => apply(updateRich(focused.id, text, marks)));
  };

  // Barra "Testo": lettere selezionate in una riga; altrimenti le righe scelte (trascinando o con ⠿);
  // altrimenti TUTTO lo schema (come se fosse già tutto selezionato: un nuovo carattere vale per ogni riga).
  const part =
    !selected.length && focused && sel && sel.id === focused.id && sel.end > sel.start
      ? { el: focused, start: Math.min(sel.start, focused.text.length), end: Math.min(sel.end, focused.text.length) }
      : null;
  const formatTargets = elements.filter((e) => e.kind !== 'image' && (!selected.length || selected.includes(e.id)));
  const formatScope = part ? 'letters' : selected.length ? 'lines' : 'all';
  const formatLooks = part ? selectionLooks(part.el.look, part.el.text, part.el.marks, part.start, part.end) : formatTargets.map((e) => e.look ?? {});
  const formatChange = (patch: Partial<Look>) => {
    if (!part) {
      apply(
        setLookMany(
          formatTargets.map((e) => e.id),
          patch,
        ),
      );
      return;
    }
    const wholeLine = part.start === 0 && part.end >= part.el.text.length;
    if (wholeLine) {
      apply(setLookMany([part.el.id], patch));
      setPendingFocus({ id: part.el.id, caret: part.start, end: part.end });
      return;
    }
    const { align, ...rest } = patch;
    apply((d) => {
      // Solo l'allineamento è della riga intera; tutto il resto (inclusa l'interlinea) vale sulla parte selezionata
      if ('align' in patch) setLookMany([part.el.id], { align })(d);
      if (Object.keys(rest).length) styleRange(part.el.id, part.start, part.end, markPatch(part.el.look, rest))(d);
    });
    // Dopo aver usato un menu o il colore libero, la selezione torna visibile nella riga
    setPendingFocus({ id: part.el.id, caret: part.start, end: part.end });
  };
  /** A− / A+ su più righe: ognuna cresce dalla sua dimensione (le differenze tra righe restano). */
  const formatStep = part
    ? undefined
    : (delta: 1 | -1) =>
        apply(
          stepFontSizes(
            formatTargets.map((e) => e.id),
            delta,
          ),
        );
  const shortcut = (el: SchemaElement, key: 'bold' | 'italic' | 'underline', start: number, end: number) => {
    if (start === end) {
      apply(setLookMany([el.id], { [key]: el.look?.[key] ? undefined : true }));
      return;
    }
    const allOn = selectionLooks(el.look, el.text, el.marks, start, end).every((l) => !!l[key]);
    apply(styleRange(el.id, start, end, markPatch(el.look, { [key]: !allOn })));
  };
  const removeSelected = () => {
    const ids = selected.length ? selected : focused ? [focused.id] : [];
    ids.forEach((id, i) => apply(removeElement(id), { history: i === 0 }));
    setSelected([]);
  };

  // Ctrl+C ed Esc quando ci sono righe selezionate
  useEffect(() => {
    if (!selected.length) return;
    const onKey = (e: KeyboardEvent | globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelected([]);
        return;
      }
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'c') return;
      const winSel = window.getSelection()?.toString();
      if (winSel) return;
      e.preventDefault();
      void copySelectedLines();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const currentLineSpacing = formatLooks.length && formatLooks.every((l) => l.lineSpacing === formatLooks[0].lineSpacing) ? formatLooks[0].lineSpacing : undefined;

  return (
    <div className="flex flex-col gap-3">
      {/* Comandi della riga selezionata (anche per tablet) */}
      <div
        role="toolbar"
        aria-label="Comandi della riga"
        className="sticky top-0 z-20 flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface p-2 print:hidden"
      >
        <Tool onClick={addLine} label="Nuova riga">
          ＋
        </Tool>
        <Tool disabled={!toMove.length} onClick={() => shiftSelectedIndent(-1)} label="Rientro a sinistra">
          ⇤
        </Tool>
        <Tool disabled={!toMove.length} onClick={() => shiftSelectedIndent(1)} label="Rientro a destra">
          ⇥
        </Tool>
        <Tool disabled={!focused} onClick={insertGap} label="Spazio largo tra due gruppi di parole">
          ⇹
        </Tool>
        <Tool
          disabled={!focused}
          active={!part && focused?.kind === 'question'}
          onClick={toggleQuestion}
          label={part ? 'Trasforma in domanda solo la parte selezionata' : 'Segna come domanda'}
        >
          ( ? )
        </Tool>
        <Tool disabled={!focused} active={focused?.kind === 'title'} onClick={() => toggleKind('title')} label="Segna come titolo">
          T
        </Tool>
        <Tool disabled={!listTargets.length} active={allLines('bullet')} onClick={() => toggleLines('bullet')} label="Elenco puntato sulle righe selezionate">
          •
        </Tool>
        <Tool disabled={!listTargets.length} active={allLines('number')} onClick={() => toggleLines('number')} label="Elenco numerato sulle righe selezionate">
          1.
        </Tool>
        <Tool disabled={!toMove.length} onClick={() => moveBy(-1)} label="Sposta su le righe selezionate">
          ↑
        </Tool>
        <Tool disabled={!toMove.length} onClick={() => moveBy(1)} label="Sposta giù le righe selezionate">
          ↓
        </Tool>
        <Tool onClick={() => imageInput.current?.click()} label="Aggiungi un'immagine dal dispositivo">
          <IconImage size={16} className="mx-auto" />
        </Tool>
        <Tool
          disabled={!elements.length}
          active={elements.length > 0 && selected.length === elements.length}
          onClick={() => setSelected(selected.length === elements.length ? [] : elements.map((e) => e.id))}
          label="Seleziona tutte le righe (per copiarle, spostarle, eliminarle o cambiarne il formato)"
        >
          ☑
        </Tool>
        <Tool
          disabled={!elements.length}
          active={clipNotice === 'Copiato'}
          onClick={() => void copySelectedLines()}
          label={part ? 'Copia il testo selezionato' : selected.length ? 'Copia le righe selezionate' : 'Copia'}
        >
          <span className="inline-flex items-center gap-1 text-xs">
            <IconCopy size={15} />
            <span className="hidden sm:inline">Copia</span>
          </span>
        </Tool>
        <Tool
          disabled={!part && !selected.length && !focused}
          active={clipNotice === 'Tagliato'}
          onClick={() => void cutSelection()}
          label={part ? 'Taglia il testo selezionato' : 'Taglia'}
        >
          <span className="inline-flex items-center gap-1 text-xs">
            <IconScissors size={15} />
            <span className="hidden sm:inline">Taglia</span>
          </span>
        </Tool>
        <Tool
          active={clipNotice === 'Incollato'}
          onClick={() => void pasteFromClipboard()}
          label="Incolla"
        >
          <span className="inline-flex items-center gap-1 text-xs">
            <IconPaste size={15} />
            <span className="hidden sm:inline">Incolla</span>
          </span>
        </Tool>
        <Tool disabled={!selected.length && !focused} danger onClick={removeSelected} label="Elimina le righe selezionate">
          <IconTrash size={16} className="mx-auto" />
        </Tool>
        {/* Carattere, grassetto, corsivo, sottolineato, dimensione, allineamento, interlinea e colore delle righe scelte */}
        <span aria-hidden="true" className="mx-1 h-6 w-px bg-line" />
        <TextFormatBar looks={formatLooks} onChange={formatChange} onStepSize={formatStep} />
        <Dropdown
          label="Interlinea (spazio tra le righe)"
          trigger={<span className="text-xs font-semibold">↕ {currentLineSpacing ? String(currentLineSpacing).replace('.', ',') : '1,5'}</span>}
        >
          {(close) => (
            <div className="flex w-44 flex-col">
              {[
                { value: 1, label: '1 · Compatta' },
                { value: 1.5, label: '1,5 · Comoda' },
                { value: 2, label: '2 · Ampia' },
              ].map((opt) => (
                <MenuItem
                  key={opt.value}
                  active={currentLineSpacing === opt.value}
                  onClick={() => {
                    formatChange({ lineSpacing: opt.value });
                    close();
                  }}
                >
                  {opt.label}
                </MenuItem>
              ))}
              <MenuItem
                active={currentLineSpacing === undefined}
                onClick={() => {
                  formatChange({ lineSpacing: undefined });
                  close();
                }}
              >
                Normale (predefinita)
              </MenuItem>
            </div>
          )}
        </Dropdown>
        <span className="ml-auto flex items-center gap-1" aria-label="Dimensione del foglio">
          <Tool onClick={() => stepZoom(-1)} label="Rimpicciolisci il foglio">
            A−
          </Tool>
          <Tool onClick={() => stepZoom(1)} label="Ingrandisci il foglio">
            A+
          </Tool>
        </span>
        {selected.length > 0 && (
          <span className="ml-2 text-sm text-ink-soft">
            {selected.length} {selected.length === 1 ? 'riga selezionata' : 'righe selezionate'} ·{' '}
            <button type="button" className="underline" onClick={() => setSelected([])}>
              deseleziona
            </button>
          </span>
        )}
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-ink-soft" aria-live="polite">
            {formatScope === 'letters'
              ? 'Il formato vale per le lettere selezionate.'
              : formatScope === 'lines'
                ? `Il formato vale per ${selected.length === 1 ? 'la riga selezionata' : `le ${selected.length} righe selezionate`}.`
                : 'Il formato vale per tutto lo schema. Trascina con il mouse su più righe (o usa ⠿) per selezionarle, oppure evidenzia alcune parole.'}
          </p>
          {clipNotice && (
            <span role="status" aria-live="polite" className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent">
              {clipNotice}
            </span>
          )}
        </div>
        <input
          ref={imageInput}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void addImage(f);
            e.target.value = '';
          }}
        />
      </div>

      <div
        ref={container}
        style={{ ...PAGE_STYLE, backgroundColor: schema.background, printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}
        className={`schema-page mx-auto w-full max-w-[64rem] rounded-xl border border-line bg-surface py-8 pl-2 pr-6 shadow-sm print:max-w-none print:border-0 print:shadow-none ${sweeping ? 'select-none' : ''}`}
      >
        <div style={fontStyle(zoom)}>
          {elements.length === 0 && (
            <button type="button" onClick={addLine} className="w-full rounded-lg border-2 border-dashed border-line p-6 text-ink-soft hover:bg-surface-2">
              Pagina vuota: clicca qui per scrivere la prima riga, oppure scegli le parole dal testo originale.
            </button>
          )}
          {elements.map((el, i) => {
            const dragging = drag?.moved && drag.ids.includes(el.id);
            return (
              <div key={el.id} data-line-index={i} onPointerDown={(e) => onRowPointerDown(e, i)} className="relative">
                {drag?.moved && drag.target === i && <DropMarker />}
                <div className={`flex items-start rounded-md ${selected.includes(el.id) ? 'bg-accent-soft' : ''} ${dragging ? 'opacity-40' : ''}`}>
                  <button
                    type="button"
                    data-drag-handle="true"
                    aria-label="Trascina per spostare la riga; clic per selezionarla"
                    title="Trascina per spostare · clic per selezionare (Maiusc: intervallo, Ctrl: aggiungi)"
                    onPointerDown={(e) => onHandleDown(e, el.id)}
                    onPointerMove={onHandleMove}
                    onPointerUp={(e) => onHandleUp(e, el.id)}
                    onPointerCancel={() => setDrag(null)}
                    style={{ touchAction: 'none' }}
                    className="mt-0.5 flex h-8 w-7 shrink-0 cursor-grab items-center justify-center rounded text-ink-soft opacity-40 hover:bg-surface-2 hover:opacity-100 active:cursor-grabbing print:hidden"
                  >
                    ⠿
                  </button>
                  <div className="min-w-0 flex-1">
                    <Line el={el} marker={marker} prefix={markers.get(el.id) ?? ''} step={step}>
                      {el.kind === 'image' ? (
                        <button
                          type="button"
                          onClick={() => onFocusChange?.(el.id)}
                          className={`rounded-lg p-1 ${focusedId === el.id ? 'ring-2 ring-accent' : ''}`}
                          aria-label={`Immagine ${el.text}. Clicca per selezionarla`}
                        >
                          <img src={el.imageData} alt={el.text} className="max-h-60 rounded" />
                        </button>
                      ) : (
                        <LineInput
                          el={el}
                          step={step}
                          apply={apply}
                          onKeyDown={onKeyDown}
                          onFocus={() => {
                            if (selected.length) setSelected([]);
                            setSel(null);
                            onFocusChange?.(el.id);
                          }}
                          onSelect={(start, end) => setSel({ id: el.id, start, end })}
                          onShortcut={(key, start, end) => shortcut(el, key, start, end)}
                          selected={focusedId === el.id}
                        />
                      )}
                    </Line>
                  </div>
                </div>
              </div>
            );
          })}
          {drag?.moved && drag.target === elements.length && (
            <div className="relative h-2">
              <DropMarker />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function DropMarker() {
  return <div aria-hidden="true" className="pointer-events-none absolute -top-0.5 left-0 right-0 h-1 rounded bg-accent" />;
}

/** Una riga: rientro, segno davanti (pallino/numero) e, per Cornell, la colonna giusta. */
function Line({ el, marker, prefix, step, children }: { el: SchemaElement; marker: string; prefix: string; step: number; children: ReactNode }) {
  const indent = el.indent ?? 0;
  if (marker === 'cornell') {
    // Rientro 0 = colonna delle parole chiave; il resto = colonna degli appunti
    return (
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,7fr)] gap-3">
        <div className="min-w-0 border-r-2 border-line pr-2">{indent === 0 ? children : null}</div>
        <div className="min-w-0" style={indentStyle(Math.max(0, indent - 1), step)}>
          {indent > 0 ? children : null}
        </div>
      </div>
    );
  }
  return (
    <div className="flex min-w-0 items-start" style={marker === 'brace' ? undefined : indentStyle(indent, step)}>
      {marker === 'brace' &&
        Array.from({ length: indent }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            style={{ width: `${step}cqw` }}
            className="inline-block shrink-0 self-stretch rounded-l-xl border-l-2 border-accent/60"
          />
        ))}
      {prefix && (
        <span aria-hidden="true" className="mr-1 shrink-0 select-none pt-0.5 text-ink-soft">
          {prefix}
        </span>
      )}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

/**
 * Casella di una riga. La prima modifica dopo aver cliccato la riga crea un passo
 * di "annulla"; le successive no, così Annulla torna indietro di una riga intera
 * e non di una lettera alla volta.
 */
function LineInput({
  el,
  step,
  apply,
  onKeyDown,
  onFocus,
  onSelect,
  onShortcut,
  selected,
}: {
  el: SchemaElement;
  step: number;
  apply: Apply;
  onKeyDown: (e: KeyboardEvent<HTMLDivElement>, el: SchemaElement, range: { start: number; end: number }) => void;
  onFocus: () => void;
  onSelect: (start: number, end: number) => void;
  onShortcut: (key: 'bold' | 'italic' | 'underline', start: number, end: number) => void;
  selected: boolean;
}) {
  const pushedHistory = useRef(false);
  const { spellcheck, autoCorrect } = useSettings().settings;
  return (
    <RichLine
      editable
      unit="em"
      dataId={el.id}
      text={el.text}
      marks={el.marks}
      label={el.kind === 'question' ? 'Domanda' : 'Riga dello schema'}
      spellCheck={spellcheck}
      autoCorrect={autoCorrect ?? true}
      onFocus={() => {
        pushedHistory.current = false;
        onFocus();
      }}
      onChange={(text, marks) => {
        apply(updateRich(el.id, text, marks), { history: !pushedHistory.current });
        pushedHistory.current = true;
      }}
      onKeyDown={(e, range) => onKeyDown(e, el, range)}
      onSelect={onSelect}
      onShortcut={onShortcut}
      style={{ ...lineStyle(el.look, step), minHeight: 'calc(1em * var(--app-line-height) + 0.25rem)' }}
      className={`block w-full rounded-md border border-transparent bg-transparent px-1.5 py-0.5 leading-[var(--app-line-height)] hover:border-line focus:border-accent focus:bg-paper ${selected ? 'border-line' : ''} ${lookClasses(el.look)} ${lineTone(el)}`}
    />
  );
}

const lineTone = (el: SchemaElement) => (el.kind === 'question' ? 'text-question' : el.kind === 'title' ? 'text-[1.15em] font-semibold' : '');

/** Versione di sola lettura (anteprime): stessa impaginazione, niente caselle. */
function ReadOnlyPage({ schema }: { schema: StudySchema }) {
  const marker = getSchemaType(schema.schemaType).marker ?? 'none';
  const markers = lineMarkers(schema);
  const step = indentStep(schema.elements);
  return (
    <div style={{ ...PAGE_STYLE, backgroundColor: schema.background }} className="overflow-hidden rounded-xl border border-line bg-surface px-3 py-3">
      <div style={fontStyle(1)}>
        {schema.elements.length === 0 && <p className="text-ink-soft">(vuoto)</p>}
        {schema.elements.map((el) => (
          <Line key={el.id} el={el} marker={marker} prefix={markers.get(el.id) ?? ''} step={step}>
            {el.kind === 'image' ? (
              <img src={el.imageData} alt={el.text} className="max-h-40 max-w-full rounded" />
            ) : (
              <RichLine
                unit="em"
                text={el.text}
                marks={el.marks}
                style={lineStyle(el.look, step)}
                className={`px-1 py-0.5 ${lookClasses(el.look)} ${lineTone(el)}`}
              />
            )}
          </Line>
        ))}
      </div>
    </div>
  );
}

function Tool({
  children,
  onClick,
  label,
  disabled,
  active,
  danger,
}: {
  children: ReactNode;
  onClick: () => void;
  label: string;
  disabled?: boolean;
  active?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      // mousedown: il pulsante non ruba il cursore alla riga
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`min-h-9 min-w-9 rounded-lg border px-2 font-semibold disabled:opacity-40 ${active ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface hover:bg-surface-2'} ${danger ? 'text-danger' : ''}`}
    >
      {children}
    </button>
  );
}
