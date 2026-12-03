/**
 * Ogni tipo a tela deve riconoscersi anche quando lo schema arriva dall'AI senza posizioni:
 * due tipi non possono avere insieme la stessa disposizione, la stessa forma e le stesse linee.
 * E le disposizioni nuove (lisca di pesce, Venn, raggiera) non devono sovrapporre i riquadri.
 */
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../domain/catalog';
import type { SchemaElement } from '../../domain/study-schema';
import { computeLayout, NODE_W, tidyLayout, type Size } from '../layout';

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

  it.each(['right', 'tree', 'free', 'timeline'] as const)(
    '%s: riquadri alti (paragrafi lunghi) non si sovrappongono né al calcolo iniziale né con Sistema la mappa',
    (layout) => {
      const longText = 'Con la morte di Elisabetta I si estinse la dinastia Tudor e Giacomo VI di Scozia cinse la corona d’Inghilterra con il nome di Giacomo I Stuart. '.repeat(3);
      const els: SchemaElement[] = [
        { id: 'r', parentId: null, text: 'RIVOLUZIONI E ASSOLUTISMI', kind: 'title', indent: 0, look: { size: 'xl' } } as SchemaElement,
        { id: 'b1', parentId: 'r', text: 'IL REGNO DI GIACOMO I', kind: 'text', indent: 0 } as SchemaElement,
        { id: 'b2', parentId: 'r', text: 'LA COMPOSIZIONE DEL PARLAMENTO', kind: 'text', indent: 0 } as SchemaElement,
        { id: 'p1', parentId: 'b1', text: longText, kind: 'text', indent: 0 } as SchemaElement,
        { id: 'p2', parentId: 'b1', text: longText, kind: 'text', indent: 0 } as SchemaElement,
        { id: 'p3', parentId: 'b2', text: longText, kind: 'text', indent: 0 } as SchemaElement,
      ];
      const measured = new Map<string, Size>([
        ['r', { width: 320, height: 110 }],
        ['b1', { width: 240, height: 60 }],
        ['b2', { width: 240, height: 60 }],
        ['p1', { width: 340, height: 320 }],
        ['p2', { width: 340, height: 280 }],
        ['p3', { width: 340, height: 350 }],
      ]);
      const pos = tidyLayout(els, layout, measured);
      for (let i = 0; i < els.length; i++) {
        for (let j = i + 1; j < els.length; j++) {
          const a = pos.get(els[i].id)!;
          const b = pos.get(els[j].id)!;
          const sa = measured.get(els[i].id)!;
          const sb = measured.get(els[j].id)!;
          const hit = a.x < b.x + sb.width && a.x + sa.width > b.x && a.y < b.y + sb.height && a.y + sa.height > b.y;
          expect(hit, `${layout}: sovrapposizione ${els[i].id} / ${els[j].id}`).toBe(false);
        }
      }
      if (layout === 'free' || layout === 'right') {
        expect(pos.get('b1')!.x).toBeGreaterThan(pos.get('r')!.x);
        expect(pos.get('p1')!.x).toBeGreaterThan(pos.get('b1')!.x);
      }
    },
  );

  it('Tela libera: Sistema la mappa segue anche le frecce (links) e rispetta la disposizione verticale e l’ordine dei rami', () => {
    const els: SchemaElement[] = [
      { id: 'title', parentId: null, text: 'DIGITAL HUMANITIES', kind: 'title', position: { x: 500, y: 0 } },
      { id: 'info', parentId: null, text: 'INFORMATICA UMANISTICA', kind: 'text', position: { x: 100, y: 200 } },
      { id: 'dh', parentId: 'title', text: 'DIGITAL HUMANITIES (approccio)', kind: 'text', position: { x: 500, y: 260 } },
      { id: 'odissea', parentId: 'title', text: '2001: ODISSEA NELLO SPAZIO', kind: 'text', position: { x: 900, y: 200 } },
      { id: 'i1', parentId: null, text: 'Index Thomisticus', kind: 'text', position: { x: 0, y: 420 } },
      { id: 'i2', parentId: 'info', text: 'IBM Watson', kind: 'text', position: { x: 220, y: 460 } },
      { id: 'd1', parentId: null, text: 'Approccio interdisciplinare', kind: 'text', position: { x: 460, y: 460 } },
      { id: 'o1', parentId: null, text: 'HAL 9000', kind: 'text', position: { x: 920, y: 420 } },
    ] as SchemaElement[];
    const links = [
      { id: 'l1', source: 'title', target: 'info' },
      { id: 'l2', source: 'info', target: 'i1' },
      { id: 'l3', source: 'dh', target: 'd1' },
      { id: 'l4', source: 'odissea', target: 'o1' },
    ];
    const measured = new Map<string, Size>(els.map((e) => [e.id, { width: 240, height: 80 }]));
    const current = new Map(els.map((e) => [e.id, e.position!]));

    const pos = tidyLayout(els, 'free', measured, links, current);

    // Mantiene la gerarchia dall'alto in basso: titolo -> rami -> foglie
    expect(pos.get('info')!.y).toBeGreaterThan(pos.get('title')!.y);
    expect(pos.get('dh')!.y).toBeGreaterThan(pos.get('title')!.y);
    expect(pos.get('odissea')!.y).toBeGreaterThan(pos.get('title')!.y);
    expect(pos.get('i1')!.y).toBeGreaterThan(pos.get('info')!.y);
    expect(pos.get('d1')!.y).toBeGreaterThan(pos.get('dh')!.y);
    expect(pos.get('o1')!.y).toBeGreaterThan(pos.get('odissea')!.y);

    // Mantiene l'ordine da sinistra a destra scelto dallo studente (info -> dh -> odissea)
    expect(pos.get('info')!.x).toBeLessThan(pos.get('dh')!.x);
    expect(pos.get('dh')!.x).toBeLessThan(pos.get('odissea')!.x);

    // Nessuna sovrapposizione
    for (let i = 0; i < els.length; i++) {
      for (let j = i + 1; j < els.length; j++) {
        const a = pos.get(els[i].id)!;
        const b = pos.get(els[j].id)!;
        const hit = a.x < b.x + 240 && a.x + 240 > b.x && a.y < b.y + 80 && a.y + 80 > b.y;
        expect(hit, `sovrapposizione ${els[i].id} / ${els[j].id}`).toBe(false);
      }
    }
  });
});
