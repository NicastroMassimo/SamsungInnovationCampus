/**
 * Ogni tipo a tela deve riconoscersi anche quando lo schema arriva dall'AI senza posizioni:
 * due tipi non possono avere insieme la stessa disposizione, la stessa forma e le stesse linee.
 * E le disposizioni nuove (lisca di pesce, Venn, raggiera) non devono sovrapporre i riquadri.
 */
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../domain/catalog';
import type { SchemaElement } from '../../domain/study-schema';
import { computeLayout, NODE_W } from '../layout';

/** Altezza di un riquadro di una riga (come la stima di layout.ts: 20 + 16 px × 1,45). */
const LINE_H = 43;

const el = (id: string, parentId: string | null): SchemaElement => ({ id, parentId, text: `voce ${id}`, kind: 'text', indent: 0 }) as SchemaElement;

/** Un centro, 4 rami, 2 voci per ramo. */
const sample: SchemaElement[] = [el('r', null)];
for (let b = 1; b <= 4; b++) {
  sample.push(el(`b${b}`, 'r'));
  for (let k = 1; k <= 2; k++) sample.push(el(`b${b}_${k}`, `b${b}`));
}

function overlaps(positions: Map<string, { x: number; y: number }>, ids: string[]) {
  const boxes = ids.map((id) => positions.get(id)!);
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (Math.abs(a.x - b.x) < NODE_W - 1 && Math.abs(a.y - b.y) < LINE_H - 1) return `${ids[i]} / ${ids[j]}`;
    }
  return null;
}

describe('tipi a tela', () => {
  it('nessuna coppia di tipi è disegnata allo stesso modo', () => {
    const canvas = CATALOG.filter((t) => t.editor === 'canvas');
    const looks = canvas.map((t) => `${t.layout}|${t.shape}|${JSON.stringify(t.lines)}`);
    expect(new Set(looks).size).toBe(canvas.length);
    for (const t of canvas) expect(t.lines, t.id).toBeDefined();
  });

  it('albero e mappa concettuale hanno disposizioni diverse', () => {
    const tree = computeLayout(sample, 'tree');
    const concept = computeLayout(sample, 'radial');
    expect(sample.some((e) => JSON.stringify(tree.get(e.id)) !== JSON.stringify(concept.get(e.id)))).toBe(true);
  });

  it.each(['radial', 'fishbone', 'tree', 'right'] as const)('%s: i riquadri non si sovrappongono', (layout) => {
    const pos = computeLayout(sample, layout);
    expect(overlaps(pos, sample.map((e) => e.id))).toBeNull();
  });

  it('lisca di pesce: l’effetto a destra, le cause alternate sopra e sotto', () => {
    const pos = computeLayout(sample, 'fishbone');
    const head = pos.get('r')!;
    for (let b = 1; b <= 4; b++) expect(pos.get(`b${b}`)!.x).toBeLessThan(head.x);
    expect(pos.get('b1')!.y).toBeLessThan(0);
    expect(pos.get('b2')!.y).toBeGreaterThan(0);
  });

  it('Venn: gli elementi stanno dentro il proprio insieme e la parte comune è tra i due cerchi', () => {
    const els = [el('A', null), el('a1', 'A'), el('a2', 'A'), el('B', null), el('b1', 'B'), el('both', null)];
    const links = [
      { id: 'l1', source: 'both', target: 'A' },
      { id: 'l2', source: 'both', target: 'B' },
    ];
    const pos = computeLayout(els, 'venn', undefined, links as never);
    const A = pos.get('A')!;
    const B = pos.get('B')!;
    expect(B.x).toBeGreaterThan(A.x);
    expect(pos.get('a1')!.x).toBeLessThan(pos.get('b1')!.x);
    const both = pos.get('both')!.x + NODE_W / 2;
    expect(both).toBeGreaterThan(pos.get('a1')!.x + NODE_W / 2);
    expect(both).toBeLessThan(pos.get('b1')!.x + NODE_W / 2);
  });
});
