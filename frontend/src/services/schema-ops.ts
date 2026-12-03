/**
 * OPERAZIONI DI MODIFICA DELLO SCHEMA (senza riscrivere prompt)
 * --------------------------------------------------------------
 * Ogni funzione restituisce una "ricetta" (recipe) che modifica una bozza dello
 * schema. L'editor la applica con Immer: nasce un nuovo oggetto immutabile,
 * React aggiorna la vista e l'annulla (undo) funziona gratis.
 *
 *   editor.apply(updateText('e3', 'nuovo testo'))
 *
 * Le stesse operazioni valgono per tutti i tipi di schema: cambiano solo gli
 * editor che le usano (testo, tela, tabella).
 */
import type { Cell, LinkLook, Look, Position, SchemaElement, StudySchema, TextMark } from '../domain/study-schema';
import { adjustMarks, applyStyle, concatMarks, sliceMarks, type MarkStyle } from './rich-text';
import { getSchemaType } from '../domain/catalog';

export type Recipe = (draft: StudySchema) => void;

let idCounter = 0;
/** Id univoco leggibile (es. "el_lq3x9_4"). */
export function newId(prefix: string): string {
  idCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

// ---------------------------------------------------------------------------
// Funzioni di lettura
// ---------------------------------------------------------------------------

export function findIndex(schema: StudySchema, id: string): number {
  const i = schema.elements.findIndex((e) => e.id === id);
  if (i < 0) throw new Error(`Elemento non trovato: ${id}`);
  return i;
}

/** Profondità di ogni elemento nella gerarchia (0 = radice). */
export function depths(elements: SchemaElement[]): Map<string, number> {
  const parent = new Map(elements.map((e) => [e.id, e.parentId ?? null]));
  const out = new Map<string, number>();
  for (const e of elements) {
    let d = 0;
    let p = parent.get(e.id) ?? null;
    const seen = new Set([e.id]);
    while (p && !seen.has(p) && parent.has(p)) {
      seen.add(p);
      d += 1;
      p = parent.get(p) ?? null;
    }
    out.set(e.id, d);
  }
  return out;
}

export function childrenOf(elements: SchemaElement[], id: string | null): SchemaElement[] {
  return elements.filter((e) => (e.parentId ?? null) === id);
}

/** Tutti i discendenti di un elemento (per non creare cicli). */
export function descendants(elements: SchemaElement[], id: string): Set<string> {
  const out = new Set<string>();
  const stack = [id];
  while (stack.length) {
    const current = stack.pop()!;
    for (const child of childrenOf(elements, current)) {
      if (!out.has(child.id)) {
        out.add(child.id);
        stack.push(child.id);
      }
    }
  }
  return out;
}

/** Ordine "albero" (ogni elemento seguito dai suoi figli): serve passando da una mappa a una pagina. */
export function treeOrder(elements: SchemaElement[]): SchemaElement[] {
  const ids = new Set(elements.map((e) => e.id));
  const out: SchemaElement[] = [];
  const visit = (e: SchemaElement) => {
    out.push(e);
    for (const child of elements.filter((c) => c.parentId === e.id)) visit(child);
  };
  for (const root of elements.filter((e) => !e.parentId || !ids.has(e.parentId))) visit(root);
  return out;
}

/** Nei tipi testuali il genitore è la riga precedente più vicina con rientro minore. */
export function parentsFromIndent(elements: SchemaElement[]): void {
  const stack: { indent: number; id: string }[] = [];
  for (const e of elements) {
    const indent = e.indent ?? 0;
    while (stack.length && stack[stack.length - 1].indent >= indent) stack.pop();
    e.parentId = stack.length ? stack[stack.length - 1].id : null;
    stack.push({ indent, id: e.id });
  }
}

const isTextType = (schema: StudySchema) => getSchemaType(schema.schemaType).editor === 'text';

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

export const setTitle =
  (title: string): Recipe =>
  (d) => {
    d.title = title;
  };

/**
 * Cambia tipo di schema senza perdere nulla. Prepara solo ciò che il nuovo tipo usa:
 * rientri per i tipi testuali, celle per le tabelle.
 */
export const setSchemaType =
  (typeId: string): Recipe =>
  (d) => {
    const from = getSchemaType(d.schemaType).editor;
    const to = getSchemaType(typeId).editor;
    d.schemaType = typeId;
    if (to === 'text' && from !== 'text') {
      d.elements = treeOrder(d.elements);
      const depth = depths(d.elements);
      for (const e of d.elements) e.indent = depth.get(e.id) ?? 0;
    }
    // Elenchi puntati e numerati disegnano da soli il segno: un pallino scritto nel testo sarebbe doppio
    const marker = getSchemaType(typeId).marker;
    if (marker === 'bullet' || marker === 'number') for (const e of d.elements) e.text = e.text.replace(/^\s*[•●▪◦‣∙]\s*/, '');
    if (to === 'canvas' && from !== 'canvas') {
      // Passando a tela, togli eventuali righe vuote o solo pallino (evita nodi vuoti "•")
      const drop = new Set(d.elements.filter((e) => e.kind !== 'image' && !e.text.replace(/^[•●▪◦‣∙-]\s*/, '').trim()).map((e) => e.id));
      if (drop.size) {
        d.elements = d.elements.filter((e) => !drop.has(e.id));
        for (const e of d.elements) if (e.parentId && drop.has(e.parentId)) e.parentId = null;
        d.links = d.links.filter((l) => !drop.has(l.source) && !drop.has(l.target));
      }
      delete d.arrangement;
      for (const e of d.elements) delete e.position;
    }
    if (to === 'table' && d.elements.every((e) => !e.cell)) {
      // Senza celle: le radici diventano le intestazioni, i figli scendono sotto la loro colonna
      const roots = d.elements.filter((e) => !e.parentId);
      roots.forEach((root, col) => {
        root.cell = { row: 0, col };
        [...descendants(d.elements, root.id)].forEach((id, i) => {
          const el = d.elements.find((e) => e.id === id)!;
          el.cell = { row: i + 1, col };
        });
      });
    }
  };

/** Accoda gli elementi, i collegamenti e i paragrafi sorgente di `incoming` sullo schema corrente. */
export const appendFromSchema =
  (incoming: StudySchema): Recipe =>
  (d) => {
    const sourceOffset = d.sources.length;
    const editorKind = getSchemaType(d.schemaType).editor;
    const rowOffset = editorKind === 'table' && d.elements.length > 0 ? tableSize(d).rows : 0;
    const maxY =
      editorKind === 'canvas' && d.elements.some((e) => e.position)
        ? Math.max(...d.elements.map((e) => (e.position?.y ?? 0) + (e.look?.height ?? 60))) + 120
        : 0;

    const idMap = new Map<string, string>();
    for (const e of incoming.elements) idMap.set(e.id, newId('el'));

    const minIncomingY = incoming.elements.some((e) => e.position)
      ? Math.min(...incoming.elements.map((e) => e.position?.y ?? 0))
      : 0;

    for (const e of incoming.elements) {
      const cloned: SchemaElement = structuredClone(e);
      cloned.id = idMap.get(e.id)!;
      cloned.parentId = e.parentId ? (idMap.get(e.parentId) ?? null) : null;
      if (cloned.sourceIndex !== undefined) cloned.sourceIndex += sourceOffset;
      if (editorKind === 'table' && cloned.cell) {
        cloned.cell = { row: cloned.cell.row + rowOffset, col: cloned.cell.col };
      }
      if (editorKind === 'canvas' && maxY > 0 && cloned.position) {
        cloned.position = { x: cloned.position.x, y: cloned.position.y - minIncomingY + maxY };
      }
      d.elements.push(cloned);
    }

    for (const l of incoming.links) {
      const src = idMap.get(l.source);
      const tgt = idMap.get(l.target);
      if (src && tgt) {
        d.links.push({ ...structuredClone(l), id: newId('link'), source: src, target: tgt });
      }
    }

    for (const src of incoming.sources) d.sources.push(structuredClone(src));
    if (!d.sourceDocumentId && incoming.sourceDocumentId) d.sourceDocumentId = incoming.sourceDocumentId;
  };

/** Restituisce un nuovo schema che unisce più schemi dello stesso tipo nell'ordine indicato. */
export function mergeSchemas(schemas: StudySchema[], title: string): StudySchema {
  if (schemas.length === 0) throw new Error('Servono almeno due schemi da unire.');
  const now = new Date().toISOString();
  const base: StudySchema = {
    ...structuredClone(schemas[0]),
    id: newId('schema'),
    title: title.trim() || `${schemas[0].title} (unito)`,
    createdAt: now,
    updatedAt: now,
  };
  delete base.collection;
  for (let i = 1; i < schemas.length; i++) {
    appendFromSchema(schemas[i])(base);
  }
  return base;
}

// ---------------------------------------------------------------------------
// Elementi
// ---------------------------------------------------------------------------

export const updateElement =
  (id: string, patch: Partial<Pick<SchemaElement, 'text' | 'kind' | 'date' | 'imageData'>>): Recipe =>
  (d) => {
    const el = d.elements[findIndex(d, id)];
    // Se il testo cambia, i pezzi formattati si spostano insieme al testo
    if (patch.text !== undefined && el.marks?.length) setMarks(el, adjustMarks(el.text, patch.text, el.marks));
    Object.assign(el, patch);
    // Se lo studente riscrive un testo proposto dall'AI, ora è suo
    if (patch.text !== undefined && el.origin && el.origin !== 'student') el.origin = 'student';
  };

function setMarks(el: SchemaElement, marks: TextMark[] | undefined) {
  if (marks?.length) el.marks = marks;
  else delete el.marks;
}

/** Testo e pezzi formattati insieme, così come escono dalla casella di testo ricco. */
export const updateRich =
  (id: string, text: string, marks: TextMark[]): Recipe =>
  (d) => {
    const el = d.elements[findIndex(d, id)];
    if (text !== el.text && el.origin && el.origin !== 'student') el.origin = 'student';
    el.text = text;
    setMarks(el, marks);
  };

/** Formato su una parte del testo (dal carattere `start` a `end`) di un elemento. */
export const styleRange =
  (id: string, start: number, end: number, patch: Partial<MarkStyle>): Recipe =>
  (d) => {
    const el = d.elements[findIndex(d, id)];
    setMarks(el, applyStyle(el.text, el.marks, start, end, patch));
  };

export const updateText = (id: string, text: string) => updateElement(id, { text });

export const setLook = (id: string, look: Partial<Look>): Recipe => setLookMany([id], look);

/**
 * Cambia l'aspetto di più elementi insieme (selezione multipla).
 * Un valore `undefined` toglie la proprietà: per esempio `{ color: undefined }` toglie il colore.
 */
export const setLookMany =
  (ids: string[], look: Partial<Look>): Recipe =>
  (d) => {
    for (const id of ids) {
      const el = d.elements[findIndex(d, id)];
      const next: Look = { ...el.look, ...look };
      for (const key of Object.keys(next) as (keyof Look)[]) if (next[key] === undefined) delete next[key];
      if (Object.keys(next).length) el.look = next;
      else delete el.look;
      // Un formato dato all'intero elemento vale per tutte le sue lettere (come selezionare tutto in Word)
      const markKeys = (['bold', 'italic', 'underline', 'font', 'fontSize', 'textColor', 'lineSpacing'] as const).filter((k) => k in look);
      if (el.marks?.length && markKeys.length) {
        const clear = Object.fromEntries(markKeys.map((k) => [k, undefined])) as Partial<MarkStyle>;
        setMarks(el, applyStyle(el.text, el.marks, 0, el.text.length, clear));
      }
    }
  };

/** Colore di sfondo del foglio o della tela; `undefined` torna allo sfondo normale. */
export const setBackground =
  (color: string | undefined): Recipe =>
  (d) => {
    if (color) d.background = color;
    else delete d.background;
  };

/**
 * Tela: fissa le posizioni che lo studente sta vedendo. Va applicata insieme a ogni modifica:
 * così staccare un ramo o aggiungere un elemento non fa ricalcolare la disposizione
 * automatica di tutti gli altri (che altrimenti si sposterebbero "da soli").
 */
export const freezePositions =
  (positions: Map<string, Position>): Recipe =>
  (d) => {
    for (const e of d.elements) {
      const p = positions.get(e.id);
      if (!e.position && p) e.position = { x: Math.round(p.x), y: Math.round(p.y) };
    }
  };

/** Mette ogni elemento nella posizione indicata (usata da "✦ Sistema la mappa"). */
export const setPositions =
  (positions: Map<string, Position>): Recipe =>
  (d) => {
    for (const e of d.elements) {
      const p = positions.get(e.id);
      if (p) e.position = { x: Math.round(p.x), y: Math.round(p.y) };
    }
  };

/**
 * Coppie (colore del ramo, colore più chiaro delle sue voci).
 * Le stesse di backend/app/generation/schema_builder.py (BRANCH_COLORS).
 */
export const BRANCH_COLORS: [string, string][] = [
  ['#f87171', '#fee2e2'],
  ['#fb923c', '#ffedd5'],
  ['#facc15', '#fef9c3'],
  ['#4ade80', '#dcfce7'],
  ['#22d3ee', '#cffafe'],
  ['#60a5fa', '#dbeafe'],
  ['#c084fc', '#f3e8ff'],
  ['#f472b6', '#fce7f3'],
];

/** "Colori per ramo": ogni ramo principale un colore deciso, tutte le sue voci lo stesso colore più chiaro. */
export const colorByBranch = (): Recipe => (d) => {
  const ids = new Set(d.elements.map((e) => e.id));
  const roots = d.elements.filter((e) => !e.parentId || !ids.has(e.parentId));
  const branches = roots.length === 1 ? d.elements.filter((e) => e.parentId === roots[0].id) : roots;
  branches.forEach((branch, n) => {
    const [strong, light] = BRANCH_COLORS[n % BRANCH_COLORS.length];
    branch.look = { ...branch.look, color: strong };
    for (const id of descendants(d.elements, branch.id)) {
      const el = d.elements.find((e) => e.id === id)!;
      el.look = { ...el.look, color: light };
    }
  });
};

/** Toglie più elementi insieme (selezione multipla). */
export const removeElements =
  (ids: string[]): Recipe =>
  (d) => {
    for (const id of ids) if (d.elements.some((e) => e.id === id)) removeElement(id)(d);
  };

export interface NewElement {
  id?: string;
  text?: string;
  kind?: SchemaElement['kind'];
  imageData?: string;
  sourceIndex?: number;
  origin?: SchemaElement['origin'];
}

function makeElement(input: NewElement): SchemaElement {
  return {
    id: input.id ?? newId('el'),
    parentId: null,
    text: input.text ?? '',
    kind: input.kind ?? 'text',
    origin: input.origin ?? 'student',
    ...(input.imageData ? { imageData: input.imageData } : {}),
    ...(input.sourceIndex !== undefined ? { sourceIndex: input.sourceIndex } : {}),
  };
}

/**
 * Tipi testuali: nuova riga subito dopo `afterId` (o in fondo), con il rientro indicato
 * (di default lo stesso della riga sopra).
 */
export const insertLine =
  (afterId: string | null, input: NewElement = {}, indent?: number): Recipe =>
  (d) => {
    const el = makeElement(input);
    const at = afterId ? findIndex(d, afterId) + 1 : d.elements.length;
    const above = d.elements[at - 1];
    el.indent = indent ?? above?.indent ?? 0;
    if (el.sourceIndex === undefined && above?.sourceIndex !== undefined) el.sourceIndex = above.sourceIndex;
    d.elements.splice(at, 0, el);
    parentsFromIndent(d.elements);
  };

/** Tela: nuovo elemento figlio di `parentId` (null = nuova radice), messo dopo i suoi discendenti. */
export const addChild =
  (parentId: string | null, input: NewElement = {}, position?: Position): Recipe =>
  (d) => {
    const el = makeElement(input);
    el.parentId = parentId;
    if (position) el.position = position;
    let at = d.elements.length;
    if (parentId) {
      const parent = d.elements[findIndex(d, parentId)];
      const after = [parentId, ...descendants(d.elements, parentId)];
      at = Math.max(...after.map((id) => findIndex(d, id))) + 1;
      el.indent = (parent.indent ?? 0) + 1;
      if (el.sourceIndex === undefined && parent.sourceIndex !== undefined) el.sourceIndex = parent.sourceIndex;
    }
    d.elements.splice(at, 0, el);
  };

/** Toglie un elemento: i figli salgono di un livello, le frecce collegate spariscono. */
export const removeElement =
  (id: string): Recipe =>
  (d) => {
    const i = findIndex(d, id);
    const removed = d.elements[i];
    d.elements.splice(i, 1);
    for (const e of d.elements) if (e.parentId === id) e.parentId = removed.parentId ?? null;
    d.links = d.links.filter((l) => l.source !== id && l.target !== id);
    if (isTextType(d)) parentsFromIndent(d.elements);
  };

/** Tipi testuali: sposta la riga a destra (+1) o a sinistra (-1). */
export const shiftIndent =
  (id: string, delta: 1 | -1): Recipe =>
  (d) => {
    const el = d.elements[findIndex(d, id)];
    el.indent = Math.max(0, (el.indent ?? 0) + delta);
    parentsFromIndent(d.elements);
  };

/** Sposta un elemento su o giù di una posizione nell'ordine di lettura. */
export const moveElement =
  (id: string, delta: 1 | -1): Recipe =>
  (d) => {
    const i = findIndex(d, id);
    const j = i + delta;
    if (j < 0 || j >= d.elements.length) return;
    [d.elements[i], d.elements[j]] = [d.elements[j], d.elements[i]];
    if (isTextType(d)) parentsFromIndent(d.elements);
  };

/**
 * Sposta un gruppo di righe (anche non vicine) in un altro punto, mantenendone l'ordine.
 * `before` è l'indice, nell'elenco attuale, della riga davanti alla quale vanno messe
 * (elements.length = in fondo).
 */
export const moveLines =
  (ids: string[], before: number): Recipe =>
  (d) => {
    const moving = new Set(ids);
    const moved = d.elements.filter((e) => moving.has(e.id));
    if (!moved.length) return;
    const rest = d.elements.filter((e) => !moving.has(e.id));
    const at = d.elements.slice(0, before).filter((e) => !moving.has(e.id)).length;
    d.elements = [...rest.slice(0, at), ...moved, ...rest.slice(at)];
    if (isTextType(d)) parentsFromIndent(d.elements);
  };

/** Tipi testuali: divide una riga in due nel punto del cursore (tasto Invio). */
export const splitLine =
  (id: string, caret: number, newId_: string): Recipe =>
  (d) => {
    const i = findIndex(d, id);
    const el = d.elements[i];
    const before = el.text.slice(0, caret);
    const after = el.text.slice(caret);
    const afterMarks = sliceMarks(el.text, el.marks, caret);
    if (after && el.origin && el.origin !== 'student') el.origin = 'student';
    setMarks(el, sliceMarks(el.text, el.marks, 0, caret));
    el.text = before;
    d.elements.splice(i + 1, 0, {
      id: newId_,
      parentId: null,
      text: after,
      kind: 'text',
      origin: 'student',
      indent: el.indent ?? 0,
      // La nuova riga tiene il formato dell'intera riga (look) e quello delle sue parole (marks)
      ...(el.look ? { look: { ...el.look } } : {}),
      ...(afterMarks.length ? { marks: afterMarks } : {}),
      ...(el.sourceIndex !== undefined ? { sourceIndex: el.sourceIndex } : {}),
    });
    parentsFromIndent(d.elements);
  };

/** Tipi testuali: unisce la riga alla precedente (Backspace all'inizio della riga). */
export const mergeWithPrevious =
  (id: string): Recipe =>
  (d) => {
    const i = findIndex(d, id);
    if (i === 0) return;
    const prev = d.elements[i - 1];
    const cur = d.elements[i];
    setMarks(prev, concatMarks(prev.text, prev.marks, cur.text, cur.marks));
    prev.text += cur.text;
    d.elements.splice(i, 1);
    d.links = d.links.filter((l) => l.source !== id && l.target !== id);
    parentsFromIndent(d.elements);
  };

/** Tela: cambia il genitore (trascinando un ramo), senza creare cicli. */
export const setParent =
  (id: string, parentId: string | null): Recipe =>
  (d) => {
    if (parentId && (parentId === id || descendants(d.elements, id).has(parentId))) return;
    d.elements[findIndex(d, id)].parentId = parentId;
  };

export const setPosition =
  (id: string, position: Position): Recipe =>
  (d) => {
    d.elements[findIndex(d, id)].position = { x: Math.round(position.x), y: Math.round(position.y) };
  };

/** "Riordina": dimentica le posizioni scelte a mano e torna alla disposizione automatica. */
export const clearPositions = (): Recipe => (d) => {
  for (const e of d.elements) delete e.position;
};

// ---------------------------------------------------------------------------
// Frecce
// ---------------------------------------------------------------------------

export const addLink =
  (source: string, target: string, label?: string, look?: Partial<LinkLook>): Recipe =>
  (d) => {
    if (source === target) return;
    const existing = d.links.find((l) => l.source === source && l.target === target);
    if (existing) {
      if (look) {
        const merged = mergeLinkLook(existing.look, look);
        if (merged) existing.look = merged;
      }
      return;
    }
    const cleanLook = look ? mergeLinkLook(undefined, look) : undefined;
    d.links.push({
      id: newId('link'),
      source,
      target,
      ...(label ? { label } : {}),
      ...(cleanLook ? { look: cleanLook } : {}),
    });
  };

export const removeLink =
  (id: string): Recipe =>
  (d) => {
    d.links = d.links.filter((l) => l.id !== id);
  };

/** Unisce un aspetto a quello esistente; `undefined` toglie la proprietà (torna al valore normale). */
function mergeLinkLook(old: LinkLook | undefined, patch: Partial<LinkLook>): LinkLook | undefined {
  const next: LinkLook = { ...old, ...patch };
  for (const key of Object.keys(next) as (keyof LinkLook)[]) if (next[key] === undefined) delete next[key];
  return Object.keys(next).length ? next : undefined;
}

/** Aspetto di una freccia trasversale. */
export const setLinkLook =
  (id: string, patch: Partial<LinkLook>): Recipe =>
  (d) => {
    const link = d.links.find((l) => l.id === id);
    if (!link) return;
    const look = mergeLinkLook(link.look, patch);
    if (look) link.look = look;
    else delete link.look;
  };

/** Aspetto del ramo che arriva all'elemento `childId` dal suo genitore. */
export const setBranchLook =
  (childId: string, patch: Partial<LinkLook>): Recipe =>
  (d) => {
    const el = d.elements[findIndex(d, childId)];
    const look = mergeLinkLook(el.branchLook, patch);
    if (look) el.branchLook = look;
    else delete el.branchLook;
  };

/**
 * Una freccia diventa un ramo: l'elemento d'arrivo passa sotto quello di partenza
 * (se questo non crea un giro). L'aspetto della freccia resta sul ramo.
 */
export const linkToBranch =
  (linkId: string): Recipe =>
  (d) => {
    const link = d.links.find((l) => l.id === linkId);
    if (!link) return;
    if (link.source === link.target || descendants(d.elements, link.target).has(link.source)) return;
    const child = d.elements[findIndex(d, link.target)];
    child.parentId = link.source;
    if (link.look) child.branchLook = link.look;
    d.links = d.links.filter((l) => l.id !== linkId);
  };

/** Un ramo diventa una freccia: l'elemento si stacca dal genitore ma resta collegato con una freccia. */
export const branchToLink =
  (childId: string): Recipe =>
  (d) => {
    const child = d.elements[findIndex(d, childId)];
    if (!child.parentId) return;
    d.links.push({ id: newId('link'), source: child.parentId, target: child.id, ...(child.branchLook ? { look: child.branchLook } : {}) });
    child.parentId = null;
    delete child.branchLook;
  };

export const setLinkLabel =
  (id: string, label: string): Recipe =>
  (d) => {
    const link = d.links.find((l) => l.id === id);
    if (!link) return;
    if (label.trim()) link.label = label.trim();
    else delete link.label;
  };

/** Sposta gli estremi (o i lati di aggancio) di una freccia esistente senza doverla eliminare e rifare. */
export const reconnectLink =
  (id: string, source: string, target: string, look?: Partial<LinkLook>): Recipe =>
  (d) => {
    if (source === target) return;
    const link = d.links.find((l) => l.id === id);
    if (!link) return;
    if (!d.elements.some((e) => e.id === source) || !d.elements.some((e) => e.id === target)) return;
    link.source = source;
    link.target = target;
    if (look) {
      const merged = mergeLinkLook(link.look, look);
      if (merged) link.look = merged;
      else delete link.look;
    }
  };

/** Sposta gli estremi o i lati di aggancio di un ramo esistente, evitando cicli. */
export const reconnectBranch =
  (childId: string, source: string, target: string, look?: Partial<LinkLook>): Recipe =>
  (d) => {
    if (source === target) return;
    if (!d.elements.some((e) => e.id === source) || !d.elements.some((e) => e.id === target)) return;
    if (descendants(d.elements, target).has(source)) return;
    const oldChild = d.elements[findIndex(d, childId)];
    const inheritedLook = oldChild.branchLook;
    if (target !== childId) {
      oldChild.parentId = null;
      delete oldChild.branchLook;
    }
    const nextChild = d.elements[findIndex(d, target)];
    nextChild.parentId = source;
    const baseLook = target === childId ? nextChild.branchLook : (inheritedLook ?? nextChild.branchLook);
    const merged = look ? mergeLinkLook(baseLook, look) : baseLook;
    if (merged) nextChild.branchLook = merged;
    else delete nextChild.branchLook;
  };

// ---------------------------------------------------------------------------
// Tabelle
// ---------------------------------------------------------------------------

export function tableSize(schema: StudySchema): { rows: number; cols: number } {
  const cells = schema.elements.filter((e) => e.cell).map((e) => e.cell!);
  return {
    rows: Math.max(1, ...cells.map((c) => c.row + 1)),
    cols: Math.max(1, ...cells.map((c) => c.col + 1)),
  };
}

export function cellElement(schema: StudySchema, cell: Cell): SchemaElement | undefined {
  return schema.elements.find((e) => e.cell?.row === cell.row && e.cell?.col === cell.col);
}

/** Scrive in una cella; se la cella è vuota crea l'elemento, se il testo è vuoto lo toglie. */
export const setCellText =
  (cell: Cell, text: string): Recipe =>
  (d) => {
    const existing = d.elements.find((e) => e.cell?.row === cell.row && e.cell?.col === cell.col);
    if (existing) {
      if (text.trim()) {
        if (existing.marks?.length) setMarks(existing, adjustMarks(existing.text, text, existing.marks));
        existing.text = text;
        if (existing.origin && existing.origin !== 'student') existing.origin = 'student';
      } else d.elements = d.elements.filter((e) => e !== existing);
      return;
    }
    if (text.trim()) d.elements.push({ ...makeElement({ text }), cell: { ...cell } });
  };

/** Inserisce una riga o una colonna vuota spostando le celle successive. */
export const insertTableLine =
  (axis: 'row' | 'col', at: number): Recipe =>
  (d) => {
    for (const e of d.elements) if (e.cell && e.cell[axis] >= at) e.cell[axis] += 1;
    // Una cella vuota segnaposto fa esistere la nuova riga/colonna anche se è vuota
    const size = tableSize(d);
    const placeholder: Cell = axis === 'row' ? { row: at, col: 0 } : { row: 0, col: at };
    if (at >= (axis === 'row' ? size.rows : size.cols) || !cellElement(d, placeholder)) d.elements.push({ ...makeElement({ text: ' ' }), cell: placeholder });
  };

export const removeTableLine =
  (axis: 'row' | 'col', at: number): Recipe =>
  (d) => {
    d.elements = d.elements.filter((e) => !e.cell || e.cell[axis] !== at);
    for (const e of d.elements) if (e.cell && e.cell[axis] > at) e.cell[axis] -= 1;
  };

/** Tabelle: testo e pezzi formattati di una cella, come escono dalla casella di testo ricco. */
export const setCellRich =
  (cell: Cell, text: string, marks: TextMark[]): Recipe =>
  (d) => {
    const existing = d.elements.find((e) => e.cell?.row === cell.row && e.cell?.col === cell.col);
    if (existing) {
      // Mentre si scrive la cella resta anche se per un attimo è vuota: così non perde il suo formato
      if (text !== existing.text && existing.origin && existing.origin !== 'student') existing.origin = 'student';
      existing.text = text;
      setMarks(existing, marks);
      return;
    }
    setCellText(cell, text)(d);
    const el = d.elements.find((e) => e.cell?.row === cell.row && e.cell?.col === cell.col);
    if (el) setMarks(el, marks);
  };
