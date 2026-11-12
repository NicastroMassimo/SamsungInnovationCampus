/**
 * EDITOR A TELA (@xyflow/react)
 * -----------------------------
 * Per mappe mentali e concettuali, alberi, diagrammi di flusso, lisca di pesce,
 * cicli, processi, linee del tempo, tela libera e insiemi.
 * Tutto con clic e trascinamenti, pensato anche per il tablet:
 *  - trascina un elemento per spostarlo (la posizione resta salvata);
 *  - doppio clic (o "✎ Scrivi") per cambiare il testo;
 *  - selezionato un elemento: ＋ ramo, ＋ accanto, colore, dimensione, forma, elimina;
 *  - tira una freccia dal pallino di un elemento a un altro per collegarli;
 *  - clic su una freccia per scriverne l'etichetta o eliminarla.
 * I rami (genitore -> figlio) sono linee continue; le frecce trasversali hanno la punta.
 */
import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Controls,
  Handle,
  MarkerType,
  Panel,
  Position as HandlePosition,
  ReactFlow,
  ReactFlowProvider,
  getNodesBounds,
  getViewportForBounds,
  useEdgesState,
  useNodesState,
  useReactFlow,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { toPng } from 'html-to-image';
import { getSchemaType } from '../../domain/catalog';
import type { Look, SchemaElement, StudySchema } from '../../domain/study-schema';
import { computeLayout, NODE_W } from '../../services/layout';
import {
  addChild,
  addLink,
  clearPositions,
  newId,
  removeElement,
  removeLink,
  setLinkLabel,
  setLook,
  setParent,
  setPosition,
  updateElement,
  type Recipe,
} from '../../services/schema-ops';
import { readImageFile } from './image-input';

type Apply = (recipe: Recipe, options?: { history?: boolean }) => void;

interface Props {
  schema: StudySchema;
  apply?: Apply;
  readOnly?: boolean;
  focusedId?: string | null;
  onFocusChange?: (id: string | null) => void;
  /** L'editor fornisce una funzione che restituisce la tela come immagine PNG (per l'esportazione). */
  onExporterReady?: (exporter: (() => Promise<string>) | null) => void;
  height?: number | string;
}

const COLORS = ['#fde68a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#ddd6fe', '#fed7aa', '#e5e7eb'];
const SIZE_CLASS: Record<NonNullable<Look['size']>, string> = { s: 'text-sm', m: 'text-base', l: 'text-xl' };
const SHAPE_CLASS: Record<NonNullable<Look['shape']>, string> = {
  rect: 'rounded-lg',
  pill: 'rounded-full',
  circle: 'rounded-full aspect-square flex items-center justify-center',
  none: 'rounded-lg border-transparent bg-transparent shadow-none',
};
const TREE = 'tree:';

type ElementNode = Node<{ element: SchemaElement }, 'element'>;

const EditingContext = createContext<{ editingId: string | null; commit: (id: string, text: string) => void; cancel: () => void } | null>(null);

const ElementNodeView = memo(function ElementNodeView({ data, selected }: NodeProps<ElementNode>) {
  const ctx = useContext(EditingContext);
  const el = data.element;
  const look = el.look ?? {};
  const editing = ctx?.editingId === el.id;
  const [draft, setDraft] = useState(el.text);
  useEffect(() => setDraft(el.text), [el.text, editing]);
  const tone = el.kind === 'question' ? 'text-question' : el.kind === 'title' ? 'font-semibold text-[1.15em]' : '';
  return (
    <div
      style={{ background: look.color, maxWidth: NODE_W + 60 }}
      className={`min-w-28 border-2 bg-surface px-3 py-2 shadow-sm ${SHAPE_CLASS[look.shape ?? 'rect']} ${SIZE_CLASS[look.size ?? 'm']} ${selected ? 'border-accent' : 'border-line'} ${look.bold ? 'font-semibold' : ''}`}
    >
      <Handle type="target" position={HandlePosition.Left} className="!h-3 !w-3 !bg-accent" />
      {el.kind === 'image' && el.imageData ? (
        <img src={el.imageData} alt={el.text} className="max-h-40 max-w-[240px] rounded" draggable={false} />
      ) : editing ? (
        <textarea
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => ctx?.commit(el.id, draft)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              ctx?.commit(el.id, draft);
            } else if (e.key === 'Escape') ctx?.cancel();
          }}
          className="nodrag nowheel w-56 resize-none rounded border border-accent bg-paper p-1 text-ink outline-none"
          rows={2}
        />
      ) : (
        <p className={`whitespace-pre-wrap break-words ${tone}`}>{el.text.replace(/\t/g, '   ') || '…'}</p>
      )}
      <Handle type="source" position={HandlePosition.Right} className="!h-3 !w-3 !bg-accent" />
    </div>
  );
});

const nodeTypes = { element: ElementNodeView };

function toNodes(schema: StudySchema): ElementNode[] {
  const layout = getSchemaType(schema.schemaType).layout ?? 'free';
  const positions = computeLayout(schema.elements, layout);
  return schema.elements.map((element) => ({
    id: element.id,
    type: 'element' as const,
    position: positions.get(element.id) ?? { x: 0, y: 0 },
    data: { element },
  }));
}

function toEdges(schema: StudySchema): Edge[] {
  const arrows = schema.schemaType !== 'mind_map';
  const ids = new Set(schema.elements.map((e) => e.id));
  const tree: Edge[] = schema.elements
    .filter((e) => e.parentId && ids.has(e.parentId))
    .map((e) => ({
      id: `${TREE}${e.id}`,
      source: e.parentId!,
      target: e.id,
      type: schema.schemaType === 'mind_map' ? 'default' : 'smoothstep',
      style: { strokeWidth: 2 },
      interactionWidth: 24,
      ...(arrows ? { markerEnd: { type: MarkerType.ArrowClosed, width: 16, height: 16 } } : {}),
    }));
  const links: Edge[] = schema.links.map((l) => ({
    id: l.id,
    source: l.source,
    target: l.target,
    label: l.label,
    style: { strokeWidth: 2, strokeDasharray: '6 4' },
    markerEnd: { type: MarkerType.ArrowClosed, width: 18, height: 18 },
    interactionWidth: 24,
    labelBgPadding: [6, 3] as [number, number],
    labelBgBorderRadius: 4,
  }));
  return [...tree, ...links];
}

export function CanvasEditor(props: Props) {
  return (
    <ReactFlowProvider>
      <CanvasInner {...props} />
    </ReactFlowProvider>
  );
}

function CanvasInner({ schema, apply, readOnly = false, focusedId = null, onFocusChange, onExporterReady, height = '70vh' }: Props) {
  const derivedNodes = useMemo(() => toNodes(schema), [schema]);
  const derivedEdges = useMemo(() => toEdges(schema), [schema]);
  const [nodes, setNodes, onNodesChange] = useNodesState<ElementNode>(derivedNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(derivedEdges);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edgeId, setEdgeId] = useState<string | null>(null);
  const [reparenting, setReparenting] = useState(false);
  const imageInput = useRef<HTMLInputElement>(null);
  const flow = useReactFlow();
  const wrapper = useRef<HTMLDivElement>(null);

  // Lo schema è la fonte di verità: a ogni modifica riallineiamo la tela mantenendo la selezione
  useEffect(() => {
    setNodes((prev) => {
      const selected = new Set(prev.filter((n) => n.selected).map((n) => n.id));
      return derivedNodes.map((n) => ({ ...n, selected: selected.has(n.id) || n.id === focusedId }));
    });
  }, [derivedNodes, setNodes, focusedId]);
  useEffect(() => setEdges(derivedEdges), [derivedEdges, setEdges]);

  // Esportazione come immagine
  const exportPng = useCallback(async () => {
    const viewport = wrapper.current?.querySelector<HTMLElement>('.react-flow__viewport');
    if (!viewport) throw new Error('Tela non pronta');
    const bounds = getNodesBounds(flow.getNodes());
    const width = Math.min(2400, Math.max(600, bounds.width + 120));
    const heightPx = Math.min(2400, Math.max(400, bounds.height + 120));
    const vp = getViewportForBounds(bounds, width, heightPx, 0.2, 2, 0.05);
    return toPng(viewport, {
      backgroundColor: '#ffffff',
      width,
      height: heightPx,
      style: { width: `${width}px`, height: `${heightPx}px`, transform: `translate(${vp.x}px, ${vp.y}px) scale(${vp.zoom})` },
    });
  }, [flow]);
  useEffect(() => {
    onExporterReady?.(exportPng);
    return () => onExporterReady?.(null);
  }, [exportPng, onExporterReady]);

  const editing = useMemo(
    () => ({
      editingId,
      commit: (id: string, text: string) => {
        setEditingId(null);
        const el = schema.elements.find((e) => e.id === id);
        if (apply && el && el.text !== text) apply(updateElement(id, { text }));
      },
      cancel: () => setEditingId(null),
    }),
    [editingId, schema.elements, apply],
  );

  const selected = focusedId ? schema.elements.find((e) => e.id === focusedId) : undefined;
  const selectedEdge = edgeId ? schema.links.find((l) => l.id === edgeId) : undefined;
  const selectedTreeEdge = edgeId?.startsWith(TREE) ? edgeId.slice(TREE.length) : null;

  const center = () => {
    const box = wrapper.current?.getBoundingClientRect();
    return flow.screenToFlowPosition({ x: (box?.left ?? 0) + (box?.width ?? 600) / 2, y: (box?.top ?? 0) + (box?.height ?? 400) / 2 });
  };

  if (readOnly || !apply) {
    return (
      <div style={{ height }} className="overflow-hidden rounded-xl border border-line bg-surface">
        <ReactFlow nodes={derivedNodes} edges={derivedEdges} nodeTypes={nodeTypes} fitView nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} proOptions={{ hideAttribution: true }} />
      </div>
    );
  }

  const addNew = (asChildOf: string | null) => {
    const id = newId('el');
    const parent = asChildOf ? schema.elements.find((e) => e.id === asChildOf) : undefined;
    const base = parent ? nodes.find((n) => n.id === parent.id)?.position : undefined;
    // Se lo studente ha già sistemato a mano la tela, il nuovo elemento nasce vicino al genitore
    const position = schema.elements.some((e) => e.position) ? (base ? { x: base.x + NODE_W + 60, y: base.y + 40 } : center()) : undefined;
    apply(addChild(asChildOf, { id, text: 'Nuovo' }, position));
    onFocusChange?.(id);
    setEditingId(id);
  };

  const addImage = async (file: File) => {
    const imageData = await readImageFile(file);
    apply(addChild(selected?.id ?? null, { kind: 'image', imageData, text: file.name }, center()));
  };

  return (
    <EditingContext.Provider value={editing}>
      <div ref={wrapper} style={{ height }} className="overflow-hidden rounded-xl border border-line bg-surface">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          fitView
          minZoom={0.2}
          deleteKeyCode={['Delete', 'Backspace']}
          onNodeClick={(_, node) => {
            if (reparenting && selected && node.id !== selected.id) {
              apply(setParent(selected.id, node.id));
              setReparenting(false);
              return;
            }
            setEdgeId(null);
            onFocusChange?.(node.id);
          }}
          onNodeDoubleClick={(_, node) => setEditingId(node.id)}
          onPaneClick={() => {
            setEdgeId(null);
            setReparenting(false);
            onFocusChange?.(null);
          }}
          onEdgeClick={(_, edge) => setEdgeId(edge.id)}
          onNodeDragStop={(_, __, dragged) => {
            // Una sola voce nell'annulla anche se si spostano più elementi insieme
            dragged.forEach((n, i) => apply(setPosition(n.id, n.position), { history: i === 0 }));
          }}
          onConnect={(c: Connection) => c.source && c.target && apply(addLink(c.source, c.target))}
          onNodesDelete={(deleted) => deleted.forEach((n, i) => apply(removeElement(n.id), { history: i === 0 }))}
          onEdgesDelete={(deleted) =>
            deleted.forEach((e, i) =>
              apply(e.id.startsWith(TREE) ? setParent(e.id.slice(TREE.length), null) : removeLink(e.id), { history: i === 0 }),
            )
          }
          proOptions={{ hideAttribution: true }}
        >
          <Controls showInteractive={false} />

          <Panel position="top-left" className="flex max-w-[95%] flex-wrap gap-1 rounded-xl border border-line bg-surface/95 p-2 shadow print:hidden">
            <Tool onClick={() => addNew(null)} label="Nuovo elemento">＋ Elemento</Tool>
            <Tool onClick={() => imageInput.current?.click()} label="Aggiungi un'immagine dal dispositivo">🖼 Immagine</Tool>
            <Tool onClick={() => apply(clearPositions())} label="Dimentica gli spostamenti e ridisponi in automatico">⟲ Riordina</Tool>
            {selected && (
              <>
                <span className="mx-1 w-px self-stretch bg-line" aria-hidden="true" />
                <Tool onClick={() => setEditingId(selected.id)} label="Scrivi il testo">✎ Scrivi</Tool>
                <Tool onClick={() => addNew(selected.id)} label="Nuovo ramo da questo elemento">＋ Ramo</Tool>
                <Tool onClick={() => addNew(selected.parentId ?? null)} label="Nuovo elemento accanto">＋ Accanto</Tool>
                <Tool active={reparenting} onClick={() => setReparenting((v) => !v)} label="Attacca a un altro elemento: poi clicca il nuovo genitore">
                  {reparenting ? 'Clicca il nuovo genitore…' : '↪ Attacca a…'}
                </Tool>
                {selected.parentId && <Tool onClick={() => apply(setParent(selected.id, null))} label="Stacca dal ramo">✂ Stacca</Tool>}
                <Tool
                  active={selected.kind === 'question'}
                  onClick={() => apply(updateElement(selected.id, { kind: selected.kind === 'question' ? 'text' : 'question' }))}
                  label="Segna come domanda"
                >
                  ( ? )
                </Tool>
                <div role="group" aria-label="Colore" className="flex items-center gap-1">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-label={`Colore ${c}`}
                      onClick={() => apply(setLook(selected.id, { color: c }))}
                      style={{ background: c }}
                      className={`h-8 w-8 rounded-full border-2 ${selected.look?.color === c ? 'border-ink' : 'border-line'}`}
                    />
                  ))}
                </div>
                {(['s', 'm', 'l'] as const).map((s) => (
                  <Tool key={s} active={(selected.look?.size ?? 'm') === s} onClick={() => apply(setLook(selected.id, { size: s }))} label={`Dimensione ${s}`}>
                    {s === 's' ? 'A−' : s === 'm' ? 'A' : 'A+'}
                  </Tool>
                ))}
                {(['rect', 'pill', 'circle', 'none'] as const).map((shape) => (
                  <Tool key={shape} active={(selected.look?.shape ?? 'rect') === shape} onClick={() => apply(setLook(selected.id, { shape }))} label={`Forma ${shape}`}>
                    {shape === 'rect' ? '▭' : shape === 'pill' ? '⬭' : shape === 'circle' ? '◯' : '⌗'}
                  </Tool>
                ))}
                <Tool danger onClick={() => (apply(removeElement(selected.id)), onFocusChange?.(null))} label="Elimina l'elemento">🗑</Tool>
              </>
            )}
          </Panel>

          {(selectedEdge || selectedTreeEdge) && (
            <Panel position="bottom-center" className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-3 shadow print:hidden">
              {selectedEdge ? (
                <>
                  <label className="flex items-center gap-2 font-semibold">
                    Etichetta
                    <input
                      key={selectedEdge.id}
                      defaultValue={selectedEdge.label ?? ''}
                      onBlur={(e) => apply(setLinkLabel(selectedEdge.id, e.target.value))}
                      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                      className="rounded border border-line bg-paper px-2 py-1"
                      placeholder="es. causa"
                    />
                  </label>
                  <Tool danger onClick={() => (apply(removeLink(selectedEdge.id)), setEdgeId(null))} label="Elimina la freccia">Elimina freccia</Tool>
                </>
              ) : (
                <Tool danger onClick={() => (apply(setParent(selectedTreeEdge!, null)), setEdgeId(null))} label="Stacca questo ramo">Stacca il ramo</Tool>
              )}
            </Panel>
          )}
        </ReactFlow>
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
    </EditingContext.Provider>
  );
}

function Tool({ children, onClick, label, active, danger }: { children: ReactNode; onClick: () => void; label: string; active?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className={`min-h-9 rounded-lg border px-2.5 text-sm font-semibold ${active ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface hover:bg-surface-2'} ${danger ? 'text-danger' : ''}`}
    >
      {children}
    </button>
  );
}
