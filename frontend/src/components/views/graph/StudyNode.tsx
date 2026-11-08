/**
 * Nodo personalizzato di React Flow: è un vero componente HTML, quindi dentro
 * possiamo modificare il testo, usare −/+ e il pulsante 👁️ come nella griglia.
 * La classe "nodrag" impedisce che cliccare un pulsante trascini il nodo.
 */
import { createContext, memo, useContext } from 'react';
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react';
import type { GraphNode } from '../../../domain/study-schema';
import { editCellText, removeNodes, setRevealed, stepCellLevel, type Recipe } from '../../../services/schema-service';
import { EditableText } from '../../common/EditableText';
import { GranularityControl } from '../../common/GranularityControl';

export type StudyNodeData = { blockId: string; node: GraphNode; blockOrder: number };
export type StudyFlowNode = Node<StudyNodeData, 'study'>;

/** Il contesto evita di passare `apply` dentro i dati di ogni nodo. */
export const GraphEditorContext = createContext<{
  apply: (recipe: Recipe, options?: { history?: boolean }) => void;
  activeStudyMode: boolean;
} | null>(null);

const KIND_STYLE: Record<string, string> = {
  anchor: 'border-accent bg-anchor text-anchor-ink',
  concept: 'border-line bg-surface text-ink',
  question: 'border-question border-dashed bg-target text-ink',
};

function StudyNodeComponent({ data, selected }: NodeProps<StudyFlowNode>) {
  const ctx = useContext(GraphEditorContext);
  if (!ctx) return null;
  const { apply, activeStudyMode } = ctx;
  const { blockId, node } = data;
  const ref = { kind: 'node' as const, blockId, nodeId: node.id };
  const isQuestion = node.kind === 'question';
  const showText = !isQuestion || node.isRevealed || !activeStudyMode;

  return (
    <div
      className={`group relative w-60 rounded-xl border-2 p-2 shadow-sm ${KIND_STYLE[node.kind] ?? KIND_STYLE.concept} ${selected ? 'ring-4 ring-accent/40' : ''}`}
    >
      <Handle type="target" position={Position.Left} />
      {/* Elimina il nodo (e le sue frecce). Sempre visibile su tablet, al passaggio del mouse su PC. */}
      <button
        type="button"
        onClick={() => apply(removeNodes(blockId, [node.id]))}
        aria-label={`Elimina il nodo “${node.variants[node.activeLevel] || node.questionText || 'vuoto'}”`}
        title="Elimina questo nodo"
        className={`nodrag absolute -right-3 -top-3 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-line bg-surface text-sm font-bold text-danger shadow hover:bg-surface-2 focus:opacity-100 ${
          selected ? 'opacity-100' : 'opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100'
        }`}
      >
        ✕
      </button>
      {isQuestion && (
        <div className="flex items-center gap-1">
          <EditableText
            label="Domanda-trigger"
            value={node.questionText ?? ''}
            onSave={(v) =>
              apply((d) => {
                const n = d.blocks.find((b) => b.id === blockId)?.graphRepresentation.nodes.find((x) => x.id === node.id);
                if (n) n.questionText = v;
              })
            }
            className="nodrag font-semibold text-question"
          />
          {activeStudyMode && (
            <button
              type="button"
              className="nodrag shrink-0 rounded-md px-1.5 py-0.5 text-lg hover:bg-surface-2"
              onClick={() => apply(setRevealed(ref, !node.isRevealed), { history: false })}
              aria-label={node.isRevealed ? 'Nascondi la risposta' : 'Svela la risposta'}
              aria-pressed={!!node.isRevealed}
            >
              {node.isRevealed ? '🙈' : '👁️'}
            </button>
          )}
        </div>
      )}
      {showText ? (
        <EditableText
          label={`Nodo ${node.kind}`}
          value={node.variants[node.activeLevel]}
          onSave={(v) => apply(editCellText(ref, v))}
          className={`nodrag ${node.kind === 'anchor' ? 'text-lg font-semibold' : ''}`}
        />
      ) : (
        <p className="px-2 text-sm text-ink-soft">Rispondi a voce, poi premi 👁️</p>
      )}
      {showText && (
        <div className="mt-1 flex justify-end">
          <GranularityControl level={node.activeLevel} onStep={(d) => apply(stepCellLevel(ref, d))} compact />
        </div>
      )}
      <Handle type="source" position={Position.Right} />
    </div>
  );
}

export const StudyNode = memo(StudyNodeComponent);
