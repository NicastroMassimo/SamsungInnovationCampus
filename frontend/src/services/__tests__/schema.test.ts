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

  it('senza AI lo schema parte dalle parole evidenziate, con il testo accanto', () => {
    const schema = createManualSchema([{ text: 'Hegel critica il romanticismo.', keywords: ['Hegel'] }], { title: 'T', schemaType: 'bullet_list' });
    expect(schema.elements.map((e) => e.text)).toEqual(['Hegel']);
    expect(schema.sources[0].text).toContain('romanticismo');
    expect(parseStudySchema(schema).ok).toBe(true);
  });
});
