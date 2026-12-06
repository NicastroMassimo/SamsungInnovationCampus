/**
 * CATALOGO DEI TIPI DI SCHEMA
 * ---------------------------
 * Un tipo non è un formato di dati diverso: è un modo di DISPORRE gli stessi
 * elementi. Gli `id` devono coincidere con `backend/app/schemas/catalog.py`
 * (un test del backend lo controlla).
 *
 * - editor: quale editor lo modifica ('text' | 'canvas' | 'table')
 * - layout: come la tela dispone gli elementi la prima volta (poi lo studente li sposta)
 * - marker: per i tipi testuali, cosa mostrare davanti a ogni riga
 * - shape, lines: per i tipi a tela, forma normale dei riquadri e aspetto delle linee.
 *   Servono perché ogni tipo si riconosca a colpo d'occhio anche quando lo schema arriva
 *   dall'AI senza posizioni (prima albero e mappa concettuale venivano disegnati uguali).
 *   Forma e linee scelte a mano dallo studente vincono sempre su questi valori.
 */
export type EditorKind = 'text' | 'canvas' | 'table';
export type CanvasLayout = 'balanced' | 'radial' | 'tree' | 'right' | 'timeline' | 'cycle' | 'fishbone' | 'venn' | 'free';
export type TextMarker = 'none' | 'bullet' | 'number' | 'brace' | 'cornell';

/**
 * Linee della tela: `curve` = curva morbida, `step` = a gomito, `straight` = dritta.
 * `down`: i rami escono dal basso ed entrano dall'alto (alberi e diagrammi verticali).
 * `hideBranches`: niente linee verso i figli (nel Venn l'appartenenza si vede dal cerchio).
 */
export interface CanvasLines {
  curve: 'curve' | 'step' | 'straight';
  arrows: boolean;
  down?: boolean;
  hideBranches?: boolean;
}

export interface SchemaTypeInfo {
  id: string;
  name: string;
  family: string;
  editor: EditorKind;
  icon: string;
  description: string;
  layout?: CanvasLayout;
  marker?: TextMarker;
  shape?: 'rect' | 'pill' | 'circle' | 'none';
  lines?: CanvasLines;
}

export const CATALOG: SchemaTypeInfo[] = [
  { id: 'indented_page', name: 'Pagina a rientri', family: 'Testo', editor: 'text', icon: '⇥', marker: 'none', description: 'Righe brevi; il rientro dice da cosa dipende una riga.' },
  { id: 'bullet_list', name: 'Elenco puntato', family: 'Testo', editor: 'text', icon: '•', marker: 'bullet', description: 'Punti e sottopunti.' },
  { id: 'numbered_list', name: 'Elenco numerato', family: 'Testo', editor: 'text', icon: '1.', marker: 'number', description: 'Passaggi in ordine: 1, 1.1, 2…' },
  { id: 'brace', name: 'Schema a graffe', family: 'Testo', editor: 'text', icon: '{', marker: 'brace', description: 'Un concetto e, dentro la graffa, le sue parti.' },
  { id: 'cornell', name: 'Appunti Cornell', family: 'Testo', editor: 'text', icon: '▥', marker: 'cornell', description: 'A sinistra parole chiave o domande, a destra gli appunti.' },
  { id: 'mind_map', name: 'Mappa mentale', family: 'Mappe', editor: 'canvas', icon: '✺', layout: 'balanced', shape: 'pill', lines: { curve: 'curve', arrows: false }, description: 'Un argomento al centro e rami a raggiera.' },
  { id: 'concept_map', name: 'Mappa concettuale', family: 'Mappe', editor: 'canvas', icon: '⬡', layout: 'radial', shape: 'pill', lines: { curve: 'straight', arrows: true }, description: 'Concetti collegati da frecce con etichetta.' },
  { id: 'tree', name: 'Albero gerarchico', family: 'Mappe', editor: 'canvas', icon: '⊤', layout: 'tree', shape: 'rect', lines: { curve: 'step', arrows: false, down: true }, description: 'Dal generale (in alto) al particolare (in basso).' },
  { id: 'flowchart', name: 'Diagramma di flusso', family: 'Mappe', editor: 'canvas', icon: '⇢', layout: 'tree', shape: 'rect', lines: { curve: 'step', arrows: true, down: true }, description: 'Passaggi collegati da frecce, in ordine.' },
  { id: 'fishbone', name: 'Lisca di pesce', family: 'Mappe', editor: 'canvas', icon: '≺', layout: 'fishbone', shape: 'rect', lines: { curve: 'straight', arrows: false }, description: 'Un effetto e le sue cause, a rami.' },
  { id: 'cycle', name: 'Ciclo', family: 'Sequenze', editor: 'canvas', icon: '↻', layout: 'cycle', shape: 'pill', lines: { curve: 'curve', arrows: true }, description: 'Fasi che si ripetono in cerchio.' },
  { id: 'steps', name: 'Processo a passi', family: 'Sequenze', editor: 'canvas', icon: '➜', layout: 'right', shape: 'pill', lines: { curve: 'straight', arrows: true }, description: 'Un passo dopo l’altro, da sinistra a destra.' },
  { id: 'timeline', name: 'Linea del tempo', family: 'Sequenze', editor: 'canvas', icon: '⟶', layout: 'timeline', shape: 'rect', lines: { curve: 'step', arrows: true }, description: 'Eventi in ordine di data.' },
  { id: 'comparison_table', name: 'Tabella di confronto', family: 'Tabelle', editor: 'table', icon: '▦', description: 'Cose da confrontare in colonna, aspetti in riga.' },
  { id: 'category_grid', name: 'Griglia per categorie', family: 'Tabelle', editor: 'table', icon: '▤', description: 'Una colonna per categoria.' },
  { id: 'free_canvas', name: 'Tela libera', family: 'Spazio libero', editor: 'canvas', icon: '✎', layout: 'free', shape: 'rect', lines: { curve: 'curve', arrows: true }, description: 'Parole, frasi e immagini dove vuoi tu.' },
  { id: 'venn', name: 'Insiemi (Venn)', family: 'Spazio libero', editor: 'canvas', icon: '◎', layout: 'venn', shape: 'none', lines: { curve: 'straight', arrows: false, hideBranches: true }, description: 'Insiemi con gli elementi di ciascuno.' },
];

const BY_ID = new Map(CATALOG.map((t) => [t.id, t]));

/** Tipo usato quando lo studente non ha ancora scelto: l'elenco puntato, il più neutro. */
export const DEFAULT_SCHEMA_TYPE = 'bullet_list';

export function getSchemaType(id: string): SchemaTypeInfo {
  const found = BY_ID.get(id);
  if (!found) throw new Error(`Tipo di schema sconosciuto: ${id}`);
  return found;
}

/** Tipi raggruppati per famiglia, nell'ordine del catalogo (per i menu). */
export function catalogByFamily(): [string, SchemaTypeInfo[]][] {
  const groups = new Map<string, SchemaTypeInfo[]>();
  for (const t of CATALOG) groups.set(t.family, [...(groups.get(t.family) ?? []), t]);
  return [...groups.entries()];
}
