/**
 * UN ESEMPIO PER OGNI TIPO DI SCHEMA (galleria della pagina iniziale)
 * -------------------------------------------------------------------
 * Esempi GENERICI su argomenti di scuola, scritti per far vedere come appare ogni tipo:
 * non sono lo stile di nessuno studente (CLAUDE.md, regola 1). Le anteprime sono
 * disegnate dagli editor veri dell'app, quindi lo studente vede esattamente ciò che otterrà.
 *
 * Per scrivere gli esempi in poco spazio:
 *   - `outline` costruisce righe e rami da un elenco annidato [testo, [figli...]];
 *   - le righe che iniziano con "?" diventano domande, con "#" titoli.
 */
import type { SchemaElement, SchemaLink, StudySchema } from '../../domain/study-schema';

type Node = string | [string, Node[]];

const DATE = '2026-11-13T00:00:00.000Z';

/** Da un elenco annidato a elementi con genitore e rientro. */
function outline(prefix: string, nodes: Node[]): SchemaElement[] {
  const out: SchemaElement[] = [];
  const walk = (list: Node[], parentId: string | null, indent: number) => {
    for (const node of list) {
      const [raw, children] = typeof node === 'string' ? [node, []] : node;
      const id = `${prefix}${out.length + 1}`;
      const kind = raw.startsWith('?') ? 'question' : raw.startsWith('#') ? 'title' : 'text';
      out.push({ id, parentId, text: kind === 'text' ? raw : raw.slice(1), kind, indent });
      walk(children, id, indent + 1);
    }
  };
  walk(nodes, null, 0);
  return out;
}

/** Frecce tra elementi consecutivi (cicli, linee del tempo). */
function chain(ids: string[], closed = false): SchemaLink[] {
  const pairs = ids.slice(0, closed ? ids.length : -1).map((id, i) => [id, ids[(i + 1) % ids.length]]);
  return pairs.map(([source, target]) => ({ id: `l_${source}_${target}`, source, target }));
}

function schema(schemaType: string, title: string, elements: SchemaElement[], links: SchemaLink[] = []): StudySchema {
  return { formatVersion: 2, id: `esempio_${schemaType}`, title, createdAt: DATE, updatedAt: DATE, schemaType, mode: 'draft', sources: [], elements, links };
}

const cell = (row: number, col: number, text: string): SchemaElement => ({ id: `c${row}_${col}`, parentId: null, text, kind: 'text', cell: { row, col } });
const table = (rows: string[][]) => rows.flatMap((r, row) => r.map((text, col) => cell(row, col, text)));

const WATER: Node[] = [
  [
    '#Ciclo dell’acqua',
    [
      ['evaporazione\tcalore del Sole', ['mari, laghi, fiumi\t→ vapore']],
      ['condensazione', ['vapore si raffredda\t→ nuvole']],
      ['precipitazioni\tpioggia, neve, grandine', ['?dove va l’acqua?']],
    ],
  ],
];

export const TYPE_EXAMPLES: Record<string, StudySchema> = {
  indented_page: schema('indented_page', 'Il ciclo dell’acqua', outline('p', WATER)),
  bullet_list: schema(
    'bullet_list',
    'La cellula',
    outline('b', [['#La cellula', [['membrana', ['protegge', 'fa passare le sostanze']], 'citoplasma', ['nucleo', ['contiene il DNA']]]]]),
  ),
  numbered_list: schema(
    'numbered_list',
    'Come fare un riassunto',
    outline('n', ['Leggi tutto il testo', ['Sottolinea le parole chiave', ['una o due per paragrafo']], 'Dividi in sequenze', 'Scrivi una frase per sequenza']),
  ),
  brace: schema(
    'brace',
    'Gli stati della materia',
    outline('g', [['Stati della materia', ['solido\tforma propria', 'liquido\tprende la forma del recipiente', 'gassoso\toccupa tutto lo spazio']]]),
  ),
  cornell: schema(
    'cornell',
    'La fotosintesi',
    outline('k', [
      ['?Che cos’è?', ['le piante producono zuccheri usando la luce']],
      ['?Cosa serve?', ['luce, acqua, anidride carbonica']],
      ['?Cosa produce?', ['glucosio e ossigeno']],
    ]),
  ),
  mind_map: schema(
    'mind_map',
    'Il Sistema solare',
    outline('m', [
      [
        'Sistema solare',
        [
          'Sole\nla nostra stella',
          'pianeti rocciosi\nMercurio, Venere,\nTerra, Marte',
          'pianeti gassosi\nGiove, Saturno,\nUrano, Nettuno',
          'satelliti\nes. la Luna',
        ],
      ],
    ]),
  ),
  // Mappa concettuale: posizioni date, così la mappa sta in un riquadro (le frecce hanno l'etichetta)
  concept_map: schema(
    'concept_map',
    'Le piante',
    [
      { id: 'c1', parentId: null, text: 'Piante', kind: 'title', position: { x: 220, y: 0 } },
      { id: 'c2', parentId: null, text: 'luce', kind: 'text', position: { x: 0, y: 170 } },
      { id: 'c3', parentId: null, text: 'ossigeno', kind: 'text', position: { x: 220, y: 170 } },
      { id: 'c4', parentId: null, text: 'radici', kind: 'text', position: { x: 440, y: 170 } },
      { id: 'c5', parentId: null, text: 'acqua', kind: 'text', position: { x: 440, y: 330 } },
    ],
    [
      { id: 'l1', source: 'c1', target: 'c2', label: 'hanno bisogno di' },
      { id: 'l2', source: 'c1', target: 'c3', label: 'producono' },
      { id: 'l3', source: 'c1', target: 'c4', label: 'hanno' },
      { id: 'l4', source: 'c4', target: 'c5', label: 'assorbono' },
    ],
  ),
  tree: schema(
    'tree',
    'I vertebrati',
    outline('t', [
      [
        'Vertebrati',
        [
          ['a sangue caldo', ['mammiferi', 'uccelli']],
          ['a sangue freddo', ['pesci', 'anfibi', 'rettili']],
        ],
      ],
    ]),
  ),
  // Diagramma di flusso "a serpentina": su due righe invece di una lunga fila
  flowchart: schema('flowchart', 'Risolvere un problema', [
    { id: 'f1', parentId: null, text: 'Leggi il testo', kind: 'text', position: { x: 0, y: 0 } },
    { id: 'f2', parentId: 'f1', text: 'Trova i dati', kind: 'text', position: { x: 230, y: 0 } },
    { id: 'f3', parentId: 'f2', text: 'Scegli l’operazione', kind: 'text', position: { x: 460, y: 0 } },
    { id: 'f4', parentId: 'f3', text: 'Calcola', kind: 'text', position: { x: 460, y: 140 } },
    { id: 'f5', parentId: 'f4', text: 'Controlla il risultato', kind: 'text', position: { x: 230, y: 140 } },
  ]),
  fishbone: schema(
    'fishbone',
    'Inquinamento dell’aria',
    outline('h', [['Aria inquinata', [['traffico', ['gas di scarico']], ['industrie', ['fumi']], ['riscaldamento', ['caldaie vecchie']], 'incendi']]]),
  ),
  cycle: schema('cycle', 'La vita della farfalla', outline('y', ['uovo', 'bruco', 'crisalide', 'farfalla']), chain(['y1', 'y2', 'y3', 'y4'], true)),
  steps: schema('steps', 'La digestione', outline('s', [['bocca', [['stomaco', ['intestino']]]]])),
  timeline: schema(
    'timeline',
    'L’Unità d’Italia',
    [
      { id: 'd1', parentId: null, text: '1848', kind: 'title', date: '1848' },
      { id: 'd1a', parentId: 'd1', text: 'prima guerra\nd’indipendenza', kind: 'text' },
      { id: 'd2', parentId: null, text: '1859', kind: 'title', date: '1859' },
      { id: 'd2a', parentId: 'd2', text: 'seconda guerra', kind: 'text' },
      { id: 'd3', parentId: null, text: '1861', kind: 'title', date: '1861' },
      { id: 'd3a', parentId: 'd3', text: 'Regno d’Italia', kind: 'text' },
    ],
    chain(['d1', 'd2', 'd3']),
  ),
  comparison_table: schema(
    'comparison_table',
    'Anfibi e rettili',
    table([
      ['', 'Anfibi', 'Rettili'],
      ['Pelle', 'nuda e umida', 'squame'],
      ['Respirazione', 'branchie, poi polmoni', 'polmoni'],
      ['Uova', 'in acqua', 'sulla terra'],
    ]),
  ),
  category_grid: schema(
    'category_grid',
    'Le parti del discorso',
    table([
      ['Nomi', 'Verbi', 'Aggettivi'],
      ['casa', 'correre', 'bello'],
      ['libro', 'leggere', 'veloce'],
    ]),
  ),
  free_canvas: schema('free_canvas', 'Idee per il tema', [
    { id: 'v1', parentId: null, text: 'La mia città', kind: 'title', position: { x: 160, y: 0 }, look: { shape: 'none', fontSize: 26, textColor: '#1d4ed8' } },
    { id: 'v2', parentId: null, text: 'il parco\ndove gioco', kind: 'text', position: { x: 0, y: 90 }, look: { color: '#bbf7d0', shape: 'pill' } },
    { id: 'v3', parentId: null, text: 'la piazza', kind: 'text', position: { x: 300, y: 110 }, look: { color: '#fde68a' } },
    {
      id: 'v4',
      parentId: null,
      text: 'rumore del traffico',
      kind: 'text',
      position: { x: 140, y: 210 },
      look: { shape: 'none', italic: true, textColor: '#b91c1c' },
    },
  ]),
  venn: schema('venn', 'Animali che volano', [
    {
      id: 'w1',
      parentId: null,
      text: 'Mammiferi',
      kind: 'title',
      position: { x: 0, y: 0 },
      look: { shape: 'circle', color: '#bfdbfe99', width: 300, height: 300 },
    },
    {
      id: 'w2',
      parentId: null,
      text: 'Volano',
      kind: 'title',
      position: { x: 190, y: 0 },
      look: { shape: 'circle', color: '#fde68a99', width: 300, height: 300, align: 'right' },
    },
    { id: 'w3', parentId: null, text: 'cane\ngatto', kind: 'text', position: { x: 40, y: 120 }, look: { shape: 'none' } },
    { id: 'w4', parentId: null, text: 'pipistrello', kind: 'text', position: { x: 190, y: 135 }, look: { shape: 'none', bold: true } },
    { id: 'w5', parentId: null, text: 'aquila\nfarfalla', kind: 'text', position: { x: 360, y: 120 }, look: { shape: 'none' } },
  ]),
};
