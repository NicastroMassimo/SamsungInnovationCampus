/**
 * VISTA 3 — MAPPA CONCETTUALE A NODI (@xyflow/react)
 * ---------------------------------------------------
 * - Trascina i nodi per spostarli (la posizione si salva quando li lasci).
 * - Tira una freccia dal pallino destro di un nodo al sinistro di un altro.
 * - Per eliminare: ✕ sul nodo, "🗑 Elimina selezionati", "Elimina freccia" nel riquadro
 *   dell'etichetta, oppure seleziona e premi Canc (o Backspace).
 * - Pulsante "🏷 Etichetta freccia" (o clic su una freccia) per scriverne l'etichetta.
 *
 * Ogni blocco ha il suo grafo: in React Flow gli id diventano "blocco::nodo"
 * per non confondere nodi con lo stesso id in blocchi diversi.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Controls, MarkerType, MiniMap, Panel, ReactFlow, useEdgesState, useNodesState, type Connection, type Edge, type Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import type { StudySchema } from '../../domain/study-schema';
import { stripBold } from '../common/RichText';
import { addEdge, addNode, moveNode, removeEdges, removeNodes, setEdgeLabel } from '../../services/schema-service';
import { GraphEditorContext, StudyNode, type StudyFlowNode } from './graph/StudyNode';
import type { ViewProps } from './view-props';

const nodeTypes = { study: StudyNode };
const SEP = '::';
const flowId = (blockId: string, id: string) => `${blockId}${SEP}${id}`;
const splitId = (fid: string) => {
  const i = fid.indexOf(SEP);
  return { blockId: fid.slice(0, i), id: fid.slice(i + SEP.length) };
};

function toFlowNodes(schema: StudySchema): StudyFlowNode[] {
  return schema.blocks.flatMap((block) =>
    block.graphRepresentation.nodes.map((node) => ({
      id: flowId(block.id, node.id),
      type: 'study' as const,
      position: node.position,
      data: { blockId: block.id, node, blockOrder: block.order },
    })),
  );
}

function toFlowEdges(schema: StudySchema): Edge[] {
  return schema.blocks.flatMap((block) =>
    block.graphRepresentation.edges.map((edge) => ({
      id: flowId(block.id, edge.id),
      source: flowId(block.id, edge.source),
      target: flowId(block.id, edge.target),
      label: edge.label || undefined,
      markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
      style: { strokeWidth: 2 },
      interactionWidth: 24, // area cliccabile più larga della linea sottile
      labelBgPadding: [6, 3] as [number, number],
      labelBgBorderRadius: 4,
    })),
  );
}

/** Raggruppa gli id React Flow per blocco: { block_01: ['n1', 'n2'] } */
function groupByBlock(flowIds: string[]): Record<string, string[]> {
  const groups: Record<string, string[]> = {};
  for (const fid of flowIds) {
    const { blockId, id } = splitId(fid);
    (groups[blockId] ??= []).push(id);
  }
  return groups;
}

export function ConceptGraphView({ schema, apply, activeStudyMode }: ViewProps) {
  const derivedNodes = useMemo(() => toFlowNodes(schema), [schema]);
  const derivedEdges = useMemo(() => toFlowEdges(schema), [schema]);
  const [nodes, setNodes, onNodesChange] = useNodesState<StudyFlowNode>(derivedNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(derivedEdges);
  const [targetBlock, setTargetBlock] = useState(schema.blocks[0]?.id ?? '');
  const [notice, setNotice] = useState<string | null>(null);
  /** Freccia di cui si sta scrivendo l'etichetta (id React Flow). */
  const [labelEdgeId, setLabelEdgeId] = useState<string | null>(null);
  /** true = abbiamo premuto "Etichetta freccia" e aspettiamo il clic su una freccia. */
  const [pickingEdge, setPickingEdge] = useState(false);

  // Quando lo schema cambia (modifica, annulla...) riallineiamo React Flow mantenendo la selezione.
  useEffect(() => {
    setNodes((prev) => {
      const selected = new Set(prev.filter((n) => n.selected).map((n) => n.id));
      return derivedNodes.map((n) => ({ ...n, selected: selected.has(n.id) }));
    });
  }, [derivedNodes, setNodes]);
  useEffect(() => {
    setEdges((prev) => {
      const selected = new Set(prev.filter((e) => e.selected).map((e) => e.id));
      return derivedEdges.map((e) => ({ ...e, selected: selected.has(e.id) }));
    });
  }, [derivedEdges, setEdges]);

  const onNodeDragStop = useCallback(
    (_: unknown, __: Node, dragged: Node[]) => {
      apply((d) => {
        for (const n of dragged) {
          const { blockId, id } = splitId(n.id);
          moveNode(blockId, id, { x: Math.round(n.position.x), y: Math.round(n.position.y) })(d);
        }
      });
    },
    [apply],
  );

  const onNodesDelete = useCallback(
    (deleted: Node[]) => {
      const groups = groupByBlock(deleted.map((n) => n.id));
      apply((d) => Object.entries(groups).forEach(([blockId, ids]) => removeNodes(blockId, ids)(d)));
    },
    [apply],
  );

  const onEdgesDelete = useCallback(
    (deleted: Edge[]) => {
      const groups = groupByBlock(deleted.map((e) => e.id));
      apply((d) =>
        Object.entries(groups).forEach(([blockId, ids]) => {
          // Le frecce già rimosse insieme a un nodo vengono semplicemente ignorate
          if (d.blocks.some((b) => b.id === blockId)) removeEdges(blockId, ids)(d);
        }),
      );
    },
    [apply],
  );

  const onConnect = useCallback(
    (c: Connection) => {
      const s = splitId(c.source);
      const t = splitId(c.target);
      if (s.blockId !== t.blockId) {
        setNotice('Per ora le frecce possono collegare solo concetti dello stesso paragrafo.');
        setTimeout(() => setNotice(null), 3500);
        return;
      }
      apply(addEdge(s.blockId, s.id, t.id));
    },
    [apply],
  );

  // Clic su una freccia: si apre subito il riquadro per la sua etichetta
  const onEdgeClick = useCallback((_: unknown, edge: Edge) => {
    setLabelEdgeId(edge.id);
    setPickingEdge(false);
  }, []);

  /** Pulsante "Etichetta freccia": usa la freccia selezionata o chiede di sceglierne una. */
  const startEdgeLabel = () => {
    const selectedEdge = edges.find((e) => e.selected);
    if (selectedEdge) {
      setLabelEdgeId(selectedEdge.id);
      return;
    }
    setLabelEdgeId(null);
    setPickingEdge(true);
  };

  // Elementi selezionati (clic, oppure Maiusc+trascina per selezionarne più insieme)
  const selectedNodes = nodes.filter((n) => n.selected);
  const selectedEdges = edges.filter((e) => e.selected);
  const selectedCount = selectedNodes.length + selectedEdges.length;

  /** Elimina in un colpo solo (un solo "Annulla") nodi e frecce selezionati. */
  const deleteSelected = () => {
    if (!selectedCount) {
      setNotice('Seleziona prima un nodo o una freccia cliccandoci sopra.');
      setTimeout(() => setNotice(null), 3500);
      return;
    }
    const nodeGroups = groupByBlock(selectedNodes.map((n) => n.id));
    const edgeGroups = groupByBlock(selectedEdges.map((e) => e.id));
    apply((d) => {
      Object.entries(nodeGroups).forEach(([blockId, ids]) => removeNodes(blockId, ids)(d));
      Object.entries(edgeGroups).forEach(([blockId, ids]) => removeEdges(blockId, ids)(d));
    });
    setLabelEdgeId(null);
  };

  const deleteEdge = (flowEdgeId: string) => {
    const { blockId, id } = splitId(flowEdgeId);
    apply(removeEdges(blockId, [id]));
    setLabelEdgeId(null);
  };

  const saveEdgeLabel = (flowEdgeId: string, label: string) => {
    const { blockId, id } = splitId(flowEdgeId);
    apply(setEdgeLabel(blockId, id, label.trim()));
    setLabelEdgeId(null);
  };

  const labelEdge = labelEdgeId ? edges.find((e) => e.id === labelEdgeId) : undefined;
  const nodeText = (flowNodeId: string) => {
    const node = nodes.find((n) => n.id === flowNodeId)?.data.node;
    return node ? node.variants[node.activeLevel] || node.questionText || '…' : '…';
  };

  const addNodeToBlock = (kind: 'concept' | 'question') => {
    const block = schema.blocks.find((b) => b.id === targetBlock);
    if (!block) return;
    const ns = block.graphRepresentation.nodes;
    const maxX = ns.length ? Math.max(...ns.map((n) => n.position.x)) : 0;
    const y = ns.length ? ns[0].position.y : 40;
    apply(addNode(block.id, kind, { x: maxX + 300, y }));
  };

  const firstBlockId = schema.blocks[0]?.id;
  const initialFitNodes = useMemo(() => derivedNodes.filter((n) => n.data.blockId === firstBlockId).map((n) => ({ id: n.id })), [firstBlockId]);

  const ctx = useMemo(() => ({ apply, activeStudyMode }), [apply, activeStudyMode]);

  return (
    <GraphEditorContext.Provider value={ctx}>
      <div className="h-[calc(100vh-13rem)] min-h-[420px] overflow-hidden rounded-xl border border-line bg-paper">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onNodeDragStop={onNodeDragStop}
          onNodesDelete={onNodesDelete}
          onEdgesDelete={onEdgesDelete}
          onConnect={onConnect}
          onEdgeClick={onEdgeClick}
          onPaneClick={() => setPickingEdge(false)}
          deleteKeyCode={['Backspace', 'Delete']}
          // All'apertura inquadriamo solo il primo paragrafo a una dimensione leggibile;
          // la rotella scorre la mappa in verticale, Ctrl+rotella (o pinch) fa lo zoom.
          fitView
          fitViewOptions={{ padding: 0.2, maxZoom: 1, nodes: initialFitNodes }}
          panOnScroll
          zoomOnScroll={false}
          zoomOnPinch
          minZoom={0.2}
          proOptions={{ hideAttribution: true }}
        >
          {/* Zoom avanti / indietro / adatta allo schermo: in alto a sinistra */}
          <Controls position="top-left" showInteractive={false} className="graph-controls" />

          <Panel position="top-right">
            <div className="flex max-w-[calc(100vw-9rem)] flex-wrap items-center justify-end gap-2 rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-sm">
              <label htmlFor="graph-block">Aggiungi a:</label>
              <select
                id="graph-block"
                value={targetBlock}
                onChange={(e) => setTargetBlock(e.target.value)}
                className="max-w-48 rounded-md border border-line bg-surface px-2 py-1"
              >
                {schema.blocks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.order}. {b.mariaRow.leftAnchor || b.sourceParagraph.slice(0, 20)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="rounded-md border border-line px-2 py-1 font-semibold hover:bg-surface-2"
                onClick={() => addNodeToBlock('concept')}
              >
                + Concetto
              </button>
              <button
                type="button"
                className="rounded-md border border-question px-2 py-1 font-semibold text-question hover:bg-surface-2"
                onClick={() => addNodeToBlock('question')}
              >
                + Domanda
              </button>
              <span className="mx-1 h-6 w-px bg-line" aria-hidden="true" />
              <button
                type="button"
                aria-pressed={pickingEdge}
                className={`rounded-md border-2 px-2 py-1 font-semibold ${pickingEdge ? 'border-accent bg-accent text-accent-ink' : 'border-accent text-accent hover:bg-accent-soft'}`}
                onClick={startEdgeLabel}
              >
                🏷 Etichetta freccia
              </button>
              <button
                type="button"
                onClick={deleteSelected}
                aria-disabled={selectedCount === 0}
                title={selectedCount ? 'Elimina gli elementi selezionati' : 'Seleziona prima un nodo o una freccia'}
                className={`rounded-md border px-2 py-1 font-semibold ${selectedCount ? 'border-danger text-danger hover:bg-surface-2' : 'border-line text-ink-soft opacity-60'}`}
              >
                🗑 Elimina selezionati{selectedCount ? ` (${selectedCount})` : ''}
              </button>
            </div>
          </Panel>

          {pickingEdge && (
            <Panel position="top-center" className="!mt-20">
              <div role="status" className="flex items-center gap-3 rounded-lg border-2 border-accent bg-surface px-4 py-2 font-semibold shadow-md">
                👆 Ora clicca sulla freccia a cui vuoi dare un'etichetta
                <button type="button" className="rounded-md px-2 py-0.5 text-sm text-ink-soft hover:bg-surface-2" onClick={() => setPickingEdge(false)}>
                  Annulla
                </button>
              </div>
            </Panel>
          )}

          {labelEdge && (
            <Panel position="bottom-center">
              <EdgeLabelEditor
                key={labelEdge.id}
                from={nodeText(labelEdge.source)}
                to={nodeText(labelEdge.target)}
                initial={String(labelEdge.label ?? '')}
                onSave={(label) => saveEdgeLabel(labelEdge.id, label)}
                onCancel={() => setLabelEdgeId(null)}
                onDelete={() => deleteEdge(labelEdge.id)}
              />
            </Panel>
          )}
          {notice && (
            <Panel position="bottom-center">
              <div role="status" className="rounded-lg bg-ink px-4 py-2 text-paper">
                {notice}
              </div>
            </Panel>
          )}
          <MiniMap pannable zoomable className="!bg-surface" maskColor="rgb(0 0 0 / 0.08)" />
        </ReactFlow>
      </div>
      <p className="mt-2 text-sm text-ink-soft">
        Rotella per scorrere · Ctrl+rotella per lo zoom · trascina i nodi · tira una freccia dal pallino destro al sinistro · Ctrl+clic o Maiusc+trascina per
        selezionare più elementi · ✕ o Canc per eliminare · clic su una freccia (o “🏷 Etichetta freccia”) per scriverne l'etichetta
      </p>
    </GraphEditorContext.Provider>
  );
}

/** Etichette pronte: i simboli di Maria e le relazioni più comuni. */
const LABEL_SUGGESTIONS = ['→', '=', '≠', '+', '//', 'perché', 'quindi', 'causa', 'es.'];

/** Riquadro per scrivere l'etichetta di una freccia, con suggerimenti a un clic. */
function EdgeLabelEditor({
  from,
  to,
  initial,
  onSave,
  onCancel,
  onDelete,
}: {
  from: string;
  to: string;
  initial: string;
  onSave: (label: string) => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const [value, setValue] = useState(initial);
  const short = (t: string) => stripBold(t).slice(0, 28) + (t.length > 28 ? '…' : '');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(value);
      }}
      onKeyDown={(e) => e.key === 'Escape' && onCancel()}
      className="nodrag flex max-w-[min(36rem,calc(100vw-3rem))] flex-col gap-3 rounded-xl border-2 border-accent bg-surface p-4 shadow-lg"
      aria-label="Etichetta della freccia"
    >
      <p className="font-semibold">
        🏷 Etichetta della freccia{' '}
        <span className="font-normal text-ink-soft">
          da “{short(from)}” a “{short(to)}”
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        {LABEL_SUGGESTIONS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setValue(s)}
            className={`min-w-10 rounded-md border px-2 py-1 font-semibold ${value === s ? 'border-accent bg-accent-soft' : 'border-line hover:bg-surface-2'}`}
          >
            {s}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="edge-label">
          Testo dell'etichetta
        </label>
        <input
          id="edge-label"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Scrivi un'etichetta…"
          className="min-w-40 flex-1 rounded-lg border border-line bg-paper px-3 py-2"
        />
        <button type="submit" className="rounded-lg bg-accent px-4 py-2 font-semibold text-accent-ink">
          Salva
        </button>
        {initial && (
          <button type="button" onClick={() => onSave('')} className="rounded-lg border border-line px-3 py-2 text-danger hover:bg-surface-2">
            Togli etichetta
          </button>
        )}
        <button type="button" onClick={onDelete} className="rounded-lg border border-danger px-3 py-2 font-semibold text-danger hover:bg-surface-2">
          🗑 Elimina freccia
        </button>
        <button type="button" onClick={onCancel} className="rounded-lg px-3 py-2 hover:bg-surface-2">
          Annulla
        </button>
      </div>
    </form>
  );
}
