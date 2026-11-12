/**
 * EDITOR DI TABELLA
 * -----------------
 * Per tabelle di confronto e griglie per categorie. Ogni cella è un elemento
 * dello schema con la sua riga e colonna; la prima riga sono le intestazioni.
 * Si scrive direttamente nelle celle; righe e colonne si aggiungono e tolgono con i pulsanti.
 */
import { useEffect, useState } from 'react';
import type { StudySchema } from '../../domain/study-schema';
import { cellElement, insertTableLine, removeTableLine, setCellText, tableSize, type Recipe } from '../../services/schema-ops';

type Apply = (recipe: Recipe, options?: { history?: boolean }) => void;

export function TableEditor({ schema, apply, readOnly = false }: { schema: StudySchema; apply?: Apply; readOnly?: boolean }) {
  const { rows, cols } = tableSize(schema);
  const editable = !readOnly && !!apply;
  return (
    <div className="flex flex-col gap-3">
      {editable && (
        <div className="flex flex-wrap gap-2 print:hidden">
          <button
            type="button"
            className="min-h-10 rounded-lg border border-line bg-surface px-3 font-semibold hover:bg-surface-2"
            onClick={() => apply(insertTableLine('row', rows))}
          >
            ＋ Riga
          </button>
          <button
            type="button"
            className="min-h-10 rounded-lg border border-line bg-surface px-3 font-semibold hover:bg-surface-2"
            onClick={() => apply(insertTableLine('col', cols))}
          >
            ＋ Colonna
          </button>
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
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
                          value={el?.text.trim() ?? ''}
                          onCommit={(text) => apply(setCellText({ row, col }, text))}
                          label={`Riga ${row + 1}, colonna ${col + 1}`}
                        />
                      ) : (
                        <p className="whitespace-pre-wrap p-2">{el?.text.trim()}</p>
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

/** Cella modificabile: il testo si salva quando si esce dalla cella. */
function Cell({ value, onCommit, label }: { value: string; onCommit: (text: string) => void; label: string }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <textarea
      aria-label={label}
      value={draft}
      rows={2}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => draft !== value && onCommit(draft)}
      className="block w-full resize-y bg-transparent p-2 outline-none focus:bg-paper"
    />
  );
}
