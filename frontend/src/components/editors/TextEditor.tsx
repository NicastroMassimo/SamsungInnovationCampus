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
import { getSchemaType } from '../../domain/catalog';
import type { SchemaElement, StudySchema } from '../../domain/study-schema';
import { insertLine, mergeWithPrevious, moveLines, newId, removeElement, shiftIndent, splitLine, updateElement, type Recipe } from '../../services/schema-ops';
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
const TAB_STYLE: CSSProperties = { tabSize: `${INDENT_CQW}cqw` } as CSSProperties;
const indentStyle = (steps: number): CSSProperties => ({ paddingLeft: `${steps * INDENT_CQW}cqw` });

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
  const [pendingFocus, setPendingFocus] = useState<{ id: string; caret: number } | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [zoom, stepZoom] = useZoom();
  const anchor = useRef<string | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const imageInput = useRef<HTMLInputElement>(null);

  // Dopo una modifica che crea o toglie righe, porta il cursore dove serve
  useEffect(() => {
    if (!pendingFocus) return;
    const el = container.current?.querySelector<HTMLTextAreaElement>(`textarea[data-id="${pendingFocus.id}"]`);
    if (el) {
      el.focus();
      el.setSelectionRange(pendingFocus.caret, pendingFocus.caret);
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

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>, el: SchemaElement) => {
    const ta = e.currentTarget;
    const caret = ta.selectionStart;
    const noSelection = ta.selectionStart === ta.selectionEnd;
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
          created.text = marker + created.text;
        }
      });
      setPendingFocus({ id, caret: marker.length });
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) apply(shiftIndent(el.id, -1));
      else if (caret === 0 && noSelection) apply(shiftIndent(el.id, 1));
      else {
        apply(updateElement(el.id, { text: `${el.text.slice(0, caret)}\t${el.text.slice(ta.selectionEnd)}` }));
        setPendingFocus({ id: el.id, caret: caret + 1 });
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
    } else if (e.key === 'ArrowDown' && caret === ta.value.length && i < elements.length - 1) {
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

  const focused = focusedId ? elements.find((e) => e.id === focusedId) : undefined;
  /** Le frecce ↑ ↓ della barra spostano la selezione; senza selezione, la riga dove si scrive. */
  const toMove = selected.length ? elements.filter((e) => selected.includes(e.id)).map((e) => e.id) : focused ? [focused.id] : [];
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
    const joined = toggleList(listTargets.map((e) => e.text || ' ').join('\n'), kind).split('\n');
    apply((d) => listTargets.forEach((e, i) => updateElement(e.id, { text: joined[i].trimEnd() })(d)));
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
  const insertGap = () => {
    if (!focused) return;
    const ta = container.current?.querySelector<HTMLTextAreaElement>(`textarea[data-id="${focused.id}"]`);
    const caret = ta?.selectionStart ?? focused.text.length;
    apply(updateElement(focused.id, { text: `${focused.text.slice(0, caret)}\t${focused.text.slice(caret)}` }));
    setPendingFocus({ id: focused.id, caret: caret + 1 });
  };
  const removeSelected = () => {
    const ids = selected.length ? selected : focused ? [focused.id] : [];
    ids.forEach((id, i) => apply(removeElement(id), { history: i === 0 }));
    setSelected([]);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Comandi della riga selezionata (anche per tablet) */}
      <div
        role="toolbar"
        aria-label="Comandi della riga"
        className="sticky top-0 z-20 flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface p-2 print:hidden"
      >
        <Tool onClick={addLine} label="Nuova riga">
          ＋ Riga
        </Tool>
        <Tool disabled={!focused} onClick={() => focused && apply(shiftIndent(focused.id, -1))} label="Rientro a sinistra">
          ⇤
        </Tool>
        <Tool disabled={!focused} onClick={() => focused && apply(shiftIndent(focused.id, 1))} label="Rientro a destra">
          ⇥
        </Tool>
        <Tool disabled={!focused} onClick={insertGap} label="Spazio largo tra due gruppi di parole">
          ⇹ Spazio
        </Tool>
        <Tool disabled={!focused} active={focused?.kind === 'question'} onClick={() => toggleKind('question')} label="Segna come domanda">
          ( ? )
        </Tool>
        <Tool disabled={!focused} active={focused?.kind === 'title'} onClick={() => toggleKind('title')} label="Segna come titolo">
          Titolo
        </Tool>
        <Tool disabled={!listTargets.length} active={allLines('bullet')} onClick={() => toggleLines('bullet')} label="Elenco puntato sulle righe selezionate">
          • Elenco
        </Tool>
        <Tool disabled={!listTargets.length} active={allLines('number')} onClick={() => toggleLines('number')} label="Elenco numerato sulle righe selezionate">
          1. Numerato
        </Tool>
        <Tool disabled={!toMove.length} onClick={() => moveBy(-1)} label="Sposta su le righe selezionate">
          ↑
        </Tool>
        <Tool disabled={!toMove.length} onClick={() => moveBy(1)} label="Sposta giù le righe selezionate">
          ↓
        </Tool>
        <Tool onClick={() => imageInput.current?.click()} label="Aggiungi un'immagine dal dispositivo">
          🖼 Immagine
        </Tool>
        <Tool disabled={!selected.length && !focused} danger onClick={removeSelected} label="Elimina le righe selezionate">
          🗑
        </Tool>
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
        <input
          ref={imageInput}
          type="file"
          accept="image/*"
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
        style={{ ...PAGE_STYLE, background: schema.background, printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' }}
        className="schema-page mx-auto w-full max-w-[64rem] rounded-xl border border-line bg-surface py-8 pl-2 pr-6 shadow-sm print:max-w-none print:border-0 print:shadow-none"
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
              <div key={el.id} data-line-index={i} className="relative">
                {drag?.moved && drag.target === i && <DropMarker />}
                <div className={`flex items-start rounded-md ${selected.includes(el.id) ? 'bg-accent-soft' : ''} ${dragging ? 'opacity-40' : ''}`}>
                  <button
                    type="button"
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
                    <Line el={el} marker={marker} prefix={markers.get(el.id) ?? ''}>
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
                        <LineInput el={el} apply={apply} onKeyDown={onKeyDown} onFocus={() => onFocusChange?.(el.id)} selected={focusedId === el.id} />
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
function Line({ el, marker, prefix, children }: { el: SchemaElement; marker: string; prefix: string; children: ReactNode }) {
  const indent = el.indent ?? 0;
  if (marker === 'cornell') {
    // Rientro 0 = colonna delle parole chiave; il resto = colonna degli appunti
    return (
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,7fr)] gap-3">
        <div className="min-w-0 border-r-2 border-line pr-2">{indent === 0 ? children : null}</div>
        <div className="min-w-0" style={indentStyle(Math.max(0, indent - 1))}>
          {indent > 0 ? children : null}
        </div>
      </div>
    );
  }
  return (
    <div className="flex min-w-0 items-start" style={marker === 'brace' ? undefined : indentStyle(indent)}>
      {marker === 'brace' &&
        Array.from({ length: indent }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            style={{ width: `${INDENT_CQW}cqw` }}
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
  apply,
  onKeyDown,
  onFocus,
  selected,
}: {
  el: SchemaElement;
  apply: Apply;
  onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>, el: SchemaElement) => void;
  onFocus: () => void;
  selected: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const pushedHistory = useRef(false);
  useEffect(() => {
    if (ref.current) autoResize(ref.current);
  }, [el.text]);
  // Se la larghezza della pagina cambia (es. "Nascondi testo"), le righe vanno a capo in modo diverso
  useEffect(() => {
    const ta = ref.current;
    if (!ta || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => autoResize(ta));
    observer.observe(ta);
    return () => observer.disconnect();
  }, []);
  const tone = el.kind === 'question' ? 'text-question' : el.kind === 'title' ? 'text-[1.15em] font-semibold' : '';
  return (
    <textarea
      ref={ref}
      data-id={el.id}
      rows={1}
      value={el.text}
      aria-label={el.kind === 'question' ? 'Domanda' : 'Riga dello schema'}
      onFocus={() => {
        pushedHistory.current = false;
        onFocus();
      }}
      onChange={(e) => {
        apply(updateElement(el.id, { text: e.target.value }), { history: !pushedHistory.current });
        pushedHistory.current = true;
      }}
      onKeyDown={(e) => onKeyDown(e, el)}
      spellCheck={false}
      style={TAB_STYLE}
      className={`block w-full resize-none overflow-hidden rounded-md border border-transparent bg-transparent px-1.5 py-0.5 leading-[var(--app-line-height)] outline-none hover:border-line focus:border-accent focus:bg-paper ${selected ? 'border-line' : ''} ${el.look?.bold ? 'font-semibold' : ''} ${el.look?.italic ? 'italic' : ''} ${el.look?.underline ? 'underline' : ''} ${tone}`}
    />
  );
}

/** Versione di sola lettura (anteprime): stessa impaginazione, niente caselle. */
function ReadOnlyPage({ schema }: { schema: StudySchema }) {
  const marker = getSchemaType(schema.schemaType).marker ?? 'none';
  const markers = lineMarkers(schema);
  return (
    <div style={{ ...PAGE_STYLE, background: schema.background }} className="overflow-hidden rounded-xl border border-line bg-surface px-3 py-3">
      <div style={fontStyle(1)}>
        {schema.elements.length === 0 && <p className="text-ink-soft">(vuoto)</p>}
        {schema.elements.map((el) => (
          <Line key={el.id} el={el} marker={marker} prefix={markers.get(el.id) ?? ''}>
            {el.kind === 'image' ? (
              <img src={el.imageData} alt={el.text} className="max-h-40 max-w-full rounded" />
            ) : (
              <p
                style={TAB_STYLE}
                className={`whitespace-pre-wrap break-words px-1 py-0.5 ${el.kind === 'question' ? 'text-question' : el.kind === 'title' ? 'font-semibold' : ''}`}
              >
                {el.text}
              </p>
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
      className={`min-h-10 min-w-10 rounded-lg border px-3 font-semibold disabled:opacity-40 ${active ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface hover:bg-surface-2'} ${danger ? 'text-danger' : ''}`}
    >
      {children}
    </button>
  );
}

function autoResize(el: HTMLTextAreaElement) {
  el.style.height = 'auto';
  el.style.height = `${el.scrollHeight}px`;
}
