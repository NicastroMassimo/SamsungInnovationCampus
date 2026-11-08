/**
 * VISTA 1 — GRIGLIA "STILE MARIA"
 * --------------------------------
 *   Ancora (sx)  |  Concetto + simboli (centro)  |  operatore  |  Conseguenza o (Domanda-trigger?) (dx)
 *
 * Ogni cella si modifica con un clic. I pulsanti −/+ cambiano la quantità di
 * testo della cella; [?] trasforma la risposta in domanda-trigger; 👁 svela la risposta.
 */
import { LOGICAL_OPERATORS, type MariaRow, type MariaSubRow, type StudyBlock } from '../../domain/study-schema';
import {
  addSubRow,
  editCellText,
  removeSubRow,
  setOperator,
  setRevealed,
  stepCellLevel,
  toggleTriggerQuestion,
  type CellRef,
} from '../../services/schema-service';
import { EditableText } from '../common/EditableText';
import { GranularityControl } from '../common/GranularityControl';
import type { ViewProps } from './view-props';

/** Colonne della griglia: ancora | concetto | operatore | target | azioni */
// Tablet verticale (md): l'ancora va sopra, le altre 4 colonne sotto.
// Schermo largo (lg): tutte e 5 le colonne sulla stessa riga.
const GRID_COLS =
  'md:grid-cols-[minmax(10rem,2fr)_4.75rem_minmax(9rem,1.6fr)_2.75rem] lg:grid-cols-[minmax(7rem,1fr)_minmax(12rem,2.2fr)_4.75rem_minmax(11rem,1.8fr)_2.75rem]';

export function MariaGridView({ schema, apply, activeStudyMode }: ViewProps) {
  return (
    <div className="mx-auto max-w-6xl">
      {/* Intestazione colonne (nascosta su schermi stretti) */}
      <div
        className={`sticky top-0 z-10 hidden gap-3 border-b-2 border-line bg-paper px-4 py-2 text-sm font-semibold uppercase tracking-wide text-ink-soft lg:grid ${GRID_COLS}`}
      >
        <span>Ancora</span>
        <span>Concetto</span>
        <span className="text-center">Simbolo</span>
        <span>Conseguenza / Domanda</span>
        <span className="sr-only">Azioni</span>
      </div>

      <ol className="mt-3 flex flex-col gap-5">
        {schema.blocks.map((block) => (
          <li key={block.id} className="rounded-xl border border-line bg-surface">
            <Row block={block} row={block.mariaRow} apply={apply} activeStudyMode={activeStudyMode} />
            {block.mariaRow.subRows.map((sub, i) => (
              <Row key={i} block={block} row={sub} subRow={i} apply={apply} activeStudyMode={activeStudyMode} />
            ))}
            <div className="flex flex-wrap items-center gap-3 border-t border-line/60 px-4 py-2">
              <button
                type="button"
                onClick={() => apply(addSubRow(block.id))}
                className="rounded-md px-2 py-1 text-sm font-semibold text-accent hover:bg-surface-2"
              >
                + Aggiungi sotto-riga
              </button>
              <details className="text-sm text-ink-soft">
                <summary className="cursor-pointer rounded-md px-2 py-1 hover:bg-surface-2">Testo originale</summary>
                <p className="mt-1 max-w-prose px-2 pb-2 text-ink">{block.sourceParagraph}</p>
              </details>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

interface RowProps {
  block: StudyBlock;
  row: MariaRow | MariaSubRow;
  subRow?: number;
  apply: ViewProps['apply'];
  activeStudyMode: boolean;
}

function Row({ block, row, subRow, apply, activeStudyMode }: RowProps) {
  const isSub = subRow !== undefined;
  const ref = (kind: 'anchor' | 'center' | 'answer' | 'question'): CellRef => ({ kind, blockId: block.id, subRow });
  const target = row.rightTarget;
  const showAnswer = !target.isTriggerQuestion || target.isRevealed || !activeStudyMode;
  const rowLabel = `blocco ${block.order}${isSub ? `, sotto-riga ${subRow + 1}` : ''}`;

  return (
    <div className={`grid grid-cols-1 items-start gap-2 px-4 py-3 md:gap-3 ${GRID_COLS} ${isSub ? 'border-t border-dashed border-line/70' : ''}`}>
      {/* Colonna 1: Ancora */}
      <div className={`rounded-lg md:col-span-4 lg:col-span-1 ${isSub ? 'lg:pl-4' : 'bg-anchor'}`}>
        {isSub && !row.leftAnchor ? (
          <div className="flex items-center gap-1 text-ink-soft">
            <span aria-hidden="true" className="pl-2">
              ↳
            </span>
            <EditableText label={`Ancora ${rowLabel}`} value="" placeholder="(ancora)" onSave={(v) => apply(editCellText(ref('anchor'), v))} />
          </div>
        ) : (
          <EditableText
            label={`Ancora ${rowLabel}`}
            value={row.leftAnchor ?? ''}
            onSave={(v) => apply(editCellText(ref('anchor'), v))}
            className={`font-semibold ${isSub ? 'text-ink' : 'text-anchor-ink'} text-lg`}
          />
        )}
      </div>

      {/* Colonna 2: Concetto centrale */}
      <div className="flex flex-wrap items-start gap-x-2">
        <EditableText
          label={`Concetto ${rowLabel}`}
          value={row.centerConcept.variants[row.centerConcept.activeLevel]}
          onSave={(v) => apply(editCellText(ref('center'), v))}
          className="text-lg"
          wrapperClassName="min-w-0 flex-1 basis-40"
        />
        <div className="ml-auto shrink-0 pt-1">
          <GranularityControl level={row.centerConcept.activeLevel} onStep={(d) => apply(stepCellLevel(ref('center'), d))} />
        </div>
      </div>

      {/* Colonna 3: Operatore logico */}
      <div className="flex md:justify-center">
        <label className="sr-only" htmlFor={`op-${block.id}-${subRow ?? 'main'}`}>
          Simbolo {rowLabel}
        </label>
        <select
          id={`op-${block.id}-${subRow ?? 'main'}`}
          value={row.logicalOperator}
          onChange={(e) => apply(setOperator(block.id, e.target.value, subRow))}
          className="h-10 w-14 cursor-pointer rounded-lg border border-line bg-surface-2 text-center text-xl font-semibold text-accent"
          title="Cambia simbolo"
        >
          {[...new Set([...LOGICAL_OPERATORS, row.logicalOperator])].map((op) => (
            <option key={op} value={op}>
              {op}
            </option>
          ))}
        </select>
      </div>

      {/* Colonna 4: Conseguenza / Domanda-trigger */}
      <div className={`rounded-lg ${target.isTriggerQuestion ? 'bg-target' : ''}`}>
        {target.isTriggerQuestion && (
          <div className="flex items-center gap-1">
            <EditableText
              label={`Domanda-trigger ${rowLabel}`}
              value={target.questionText}
              onSave={(v) => apply(editCellText(ref('question'), v))}
              className="font-semibold text-question"
            />
            {activeStudyMode && (
              <button
                type="button"
                onClick={() => apply(setRevealed(ref('answer'), !target.isRevealed), { history: false })}
                aria-pressed={target.isRevealed}
                aria-label={target.isRevealed ? 'Nascondi la risposta' : 'Svela la risposta'}
                title={target.isRevealed ? 'Nascondi la risposta' : 'Svela la risposta'}
                className="shrink-0 rounded-md px-2 py-1 text-lg hover:bg-surface-2"
              >
                {target.isRevealed ? '🙈' : '👁️'}
              </button>
            )}
          </div>
        )}
        {showAnswer ? (
          <div className="flex flex-wrap items-start gap-x-2">
            <EditableText
              label={`Risposta ${rowLabel}`}
              value={target.answerVariants[target.activeLevel]}
              onSave={(v) => apply(editCellText(ref('answer'), v))}
              wrapperClassName="min-w-0 flex-1 basis-32"
            />
            <div className="ml-auto shrink-0 pt-1">
              <GranularityControl level={target.activeLevel} onStep={(d) => apply(stepCellLevel(ref('answer'), d))} />
            </div>
          </div>
        ) : (
          <p className="px-2 pb-1 text-sm text-ink-soft">Prova a rispondere a voce, poi premi 👁️</p>
        )}
      </div>

      {/* Colonna 5: Azioni */}
      <div className="flex gap-1 md:flex-col">
        <button
          type="button"
          onClick={() => apply(toggleTriggerQuestion(block.id, subRow))}
          aria-pressed={target.isTriggerQuestion}
          title={target.isTriggerQuestion ? 'Mostra risposta esplicita' : 'Trasforma in domanda-trigger'}
          aria-label={target.isTriggerQuestion ? 'Trasforma in risposta esplicita' : 'Trasforma in domanda-trigger'}
          className={`h-9 w-9 rounded-md border text-base font-bold ${target.isTriggerQuestion ? 'border-question bg-target text-question' : 'border-line bg-surface text-ink-soft'} hover:bg-surface-2`}
        >
          ?
        </button>
        {isSub && (
          <button
            type="button"
            onClick={() => apply(removeSubRow(block.id, subRow))}
            title="Elimina sotto-riga"
            aria-label={`Elimina ${rowLabel}`}
            className="h-9 w-9 rounded-md border border-line bg-surface text-danger hover:bg-surface-2"
          >
            ✕
          </button>
        )}
      </div>
    </div>
  );
}
