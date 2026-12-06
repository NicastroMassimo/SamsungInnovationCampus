/**
 * DISPOSIZIONE AUTOMATICA SULLA TELA
 * ----------------------------------
 * Quando uno schema arriva dall'AI non ha coordinate: qui si calcola una prima
 * disposizione (mappa bilanciata a due lati, raggiera, albero, da sinistra a destra,
 * linea del tempo, cerchio, griglia). La disposizione è quella imparata dai suoi
 * schemi (`schema.arrangement`) o, se manca, quella del tipo di schema.
 * Appena lo studente sposta un elemento, la sua posizione viene salvata e da lì in
 * poi vince sempre quella; "✦ Sistema la mappa" ricalcola tutto con le misure vere
 * dei riquadri.
 */
import type { CanvasLayout } from '../domain/catalog';
import type { Position, SchemaElement, SchemaLink } from '../domain/study-schema';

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

/** Larghezza e altezza di un riquadro (misurate sullo schermo, oppure stimate dal testo). */
export interface Size {
  width: number;
  height: number;
}

/** Larghezza massima di un riquadro non ridimensionato a mano: più ampia per titoli grandi e paragrafi lunghi. */
export function nodeMaxWidth(e: SchemaElement): number {
  const px = e.look?.fontSize ?? { s: 14, m: 16, l: 20, xl: 30 }[e.look?.size ?? 'm'];
  if (px >= 24) return NODE_W + 140;
  if (e.text.length > 180) return NODE_W + 240;
  return NODE_W + 60;
}

/** Stima della misura di un riquadro prima di vederlo sullo schermo. */
function estimateSize(e: SchemaElement): Size {
  if (e.look?.width && e.look?.height) return { width: e.look.width, height: e.look.height };
  const px = e.look?.fontSize ?? { s: 14, m: 16, l: 20, xl: 30 }[e.look?.size ?? 'm'];
  const maxW = e.look?.width ?? nodeMaxWidth(e);
  const innerW = Math.max(80, maxW - 32);
  // Stima prudente (~0.62 * px a carattere): meglio un po' d'aria che far toccare due riquadri
  const perLine = Math.max(8, Math.floor(innerW / (px * 0.62)));
  const lines = e.text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / perLine)), 0);
  const width = e.look?.width ?? (lines > 1 ? maxW : Math.min(maxW, Math.max(NODE_W, Math.ceil(e.text.length * px * 0.62) + 32)));
  return { width, height: Math.ceil(24 + lines * px * 1.55) };
}

/**
 * Mappa bilanciata (come quelle fatte con XMind): il centro in mezzo, i rami principali
 * divisi tra destra e sinistra in modo che i due lati siano alti più o meno uguali,
 * e le voci di ogni ramo incolonnate accanto al ramo, senza sovrapporsi.
 */
function balanced(tree: Tree, sizeOf: (e: SchemaElement) => Size): Map<string, Position> {
  const out = new Map<string, Position>();
  const H_GAP = 70;
  const V_GAP = 18;
  const byId = new Map<string, SchemaElement>();
  const collect = (e: SchemaElement) => {
    byId.set(e.id, e);
    (tree.children.get(e.id) ?? []).forEach(collect);
  };
  tree.roots.forEach(collect);
  const kids = (id: string) => tree.children.get(id) ?? [];
  const memo = new Map<string, number>();
  /** Altezza occupata da un elemento con tutte le sue voci. */
  const blockH = (id: string): number => {
    if (memo.has(id)) return memo.get(id)!;
    const k = kids(id);
    const own = sizeOf(byId.get(id)!).height;
    const children = k.reduce((s, c) => s + blockH(c.id), 0) + V_GAP * Math.max(0, k.length - 1);
    const h = Math.max(own, children);
    memo.set(id, h);
    return h;
  };
  /** Mette un elemento e le sue voci in una colonna; `edge` è il bordo interno (sinistro se dir=1, destro se dir=-1). */
  const place = (id: string, edge: number, top: number, dir: 1 | -1) => {
    const size = sizeOf(byId.get(id)!);
    const block = blockH(id);
    out.set(id, { x: dir === 1 ? edge : edge - size.width, y: top + (block - size.height) / 2 });
    const k = kids(id);
    const total = k.reduce((s, c) => s + blockH(c.id), 0) + V_GAP * Math.max(0, k.length - 1);
    let y = top + (block - total) / 2;
    const childEdge = dir === 1 ? edge + size.width + H_GAP : edge - size.width - H_GAP;
    for (const c of k) {
      place(c.id, childEdge, y, dir);
      y += blockH(c.id) + V_GAP;
    }
  };
  /** Una colonna di rami ai lati del centro, centrata in verticale. */
  const side = (branches: SchemaElement[], edge: number, dir: 1 | -1, centerY: number) => {
    const total = branches.reduce((s, b) => s + blockH(b.id), 0) + V_GAP * 2 * Math.max(0, branches.length - 1);
    let y = centerY - total / 2;
    for (const b of branches) {
      place(b.id, edge, y, dir);
      y += blockH(b.id) + V_GAP * 2;
    }
  };

  let offsetY = 0;
  for (const root of tree.roots) {
    const size = sizeOf(root);
    const branches = kids(root.id);
    // Divide i rami: i primi a destra finché il lato destro arriva a metà dell'altezza totale
    const total = branches.reduce((s, b) => s + blockH(b.id), 0);
    const right: SchemaElement[] = [];
    let acc = 0;
    for (const b of branches) {
      if (right.length === 0 || acc + blockH(b.id) / 2 <= total / 2) {
        right.push(b);
        acc += blockH(b.id);
      } else break;
    }
    const left = branches.slice(right.length);
    const groupH = Math.max(size.height, acc, total - acc) + 40;
    const centerY = offsetY + groupH / 2;
    out.set(root.id, { x: -size.width / 2, y: centerY - size.height / 2 });
    side(right, size.width / 2 + H_GAP * 1.5, 1, centerY);
    side(left, -size.width / 2 - H_GAP * 1.5, -1, centerY);
    offsetY += groupH + 120;
  }
  return out;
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

/** Albero dall'alto in basso ('tree') o da sinistra a destra ('right'), usando le misure reali dei riquadri. */
function layered(tree: Tree, horizontal: boolean, sizeOf: (e: SchemaElement) => Size): Map<string, Position> {
  const out = new Map<string, Position>();
  const byId = new Map<string, SchemaElement>();
  const depthMax = new Map<number, number>();
  const walk = (e: SchemaElement, depth: number) => {
    if (byId.has(e.id)) return;
    byId.set(e.id, e);
    const s = sizeOf(e);
    const span = horizontal ? s.width : s.height;
    depthMax.set(depth, Math.max(depthMax.get(depth) ?? 0, span));
    for (const k of tree.children.get(e.id) ?? []) walk(k, depth + 1);
  };
  for (const r of tree.roots) walk(r, 0);

  // Posizione di ogni colonna ('right') o riga ('tree'): somma delle dimensioni massime dei livelli precedenti + margine
  const levelGap = horizontal ? GAP_X * 2 : GAP_Y * 1.2;
  const siblingGap = horizontal ? 28 : GAP_X;
  const levelPos = new Map<number, number>();
  let offset = 0;
  const maxDepth = Math.max(-1, ...depthMax.keys());
  for (let d = 0; d <= maxDepth; d++) {
    levelPos.set(d, offset);
    offset += (depthMax.get(d) ?? (horizontal ? NODE_W : NODE_H)) + levelGap;
  }

  // Ingombro trasversale (altezza per 'right', larghezza per 'tree') occupato da ogni sottoalbero
  const memo = new Map<string, number>();
  const subSpan = (id: string, seen = new Set<string>()): number => {
    if (memo.has(id)) return memo.get(id)!;
    if (seen.has(id)) return horizontal ? NODE_H : NODE_W;
    seen.add(id);
    const own = horizontal ? sizeOf(byId.get(id)!).height : sizeOf(byId.get(id)!).width;
    const kids = (tree.children.get(id) ?? []).filter((k) => byId.has(k.id));
    const childrenTotal = kids.reduce((sum, k) => sum + subSpan(k.id, seen), 0) + siblingGap * Math.max(0, kids.length - 1);
    const total = Math.max(own, childrenTotal);
    memo.set(id, total);
    return total;
  };

  const place = (e: SchemaElement, depth: number, start: number) => {
    if (out.has(e.id)) return;
    const s = sizeOf(e);
    const own = horizontal ? s.height : s.width;
    const span = subSpan(e.id);
    const posAlong = levelPos.get(depth) ?? 0;
    const posAcross = start + (span - own) / 2;
    out.set(e.id, horizontal ? { x: posAlong, y: posAcross } : { x: posAcross, y: posAlong });
    const kids = (tree.children.get(e.id) ?? []).filter((k) => byId.has(k.id));
    const childrenTotal = kids.reduce((sum, k) => sum + subSpan(k.id), 0) + siblingGap * Math.max(0, kids.length - 1);
    let cursor = start + (span - childrenTotal) / 2;
    for (const k of kids) {
      place(k, depth + 1, cursor);
      cursor += subSpan(k.id) + siblingGap;
    }
  };

  let rootCursor = 0;
  for (const r of tree.roots) {
    place(r, 0, rootCursor);
    rootCursor += subSpan(r.id) + siblingGap * 2;
  }
  return out;
}

/**
 * Raggiera (mappa concettuale): il centro in mezzo, gli altri concetti su anelli intorno,
 * in proporzione alle foglie. Gli anelli si allargano con la misura dei riquadri e con il
 * numero di foglie, così i riquadri grandi non si sovrappongono.
 */
function radial(tree: Tree, sizeOf: (e: SchemaElement) => Size): Map<string, Position> {
  const out = new Map<string, Position>();
  const memo = new Map<string, number>();
  const all: SchemaElement[] = [];
  const collect = (e: SchemaElement) => {
    all.push(e);
    (tree.children.get(e.id) ?? []).forEach(collect);
  };
  tree.roots.forEach(collect);
  const maxW = Math.max(NODE_W, ...all.map((e) => sizeOf(e).width));
  const maxH = Math.max(NODE_H, ...all.map((e) => sizeOf(e).height));
  const leaves = tree.roots.reduce((s, r) => s + leafCount(tree, r.id, memo), 0);
  // Sull'anello più esterno ogni foglia ha almeno lo spazio di un riquadro
  const ringX = Math.max(maxW + GAP_X * 1.5, (leaves * (maxH + 20)) / Math.PI);
  const ringY = Math.max(maxH + GAP_Y * 1.5, ringX * 0.6);
  const place = (e: SchemaElement, depth: number, from: number, to: number) => {
    const angle = (from + to) / 2;
    const own = sizeOf(e);
    // Le posizioni sono l'angolo in alto a sinistra: si centra il riquadro sul suo punto dell'anello
    out.set(
      e.id,
      depth === 0
        ? { x: -own.width / 2, y: -own.height / 2 }
        : { x: Math.cos(angle) * depth * ringX - own.width / 2, y: Math.sin(angle) * depth * ringY - own.height / 2 },
    );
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
function timeline(tree: Tree, sizeOf: (e: SchemaElement) => Size): Map<string, Position> {
  const out = new Map<string, Position>();
  let colX = 0;
  for (const root of tree.roots) {
    const rootSize = sizeOf(root);
    out.set(root.id, { x: colX, y: 0 });
    let y = rootSize.height + GAP_Y;
    let colW = rootSize.width;
    const below = (id: string, depth: number) => {
      for (const k of tree.children.get(id) ?? []) {
        const ks = sizeOf(k);
        const dx = depth * 16;
        out.set(k.id, { x: colX + dx, y });
        y += ks.height + 24;
        colW = Math.max(colW, dx + ks.width);
        below(k.id, depth + 1);
      }
    };
    below(root.id, 0);
    colX += colW + GAP_X;
  }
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

/**
 * Lisca di pesce: l'effetto (la radice) a destra, le cause sopra e sotto la "spina",
 * alternate, quelle più importanti (le prime) vicino alla testa. I dettagli di ogni causa
 * stanno lungo la sua lisca, in diagonale verso la spina.
 */
function fishbone(tree: Tree, sizeOf: (e: SchemaElement) => Size): Map<string, Position> {
  const out = new Map<string, Position>();
  if (!tree.roots.length) return out;
  const [head, ...otherRoots] = tree.roots;
  const causes = [...(tree.children.get(head.id) ?? []), ...otherRoots];
  /** Tutti i dettagli sotto una causa, in ordine (anche i livelli più profondi). */
  const details = (id: string): SchemaElement[] => (tree.children.get(id) ?? []).flatMap((k) => [k, ...details(k.id)]);
  const SLANT = 28;
  const maxDetails = Math.max(0, ...causes.map((c) => details(c.id).length));
  const colW = NODE_W + GAP_X + SLANT * maxDetails;
  const cols = Math.ceil(causes.length / 2);
  const headSize = sizeOf(head);
  out.set(head.id, { x: cols * colW, y: -headSize.height / 2 });
  causes.forEach((cause, i) => {
    const up = i % 2 === 0;
    const x = (cols - 1 - Math.floor(i / 2)) * colW;
    const items = details(cause.id);
    // Partendo dalla spina: prima i dettagli, poi (più lontano) la causa
    let distance = GAP_Y / 2;
    items.forEach((d, j) => {
      const h = sizeOf(d).height;
      out.set(d.id, { x: x + SLANT * (items.length - j), y: up ? -distance - h : distance });
      distance += h + 10;
    });
    const h = sizeOf(cause).height;
    out.set(cause.id, { x, y: up ? -distance - h - 10 : distance + 10 });
  });
  return out;
}

/** Diametro di un insieme del Venn: cresce con il numero di elementi che contiene. */
export function vennDiameter(members: number): number {
  return Math.max(320, 200 + members * 70);
}

/**
 * Insiemi (Venn): le radici con elementi sotto sono gli insiemi, disegnati come cerchi che si
 * sovrappongono in fila; i loro elementi stanno dentro, dal lato lontano dagli altri cerchi.
 * Un elemento senza insieme collegato da frecce a due insiemi va nella parte comune.
 */
function venn(tree: Tree, elements: SchemaElement[], links: SchemaLink[], sizeOf: (e: SchemaElement) => Size): Map<string, Position> {
  const sets = tree.roots.filter((r) => (tree.children.get(r.id) ?? []).length > 0);
  if (!sets.length) return grid(elements, sizeOf);
  const out = new Map<string, Position>();
  const descendants = (id: string): SchemaElement[] => (tree.children.get(id) ?? []).flatMap((k) => [k, ...descendants(k.id)]);
  const diameters = sets.map((s) => vennDiameter(descendants(s.id).length));
  const centers: number[] = [];
  let cx = 0;
  sets.forEach((s, i) => {
    if (i > 0) cx += (diameters[i - 1] + diameters[i]) / 2 - Math.min(diameters[i - 1], diameters[i]) * 0.3;
    centers.push(cx);
    const d = diameters[i];
    out.set(s.id, { x: cx - d / 2, y: -d / 2 });
    // Lato libero: a sinistra per il primo cerchio, a destra per l'ultimo, in basso per quelli in mezzo
    const shift = sets.length === 1 ? 0 : i === 0 ? -d * 0.15 : i === sets.length - 1 ? d * 0.15 : 0;
    const members = descendants(s.id);
    const total = members.reduce((sum, m) => sum + sizeOf(m).height + 8, 0);
    let y = -total / 2 + (sets.length > 2 && i > 0 && i < sets.length - 1 ? d * 0.12 : 0);
    for (const m of members) {
      const size = sizeOf(m);
      out.set(m.id, { x: cx + shift - Math.min(size.width, d * 0.45) / 2, y });
      y += size.height + 8;
    }
  });
  // Elementi in comune: collegati da frecce ad almeno due insiemi
  const setIndex = new Map(sets.map((s, i) => [s.id, i]));
  const loose = tree.roots.filter((r) => !setIndex.has(r.id));
  const common: Map<string, number[]> = new Map();
  for (const r of loose) {
    const touched = [
      ...new Set(links.filter((l) => l.source === r.id || l.target === r.id).map((l) => setIndex.get(l.source === r.id ? l.target : l.source))),
    ].filter((i): i is number => i !== undefined);
    if (touched.length >= 2) common.set(r.id, touched.sort((a, b) => a - b));
  }
  const stacked = new Map<string, number>();
  for (const [id, idx] of common) {
    const key = idx.join(',');
    const row = stacked.get(key) ?? 0;
    stacked.set(key, row + 1);
    const mid = idx.reduce((s, i) => s + centers[i], 0) / idx.length;
    const size = sizeOf(elements.find((e) => e.id === id)!);
    out.set(id, { x: mid - size.width / 2, y: -size.height / 2 + row * (size.height + 8) });
  }
  // Il resto (senza insieme) sotto i cerchi, in fila
  let x = 0;
  const bottom = Math.max(...diameters) / 2 + GAP_Y;
  for (const r of loose.filter((r) => !common.has(r.id))) {
    out.set(r.id, { x, y: bottom });
    x += sizeOf(r).width + GAP_X / 2;
  }
  return out;
}

/** Tela libera senza posizioni: griglia ordinata con righe e colonne dimensionate sui riquadri. */
function grid(elements: SchemaElement[], sizeOf: (e: SchemaElement) => Size): Map<string, Position> {
  const cols = Math.max(1, Math.ceil(Math.sqrt(elements.length)));
  const rows = Math.ceil(elements.length / cols);
  const colW = Array.from({ length: cols }, () => 0);
  const rowH = Array.from({ length: rows }, () => 0);
  elements.forEach((e, i) => {
    const s = sizeOf(e);
    colW[i % cols] = Math.max(colW[i % cols], s.width);
    rowH[Math.floor(i / cols)] = Math.max(rowH[Math.floor(i / cols)], s.height);
  });
  const colX: number[] = [];
  for (let c = 0, x = 0; c < cols; c++) {
    colX.push(x);
    x += colW[c] + GAP_X;
  }
  const rowY: number[] = [];
  for (let r = 0, y = 0; r < rows; r++) {
    rowY.push(y);
    y += rowH[r] + GAP_Y / 2;
  }
  return new Map(elements.map((e, i) => [e.id, { x: colX[i % cols], y: rowY[Math.floor(i / cols)] }]));
}

/** Posizione di ogni elemento: quella salvata se c'è, altrimenti quella automatica. */
/**
 * Mappe con un solo centro (bilanciata e raggiera): gli elementi rimasti senza genitore
 * (rami staccati, elementi aggiunti a parte) non devono diventare tanti "centri" impilati.
 * Solo per la disposizione, e senza cambiare i dati:
 *  - il centro è la radice collegata con frecce a più altre radici (es. un titolo scritto come
 *    testo libero e collegato ai rami); a parità, quella con più elementi sotto di sé;
 *  - ogni altra radice va vicino all'elemento da cui parte una freccia verso di lei
 *    (o a cui punta una sua freccia), purché questo non crei un giro;
 *  - se non ha frecce, diventa un ramo del centro.
 */
function singleCenter(tree: Tree, links: SchemaLink[]): Tree {
  if (tree.roots.length <= 1) return tree;
  const children = new Map([...tree.children].map(([k, v]) => [k, [...v]]));
  const count = (id: string, seen = new Set<string>()): number =>
    seen.has(id) ? 0 : (seen.add(id), 1 + (children.get(id) ?? []).reduce((s, c) => s + count(c.id, seen), 0));
  const rootIds = new Set(tree.roots.map((r) => r.id));
  /** Con quante ALTRE radici è collegata da una freccia. */
  const linkedRoots = (id: string) =>
    new Set(
      links
        .filter((l) => (l.source === id && rootIds.has(l.target)) || (l.target === id && rootIds.has(l.source)))
        .map((l) => (l.source === id ? l.target : l.source)),
    ).size;
  const main = [...tree.roots].sort((a, b) => linkedRoots(b.id) - linkedRoots(a.id) || count(b.id) - count(a.id))[0];
  const parentOf = new Map<string, string>();
  for (const [p, kids] of children) for (const k of kids) parentOf.set(k.id, p);
  const isAncestor = (a: string, of: string) => {
    for (let p: string | undefined = of; p; p = parentOf.get(p)) if (p === a) return true;
    return false;
  };
  const attach = (child: SchemaElement, parent: string) => {
    children.set(parent, [...(children.get(parent) ?? []), child]);
    parentOf.set(child.id, parent);
  };
  /** true se l'elemento fa già parte della mappa del centro. */
  const inMain = (id: string) => isAncestor(main.id, id);
  /** L'elemento della mappa del centro collegato a questa radice da una freccia (in un verso o nell'altro). */
  const linkedTo = (r: SchemaElement): string | null => {
    for (const l of links) {
      const other = l.target === r.id ? l.source : l.source === r.id ? l.target : null;
      if (other && other !== r.id && inMain(other) && !isAncestor(r.id, other)) return other;
    }
    return null;
  };
  // Le radici collegate da una freccia vanno vicino all'elemento collegato (anche a catena), le altre al centro
  let pending = tree.roots.filter((r) => r.id !== main.id);
  for (let changed = true; changed && pending.length;) {
    changed = false;
    const still: SchemaElement[] = [];
    for (const r of pending) {
      const target = linkedTo(r);
      if (target) {
        attach(r, target);
        changed = true;
      } else still.push(r);
    }
    pending = still;
  }
  for (const r of pending) attach(r, main.id);
  return { roots: [main], children };
}

/**
 * Per alberi, flussi e tela libera: gli elementi senza `parentId` ma collegati da una
 * freccia entrante (`source -> target`) vengono agganciati a `source` solo ai fini della
 * disposizione (senza creare cicli e senza modificare i dati dello schema).
 */
function attachLinkedRoots(tree: Tree, links: SchemaLink[]): Tree {
  if (tree.roots.length <= 1 || !links.length) return tree;
  const children = new Map([...tree.children].map(([k, v]) => [k, [...v]]));
  const parentOf = new Map<string, string>();
  for (const [p, kids] of children) for (const k of kids) parentOf.set(k.id, p);
  const byId = new Map<string, SchemaElement>();
  const collect = (e: SchemaElement) => {
    if (byId.has(e.id)) return;
    byId.set(e.id, e);
    for (const k of children.get(e.id) ?? []) collect(k);
  };
  tree.roots.forEach(collect);

  const isAncestor = (a: string, of: string) => {
    const seen = new Set<string>();
    for (let p: string | undefined = of; p && !seen.has(p); p = parentOf.get(p)) {
      if (p === a) return true;
      seen.add(p);
    }
    return false;
  };

  const remainingRoots: SchemaElement[] = [];
  for (const root of tree.roots) {
    const incoming = links.find(
      (l) => l.target === root.id && l.source !== root.id && byId.has(l.source) && !isAncestor(root.id, l.source),
    );
    if (incoming) {
      children.set(incoming.source, [...(children.get(incoming.source) ?? []), root]);
      parentOf.set(root.id, incoming.source);
    } else {
      remainingRoots.push(root);
    }
  }
  return { roots: remainingRoots.length ? remainingRoots : tree.roots, children };
}

/**
 * In Tela libera decide se ordinare la mappa dall'alto in basso o da sinistra a destra
 * guardando la direzione prevalente delle frecce già disposte sullo schermo.
 * Senza posizioni esistenti resta da sinistra a destra.
 */
function inferFreeHorizontal(tree: Tree, currentPositions?: Map<string, Position>): boolean {
  if (!currentPositions?.size) return true;
  let netRight = 0;
  let netDown = 0;
  let count = 0;
  for (const [parentId, kids] of tree.children) {
    const p = currentPositions.get(parentId);
    if (!p) continue;
    for (const k of kids) {
      const c = currentPositions.get(k.id);
      if (!c) continue;
      netRight += c.x - p.x;
      netDown += c.y - p.y;
      count += 1;
    }
  }
  if (count === 0) return true;
  return !(netDown > Math.max(0, netRight));
}

/** Mantiene l'ordine visivo dei fratelli (da sinistra a destra o dall'alto in basso) per evitare incroci. */
function sortTreeByPositions(tree: Tree, positions: Map<string, Position> | undefined, horizontal: boolean): Tree {
  if (!positions?.size) return tree;
  const key = (e: SchemaElement) => {
    const p = positions.get(e.id);
    return p ? (horizontal ? p.y : p.x) : Number.POSITIVE_INFINITY;
  };
  const sortList = (list: SchemaElement[]) => [...list].sort((a, b) => key(a) - key(b));
  const children = new Map([...tree.children].map(([k, v]) => [k, sortList(v)]));
  return { roots: sortList(tree.roots), children };
}

export function computeLayout(
  elements: SchemaElement[],
  layout: CanvasLayout,
  sizes?: Map<string, Size>,
  links: SchemaLink[] = [],
  hintPositions?: Map<string, Position>,
): Map<string, Position> {
  const base = buildTree(elements);
  const tree =
    layout === 'balanced' || layout === 'radial'
      ? singleCenter(base, links)
      : layout === 'venn' || layout === 'cycle'
        ? base
        : attachLinkedRoots(base, links);
  const sizeOf = (e: SchemaElement) => sizes?.get(e.id) ?? estimateSize(e);
  const hasHierarchy = tree.roots.length < elements.length;
  const freeHorizontal = layout === 'free' ? inferFreeHorizontal(tree, hintPositions) : true;
  const ordered =
    layout === 'tree'
      ? sortTreeByPositions(tree, hintPositions, false)
      : layout === 'right'
        ? sortTreeByPositions(tree, hintPositions, true)
        : layout === 'free'
          ? sortTreeByPositions(tree, hintPositions, freeHorizontal)
          : tree;
  const auto =
    layout === 'balanced'
      ? balanced(tree, sizeOf)
      : layout === 'radial'
        ? radial(tree, sizeOf)
        : layout === 'tree'
          ? layered(ordered, false, sizeOf)
          : layout === 'right'
            ? layered(ordered, true, sizeOf)
            : layout === 'timeline'
              ? timeline(tree, sizeOf)
              : layout === 'cycle'
                ? cycle(tree)
                : layout === 'fishbone'
                  ? fishbone(tree, sizeOf)
                  : layout === 'venn'
                    ? venn(tree, elements, links, sizeOf)
                    : hasHierarchy
                      ? layered(ordered, freeHorizontal, sizeOf)
                      : grid(elements, sizeOf);
  const out = new Map<string, Position>();
  for (const e of elements) out.set(e.id, e.position ?? auto.get(e.id) ?? { x: 0, y: 0 });
  return out;
}

/**
 * "✦ Sistema la mappa": ricalcola la disposizione usando le misure VERE dei riquadri
 * (quelle viste sullo schermo), seguendo sia i rami sia le frecce aggiunte a mano e
 * rispettando l'orientamento e l'ordine dei rami già scelti dallo studente.
 */
export function tidyLayout(
  elements: SchemaElement[],
  layout: CanvasLayout,
  sizes: Map<string, Size>,
  links: SchemaLink[] = [],
  currentPositions?: Map<string, Position>,
): Map<string, Position> {
  const hints = currentPositions ?? new Map(elements.filter((e) => e.position).map((e) => [e.id, e.position!]));
  return computeLayout(
    elements.map((e) => ({ ...e, position: undefined })),
    layout,
    sizes,
    links,
    hints,
  );
}
