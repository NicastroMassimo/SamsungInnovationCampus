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

/** Stima della misura di un riquadro prima di vederlo: circa 26 caratteri per riga a 16 px. */
function estimateSize(e: SchemaElement): Size {
  if (e.look?.width && e.look?.height) return { width: e.look.width, height: e.look.height };
  const px = e.look?.fontSize ?? { s: 14, m: 16, l: 20, xl: 30 }[e.look?.size ?? 'm'];
  const perLine = Math.max(8, Math.round((26 * 16) / px));
  const lines = e.text.split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / perLine)), 0);
  return { width: e.look?.width ?? NODE_W, height: 20 + lines * px * 1.45 };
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
  if (!sets.length) return grid(elements);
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

/** Tela libera senza posizioni: griglia ordinata, da riordinare a mano. */
function grid(elements: SchemaElement[]): Map<string, Position> {
  const cols = Math.max(1, Math.ceil(Math.sqrt(elements.length)));
  return new Map(elements.map((e, i) => [e.id, { x: (i % cols) * (NODE_W + GAP_X), y: Math.floor(i / cols) * (NODE_H + GAP_Y) }]));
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

export function computeLayout(elements: SchemaElement[], layout: CanvasLayout, sizes?: Map<string, Size>, links: SchemaLink[] = []): Map<string, Position> {
  const base = buildTree(elements);
  const tree = layout === 'balanced' || layout === 'radial' ? singleCenter(base, links) : base;
  const sizeOf = (e: SchemaElement) => sizes?.get(e.id) ?? estimateSize(e);
  const auto =
    layout === 'balanced'
      ? balanced(tree, sizeOf)
      : layout === 'radial'
        ? radial(tree, sizeOf)
        : layout === 'tree'
          ? layered(tree, false)
          : layout === 'right'
            ? layered(tree, true)
            : layout === 'timeline'
              ? timeline(tree)
              : layout === 'cycle'
                ? cycle(tree)
                : layout === 'fishbone'
                  ? fishbone(tree, sizeOf)
                  : layout === 'venn'
                    ? venn(tree, elements, links, sizeOf)
                    : grid(elements);
  const out = new Map<string, Position>();
  for (const e of elements) out.set(e.id, e.position ?? auto.get(e.id) ?? { x: 0, y: 0 });
  return out;
}

/**
 * "✦ Sistema la mappa": ignora gli spostamenti fatti a mano e ridispone tutto con le misure
 * VERE dei riquadri (quelle viste sullo schermo), così niente si sovrappone.
 */
export function tidyLayout(elements: SchemaElement[], layout: CanvasLayout, sizes: Map<string, Size>, links: SchemaLink[] = []): Map<string, Position> {
  return computeLayout(
    elements.map((e) => ({ ...e, position: undefined })),
    layout,
    sizes,
    links,
  );
}
