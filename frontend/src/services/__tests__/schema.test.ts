/** Test delle operazioni sullo schema, della disposizione sulla tela e del contratto. */
import { produce } from 'immer';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../domain/catalog';
import { parseStudySchema, type SchemaElement, type StudySchema } from '../../domain/study-schema';
import { getDemoSchema } from '../demo-loader';
import { countCorrections } from '../correction-stats';
import { computeLayout } from '../layout';
import { createManualSchema } from '../offline-draft';
import {
  addChild,
  addLink,
  freezePositions,
  setBackground,
  setLookMany,
  colorByBranch,
  setLinkLook,
  linkToBranch,
  branchToLink,
  setBranchLook,
  insertLine,
  mergeWithPrevious,
  moveLines,
  removeElement,
  setCellText,
  setParent,
  setSchemaType,
  shiftIndent,
  splitLine,
  tableSize,
  updateText,
  type Recipe,
} from '../schema-ops';
import { lineMarkers } from '../text-markers';

const el = (id: string, text: string, indent: number, parentId: string | null = null): SchemaElement => ({ id, text, indent, parentId, kind: 'text' });

function page(elements: SchemaElement[], schemaType = 'indented_page'): StudySchema {
  return { formatVersion: 2, id: 's', title: 'T', createdAt: '', updatedAt: '', schemaType, mode: 'draft', sources: [], elements, links: [] };
}

const run = (schema: StudySchema, recipe: Recipe) => produce(schema, recipe);

describe('contratto StudySchema', () => {
  it('lo schema di esempio è valido', () => {
    expect(getDemoSchema().elements.length).toBeGreaterThan(0);
  });
  it('uno schema può appartenere a una raccolta (testo diviso in sezioni)', () => {
    const inCollection = { ...getDemoSchema(), collection: { id: 'r1', title: 'Libro', index: 2, total: 5 } };
    expect(parseStudySchema(inCollection).ok).toBe(true);
  });

  it('rifiuta un tipo di schema che non è nel catalogo', () => {
    const result = parseStudySchema({ ...getDemoSchema(), schemaType: 'inventato' });
    expect(result.ok).toBe(false);
  });
});

describe('editor di testo', () => {
  const base = page([el('a', 'Ariosto', 0), el('b', 'ironia', 1, 'a')]);

  it('il rientro decide il genitore', () => {
    const next = run(base, shiftIndent('b', -1));
    expect(next.elements[1].parentId).toBeNull();
    expect(run(next, shiftIndent('b', 1)).elements[1].parentId).toBe('a');
  });

  it('Invio divide la riga; Backspace a inizio riga la riunisce', () => {
    const split = run(base, splitLine('a', 3, 'n'));
    expect(split.elements.map((e) => e.text)).toEqual(['Ari', 'osto', 'ironia']);
    expect(run(split, mergeWithPrevious('n')).elements.map((e) => e.text)).toEqual(['Ariosto', 'ironia']);
  });

  it('trascinare più righe le sposta insieme, nello stesso ordine', () => {
    const four = page([el('a', 'A', 0), el('b', 'B', 0), el('c', 'C', 0), el('d', 'D', 0)]);
    expect(run(four, moveLines(['a', 'c'], 4)).elements.map((e) => e.id)).toEqual(['b', 'd', 'a', 'c']);
    expect(run(four, moveLines(['d'], 0)).elements.map((e) => e.id)).toEqual(['d', 'a', 'b', 'c']);
  });

  it('una nuova riga prende il rientro di quella sopra', () => {
    const next = run(base, insertLine('b', { id: 'c', text: 'Ferrara' }));
    expect(next.elements[2]).toMatchObject({ id: 'c', indent: 1, parentId: 'a' });
  });

  it('togliere una riga non lascia figli orfani', () => {
    const next = run(base, removeElement('a'));
    expect(next.elements).toHaveLength(1);
    expect(next.elements[0].parentId).toBeNull();
  });

  it('riscrivere una riga proposta dall’AI la rende dello studente', () => {
    const ai = page([{ ...el('a', 'x', 0), origin: 'copied' }]);
    expect(run(ai, updateText('a', 'y')).elements[0].origin).toBe('student');
  });

  it('numeri gerarchici per l’elenco numerato', () => {
    const list = page([el('a', 'A', 0), el('b', 'B', 1), el('c', 'C', 1), el('d', 'D', 0)], 'numbered_list');
    expect([...lineMarkers(list).values()]).toEqual(['1. ', '1.1. ', '1.2. ', '2. ']);
  });
});

describe('tela e cambio di tipo', () => {
  const map = page([el('r', 'centro', 0), el('x', 'ramo', 0, 'r'), el('y', 'altro', 0, 'r')], 'mind_map');

  it('non si può attaccare un elemento a un suo discendente', () => {
    expect(run(map, setParent('r', 'x')).elements[0].parentId).toBeNull();
  });

  it('una freccia non si duplica', () => {
    const once = run(map, addLink('x', 'y'));
    expect(run(once, addLink('x', 'y')).links).toHaveLength(1);
  });

  it('un nuovo ramo nasce dopo i discendenti del genitore', () => {
    const next = run(map, addChild('r', { id: 'z', text: 'nuovo' }));
    expect(next.elements.map((e) => e.id)).toEqual(['r', 'x', 'y', 'z']);
  });

  it('da mappa a pagina: rientro = profondità; da pagina a tabella: celle dalla gerarchia', () => {
    const asPage = run(map, setSchemaType('indented_page'));
    expect(asPage.elements.map((e) => e.indent)).toEqual([0, 1, 1]);
    const asTable = run(map, setSchemaType('comparison_table'));
    expect(asTable.elements.map((e) => e.cell)).toEqual([{ row: 0, col: 0 }, { row: 1, col: 0 }, { row: 2, col: 0 }]);
  });

  it('ogni tipo del catalogo ha una disposizione per tutti gli elementi', () => {
    for (const type of CATALOG.filter((t) => t.editor === 'canvas')) {
      const positions = computeLayout(map.elements, type.layout!);
      expect(positions.size, type.id).toBe(3);
    }
  });

  it('la posizione scelta dallo studente vince su quella automatica', () => {
    const moved = page([{ ...el('r', 'centro', 0), position: { x: 999, y: 5 } }], 'mind_map');
    expect(computeLayout(moved.elements, 'radial').get('r')).toEqual({ x: 999, y: 5 });
  });
});

describe('aspetto e tela', () => {
  const map = page([el('r', 'centro', 0), el('x', 'ramo', 0, 'r'), el('y', 'altro', 0, 'r')], 'mind_map');

  it('più elementi insieme: colore, grassetto, misura; il colore si può togliere', () => {
    let next = run(map, setLookMany(['x', 'y'], { color: '#fde68a', bold: true, width: 300, height: 120 }));
    expect(next.elements.filter((e) => e.look?.color === '#fde68a')).toHaveLength(2);
    next = run(next, setLookMany(['x'], { color: undefined }));
    expect(next.elements[1].look).toEqual({ bold: true, width: 300, height: 120 });
    next = run(next, setLookMany(['x'], { fontSize: 22, textColor: '#1d4ed8', align: 'center', shape: 'none', font: 'comic' }));
    expect(next.elements[1].look).toMatchObject({ fontSize: 22, textColor: '#1d4ed8', align: 'center', shape: 'none', font: 'comic' });
    expect(parseStudySchema(next).ok).toBe(true);
    expect(parseStudySchema(next).ok).toBe(true);
  });

  it('frecce e rami: linea, spessore, colore e punta; "normale" toglie tutto', () => {
    let next = run(run(map, addLink('x', 'y')), (d) => {
      setLinkLook(d.links[0].id, { line: 'dotted', width: 4, color: '#1d4ed8', arrow: 'both' })(d);
      setBranchLook('x', { line: 'dashed', arrow: 'end' })(d);
    });
    expect(next.links[0].look).toEqual({ line: 'dotted', width: 4, color: '#1d4ed8', arrow: 'both' });
    expect(next.elements[1].branchLook).toEqual({ line: 'dashed', arrow: 'end' });
    expect(parseStudySchema(next).ok).toBe(true);
    next = run(next, setBranchLook('x', { line: undefined, arrow: undefined }));
    expect(next.elements[1].branchLook).toBeUndefined();
  });

  it('lo sfondo si sceglie e si toglie, e resta nel contratto', () => {
    const colored = run(map, setBackground('#eef6ff'));
    expect(parseStudySchema(colored).ok && colored.background).toBe('#eef6ff');
    expect(run(colored, setBackground(undefined)).background).toBeUndefined();
  });

  it('staccare un ramo non sposta gli altri: le posizioni visibili vengono fissate', () => {
    const visible = new Map([['r', { x: 0, y: 0 }], ['x', { x: 300, y: 10 }], ['y', { x: -300, y: 10 }]]);
    const next = run(map, (d) => {
      freezePositions(visible)(d);
      setParent('x', null)(d);
    });
    expect(next.elements.map((e) => e.position)).toEqual([{ x: 0, y: 0 }, { x: 300, y: 10 }, { x: -300, y: 10 }]);
    expect(computeLayout(next.elements, 'radial').get('y')).toEqual({ x: -300, y: 10 });
  });
});

describe('mappa bilanciata', () => {
  // Un centro con 4 rami da 3 voci ciascuno
  const els: SchemaElement[] = [el('c', 'centro', 0)];
  for (let b = 0; b < 4; b++) {
    els.push(el(`b${b}`, `ramo ${b}`, 0, 'c'));
    for (let v = 0; v < 3; v++) els.push(el(`b${b}v${v}`, `voce ${v} del ramo ${b}`, 0, `b${b}`));
  }

  it('divide i rami tra destra e sinistra e non sovrappone i riquadri', () => {
    const pos = computeLayout(els, 'balanced');
    const side = (id: string) => Math.sign(pos.get(id)!.x - pos.get('c')!.x);
    expect(['b0', 'b1', 'b2', 'b3'].map(side)).toEqual([1, 1, -1, -1]);
    // le voci dello stesso ramo sono incolonnate (stessa x) e non si sovrappongono in verticale
    const ys = ['b0v0', 'b0v1', 'b0v2'].map((id) => pos.get(id)!);
    expect(new Set(ys.map((p) => p.x)).size).toBe(1);
    expect(ys[1].y - ys[0].y).toBeGreaterThan(40);
  });

  it('con rami staccati resta un solo centro: i pezzi staccati vanno vicino a chi li collega, o al centro', () => {
    const pieces = [...els, el('solo', 'staccato senza frecce', 0), el('fr', 'staccato con freccia', 0)];
    const links = [{ id: 'l1', source: 'b0v1', target: 'fr' }];
    const pos = computeLayout(pieces, 'balanced', undefined, links);
    const c = pos.get('c')!;
    // nessun altro elemento sta nella colonna del centro, sotto il titolo
    const underCenter = [...pos.entries()].filter(([id, p]) => id !== 'c' && Math.abs(p.x - c.x) < 50);
    expect(underCenter).toEqual([]);
    // il pezzo con la freccia sta dalla parte dell'elemento che lo collega (b0 è a destra)
    expect(pos.get('fr')!.x).toBeGreaterThan(pos.get('b0v1')!.x);
  });

  it('un titolo scritto come testo libero e collegato con frecce ai rami diventa il centro', () => {
    // Il caso di Elio: tolto il centro, i 4 rami restano soli; un testo libero li ricollega con 4 frecce
    const pieces: SchemaElement[] = [el('t', 'Grandi musei', 0)];
    const links = [];
    for (let b = 0; b < 4; b++) {
      pieces.push(el(`m${b}`, `museo ${b}`, 0));
      for (let v = 0; v < 2 + b; v++) pieces.push(el(`m${b}v${v}`, `voce ${v}`, 0, `m${b}`));
      links.push({ id: `l${b}`, source: 't', target: `m${b}` });
    }
    const pos = computeLayout(pieces, 'balanced', undefined, links);
    const t = pos.get('t')!;
    const sides = [0, 1, 2, 3].map((b) => Math.sign(pos.get(`m${b}`)!.x - t.x));
    expect(sides.filter((s) => s > 0).length).toBeGreaterThan(0);
    expect(sides.filter((s) => s < 0).length).toBeGreaterThan(0);
  });

  it('freccia → ramo e ramo → freccia, senza creare giri', () => {
    const base = run(page([el('a', 'A', 0), el('b', 'B', 0), el('c', 'C', 0, 'b')], 'mind_map'), addLink('a', 'b'));
    const asBranch = run(base, linkToBranch(base.links[0].id));
    expect(asBranch.elements[1].parentId).toBe('a');
    expect(asBranch.links).toHaveLength(0);
    const back = run(asBranch, branchToLink('b'));
    expect(back.elements[1].parentId).toBeNull();
    expect(back.links).toMatchObject([{ source: 'a', target: 'b' }]);
    // c è figlio di b: una freccia c→b non può diventare ramo (b sotto c creerebbe un giro)
    const loop = run(run(asBranch, addLink('c', 'a')), (d) => linkToBranch(d.links[0].id)(d));
    expect(loop.elements[0].parentId).toBeNull();
  });

  it('colori per ramo: ramo deciso, voci più chiare dello stesso ramo', () => {
    const colored = run(page(els, 'mind_map'), colorByBranch());
    const color = (id: string) => colored.elements.find((e) => e.id === id)!.look?.color;
    expect(color('b0')).not.toBe(color('b1'));
    expect(color('b0v0')).toBe(color('b0v2'));
    expect(color('c')).toBeUndefined();
  });
});

describe('tabelle', () => {
  it('scrivere in una cella vuota la crea, svuotarla la toglie', () => {
    const table = run(page([], 'comparison_table'), setCellText({ row: 1, col: 2 }, 'Tasso'));
    expect(tableSize(table)).toEqual({ rows: 2, cols: 3 });
    expect(run(table, setCellText({ row: 1, col: 2 }, '')).elements).toHaveLength(0);
  });
});

describe('correzioni e schema senza AI', () => {
  it('conta aggiunte, tolte, cambiate e spostate', () => {
    const initial = page([el('a', 'A', 0), el('b', 'B', 0), el('c', 'C', 0)]);
    let current = run(initial, updateText('a', 'A2'));
    current = run(current, shiftIndent('b', 1));
    current = run(current, removeElement('c'));
    current = run(current, insertLine(null, { id: 'n', text: 'nuova' }));
    expect(countCorrections(initial, current)).toMatchObject({ added: 1, removed: 1, changed: 1, moved: 1 });
  });

  it('conta anche le frecce (links) rimosse, aggiunte o modificate', () => {
    const initial = run(page([el('a', 'A', 0), el('b', 'B', 0)], 'free_canvas'), addLink('a', 'b', 'causa'));
    const withoutLink = { ...initial, links: [] };
    expect(countCorrections(initial, withoutLink)).toMatchObject({ added: 0, removed: 1, changed: 0, moved: 0 });
    const addedLink = run(initial, addLink('b', 'a'));
    expect(countCorrections(initial, addedLink)).toMatchObject({ added: 1, removed: 0, changed: 0, moved: 0 });
  });

  it('senza AI lo schema parte dalle parole evidenziate, con il testo accanto', () => {
    const schema = createManualSchema([{ text: 'Hegel critica il romanticismo.', keywords: ['Hegel'] }], { title: 'T', schemaType: 'bullet_list' });
    expect(schema.elements.map((e) => e.text)).toEqual(['Hegel']);
    expect(schema.sources[0].text).toContain('romanticismo');
    expect(parseStudySchema(schema).ok).toBe(true);
  });
});
