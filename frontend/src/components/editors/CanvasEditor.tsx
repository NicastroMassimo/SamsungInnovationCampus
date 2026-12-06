/**
 * EDITOR A TELA (@xyflow/react)
 * -----------------------------
 * Per mappe mentali e concettuali, alberi, diagrammi di flusso, lisca di pesce,
 * cicli, processi, linee del tempo, tela libera e insiemi.
 * Tutto con clic, dita e trascinamenti:
 *  - trascina un elemento per spostarlo; tira gli angoli (quando è selezionato) per ingrandirlo;
 *  - doppio clic (o "✎") per cambiare il testo;
 *  - i comandi compaiono SOLO quando serve: toccando un elemento, sopra di lui appare una
 *    barra compatta (testo, colori, forma, ...) che vale per tutti gli elementi selezionati,
 *    e ai suoi lati due "+" creano un nuovo ramo a sinistra o a destra;
 *  - in basso sulla tela una piccola barra: zoom, annulla, "＋ Aggiungi", il testo di tutta
 *    la mappa (quando niente è selezionato) e "⋯" (collega, selezione multipla, sistema la mappa);
 *  - "☑ Seleziona più elementi" (pensato per il tablet): ogni tocco aggiunge o toglie
 *    un elemento, e trascinando sul vuoto si disegna un rettangolo di selezione;
 *    su PC funziona anche Ctrl+clic;
 *  - per collegare due elementi: si trascina (anche col dito) dal pallino di un elemento
 *    fino all'altro, oppure con "↗ Collega" si tocca il primo e poi il secondo;
 *  - tocca una freccia o un ramo per cambiarne linea (piena, tratteggiata, a puntini),
 *    spessore, colore e punta, scriverne l'etichetta o eliminarla.
 *
 * Due regole rendono la tela prevedibile:
 *  1. ogni linea parte dal lato dell'elemento rivolto verso l'altro (sopra, sotto,
 *     destra o sinistra), così i rami non si attorcigliano spostando gli elementi;
 *  2. alla prima modifica le posizioni che lo studente vede vengono "fissate": staccare
 *     un ramo o aggiungere un elemento non sposta mai gli altri.
 */
import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { IconCopy, IconHand, IconImage, IconPaste, IconScissors, IconSelectBox } from '../common/Icons';
import { readClipboard, writeClipboard } from '../../services/clipboard';
import {
  ConnectionMode,
  Handle,
  MarkerType,
  NodeResizer,
  NodeToolbar,
  Position as HandlePosition,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  getNodesBounds,
  getViewportForBounds,
  useNodesState,
  useReactFlow,
  useViewport,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { toPng } from 'html-to-image';
import { getSchemaType } from '../../domain/catalog';
import type { HandleSide, LinkLook, Look, Position, SchemaElement, StudySchema } from '../../domain/study-schema';
import { computeLayout, NODE_H, NODE_W, nodeMaxWidth, tidyLayout, vennDiameter, type Size } from '../../services/layout';
import {
  addChild,
  addLink,
  colorByBranch,
  freezePositions,
  newId,
  removeElements,
  removeLink,
  branchToLink,
  linkToBranch,
  reconnectBranch,
  reconnectLink,
  setBranchLook,
  setLinkLabel,
  setLinkLook,
  setLookMany,
  setParent,
  setPosition,
  setPositions,
  styleRange,
  updateElement,
  updateRich,
  type Recipe,
} from '../../services/schema-ops';
import { adjustMarks, getOffsets, markPatch, selectionLooks, setOffsets } from '../../services/rich-text';
import type { TextMark } from '../../domain/study-schema';
import { insertIntoRichLine, RichLine } from './RichLine';
import { continueList, isEmptyItem, listKindOf, toggleList, type ListKind } from '../../services/text-lists';
import { readImageFile } from './image-input';
import { AlignMenu, ColorMenu, Dropdown, FontPicker, FormatTool, INK_COLORS, MenuItem, NODE_COLORS, SizeMenu, fontPx, stepFontSizes } from './controls';
import { fontCss } from '../../domain/fonts';
import { useSettings } from '../../hooks/useSettings';

type Apply = (recipe: Recipe, options?: { history?: boolean }) => void;

interface Props {
  schema: StudySchema;
  apply?: Apply;
  readOnly?: boolean;
  focusedId?: string | null;
  onFocusChange?: (id: string | null) => void;
  /** L'editor fornisce una funzione che restituisce la tela come immagine PNG (per l'esportazione). */
  onExporterReady?: (exporter: CanvasExporter | null) => void;
  height?: number | string;
  /** Annulla / ripristina dell'editor: compaiono nella barra in basso sulla tela. */
  history?: { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean };
}

const SHAPE_CLASS: Record<NonNullable<Look['shape']>, string> = {
  rect: 'rounded-lg',
  pill: 'rounded-full px-5',
  circle: 'rounded-full aspect-square flex items-center justify-center text-center',
  none: 'rounded-lg',
};
const TREE = 'tree:';
const SIDES = [
  { id: 't', pos: HandlePosition.Top, label: 'Sopra' },
  { id: 'r', pos: HandlePosition.Right, label: 'Destra' },
  { id: 'b', pos: HandlePosition.Bottom, label: 'Sotto' },
  { id: 'l', pos: HandlePosition.Left, label: 'Sinistra' },
] as const;

const toHandleSide = (id?: string | null): HandleSide | undefined =>
  id === 't' || id === 'r' || id === 'b' || id === 'l' ? id : undefined;

/**
 * `defaults`: aspetto normale per il tipo di schema (es. ovali nella mappa concettuale),
 * usato solo dove lo studente non ha scelto niente. `setTitle`: cerchio di un insieme del
 * Venn, con il nome in alto (dentro ci stanno gli elementi).
 */
type ElementNode = Node<{ element: SchemaElement; defaults?: Look; setTitle?: boolean }, 'element'>;

/** Colori trasparenti per i cerchi del Venn: dove si sovrappongono si vede la parte comune. */
const VENN_FILLS = ['#bfdbfe99', '#fde68a99', '#bbf7d099', '#fbcfe899'];

/**
 * Restituisce la mappa intera come immagine PNG, centrata e con un po' di margine.
 * Con `aspect` (larghezza/altezza, es. 297/210 per un A4 orizzontale) l'immagine ha
 * esattamente quelle proporzioni, così in stampa riempie il foglio senza deformarsi.
 */
export type CanvasExporter = (options?: { aspect?: number }) => Promise<string>;
const MAX_EXPORT_SIDE = 3000;

interface CanvasActions {
  editingId: string | null;
  /** Mentre si scrive in un riquadro il testo (con i suoi formati) si salva subito. */
  changeText: (id: string, text: string, marks: TextMark[]) => void;
  stopEditing: () => void;
  /** Lettere selezionate nel riquadro in cui si scrive (per la riga "Testo" della barra). */
  selectText: (id: string, start: number, end: number) => void;
  shortcut: (id: string, key: 'bold' | 'italic' | 'underline', start: number, end: number) => void;
  resize: (id: string, box: { x: number; y: number; width: number; height: number }) => void;
  /** Modalità "Collega": i pallini si vedono su tutti gli elementi; `linkFrom` è il primo toccato. */
  linking: boolean;
  linkFrom: string | null;
  /** True mentre lo studente sta trascinando una freccia (mostra subito tutti i 4 pallini di aggancio). */
  connecting: boolean;
  /** L'unico elemento selezionato (i "+" ai lati compaiono solo per lui). */
  single: string | null;
  /** "+" a sinistra o a destra: nuovo ramo di questo elemento, da quella parte. */
  addBeside: (id: string, side: 'left' | 'right') => void;
}
const CanvasContext = createContext<CanvasActions | null>(null);

const ElementNodeView = memo(function ElementNodeView({ data, selected }: NodeProps<ElementNode>) {
  const ctx = useContext(CanvasContext);
  const { spellcheck, autoCorrect } = useSettings().settings;
  const el = data.element;
  const look: Look = { ...data.defaults, ...el.look };
  const editing = ctx?.editingId === el.id;
  const tone = el.kind === 'question' ? 'text-question' : el.kind === 'title' ? 'font-semibold' : '';
  const textStyle = `${look.bold ? 'font-bold' : ''} ${look.italic ? 'italic' : ''} ${look.underline ? 'underline' : ''}`;
  const textOnly = look.shape === 'none';
  const active = selected || ctx?.linkFrom === el.id;
  // Allineamento verticale dentro riquadri ingranditi (di default centrato, tranne i cerchi del Venn)
  const valignClass = data.setTitle
    ? 'justify-start pt-8 font-bold'
    : look.valign === 'top'
      ? 'justify-start'
      : look.valign === 'bottom'
        ? 'justify-end'
        : 'justify-center';
  // "Solo testo": niente riquadro né sfondo; quando è selezionato si vede un bordo tratteggiato
  const frame = textOnly
    ? `border-2 ${active ? 'border-dashed border-accent' : 'border-transparent'}`
    : `border-2 shadow-sm ${look.color ? '' : 'bg-surface'} ${active ? 'border-accent ring-2 ring-accent/40' : 'border-line'}`;
  return (
    <div
      style={{
        backgroundColor: textOnly ? undefined : look.color,
        maxWidth: look.width ? undefined : nodeMaxWidth(el),
        fontSize: fontPx(look),
        fontFamily: fontCss(look.font),
        color: look.textColor,
        textAlign: look.align,
      }}
      className={`group relative flex h-full w-full min-w-24 flex-col px-3 py-2 ${valignClass} ${SHAPE_CLASS[look.shape ?? 'rect']} ${frame}`}
    >
      {ctx && (
        <NodeResizer
          isVisible={selected}
          minWidth={80}
          minHeight={40}
          lineClassName="!border-accent"
          handleClassName="!h-3.5 !w-3.5 !rounded-sm !border-2 !border-accent !bg-surface"
          onResizeEnd={(_, box) => ctx.resize(el.id, box)}
        />
      )}
      {/* Un pallino per lato (sopra, destra, sotto, sinistra): lo studente può scegliere dove agganciare la freccia */}
      {SIDES.map((s) => (
        <Handle
          key={s.id}
          id={s.id}
          type="source"
          position={s.pos}
          title={`Aggancia: ${s.label.toLowerCase()}`}
          // Pallini sempre sopra ai bordi di ridimensionamento (!z-20) e visibili su tutti i nodi mentre si trascina una freccia
          className={`!z-20 !h-5 !w-5 !border-2 !border-surface !bg-accent transition-transform ${
            ctx?.connecting
              ? 'opacity-100 scale-110 ring-2 ring-accent/40'
              : selected || ctx?.linking
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100'
          }`}
        />
      ))}
      {ctx && ctx.single === el.id && !editing && !ctx.linking && (
        <>
          {(['left', 'right'] as const).map((side) => (
            <button
              key={side}
              type="button"
              aria-label={side === 'left' ? 'Nuovo ramo a sinistra' : 'Nuovo ramo a destra'}
              title={side === 'left' ? 'Nuovo ramo a sinistra' : 'Nuovo ramo a destra'}
              // nodrag/nopan: toccare il "+" non sposta l'elemento né la tela
              className={`canvas-plus nodrag nopan absolute top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full border-2 border-line bg-surface text-xl font-semibold text-ink shadow-md hover:border-accent print:hidden ${side === 'left' ? '-left-14' : '-right-14'}`}
              // Il "+" non prende il fuoco: lo prende subito la casella del nuovo riquadro
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                ctx.addBeside(el.id, side);
              }}
            >
              +
            </button>
          ))}
        </>
      )}
      {el.kind === 'image' && el.imageData ? (
        <img src={el.imageData} alt={el.text} className="h-full max-h-[60vh] w-full rounded object-contain" draggable={false} />
      ) : editing && ctx ? (
        <RichLine
          // key: la casella per scrivere è un componente nuovo (non quello del testo normale),
          // così all'apertura prende il fuoco e si può scrivere subito dopo il doppio clic
          key="scrittura"
          editable
          autoFocus
          dataId={el.id}
          text={el.text}
          marks={el.marks}
          label="Testo del riquadro"
          spellCheck={spellcheck}
          autoCorrect={autoCorrect ?? true}
          onChange={(text, marks) => ctx.changeText(el.id, text, marks)}
          onSelect={(start, end) => ctx.selectText(el.id, start, end)}
          onShortcut={(key, start, end) => ctx.shortcut(el.id, key, start, end)}
          onBlur={(e) => {
            // Usare la barra dei comandi (menu del carattere, colore libero) non chiude la scrittura
            if (!(e.relatedTarget instanceof Element && e.relatedTarget.closest('[role="toolbar"]'))) ctx.stopEditing();
          }}
          onKeyDown={(e, caret) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              ctx.stopEditing();
            } else if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              const before = el.text.slice(0, caret.start);
              const after = el.text.slice(caret.end);
              if (isEmptyItem(before)) {
                // Invio su una voce vuota: esce dall'elenco ma resta nella casella su una riga normale
                const lineStart = before.lastIndexOf('\n') + 1;
                ctx.changeText(el.id, ...withMarks(el, before.slice(0, lineStart) + after));
                return;
              }
              const next = continueList(before);
              // Dentro un elenco crea la voce successiva; fuori dall'elenco va a capo nel riquadro
              insertIntoRichLine(e.currentTarget, next ?? '\n', (text, marks) => ctx.changeText(el.id, text, marks));
            } else if (e.key === 'Escape') ctx.stopEditing();
          }}
          style={{ tabSize: 4 }}
          className={`nodrag nowheel w-full min-w-48 cursor-text rounded border border-accent bg-paper p-1 text-ink ${tone} ${textStyle}`}
        />
      ) : el.text ? (
        <RichLine text={el.text} marks={el.marks} style={{ tabSize: 4 }} className={`break-words ${tone} ${textStyle}`} />
      ) : (
        <p className="text-ink-soft">…</p>
      )}
    </div>
  );
});

const nodeTypes = { element: ElementNodeView };

/** Nuovo testo di un elemento con i suoi formati spostati di conseguenza. */
function withMarks(el: SchemaElement, text: string): [string, TextMark[]] {
  return [text, adjustMarks(el.text, text, el.marks) ?? []];
}

/** Disposizione: quella imparata dai suoi schemi, se c'è, altrimenti quella del tipo. */
function canvasLayout(schema: StudySchema) {
  return schema.arrangement ?? getSchemaType(schema.schemaType).layout ?? 'free';
}

function toNodes(schema: StudySchema): ElementNode[] {
  const layout = canvasLayout(schema);
  const type = getSchemaType(schema.schemaType);
  const positions = computeLayout(schema.elements, layout, undefined, schema.links);
  const typeLook: Look = type.shape ? { shape: type.shape } : {};
  // Venn: le radici con elementi sotto sono gli insiemi, disegnati come cerchi grandi
  const ids = new Set(schema.elements.map((e) => e.id));
  const members = new Map<string, number>();
  if (layout === 'venn') {
    const rootOf = (e: SchemaElement): string => {
      let cur = e;
      for (let guard = 0; cur.parentId && ids.has(cur.parentId) && guard < 50; guard++) cur = schema.elements.find((x) => x.id === cur.parentId)!;
      return cur.id;
    };
    for (const e of schema.elements) if (e.parentId && ids.has(e.parentId)) members.set(rootOf(e), (members.get(rootOf(e)) ?? 0) + 1);
  }
  let setIndex = 0;
  return schema.elements.map((element) => {
    const count = members.get(element.id);
    const diameter = count ? vennDiameter(count) : 0;
    const defaults: Look = count ? { shape: 'circle', color: VENN_FILLS[setIndex++ % VENN_FILLS.length], width: diameter, height: diameter } : typeLook;
    const size = element.look?.width ? { width: element.look.width, height: element.look.height } : count ? { width: diameter, height: diameter } : {};
    return {
      id: element.id,
      type: 'element' as const,
      position: positions.get(element.id) ?? { x: 0, y: 0 },
      // Riquadro ridimensionato dallo studente: la misura salvata vince su quella automatica
      ...size,
      // I cerchi del Venn stanno sotto agli elementi che contengono
      ...(count ? { zIndex: -1 } : {}),
      data: { element, defaults, setTitle: !!count },
    };
  });
}

/** Il lato di partenza e quello di arrivo: quelli che si guardano, così le linee non fanno giri. */
function facingSides(a: ElementNode, b: ElementNode): [string, string] {
  const center = (n: ElementNode) => ({
    x: n.position.x + (n.measured?.width ?? NODE_W) / 2,
    y: n.position.y + (n.measured?.height ?? NODE_H) / 2,
  });
  const ca = center(a);
  const cb = center(b);
  const dx = cb.x - ca.x;
  const dy = cb.y - ca.y;
  if (Math.abs(dx) >= Math.abs(dy) * 0.8) return dx >= 0 ? ['r', 'l'] : ['l', 'r'];
  return dy >= 0 ? ['b', 't'] : ['t', 'b'];
}

/** Colori per le linee: più scuri di quelli dei riquadri, così si vedono bene. */
const LINE_COLORS = INK_COLORS;
const DASH: Record<NonNullable<LinkLook['line']>, string | undefined> = { solid: undefined, dashed: '8 5', dotted: '1 6' };

/** Da aspetto salvato a stile della linea; `fallback` sono i valori normali di rami e frecce. */
/**
 * Colore normale delle linee. È scritto sulla linea stessa (non lasciato al foglio di stile di
 * React Flow): la libreria che crea l'immagine e il PDF non legge i colori del foglio di stile
 * e senza questo le linee sparirebbero dai file scaricati.
 */
const LINE_DEFAULT = '#6b7280';

function edgeLook(look: LinkLook | undefined, fallback: Required<Pick<LinkLook, 'line' | 'arrow'>>) {
  const width = look?.width ?? 2;
  const line = look?.line ?? fallback.line;
  const arrow = look?.arrow ?? fallback.arrow;
  const color = look?.color ?? LINE_DEFAULT;
  const marker = { type: MarkerType.ArrowClosed, width: 10 + width * 3, height: 10 + width * 3, color };
  return {
    style: { stroke: color, strokeWidth: width, strokeDasharray: DASH[line], strokeLinecap: 'round' as const, fill: 'none' },
    ...(arrow !== 'none' ? { markerEnd: marker } : {}),
    ...(arrow === 'both' ? { markerStart: marker } : {}),
  };
}

/** Rami e frecce, calcolati dalle posizioni ATTUALI (anche mentre si trascina). */
function toEdges(schema: StudySchema, nodes: ElementNode[]): Edge[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  // Linee del tipo di schema (catalog.ts): curve, a gomito o dritte, con o senza frecce
  const lines = getSchemaType(schema.schemaType).lines ?? { curve: 'step', arrows: true };
  const edgeType = { curve: 'default', step: 'smoothstep', straight: 'straight' }[lines.curve];
  const sides = (s: string, t: string, branch = false, look?: LinkLook) => {
    const a = byId.get(s);
    const b = byId.get(t);
    if (!a || !b) return {};
    // Se lo studente ha scelto manualmente i punti di partenza/arrivo, li rispettiamo sempre;
    // altrimenti scegliamo i lati che si guardano (o dall'alto verso il basso per gli alberi verticali).
    const [autoSource, autoTarget] =
      branch && lines.down && b.position.y > a.position.y ? (['b', 't'] as const) : facingSides(a, b);
    return {
      sourceHandle: look?.sourceSide ?? autoSource,
      targetHandle: look?.targetSide ?? autoTarget,
    };
  };
  const resolveEdgeType = (look?: LinkLook) =>
    look?.curve === 'straight' ? 'straight' : look?.curve === 'smooth' ? 'default' : edgeType;
  const tree: Edge[] = lines.hideBranches
    ? []
    : schema.elements
        .filter((e) => e.parentId && byId.has(e.parentId))
        .map((e) => ({
          id: `${TREE}${e.id}`,
          source: e.parentId!,
          target: e.id,
          ...sides(e.parentId!, e.id, true, e.branchLook),
          type: resolveEdgeType(e.branchLook),
          interactionWidth: 44,
          ...edgeLook(e.branchLook, { line: 'solid', arrow: lines.arrows ? 'end' : 'none' }),
        }));
  const links: Edge[] = schema.links.map((l) => ({
    id: l.id,
    type: resolveEdgeType(l.look),
    source: l.source,
    target: l.target,
    ...sides(l.source, l.target, false, l.look),
    label: l.label,
    interactionWidth: 44,
    ...edgeLook(l.look, { line: 'solid', arrow: 'end' }),
    labelBgPadding: [6, 3] as [number, number],
    labelBgBorderRadius: 4,
    // Anche l'etichetta ha colori espliciti, per lo stesso motivo (altrimenti nel PNG lo sfondo diventa nero)
    labelStyle: { fill: '#1f2937', fontSize: 13 },
    labelBgStyle: { fill: '#ffffff', fillOpacity: 0.9 },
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

const escId = (id: string) => (typeof CSS !== 'undefined' && typeof CSS.escape === 'function' ? CSS.escape(id) : id.replace(/["\\]/g, '\\$&'));
const isTouchPrimary = () => typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);

function CanvasInner({ schema, apply, readOnly = false, focusedId = null, onFocusChange, onExporterReady, height = '70vh', history }: Props) {
  const derivedNodes = useMemo(() => toNodes(schema), [schema]);
  const [nodes, setNodes, onNodesChange] = useNodesState<ElementNode>(derivedNodes);
  const edges = useMemo(() => toEdges(schema, nodes), [schema, nodes]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [textRange, setTextRange] = useState<{ id: string; start: number; end: number } | null>(null);
  const typedSinceOpen = useRef(false);
  useEffect(() => {
    typedSinceOpen.current = false;
    setTextRange(null);
  }, [editingId]);
  const [edgeId, setEdgeId] = useState<string | null>(null);
  const [reparenting, setReparenting] = useState(false);
  const [connecting, setConnecting] = useState(false);
  /** null = spento; 'primo' = aspetta il primo elemento; altrimenti l'id del primo elemento toccato. */
  const [linkStep, setLinkStep] = useState<null | 'primo' | string>(null);
  // Strumento sulla tela: su PC parte in 'select' (trascina = rettangolo, tieni Spazio o tasto destro/centrale = sposta);
  // su tablet/touch parte in 'pan' (dito = sposta, un tocco sul pulsante passa a 'select').
  const [canvasTool, setCanvasTool] = useState<'select' | 'pan'>(() => (isTouchPrimary() ? 'pan' : 'select'));
  const [spacePan, setSpacePan] = useState(false);
  const effectiveTool = spacePan ? 'pan' : canvasTool;
  const isSelect = effectiveTool === 'select';
  const pendingSelect = useRef<string | null>(null);
  const imageInput = useRef<HTMLInputElement>(null);
  // I "+" ai lati dei riquadri chiamano addNew, che è definita più sotto (dopo il caso "solo lettura")
  const addNewRef = useRef<(asChildOf: string | null, textOnly?: boolean, side?: 'left' | 'right') => void>(() => undefined);
  const flow = useReactFlow();
  // Serve a non far uscire dalla tela la barra degli elementi selezionati (vedi toolbarAlign)
  const viewport = useViewport();
  const wrapper = useRef<HTMLDivElement>(null);
  const background = schema.background;

  // Lo schema è la fonte di verità: a ogni modifica riallineiamo la tela mantenendo la selezione
  // e le misure già prese. Senza le misure React Flow nasconde il riquadro finché non lo rimisura:
  // il riquadro in cui si scrive sparirebbe per un attimo e perderebbe il fuoco (la scrittura si chiude).
  useEffect(() => {
    setNodes((prev) => {
      const selected = new Set(prev.filter((n) => n.selected).map((n) => n.id));
      const measured = new Map(prev.map((n) => [n.id, n.measured]));
      if (pendingSelect.current) {
        selected.clear();
        selected.add(pendingSelect.current);
        pendingSelect.current = null;
      }
      return derivedNodes.map((n) => {
        const size = measured.get(n.id);
        return { ...n, selected: selected.has(n.id), ...(size?.width ? { measured: size } : {}) };
      });
    });
  }, [derivedNodes, setNodes]);

  const selectedIds = useMemo(() => nodes.filter((n) => n.selected).map((n) => n.id), [nodes]);
  const onlyOne = selectedIds.length === 1 ? schema.elements.find((e) => e.id === selectedIds[0]) : undefined;
  const selectedEls = schema.elements.filter((e) => selectedIds.includes(e.id));
  // Se il riquadro in cui si scrive non è più selezionato (clic altrove), la scrittura finisce.
  // Un riquadro appena creato non è ancora selezionato per un attimo: si aspetta che lo diventi.
  const justCreated = useRef<string | null>(null);
  useEffect(() => {
    if (!editingId) return;
    if (selectedIds.includes(editingId)) {
      if (justCreated.current === editingId) justCreated.current = null;
      return;
    }
    if (justCreated.current !== editingId) setEditingId(null);
  }, [editingId, selectedIds]);

  // L'elemento "attivo" per il resto della pagina (es. dove aggiungere le parole dal testo originale)
  useEffect(() => {
    const next = selectedIds[0] ?? null;
    if (next !== focusedId) onFocusChange?.(next);
  }, [selectedIds, focusedId, onFocusChange]);

  /** Ogni modifica fissa prima le posizioni visibili: così nient'altro si sposta "da solo". */
  const edit = useCallback(
    (recipe: Recipe, options?: { history?: boolean }) => {
      if (!apply) return;
      const visible = new Map<string, Position>(flow.getNodes().map((n) => [n.id, n.position]));
      apply((d) => {
        freezePositions(visible)(d);
        recipe(d);
      }, options);
    },
    [apply, flow],
  );

  // Esportazione come immagine (con lo sfondo scelto)
  const exportPng = useCallback<CanvasExporter>(
    async (options) => {
      const viewport = wrapper.current?.querySelector<HTMLElement>('.react-flow__viewport');
      if (!viewport) throw new Error('Tela non pronta');
      const bounds = getNodesBounds(flow.getNodes());
      // Area dell'immagine: tutta la mappa più un margine, allargata o alzata per avere le proporzioni del foglio
      let w = bounds.width + 120;
      let h = bounds.height + 120;
      if (options?.aspect) {
        if (w / h < options.aspect) w = h * options.aspect;
        else h = w / options.aspect;
      }
      const scale = Math.min(2, MAX_EXPORT_SIDE / Math.max(w, h));
      const width = Math.round(w * scale);
      const heightPx = Math.round(h * scale);
      // La mappa viene centrata nell'immagine (getViewportForBounds calcola zoom e spostamento)
      const vp = getViewportForBounds(bounds, width, heightPx, 0.05, 4, 0.04);
      // Nell'immagine non servono i pallini per collegare né le maniglie per ridimensionare
      wrapper.current?.classList.add('exporting');
      try {
        return await toPng(viewport, {
          backgroundColor: background ?? '#ffffff',
          width,
          height: heightPx,
          style: { width: `${width}px`, height: `${heightPx}px`, transform: `translate(${vp.x}px, ${vp.y}px) scale(${vp.zoom})` },
        });
      } finally {
        wrapper.current?.classList.remove('exporting');
      }
    },
    [flow, background],
  );
  useEffect(() => {
    onExporterReady?.(exportPng);
    return () => onExporterReady?.(null);
  }, [exportPng, onExporterReady]);

  const actions = useMemo<CanvasActions>(
    () => ({
      editingId,
      changeText: (id, text, marks) => {
        // La prima modifica dopo aver aperto il riquadro crea un passo di "annulla", le altre no
        edit(updateRich(id, text, marks), { history: !typedSinceOpen.current });
        typedSinceOpen.current = true;
      },
      stopEditing: () => setEditingId(null),
      selectText: (id, start, end) => setTextRange({ id, start, end }),
      shortcut: (id, key, start, end) => {
        const el = schema.elements.find((e) => e.id === id);
        if (!el) return;
        if (start === end) edit(setLookMany([id], { [key]: el.look?.[key] ? undefined : true }));
        else edit(styleRange(id, start, end, markPatch(el.look, { [key]: !selectionLooks(el.look, el.text, el.marks, start, end).every((l) => !!l[key]) })));
      },
      linking: linkStep !== null,
      linkFrom: linkStep && linkStep !== 'primo' ? linkStep : null,
      connecting,
      single: selectedIds.length === 1 ? selectedIds[0] : null,
      addBeside: (id, side) => addNewRef.current(id, false, side),
      resize: (id, box) =>
        edit((d) => {
          setPosition(id, { x: box.x, y: box.y })(d);
          setLookMany([id], { width: Math.round(box.width), height: Math.round(box.height) })(d);
        }),
    }),
    [editingId, schema.elements, edit, linkStep, connecting, selectedIds],
  );

  const canvasStyle = { height, backgroundColor: background, printColorAdjust: 'exact', WebkitPrintColorAdjust: 'exact' } as const;

  if (readOnly || !apply) {
    return (
      <div style={canvasStyle} className="overflow-hidden rounded-xl border border-line bg-surface">
        <ReactFlow
          key={`${schema.id}:${schema.schemaType}:${schema.elements.length}`}
          nodes={derivedNodes}
          edges={toEdges(schema, derivedNodes)}
          nodeTypes={nodeTypes}
          connectionMode={ConnectionMode.Loose}
          fitView
          // Nelle anteprime la mappa intera deve stare nel riquadro, anche se è larga o alta (es. Ciclo)
          minZoom={0.05}
          fitViewOptions={{ padding: 0.16 }}
          nodesDraggable={false}
          nodesConnectable={false}
          elementsSelectable={false}
          proOptions={{ hideAttribution: true }}
        />
      </div>
    );
  }

  const center = () => {
    const box = wrapper.current?.getBoundingClientRect();
    return flow.screenToFlowPosition({ x: (box?.left ?? 0) + (box?.width ?? 600) / 2, y: (box?.top ?? 0) + (box?.height ?? 400) / 2 });
  };

  /** Trova una posizione libera vicino al centro per evitare sovrapposizioni con nodi già presenti. */
  const freeSpotNearCenter = (): Position => {
    const existing = flow.getNodes().map((n) => n.position);
    let pos = center();
    for (let step = 0; step < 12; step++) {
      const collides = existing.some((p) => Math.abs(p.x - pos.x) < 60 && Math.abs(p.y - pos.y) < 44);
      if (!collides) break;
      pos = { x: pos.x + 36, y: pos.y + 36 };
    }
    return pos;
  };

  const addNew = (asChildOf: string | null, textOnly = false, side: 'left' | 'right' = 'right') => {
    const id = newId('el');
    const parent = asChildOf ? flow.getNode(asChildOf) : undefined;
    let position = parent ? center() : freeSpotNearCenter();
    if (parent) {
      const width = parent.measured?.width ?? NODE_W;
      const x = side === 'right' ? parent.position.x + width + 80 : parent.position.x - NODE_W - 80;
      // Sotto i rami che l'elemento ha già da quella parte, così il nuovo non si sovrappone
      const sameSide = flow
        .getNodes()
        .filter((n) => schema.elements.find((e) => e.id === n.id)?.parentId === asChildOf && (side === 'right' ? n.position.x > parent.position.x : n.position.x < parent.position.x));
      const y = sameSide.length ? Math.max(...sameSide.map((n) => n.position.y + (n.measured?.height ?? NODE_H))) + 24 : parent.position.y;
      position = { x, y };
    }
    pendingSelect.current = id;
    edit((d) => {
      addChild(asChildOf, { id, text: textOnly ? 'Testo' : 'Nuovo' }, position)(d);
      if (textOnly) setLookMany([id], { shape: 'none' })(d);
    });
    justCreated.current = id;
    setEditingId(id);
  };
  addNewRef.current = addNew;

  const addImage = async (file: File) => {
    const imageData = await readImageFile(file);
    edit(addChild(onlyOne?.id ?? null, { kind: 'image', imageData, text: file.name }, center()));
  };

  /** "✦ Sistema la mappa": ridispone tutto con le misure vere dei riquadri e centra la vista. */
  const tidy = () => {
    const sizes = new Map<string, Size>();
    const currentPositions = new Map<string, Position>();
    for (const n of flow.getNodes()) {
      currentPositions.set(n.id, n.position);
      if (n.measured?.width && n.measured?.height) sizes.set(n.id, { width: n.measured.width, height: n.measured.height });
    }
    edit(setPositions(tidyLayout(schema.elements, canvasLayout(schema), sizes, schema.links, currentPositions)));
    setTimeout(() => flow.fitView({ padding: 0.1, duration: 300 }), 50);
  };

  const selectAll = (value: boolean) => setNodes((ns) => ns.map((n) => ({ ...n, selected: value })));
  /**
   * Selezione multipla con un tocco: la tela seleziona da sola l'elemento toccato (e deseleziona gli altri),
   * quindi si riparte dalla selezione di PRIMA del tocco e si aggiunge o toglie solo quell'elemento.
   */
  const toggleNode = (id: string) => {
    const before = new Set(selectedIds);
    if (before.has(id)) before.delete(id);
    else before.add(id);
    setNodes((ns) => ns.map((n) => ({ ...n, selected: before.has(n.id) })));
  };

  // Formato della selezione: un pulsante è "acceso" se lo è per tutti gli elementi selezionati
  // (la forma normale del tipo di schema conta come scelta, così i pulsanti dicono quello che si vede)
  const typeShape = getSchemaType(schema.schemaType).shape;
  const all = (pick: (l: Look) => boolean) =>
    selectedEls.length > 0 && selectedEls.every((e) => pick({ ...(typeShape ? { shape: typeShape } : {}), ...e.look }));

  // Riga "Testo": se mentre si scrive sono selezionate alcune lettere, vale solo per quelle;
  // altrimenti per gli elementi selezionati interi.
  const editingEl = editingId ? schema.elements.find((e) => e.id === editingId) : undefined;
  const part =
    editingEl && textRange?.id === editingEl.id && textRange.end > textRange.start
      ? { el: editingEl, start: Math.min(textRange.start, editingEl.text.length), end: Math.min(textRange.end, editingEl.text.length) }
      : null;
  // Senza niente di selezionato la riga "Testo" vale per TUTTO lo schema (come se fosse già tutto selezionato)
  const textEls = selectedEls.length ? selectedEls : schema.elements.filter((e) => e.kind !== 'image');
  const textIds = textEls.map((e) => e.id);
  const textLooks: Look[] = part ? selectionLooks(part.el.look, part.el.text, part.el.marks, part.start, part.end) : textEls.map((e) => e.look ?? {});
  const allText = (pick: (l: Look) => boolean) => textLooks.length > 0 && textLooks.every(pick);
  const format = (patch: Partial<Look>) => {
    if (!part) {
      edit(setLookMany(textIds, patch));
      return;
    }
    const { align, valign, ...rest } = patch;
    edit((d) => {
      // L'allineamento (orizzontale e verticale) vale per l'intero riquadro
      const boxPatch: Partial<Look> = {};
      if ('align' in patch) boxPatch.align = align;
      if ('valign' in patch) boxPatch.valign = valign;
      if (Object.keys(boxPatch).length) setLookMany([part.el.id], boxPatch)(d);
      if (Object.keys(rest).length) styleRange(part.el.id, part.start, part.end, markPatch(part.el.look, rest))(d);
    });
    // La selezione torna visibile nel riquadro (anche dopo aver usato un menu)
    requestAnimationFrame(() => {
      const box = wrapper.current?.querySelector<HTMLElement>(`[role="textbox"][data-id="${escId(part.el.id)}"]`);
      if (!box) return;
      box.focus();
      setOffsets(box, part.start, part.end);
    });
  };
  const toggleLook = (key: 'bold' | 'italic' | 'underline') => format({ [key]: allText((l) => !!l[key]) ? undefined : true });
  /** Elenco puntato o numerato: ogni riga del testo di ogni elemento selezionato diventa una voce. */
  const toggleLists = (kind: ListKind) =>
    edit((d) => {
      for (const id of selectedIds) {
        const el = d.elements.find((e) => e.id === id);
        if (el && el.kind !== 'image') updateElement(id, { text: toggleList(el.text || ' ', kind).trimEnd() || (kind === 'bullet' ? '• ' : '1. ') })(d);
      }
    });
  const allLists = (kind: ListKind) =>
    selectedEls.length > 0 &&
    selectedEls.every(
      (e) =>
        e.text
          .split('\n')
          .filter((l) => l.trim())
          .every((l) => listKindOf(l) === kind) && e.text.trim() !== '',
    );

  /** Testo più grande o più piccolo di 2 px, per ogni elemento selezionato (da 10 a 72 px). */
  const stepSize = (delta: 1 | -1) =>
    part
      ? format({ fontSize: Math.max(10, Math.min(72, fontPx(textLooks[0] ?? {}) + 2 * delta)) })
      : edit(stepFontSizes(textIds, delta));
  const sizeShown = textLooks.length ? fontPx(textLooks[0]) : 16;
  const sameInk = textLooks.length && textLooks.every((l) => l.textColor === textLooks[0].textColor) ? textLooks[0].textColor : undefined;
  const hasSelection = selectedIds.length > 0;

  const copyCanvasSelection = async () => {
    const plain = part
      ? part.el.text.slice(part.start, part.end)
      : selectedEls
          .filter((e) => e.kind !== 'image')
          .map((e) => e.text)
          .filter(Boolean)
          .join('\n');
    if (plain) await writeClipboard(plain);
  };

  const cutCanvasSelection = async () => {
    if (part) {
      await writeClipboard(part.el.text.slice(part.start, part.end));
      const nextText = part.el.text.slice(0, part.start) + part.el.text.slice(part.end);
      const nextMarks = adjustMarks(part.el.text, nextText, part.el.marks) ?? [];
      edit(updateRich(part.el.id, nextText, nextMarks));
      setTextRange(null);
      requestAnimationFrame(() => {
        const box = wrapper.current?.querySelector<HTMLElement>(`[role="textbox"][data-id="${escId(part.el.id)}"]`);
        if (box) {
          box.focus();
          setOffsets(box, part.start);
        }
      });
      return;
    }
    if (!selectedIds.length) return;
    await copyCanvasSelection();
    edit(removeElements(selectedIds));
  };

  const pasteIntoCanvas = async () => {
    const pasted = await readClipboard();
    if (!pasted) return;
    if (editingEl && editingEl.kind !== 'image') {
      const box = wrapper.current?.querySelector<HTMLElement>(`[role="textbox"][data-id="${escId(editingEl.id)}"]`);
      const live = box && document.activeElement === box ? getOffsets(box) : null;
      const start = live ? live.start : textRange && textRange.id === editingEl.id ? Math.min(textRange.start, editingEl.text.length) : editingEl.text.length;
      const end = live ? live.end : textRange && textRange.id === editingEl.id ? Math.min(textRange.end, editingEl.text.length) : start;
      const nextText = editingEl.text.slice(0, start) + pasted + editingEl.text.slice(end);
      const nextMarks = adjustMarks(editingEl.text, nextText, editingEl.marks) ?? [];
      edit(updateRich(editingEl.id, nextText, nextMarks));
      setTextRange(null);
      requestAnimationFrame(() => {
        const b = wrapper.current?.querySelector<HTMLElement>(`[role="textbox"][data-id="${escId(editingEl.id)}"]`);
        if (b) {
          b.focus();
          setOffsets(b, start + pasted.length);
        }
      });
      return;
    }
    // Nessun riquadro in modifica: crea un nuovo riquadro vicino al centro (o vicino all'elemento selezionato)
    const id = newId('el');
    const selectedNode = onlyOne ? flow.getNode(onlyOne.id) : undefined;
    const position = selectedNode
      ? { x: selectedNode.position.x + 40, y: selectedNode.position.y + (selectedNode.measured?.height ?? NODE_H) + 32 }
      : freeSpotNearCenter();
    pendingSelect.current = id;
    edit(addChild(onlyOne?.parentId ?? null, { id, text: pasted }, position));
  };

  /** Comandi del testo: per la barra sopra gli elementi selezionati e per "Aa" (tutta la mappa). */
  const textTools = (up = false) => (
    <>
      <FontPicker value={textLooks.length && textLooks.every((l) => l.font === textLooks[0].font) ? textLooks[0].font : undefined} onChange={(font) => format({ font })} />
      <Tool active={allText((l) => !!l.bold)} onClick={() => toggleLook('bold')} label="Grassetto">
        <b>G</b>
      </Tool>
      <Tool active={allText((l) => !!l.italic)} onClick={() => toggleLook('italic')} label="Corsivo">
        <i>C</i>
      </Tool>
      <Tool active={allText((l) => !!l.underline)} onClick={() => toggleLook('underline')} label="Sottolineato">
        <u>S</u>
      </Tool>
      <SizeMenu size={sizeShown} up={up} onStep={stepSize} onSet={(px) => format({ fontSize: px })} />
      <AlignMenu
        up={up}
        value={textLooks.length && textLooks.every((l) => l.align === textLooks[0].align) ? textLooks[0].align : undefined}
        onPick={(align) => format({ align: align === 'left' ? undefined : align })}
        valign={textLooks.length && textLooks.every((l) => (l.valign ?? 'middle') === (textLooks[0].valign ?? 'middle')) ? (textLooks[0].valign ?? 'middle') : undefined}
        onPickValign={(valign) => format({ valign: valign === 'middle' ? undefined : valign })}
      />
      <ColorMenu label="Colore del testo" up={up} icon={<span className="font-bold">A</span>} colors={INK_COLORS} value={sameInk} onPick={(c) => format({ textColor: c })} />
    </>
  );
  const shapeName = (shape: NonNullable<Look['shape']>) =>
    shape === 'rect' ? 'Rettangolo' : shape === 'pill' ? 'Ovale' : shape === 'circle' ? 'Cerchio' : 'Solo testo, senza riquadro';
  const shapeIcon = (shape: NonNullable<Look['shape']>) => (shape === 'rect' ? '▭' : shape === 'pill' ? '⬭' : shape === 'circle' ? '◯' : 'T');
  const currentShape = (['rect', 'pill', 'circle', 'none'] as const).find((shape) => all((l) => (l.shape ?? 'rect') === shape));
  const modeHint = linkStep
    ? linkStep === 'primo'
      ? 'Collega: tocca il primo elemento'
      : 'Collega: ora tocca il secondo elemento'
    : reparenting
      ? 'Tocca il nuovo genitore'
      : isTouchPrimary() && isSelect
        ? 'Seleziona: tocca gli elementi o trascina un rettangolo'
        : null;
  /**
   * La barra sopra gli elementi selezionati è centrata su di loro; vicino ai bordi della tela
   * si allinea al loro lato sinistro o destro, così non esce dalla tela e resta tutta visibile.
   */
  const toolbarAlign = (() => {
    const first = hasSelection ? flow.getNode(selectedIds[0]) : undefined;
    const width = wrapper.current?.clientWidth;
    if (!first || !width) return 'center' as const;
    const middle = (first.position.x + (first.measured?.width ?? NODE_W) / 2) * viewport.zoom + viewport.x;
    return middle > width * 0.65 ? ('end' as const) : middle < width * 0.35 ? ('start' as const) : ('center' as const);
  })();
  const stopMode = () => {
    setLinkStep(null);
    setReparenting(false);
    if (isTouchPrimary()) setCanvasTool('pan');
  };

  // Tasti tastiera affidabili sulla tela:
  // - Spazio (tenuto premuto): passa temporaneamente a "Sposta la tela" (✋)
  // - V / H: seleziona (⬚) / sposta la tela (✋)
  // - Canc/Backspace: elimina riquadri o frecce selezionate
  // - Esc/Invio: esce da "Collega" / "Attacca"
  useEffect(() => {
    const isTypingTarget = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);

    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      if (e.code === 'Space' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (!e.repeat) setSpacePan(true);
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !editingId) {
        const lower = e.key.toLowerCase();
        if (lower === 'v') {
          setCanvasTool('select');
          return;
        }
        if (lower === 'h') {
          setCanvasTool('pan');
          return;
        }
      }
      if (e.key === 'Escape' || (e.key === 'Enter' && (linkStep !== null || reparenting))) {
        if (linkStep !== null || reparenting) {
          e.preventDefault();
          stopMode();
        } else if (edgeId) {
          setEdgeId(null);
        } else if (selectedIds.length > 0) {
          selectAll(false);
        }
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && !editingId) {
        if (edgeId) {
          e.preventDefault();
          const link = selectedEdge(edgeId, schema);
          const childId = treeEdgeChild(edgeId);
          if (link) edit(removeLink(link.id));
          else if (childId) edit(setParent(childId, null));
          setEdgeId(null);
        } else if (selectedIds.length > 0) {
          e.preventDefault();
          edit(removeElements(selectedIds));
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePan(false);
    };
    const onBlur = () => setSpacePan(false);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [editingId, edgeId, linkStep, reparenting, selectedIds, schema, edit]);

  return (
    <CanvasContext.Provider value={actions}>
      <div
        ref={wrapper}
        style={canvasStyle}
        className={`relative overflow-hidden rounded-xl border border-line bg-surface print:border-0 ${effectiveTool === 'pan' ? 'cursor-grab active:cursor-grabbing' : ''}`}
      >
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          connectionMode={ConnectionMode.Loose}
          fitView
          minZoom={0.25}
          maxZoom={2.5}
          zoomOnDoubleClick={false}
          edgesReconnectable
          reconnectRadius={24}
          deleteKeyCode={['Delete', 'Backspace']}
          // Su PC: tasto sinistro sul vuoto seleziona col rettangolo (tocco parziale basta);
          // tasto centrale/destro, tieni Spazio o strumento ✋ spostano la tela.
          multiSelectionKeyCode={['Control', 'Meta', 'Shift']}
          selectionMode={SelectionMode.Partial}
          selectionOnDrag={isSelect}
          panOnDrag={isSelect ? [1, 2] : true}
          onPaneContextMenu={(e) => e.preventDefault()}
          onNodeClick={(_, node) => {
            if (linkStep) {
              // "Collega": primo tocco = partenza, secondo tocco = arrivo (poi esce da solo)
              if (linkStep === 'primo' || linkStep === node.id) setLinkStep(node.id);
              else {
                edit(addLink(linkStep, node.id));
                setLinkStep(null);
              }
              return;
            }
            if (reparenting && onlyOne && node.id !== onlyOne.id) {
              edit(setParent(onlyOne.id, node.id));
              setReparenting(false);
              return;
            }
            setEdgeId(null);
            if (isTouchPrimary() && isSelect) toggleNode(node.id);
          }}
          onNodeDoubleClick={(_, node) => setEditingId(node.id)}
          onPaneClick={() => {
            setEdgeId(null);
            if (linkStep && linkStep !== 'primo') setLinkStep('primo');
            setReparenting(false);
            if (!(isTouchPrimary() && isSelect)) selectAll(false);
          }}
          onEdgeClick={(_, edge) => {
            setEdgeId(edge.id);
            selectAll(false);
          }}
          // Trascina un estremo della freccia o del ramo per riattaccarlo a un altro lato o riquadro
          onConnectStart={() => setConnecting(true)}
          onConnectEnd={() => setConnecting(false)}
          onReconnectStart={() => setConnecting(true)}
          onReconnectEnd={() => setConnecting(false)}
          onReconnect={(oldEdge, next) => {
            if (!next.source || !next.target || next.source === next.target) return;
            const sidePatch: Partial<LinkLook> = {
              sourceSide: toHandleSide(next.sourceHandle),
              targetSide: toHandleSide(next.targetHandle),
            };
            const childId = treeEdgeChild(oldEdge.id);
            if (childId) {
              edit(reconnectBranch(childId, next.source, next.target, sidePatch));
            } else {
              edit(reconnectLink(oldEdge.id, next.source, next.target, sidePatch));
            }
          }}
          // Raggio abbastanza stretto da agganciare con precisione il lato scelto (sopra/sinistra/sotto/destra)
          connectionRadius={28}
          onNodeDragStop={(_, __, dragged) => {
            // Una sola voce nell'annulla anche se si spostano più elementi insieme
            edit((d) => dragged.forEach((n) => setPosition(n.id, n.position)(d)));
          }}
          onConnect={(c: Connection) => {
            if (!c.source || !c.target || c.source === c.target) return;
            const sidePatch: Partial<LinkLook> = {
              sourceSide: toHandleSide(c.sourceHandle),
              targetSide: toHandleSide(c.targetHandle),
            };
            // Se i due riquadri sono già collegati da un ramo, aggiorna i suoi punti di aggancio
            const existingChild = schema.elements.find((e) => e.id === c.target && e.parentId === c.source);
            if (existingChild) edit(setBranchLook(existingChild.id, sidePatch));
            else edit(addLink(c.source, c.target, undefined, sidePatch));
          }}
          onNodesDelete={(deleted) => edit(removeElements(deleted.map((n) => n.id)))}
          onEdgesDelete={(deleted) =>
            edit((d) => deleted.forEach((e) => (e.id.startsWith(TREE) ? setParent(e.id.slice(TREE.length), null)(d) : removeLink(e.id)(d))))
          }
          proOptions={{ hideAttribution: true }}
        >
          {/* Barra compatta sopra gli elementi selezionati: compare solo quando serve */}
          <NodeToolbar nodeId={selectedIds} isVisible={hasSelection && !linkStep && !reparenting} position={HandlePosition.Top} offset={18} align={toolbarAlign}>
            <div
              role="toolbar"
              aria-label={selectedIds.length === 1 ? 'Comandi dell’elemento' : `Comandi dei ${selectedIds.length} elementi selezionati`}
              className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1 text-ink shadow-lg"
            >
              {onlyOne && onlyOne.kind !== 'image' && (
                <Tool onClick={() => setEditingId(onlyOne.id)} label="Scrivi il testo">
                  ✎
                </Tool>
              )}
              {part && <span className="px-1 text-xs font-semibold text-ink-soft">Lettere:</span>}
              {textTools()}
              <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-line" />
              <ColorMenu
                label="Colore del riquadro"
                icon={<span aria-hidden="true">◼</span>}
                colors={NODE_COLORS}
                value={selectedEls.length === 1 ? selectedEls[0].look?.color : undefined}
                onPick={(c) => edit(setLookMany(selectedIds, { color: c }))}
              />
              <Dropdown label="Forma del riquadro" trigger={<span>{currentShape ? shapeIcon(currentShape) : '▭'}</span>}>
                {(close) => (
                  <div className="flex w-56 flex-col">
                    {(['rect', 'pill', 'circle', 'none'] as const).map((shape) => (
                      <MenuItem
                        key={shape}
                        active={currentShape === shape}
                        onClick={() => {
                          edit(setLookMany(selectedIds, { shape }));
                          close();
                        }}
                      >
                        <span className="w-5 text-center">{shapeIcon(shape)}</span> {shapeName(shape)}
                      </MenuItem>
                    ))}
                    <MenuItem
                      onClick={() => {
                        edit(setLookMany(selectedIds, { width: undefined, height: undefined }));
                        close();
                      }}
                    >
                      <span className="w-5 text-center">↔</span> Misura automatica
                    </MenuItem>
                  </div>
                )}
              </Dropdown>
              {onlyOne && (
                <Tool
                  active={onlyOne.kind === 'question'}
                  onClick={() => edit(updateElement(onlyOne.id, { kind: onlyOne.kind === 'question' ? 'text' : 'question' }))}
                  label="Segna come domanda"
                >
                  ?
                </Tool>
              )}
              <Dropdown label="Altri comandi" trigger={<span aria-hidden="true">⋯</span>} align="right">
                {(close) => (
                  <div className="flex w-60 flex-col">
                    <MenuItem active={allLists('bullet')} onClick={() => (toggleLists('bullet'), close())}>
                      • Elenco puntato
                    </MenuItem>
                    <MenuItem active={allLists('number')} onClick={() => (toggleLists('number'), close())}>
                      1. Elenco numerato
                    </MenuItem>
                    {onlyOne && (
                      <>
                        <MenuItem onClick={() => (addNew(onlyOne.parentId ?? null), close())}>＋ Nuovo elemento accanto</MenuItem>
                        <MenuItem onClick={() => (setReparenting(true), close())}>↪ Attacca a un altro elemento…</MenuItem>
                        {onlyOne.parentId && <MenuItem onClick={() => (edit(setParent(onlyOne.id, null)), close())}>✂ Stacca dal ramo</MenuItem>}
                        <MenuItem onClick={() => (setLinkStep(onlyOne.id), close())}>↗ Collega a un altro elemento…</MenuItem>
                      </>
                    )}
                    <MenuItem onClick={() => (selectAll(false), close())}>Deseleziona</MenuItem>
                  </div>
                )}
              </Dropdown>
              <Tool onClick={() => void copyCanvasSelection()} label={part ? 'Copia il testo selezionato' : 'Copia'}>
                <IconCopy size={15} className="mx-auto" />
              </Tool>
              <Tool onClick={() => void cutCanvasSelection()} label={part ? 'Taglia il testo selezionato' : 'Taglia'}>
                <IconScissors size={15} className="mx-auto" />
              </Tool>
              <Tool onClick={() => void pasteIntoCanvas()} label="Incolla">
                <IconPaste size={15} className="mx-auto" />
              </Tool>
              <Tool danger onClick={() => edit(removeElements(selectedIds))} label={selectedIds.length === 1 ? 'Elimina l’elemento' : 'Elimina gli elementi selezionati'}>
                🗑
              </Tool>
            </div>
          </NodeToolbar>
        </ReactFlow>

        {/* Un'indicazione in alto quando la tela aspetta un tocco (collega, attacca, selezione multipla) */}
        {modeHint && (
          <div className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-2 rounded-full border border-line bg-surface px-4 py-1.5 text-sm shadow-md print:hidden">
            <span aria-live="polite">{modeHint}</span>
            <button type="button" onClick={stopMode} aria-label="Annulla" className="rounded-full px-1 font-semibold hover:bg-surface-2">
              ✕
            </button>
          </div>
        )}

        {/* Freccia o ramo selezionato: i suoi comandi, compatti, in alto sulla tela */}
        {edgeId && (selectedEdge(edgeId, schema) || treeEdgeChild(edgeId)) && (
          <div className="absolute left-1/2 top-3 z-10 max-w-[calc(100%-1.5rem)] -translate-x-1/2 print:hidden">
            <EdgeTools
              key={edgeId}
              look={selectedEdge(edgeId, schema)?.look ?? schema.elements.find((e) => e.id === treeEdgeChild(edgeId))?.branchLook}
              isBranch={!selectedEdge(edgeId, schema)}
              label={selectedEdge(edgeId, schema)?.label}
              onLook={(patch) => {
                const link = selectedEdge(edgeId, schema);
                edit(link ? setLinkLook(link.id, patch) : setBranchLook(treeEdgeChild(edgeId)!, patch));
              }}
              onLabel={(text) => edit(setLinkLabel(edgeId, text))}
              onConvert={() => {
                const link = selectedEdge(edgeId, schema);
                edit(link ? linkToBranch(link.id) : branchToLink(treeEdgeChild(edgeId)!));
                setEdgeId(null);
              }}
              onRemove={() => {
                const link = selectedEdge(edgeId, schema);
                edit(link ? removeLink(link.id) : setParent(treeEdgeChild(edgeId)!, null));
                setEdgeId(null);
              }}
              onClose={() => setEdgeId(null)}
            />
          </div>
        )}

        {/* Barra in basso: sposta/seleziona, zoom, annulla, aggiungi, testo di tutta la mappa, altri comandi */}
        <div
          role="toolbar"
          aria-label="Comandi della tela"
          className="absolute bottom-3 left-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-wrap items-center gap-1 rounded-xl border border-line bg-surface p-1 shadow-md print:hidden"
        >
          <div className="inline-flex items-center gap-0.5 rounded-lg bg-paper p-0.5" role="group" aria-label="Strumento della tela">
            <Tool
              active={effectiveTool === 'pan'}
              onClick={() => setCanvasTool('pan')}
              label="Sposta la tela (H · oppure tieni Spazio o trascina col tasto destro)"
            >
              <IconHand size={16} className="mx-auto" />
            </Tool>
            <Tool
              active={effectiveTool === 'select'}
              onClick={() => setCanvasTool('select')}
              label="Seleziona riquadri trascinando (V)"
            >
              <IconSelectBox size={16} className="mx-auto" />
            </Tool>
          </div>
          <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-line" />
          <Tool onClick={() => void flow.zoomOut({ duration: 150 })} label="Allontana (zoom −)">
            −
          </Tool>
          <Tool onClick={() => void flow.zoomIn({ duration: 150 })} label="Avvicina (zoom +)">
            +
          </Tool>
          <Tool onClick={() => void flow.fitView({ padding: 0.1, duration: 300 })} label="Mostra tutta la mappa">
            ⤢
          </Tool>
          {history && (
            <>
              <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-line" />
              <Tool onClick={history.undo} disabled={!history.canUndo} label="Annulla (Ctrl+Z)">
                ↶
              </Tool>
              <Tool onClick={history.redo} disabled={!history.canRedo} label="Ripristina (Ctrl+Y)">
                ↷
              </Tool>
            </>
          )}
          <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-line" />
          <Dropdown label="Aggiungi" trigger={<span>＋ Aggiungi</span>} up>
            {(close) => (
              <div className="flex w-56 flex-col">
                <MenuItem onClick={() => (addNew(null), close())}>▭ Riquadro</MenuItem>
                <MenuItem onClick={() => (addNew(null, true), close())}>T Testo libero</MenuItem>
                <MenuItem onClick={() => (setLinkStep('primo'), close())}>↗ Collega due elementi</MenuItem>
                <MenuItem onClick={() => (imageInput.current?.click(), close())}>
                  <span className="inline-flex items-center gap-2">
                    <IconImage size={15} /> Immagine
                  </span>
                </MenuItem>
              </div>
            )}
          </Dropdown>
          <Tool onClick={() => void pasteIntoCanvas()} label="Incolla testo come nuovo riquadro">
            <span className="inline-flex items-center gap-1 text-xs">
              <IconPaste size={15} />
              <span className="hidden sm:inline">Incolla</span>
            </span>
          </Tool>
          {/* Senza niente di selezionato il formato vale per tutta la mappa */}
          {!hasSelection && (
            <Dropdown label="Testo di tutta la mappa" trigger={<span>Aa</span>} up>
              <div className="flex flex-col gap-1">
                <span className="text-xs font-semibold text-ink-soft">Testo di tutta la mappa</span>
                <div className="flex items-center gap-1">{textTools(true)}</div>
              </div>
            </Dropdown>
          )}
          <Dropdown label="Altri comandi della tela" trigger={<span aria-hidden="true">⋯</span>} up>
            {(close) => (
              <div className="flex w-64 flex-col">
                <MenuItem active={linkStep !== null} onClick={() => (setLinkStep((v) => (v === null ? 'primo' : null)), close())}>
                  ↗ Collega due elementi
                </MenuItem>
                <MenuItem onClick={() => (selectAll(true), close())}>Seleziona tutti</MenuItem>
                <MenuItem onClick={() => (tidy(), close())}>✦ Sistema la mappa</MenuItem>
                <MenuItem onClick={() => (edit(colorByBranch()), close())}>🎨 Colori per ramo</MenuItem>
              </div>
            )}
          </Dropdown>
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
    </CanvasContext.Provider>
  );
}

const selectedEdge = (id: string | null, schema: StudySchema) => (id ? schema.links.find((l) => l.id === id) : undefined);
const treeEdgeChild = (id: string | null) => (id?.startsWith(TREE) ? id.slice(TREE.length) : null);

/** Comandi della freccia o del ramo selezionato, compatti (linea, punta e colore in tendine). */
function EdgeTools({
  look,
  isBranch,
  label,
  onLook,
  onLabel,
  onConvert,
  onRemove,
  onClose,
}: {
  look?: LinkLook;
  isBranch: boolean;
  label?: string;
  onLook: (patch: Partial<LinkLook>) => void;
  onLabel: (text: string) => void;
  onConvert: () => void;
  onRemove: () => void;
  onClose: () => void;
}) {
  const width = look?.width ?? 2;
  const line = look?.line ?? 'solid';
  const arrow = look?.arrow ?? (isBranch ? undefined : 'end');
  const curve = look?.curve;
  const lineIcon = (l: NonNullable<LinkLook['line']>) => (l === 'solid' ? '━━' : l === 'dashed' ? '╍╍' : '┈┈');
  return (
    <div role="toolbar" aria-label={isBranch ? 'Comandi del ramo' : 'Comandi della freccia'} className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface p-1 text-ink shadow-lg">
      <span className="px-1 text-sm font-semibold">{isBranch ? 'Ramo' : 'Freccia'}</span>
      {!isBranch && (
        <input
          defaultValue={label ?? ''}
          onBlur={(e) => onLabel(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
          className="min-h-9 w-36 rounded-lg border border-line bg-paper px-2 text-sm"
          placeholder="Etichetta, es. causa"
          aria-label="Etichetta della freccia"
        />
      )}
      <Dropdown label="Linea, forma e spessore" trigger={<span>{lineIcon(line)}</span>}>
        <div className="flex w-52 flex-col gap-1">
          {(['solid', 'dashed', 'dotted'] as const).map((l) => (
            <MenuItem key={l} active={line === l} onClick={() => onLook({ line: l })}>
              <span className="w-8">{lineIcon(l)}</span> {l === 'solid' ? 'Piena' : l === 'dashed' ? 'Tratteggiata' : 'A puntini'}
            </MenuItem>
          ))}
          <div className="my-0.5 border-t border-line" />
          <MenuItem active={curve === 'straight'} onClick={() => onLook({ curve: 'straight' })}>
            <span className="w-8">╱</span> Linea dritta
          </MenuItem>
          <MenuItem active={curve === 'smooth'} onClick={() => onLook({ curve: 'smooth' })}>
            <span className="w-8">∿</span> Linea curva
          </MenuItem>
          <div className="flex items-center justify-between gap-1 border-t border-line pt-1">
            <FormatTool onClick={() => onLook({ width: Math.max(1, width - 1) })} label="Linea più sottile">
              −
            </FormatTool>
            <span className="text-sm" aria-live="polite">
              spessore {width}
            </span>
            <FormatTool onClick={() => onLook({ width: Math.min(10, width + 1) })} label="Linea più spessa">
              +
            </FormatTool>
          </div>
        </div>
      </Dropdown>
      <Dropdown label="Punta" trigger={<span>{arrow === 'both' ? '↔' : arrow === 'end' ? '→' : '—'}</span>}>
        {(close) => (
          <div className="flex w-44 flex-col">
            <MenuItem active={arrow === 'none' || arrow === undefined} onClick={() => (onLook({ arrow: 'none' }), close())}>
              — Senza punta
            </MenuItem>
            <MenuItem active={arrow === 'end'} onClick={() => (onLook({ arrow: 'end' }), close())}>
              → Punta alla fine
            </MenuItem>
            <MenuItem active={arrow === 'both'} onClick={() => (onLook({ arrow: 'both' }), close())}>
              ↔ Punta ai due capi
            </MenuItem>
          </div>
        )}
      </Dropdown>
      <Dropdown label="Punti di aggancio" trigger={<span aria-hidden="true">⊙</span>}>
        <div className="flex w-60 flex-col gap-2 p-1 text-xs">
          <div>
            <p className="mb-1 font-semibold text-ink-soft">Partenza</p>
            <div className="grid grid-cols-5 gap-1">
              <button
                type="button"
                onClick={() => onLook({ sourceSide: undefined })}
                className={`rounded-md border px-1.5 py-1 font-semibold ${!look?.sourceSide ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-paper hover:bg-surface-2'}`}
              >
                Auto
              </button>
              {SIDES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  title={`Parte da: ${s.label.toLowerCase()}`}
                  onClick={() => onLook({ sourceSide: s.id })}
                  className={`rounded-md border px-1.5 py-1 font-semibold ${look?.sourceSide === s.id ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-paper hover:bg-surface-2'}`}
                >
                  {s.id === 't' ? '↑' : s.id === 'r' ? '→' : s.id === 'b' ? '↓' : '←'}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1 font-semibold text-ink-soft">Arrivo</p>
            <div className="grid grid-cols-5 gap-1">
              <button
                type="button"
                onClick={() => onLook({ targetSide: undefined })}
                className={`rounded-md border px-1.5 py-1 font-semibold ${!look?.targetSide ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-paper hover:bg-surface-2'}`}
              >
                Auto
              </button>
              {SIDES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  title={`Arriva a: ${s.label.toLowerCase()}`}
                  onClick={() => onLook({ targetSide: s.id })}
                  className={`rounded-md border px-1.5 py-1 font-semibold ${look?.targetSide === s.id ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-paper hover:bg-surface-2'}`}
                >
                  {s.id === 't' ? '↑' : s.id === 'r' ? '→' : s.id === 'b' ? '↓' : '←'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </Dropdown>
      <ColorMenu label="Colore della linea" icon={<span aria-hidden="true">╱</span>} colors={LINE_COLORS} value={look?.color} onPick={(c) => onLook({ color: c })} />
      <Dropdown label="Altri comandi della linea" trigger={<span aria-hidden="true">⋯</span>} align="right">
        {(close) => (
          <div className="flex w-64 flex-col">
            <MenuItem
              onClick={() => (
                onLook({
                  line: undefined,
                  width: undefined,
                  color: undefined,
                  arrow: undefined,
                  curve: undefined,
                  sourceSide: undefined,
                  targetSide: undefined,
                }),
                close()
              )}
            >
              ↺ Aspetto normale
            </MenuItem>
            <MenuItem onClick={() => (onConvert(), close())}>{isBranch ? '⇢ Trasforma in freccia' : '⑂ Trasforma in ramo'}</MenuItem>
          </div>
        )}
      </Dropdown>
      <Tool danger onClick={onRemove} label={isBranch ? 'Stacca questo ramo' : 'Elimina la freccia'}>
        {isBranch ? '✂' : '🗑'}
      </Tool>
      <Tool onClick={onClose} label="Chiudi">
        ✕
      </Tool>
    </div>
  );
}

function Tool({
  children,
  onClick,
  label,
  active,
  danger,
  disabled,
}: {
  children: ReactNode;
  onClick: () => void;
  label: string;
  active?: boolean;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      // mousedown: il pulsante non ruba il cursore al riquadro in cui si scrive
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`min-h-9 min-w-9 rounded-lg border px-2 text-sm font-semibold disabled:opacity-40 ${active ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface hover:bg-surface-2'} ${danger ? 'text-danger' : ''}`}
    >
      {children}
    </button>
  );
}
