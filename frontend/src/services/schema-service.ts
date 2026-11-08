/**
 * OPERAZIONI DI MODIFICA DELLO SCHEMA (Zero Prompt-Loop)
 * ------------------------------------------------------
 * Ogni funzione qui restituisce una "ricetta" (recipe) che modifica una bozza
 * dello schema. L'editor la applica con Immer, che produce un nuovo oggetto
 * immutabile: così React aggiorna da solo tutte e 3 le viste e l'annulla
 * (undo) funziona gratis.
 *
 * Esempio d'uso:  editor.apply(toggleToken('block_01', 't3'))
 */
import {
  GRANULARITY_LEVELS,
  type Granularity,
  type MariaRow,
  type MariaSubRow,
  type StudyBlock,
  type StudySchema,
  type ViewType,
  type GraphNode,
} from '../domain/study-schema';

export type Recipe = (draft: StudySchema) => void;

/**
 * Riferimento a una cella dell'editor.
 * `subRow` assente = riga principale del blocco; numero = indice della sotto-riga.
 */
export type CellRef =
  | { kind: 'anchor'; blockId: string; subRow?: number }
  | { kind: 'center'; blockId: string; subRow?: number }
  | { kind: 'answer'; blockId: string; subRow?: number }
  | { kind: 'question'; blockId: string; subRow?: number }
  | { kind: 'node'; blockId: string; nodeId: string };

// ---------------------------------------------------------------------------
// Funzioni di supporto
// ---------------------------------------------------------------------------

function findBlock(draft: StudySchema, blockId: string): StudyBlock {
  const block = draft.blocks.find((b) => b.id === blockId);
  if (!block) throw new Error(`Blocco non trovato: ${blockId}`);
  return block;
}

/** Restituisce la riga principale o una sotto-riga (hanno gli stessi campi principali). */
export function getRow(block: StudyBlock, subRow?: number): MariaRow | MariaSubRow {
  if (subRow === undefined) return block.mariaRow;
  const row = block.mariaRow.subRows[subRow];
  if (!row) throw new Error(`Sotto-riga ${subRow} non trovata nel blocco ${block.id}`);
  return row;
}

function findNode(block: StudyBlock, nodeId: string): GraphNode {
  const node = block.graphRepresentation.nodes.find((n) => n.id === nodeId);
  if (!node) throw new Error(`Nodo non trovato: ${nodeId}`);
  return node;
}

/** Passa al livello successivo (+1) o precedente (-1), restando nei limiti. */
export function stepLevel(level: Granularity, delta: 1 | -1): Granularity {
  const i = GRANULARITY_LEVELS.indexOf(level) + delta;
  return GRANULARITY_LEVELS[Math.max(0, Math.min(GRANULARITY_LEVELS.length - 1, i))];
}

/** Visita tutte le "celle a 3 granularità" dello schema (griglia + nodi). */
function forEachLeveledCell(draft: StudySchema, visit: (cell: { activeLevel: Granularity }) => void) {
  for (const block of draft.blocks) {
    const rows: (MariaRow | MariaSubRow)[] = [block.mariaRow, ...block.mariaRow.subRows];
    for (const row of rows) {
      visit(row.centerConcept);
      visit(row.rightTarget);
    }
    block.graphRepresentation.nodes.forEach(visit);
  }
}

let idCounter = 0;
/** Genera un id univoco leggibile (es. "node_lq3x9_4"). */
export function newId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

// ---------------------------------------------------------------------------
// Operazioni generali
// ---------------------------------------------------------------------------

export const setTitle =
  (title: string): Recipe =>
  (d) => {
    d.title = title;
  };

export const setActiveView =
  (view: ViewType): Recipe =>
  (d) => {
    d.activeView = view;
  };

/** Slider globale: imposta la stessa granularità su tutto lo schema. */
export const setGlobalGranularity =
  (level: Granularity): Recipe =>
  (d) => {
    d.defaultGranularity = level;
    forEachLeveledCell(d, (cell) => {
      cell.activeLevel = level;
    });
  };

/** Mostra o nasconde tutte le risposte alle domande-trigger. */
export const revealAll =
  (revealed: boolean): Recipe =>
  (d) => {
    for (const block of d.blocks) {
      for (const row of [block.mariaRow, ...block.mariaRow.subRows]) row.rightTarget.isRevealed = revealed;
      for (const node of block.graphRepresentation.nodes) if (node.kind === 'question') node.isRevealed = revealed;
    }
  };

// ---------------------------------------------------------------------------
// Vista Caviardage
// ---------------------------------------------------------------------------

/** Clic su una parola: la barra o la riattiva. */
export const toggleToken =
  (blockId: string, tokenId: string): Recipe =>
  (d) => {
    const token = findBlock(d, blockId).caviardageTokens.find((t) => t.id === tokenId);
    if (token) token.kept = !token.kept;
  };

/** Barra/riattiva tutte le parole di un certo tipo grammaticale (es. tutti gli articoli DET). */
export const setTokensByPos =
  (pos: string, kept: boolean): Recipe =>
  (d) => {
    for (const block of d.blocks) for (const t of block.caviardageTokens) if (t.pos === pos) t.kept = kept;
  };

// ---------------------------------------------------------------------------
// Celle di testo (griglia + mappa)
// ---------------------------------------------------------------------------

/** [+] / [-] su una singola cella. */
export const stepCellLevel =
  (ref: CellRef, delta: 1 | -1): Recipe =>
  (d) => {
    const block = findBlock(d, ref.blockId);
    if (ref.kind === 'node') {
      const node = findNode(block, ref.nodeId);
      node.activeLevel = stepLevel(node.activeLevel, delta);
      return;
    }
    const row = getRow(block, ref.subRow);
    if (ref.kind === 'center') row.centerConcept.activeLevel = stepLevel(row.centerConcept.activeLevel, delta);
    if (ref.kind === 'answer') row.rightTarget.activeLevel = stepLevel(row.rightTarget.activeLevel, delta);
  };

/**
 * Modifica il testo di una cella.
 * Per celle a 3 granularità si modifica solo la variante del livello indicato.
 */
export const editCellText =
  (ref: CellRef, text: string, level?: Granularity): Recipe =>
  (d) => {
    const block = findBlock(d, ref.blockId);
    if (ref.kind === 'node') {
      const node = findNode(block, ref.nodeId);
      node.variants[level ?? node.activeLevel] = text;
      return;
    }
    const row = getRow(block, ref.subRow);
    switch (ref.kind) {
      case 'anchor':
        row.leftAnchor = text;
        break;
      case 'center':
        row.centerConcept.variants[level ?? row.centerConcept.activeLevel] = text;
        break;
      case 'answer':
        row.rightTarget.answerVariants[level ?? row.rightTarget.activeLevel] = text;
        break;
      case 'question':
        row.rightTarget.questionText = text;
        break;
    }
  };

// ---------------------------------------------------------------------------
// Vista Griglia "Stile Maria"
// ---------------------------------------------------------------------------

/** Pulsante [?]: trasforma la risposta esplicita in domanda-trigger (o viceversa). */
export const toggleTriggerQuestion =
  (blockId: string, subRow?: number): Recipe =>
  (d) => {
    const target = getRow(findBlock(d, blockId), subRow).rightTarget;
    target.isTriggerQuestion = !target.isTriggerQuestion;
    if (target.isTriggerQuestion && !target.questionText) target.questionText = '(cosa?)';
    target.isRevealed = false;
  };

/** Pulsante 👁️: svela o nasconde la risposta di una domanda-trigger. */
export const setRevealed =
  (ref: CellRef, revealed: boolean): Recipe =>
  (d) => {
    const block = findBlock(d, ref.blockId);
    if (ref.kind === 'node') findNode(block, ref.nodeId).isRevealed = revealed;
    else getRow(block, ref.subRow).rightTarget.isRevealed = revealed;
  };

export const setOperator =
  (blockId: string, operator: string, subRow?: number): Recipe =>
  (d) => {
    getRow(findBlock(d, blockId), subRow).logicalOperator = operator;
  };

/** Aggiunge una sotto-riga vuota sotto la riga principale del blocco. */
export const addSubRow =
  (blockId: string): Recipe =>
  (d) => {
    const level = d.defaultGranularity;
    findBlock(d, blockId).mariaRow.subRows.push({
      leftAnchor: '',
      centerConcept: { activeLevel: level, variants: { keyword: '', phrase: '', full: '' } },
      logicalOperator: '→',
      rightTarget: {
        isTriggerQuestion: false,
        questionText: '',
        answerVariants: { keyword: '', phrase: '', full: '' },
        activeLevel: level,
        isRevealed: false,
      },
    });
  };

export const removeSubRow =
  (blockId: string, subRow: number): Recipe =>
  (d) => {
    findBlock(d, blockId).mariaRow.subRows.splice(subRow, 1);
  };

// ---------------------------------------------------------------------------
// Vista Mappa a Nodi
// ---------------------------------------------------------------------------

export const moveNode =
  (blockId: string, nodeId: string, position: { x: number; y: number }): Recipe =>
  (d) => {
    findNode(findBlock(d, blockId), nodeId).position = position;
  };

export const addNode =
  (blockId: string, kind: 'anchor' | 'concept' | 'question', position: { x: number; y: number }): Recipe =>
  (d) => {
    findBlock(d, blockId).graphRepresentation.nodes.push({
      id: newId('node'),
      kind,
      activeLevel: d.defaultGranularity,
      variants: { keyword: 'Nuovo concetto', phrase: 'Nuovo concetto', full: 'Nuovo concetto' },
      questionText: kind === 'question' ? '(cosa?)' : undefined,
      isRevealed: kind === 'question' ? false : undefined,
      position,
    });
  };

/** Elimina dei nodi e tutte le frecce collegate. */
export const removeNodes =
  (blockId: string, nodeIds: string[]): Recipe =>
  (d) => {
    const graph = findBlock(d, blockId).graphRepresentation;
    const ids = new Set(nodeIds);
    graph.nodes = graph.nodes.filter((n) => !ids.has(n.id));
    graph.edges = graph.edges.filter((e) => !ids.has(e.source) && !ids.has(e.target));
  };

export const addEdge =
  (blockId: string, source: string, target: string, label = ''): Recipe =>
  (d) => {
    const graph = findBlock(d, blockId).graphRepresentation;
    if (graph.edges.some((e) => e.source === source && e.target === target)) return;
    graph.edges.push({ id: newId('edge'), source, target, label });
  };

export const removeEdges =
  (blockId: string, edgeIds: string[]): Recipe =>
  (d) => {
    const graph = findBlock(d, blockId).graphRepresentation;
    const ids = new Set(edgeIds);
    graph.edges = graph.edges.filter((e) => !ids.has(e.id));
  };

export const setEdgeLabel =
  (blockId: string, edgeId: string, label: string): Recipe =>
  (d) => {
    const edge = findBlock(d, blockId).graphRepresentation.edges.find((e) => e.id === edgeId);
    if (edge) edge.label = label;
  };

// ---------------------------------------------------------------------------
// Statistiche
// ---------------------------------------------------------------------------

/** Percentuale di parole tenute nel caviardage (escludendo la punteggiatura). */
export function keptRatio(blocks: StudyBlock[]): { kept: number; total: number; ratio: number } {
  let kept = 0;
  let total = 0;
  for (const b of blocks)
    for (const t of b.caviardageTokens) {
      if (t.pos === 'PUNCT') continue;
      total += 1;
      if (t.kept) kept += 1;
    }
  return { kept, total, ratio: total ? kept / total : 0 };
}
