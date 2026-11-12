/**
 * DISPOSIZIONE AUTOMATICA SULLA TELA
 * ----------------------------------
 * Quando uno schema arriva dall'AI non ha coordinate: qui si calcola una prima
 * disposizione in base al tipo (raggiera, albero, da sinistra a destra, linea
 * del tempo, cerchio, griglia). Appena lo studente sposta un elemento, la sua
 * posizione viene salvata e da lì in poi vince sempre quella.
 */
import type { CanvasLayout } from '../domain/catalog';
import type { Position, SchemaElement } from '../domain/study-schema';

export const NODE_W = 220;
export const NODE_H = 72;
const GAP_X = 50;
const GAP_Y = 60;

interface Tree {
  roots: SchemaElement[];
  children: Map<string, SchemaElement[]>;
}

function buildTree(elements: SchemaElement[]): Tree {
  const ids = new Set(elements.map((e) => e.id));
  const children = new Map<string, SchemaElement[]>();
  const roots: SchemaElement[] = [];
  for (const e of elements) {
    if (e.parentId && ids.has(e.parentId)) children.set(e.parentId, [...(children.get(e.parentId) ?? []), e]);
    else roots.push(e);
  }
  return { roots, children };
}

/** Numero di foglie sotto un elemento: decide quanto spazio gli serve. */
function leafCount(tree: Tree, id: string, memo = new Map<string, number>(), seen = new Set<string>()): number {
  if (memo.has(id)) return memo.get(id)!;
  if (seen.has(id)) return 1;
  seen.add(id);
  const kids = tree.children.get(id) ?? [];
  const n = kids.length ? kids.reduce((sum, k) => sum + leafCount(tree, k.id, memo, seen), 0) : 1;
  memo.set(id, n);
  return n;
}

/** Albero dall'alto in basso ('tree') o da sinistra a destra ('right'). */
function layered(tree: Tree, horizontal: boolean): Map<string, Position> {
  const out = new Map<string, Position>();
  const step = horizontal ? NODE_H + GAP_Y / 2 : NODE_W + GAP_X;
  const level = horizontal ? NODE_W + GAP_X * 2 : NODE_H + GAP_Y * 1.5;
  let cursor = 0;
  const place = (e: SchemaElement, depth: number) => {
    const kids = tree.children.get(e.id) ?? [];
    let mid: number;
    if (!kids.length) {
      mid = cursor;
      cursor += step;
    } else {
      const start = cursor;
      kids.forEach((k) => place(k, depth + 1));
      mid = (start + cursor - step) / 2;
    }
    out.set(e.id, horizontal ? { x: depth * level, y: mid } : { x: mid, y: depth * level });
  };
  tree.roots.forEach((r) => place(r, 0));
  return out;
}

/** Mappa mentale: radice al centro, rami a raggiera in proporzione alle foglie. */
function radial(tree: Tree): Map<string, Position> {
  const out = new Map<string, Position>();
  const memo = new Map<string, number>();
  const ring = NODE_W + GAP_X * 1.5;
  const place = (e: SchemaElement, depth: number, from: number, to: number) => {
    const angle = (from + to) / 2;
    out.set(e.id, depth === 0 ? { x: 0, y: 0 } : { x: Math.cos(angle) * depth * ring, y: Math.sin(angle) * depth * ring * 0.75 });
    const kids = tree.children.get(e.id) ?? [];
    const total = kids.reduce((s, k) => s + leafCount(tree, k.id, memo), 0) || 1;
    let start = from;
    for (const k of kids) {
      const span = ((to - from) * leafCount(tree, k.id, memo)) / total;
      place(k, depth + 1, start, start + span);
      start += span;
    }
  };
  if (tree.roots.length === 1) place(tree.roots[0], 0, 0, Math.PI * 2);
  else {
    // Più radici: le mettiamo intorno a un centro vuoto
    const total = tree.roots.reduce((s, r) => s + leafCount(tree, r.id, memo), 0) || 1;
    let start = 0;
    for (const r of tree.roots) {
      const span = (Math.PI * 2 * leafCount(tree, r.id, memo)) / total;
      place(r, 1, start, start + span);
      start += span;
    }
  }
  return out;
}

/** Linea del tempo: le radici in fila da sinistra a destra, i dettagli sotto ciascuna. */
function timeline(tree: Tree): Map<string, Position> {
  const out = new Map<string, Position>();
  tree.roots.forEach((root, i) => {
    const x = i * (NODE_W + GAP_X);
    out.set(root.id, { x, y: 0 });
    let row = 1;
    const below = (id: string, depth: number) => {
      for (const k of tree.children.get(id) ?? []) {
        out.set(k.id, { x: x + depth * 16, y: row * (NODE_H + GAP_Y / 2) + GAP_Y });
        row += 1;
        below(k.id, depth + 1);
      }
    };
    below(root.id, 0);
  });
  return out;
}

/** Ciclo: le radici su un cerchio, i dettagli accanto verso l'esterno. */
function cycle(tree: Tree): Map<string, Position> {
  const out = new Map<string, Position>();
  const n = tree.roots.length || 1;
  const radius = Math.max(220, (n * (NODE_W + GAP_X)) / (2 * Math.PI));
  tree.roots.forEach((root, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    out.set(root.id, { x, y });
    (tree.children.get(root.id) ?? []).forEach((k, j) => {
      out.set(k.id, { x: x + Math.cos(angle) * (NODE_W * 0.9), y: y + Math.sin(angle) * NODE_H + (j + 1) * (NODE_H * 0.9) });
    });
  });
  return out;
}

/** Tela libera senza posizioni: griglia ordinata, da riordinare a mano. */
function grid(elements: SchemaElement[]): Map<string, Position> {
  const cols = Math.max(1, Math.ceil(Math.sqrt(elements.length)));
  return new Map(elements.map((e, i) => [e.id, { x: (i % cols) * (NODE_W + GAP_X), y: Math.floor(i / cols) * (NODE_H + GAP_Y) }]));
}

/** Posizione di ogni elemento: quella salvata se c'è, altrimenti quella automatica. */
export function computeLayout(elements: SchemaElement[], layout: CanvasLayout): Map<string, Position> {
  const tree = buildTree(elements);
  const auto =
    layout === 'radial'
      ? radial(tree)
      : layout === 'tree'
        ? layered(tree, false)
        : layout === 'right'
          ? layered(tree, true)
          : layout === 'timeline'
            ? timeline(tree)
            : layout === 'cycle'
              ? cycle(tree)
              : grid(elements);
  const out = new Map<string, Position>();
  for (const e of elements) out.set(e.id, e.position ?? auto.get(e.id) ?? { x: 0, y: 0 });
  return out;
}
