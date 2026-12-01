/**
 * EDITOR DI TABELLA
 * -----------------
 * Per tabelle di confronto e griglie per categorie. Ogni cella è un elemento
 * dello schema con la sua riga e colonna; la prima riga sono le intestazioni.
 * Si scrive direttamente nelle celle; righe e colonne si aggiungono e tolgono con i pulsanti.
 * La barra "Testo" cambia le lettere selezionate nella cella o, senza selezione, tutta la tabella.
 */
import { useRef, useState, type CSSProperties } from 'react';
import { RichLine } from './RichLine';
import { markPatch, selectionLooks, setOffsets } from '../../services/rich-text';
import { fontCss } from '../../domain/fonts';
import { useSettings } from '../../hooks/useSettings';
import { stepFontSizes, TextFormatBar } from './controls';
import type { Cell as CellPos, Look, SchemaElement, StudySchema, TextMark } from '../../domain/study-schema';
import { cellElement, insertTableLine, removeTableLine, setCellRich, setLookMany, styleRange, tableSize, type Recipe } from '../../services/schema-ops';

const escId = (id: string) => (typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(id) : id.replace(/["\\]/g, '\\$&'));

type Apply = (recipe: Recipe, options?: { history?: boolean }) => void;

export function TableEditor({ schema, apply, readOnly = false }: { schema: StudySchema; apply?: Apply; readOnly?: boolean }) {
  const { rows, cols } = tableSize(schema);
  const editable = !readOnly && !!apply;
  /** La cella in cui si sta scrivendo: la barra "Testo" agisce su quella. */
  const [focus, setFocus] = useState<CellPos | null>(null);
  const focusedEl = focus ? cellElement(schema, focus) : undefined;
  const [sel, setSel] = useState<{ start: number; end: number } | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const part =
    focusedEl && sel && sel.end > sel.start
      ? { el: focusedEl, start: Math.min(sel.start, focusedEl.text.length), end: Math.min(sel.end, focusedEl.text.length) }
      : null;
  // Senza lettere selezionate la barra "Testo" vale per TUTTE le celle (come se fosse già tutto selezionato)
  const cells = schema.elements.filter((e) => e.cell && e.kind !== 'image');
  const looks = part ? selectionLooks(part.el.look, part.el.text, part.el.marks, part.start, part.end) : cells.map((e) => e.look ?? {});
  const format = (patch: Partial<Look>) => {
    if (!apply) return;
    if (!part) {
      apply(
        setLookMany(
          cells.map((e) => e.id),
          patch,
        ),
      );
      return;
    }
    const { align, ...rest } = patch;
    apply((d) => {
      if ('align' in patch) setLookMany([part.el.id], { align })(d);
      if (Object.keys(rest).length) styleRange(part.el.id, part.start, part.end, markPatch(part.el.look, rest))(d);
    });
    // La selezione torna visibile nella cella (anche dopo aver usato un menu)
    requestAnimationFrame(() => {
      const box = tableRef.current?.querySelector<HTMLElement>(`[role="textbox"][data-id="${escId(part.el.id)}"]`);
      if (!box) return;
      box.focus();
      setOffsets(box, part.start, part.end);
    });
  };
  const shortcut = (el: SchemaElement | undefined, key: 'bold' | 'italic' | 'underline', start: number, end: number) => {
    if (!apply || !el) return;
    if (start === end) apply(setLookMany([el.id], { [key]: el.look?.[key] ? undefined : true }));
    else apply(styleRange(el.id, start, end, markPatch(el.look, { [key]: !selectionLooks(el.look, el.text, el.marks, start, end).every((l) => !!l[key]) })));
  };
  return (
    <div className="flex flex-col gap-3">
      {editable && (
        <div role="toolbar" aria-label="Comandi della tabella" className="flex flex-wrap items-start gap-1 rounded-xl border border-line bg-surface p-2 print:hidden">
          <button
            type="button"
            className="min-h-9 rounded-lg border border-line bg-surface px-2 text-sm font-semibold hover:bg-surface-2"
            onClick={() => apply(insertTableLine('row', rows))}
          >
            ＋ Riga
          </button>
          <button
            type="button"
            className="min-h-9 rounded-lg border border-line bg-surface px-2 text-sm font-semibold hover:bg-surface-2"
            onClick={() => apply(insertTableLine('col', cols))}
          >
            ＋ Colonna
          </button>
          <span aria-hidden="true" className="mx-1 h-6 w-px self-center bg-line" />
          <div className="flex flex-col gap-1">
            <TextFormatBar
              looks={looks}
              onChange={format}
              onStepSize={
                part
                  ? undefined
                  : (delta) =>
                      apply(
                        stepFontSizes(
                          cells.map((e) => e.id),
                          delta,
                        ),
                      )
              }
            />
            <p className="mt-1 text-xs text-ink-soft" aria-live="polite">
              {part ? 'Il formato vale per le lettere selezionate.' : 'Il formato vale per tutta la tabella. Seleziona alcune parole per cambiare solo quelle.'}
            </p>
          </div>
        </div>
      )}
      <div ref={tableRef} className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full border-collapse">
          <tbody>
            {Array.from({ length: rows }, (_, row) => (
              <tr key={row} className={row === 0 ? 'bg-accent-soft font-semibold' : ''}>
                {Array.from({ length: cols }, (_, col) => {
                  const el = cellElement(schema, { row, col });
                  return (
                    <td key={col} className="min-w-40 border border-line align-top">
                      {editable ? (
                        <Cell
                          el={el}
                          onFocus={() => {
                            setFocus({ row, col });
                            setSel(null);
                          }}
                          onSelect={(start, end) => setSel({ start, end })}
                          onShortcut={(key, start, end) => shortcut(el, key, start, end)}
                          onChange={(text, marks, first) => apply(setCellRich({ row, col }, text, marks), { history: first })}
                          label={`Riga ${row + 1}, colonna ${col + 1}`}
                        />
                      ) : (
                        <RichLine text={el?.text ?? ''} marks={el?.marks} style={cellStyle(el?.look)} className={`p-2 ${cellClasses(el?.look)}`} />
                      )}
                    </td>
                  );
                })}
                {editable && (
                  <td className="w-10 border border-line text-center print:hidden">
                    <button
                      type="button"
                      aria-label={`Elimina la riga ${row + 1}`}
                      className="p-2 text-danger"
                      onClick={() => apply(removeTableLine('row', row))}
                    >
                      🗑
                    </button>
                  </td>
                )}
              </tr>
            ))}
            {editable && (
              <tr className="print:hidden">
                {Array.from({ length: cols }, (_, col) => (
                  <td key={col} className="border border-line text-center">
                    <button
                      type="button"
                      aria-label={`Elimina la colonna ${col + 1}`}
                      className="p-2 text-sm text-danger"
                      onClick={() => apply(removeTableLine('col', col))}
                    >
                      🗑 colonna
                    </button>
                  </td>
                ))}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const cellStyle = (look?: Look): CSSProperties => ({
  fontFamily: fontCss(look?.font),
  fontSize: look?.fontSize,
  color: look?.textColor,
  textAlign: look?.align,
});
const cellClasses = (look?: Look) => `${look?.bold ? 'font-bold' : ''} ${look?.italic ? 'italic' : ''} ${look?.underline ? 'underline' : ''}`;

/**
 * Cella modificabile: il testo (con i formati delle lettere) si salva mentre si scrive;
 * la prima modifica dopo essere entrati nella cella crea un passo di "annulla".
 */
function Cell({
  el,
  onChange,
  label,
  onFocus,
  onSelect,
  onShortcut,
}: {
  el?: SchemaElement;
  onChange: (text: string, marks: TextMark[], first: boolean) => void;
  label: string;
  onFocus: () => void;
  onSelect: (start: number, end: number) => void;
  onShortcut: (key: 'bold' | 'italic' | 'underline', start: number, end: number) => void;
}) {
  const typed = useRef(false);
  const { spellcheck, autoCorrect } = useSettings().settings;
  return (
    <RichLine
      editable
      dataId={el?.id}
      text={el?.text ?? ''}
      marks={el?.marks}
      label={label}
      spellCheck={spellcheck}
      autoCorrect={autoCorrect ?? true}
      onFocus={() => {
        typed.current = false;
        onFocus();
      }}
      onChange={(text, marks) => {
        onChange(text, marks, !typed.current);
        typed.current = true;
      }}
      onSelect={onSelect}
      onShortcut={onShortcut}
      style={{ ...cellStyle(el?.look), minHeight: '3.5em' }}
      className={`block w-full bg-transparent p-2 focus:bg-paper ${cellClasses(el?.look)}`}
    />
  );
}
