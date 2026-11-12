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
 */
export type EditorKind = 'text' | 'canvas' | 'table';
export type CanvasLayout = 'balanced' | 'radial' | 'tree' | 'right' | 'timeline' | 'cycle' | 'free';
export type TextMarker = 'none' | 'bullet' | 'number' | 'brace' | 'cornell';

export interface SchemaTypeInfo {
  id: string;
  name: string;
  family: string;
  editor: EditorKind;
  icon: string;
  description: string;
  layout?: CanvasLayout;
  marker?: TextMarker;
}

export const CATALOG: SchemaTypeInfo[] = [
  { id: 'indented_page', name: 'Pagina a rientri', family: 'Testo', editor: 'text', icon: '⇥', marker: 'none', description: 'Righe brevi; il rientro dice da cosa dipende una riga.' },
  { id: 'bullet_list', name: 'Elenco puntato', family: 'Testo', editor: 'text', icon: '•', marker: 'bullet', description: 'Punti e sottopunti.' },
  { id: 'numbered_list', name: 'Elenco numerato', family: 'Testo', editor: 'text', icon: '1.', marker: 'number', description: 'Passaggi in ordine: 1, 1.1, 2…' },
  { id: 'brace', name: 'Schema a graffe', family: 'Testo', editor: 'text', icon: '{', marker: 'brace', description: 'Un concetto e, dentro la graffa, le sue parti.' },
  { id: 'cornell', name: 'Appunti Cornell', family: 'Testo', editor: 'text', icon: '▥', marker: 'cornell', description: 'A sinistra parole chiave o domande, a destra gli appunti.' },
  { id: 'mind_map', name: 'Mappa mentale', family: 'Mappe', editor: 'canvas', icon: '✺', layout: 'balanced', description: 'Un argomento al centro e rami a raggiera.' },
  { id: 'concept_map', name: 'Mappa concettuale', family: 'Mappe', editor: 'canvas', icon: '⬡', layout: 'tree', description: 'Concetti collegati da frecce con etichetta.' },
  { id: 'tree', name: 'Albero gerarchico', family: 'Mappe', editor: 'canvas', icon: '⊤', layout: 'tree', description: 'Dal generale (in alto) al particolare (in basso).' },
  { id: 'flowchart', name: 'Diagramma di flusso', family: 'Mappe', editor: 'canvas', icon: '⇢', layout: 'right', description: 'Passaggi collegati da frecce, in ordine.' },
  { id: 'fishbone', name: 'Lisca di pesce', family: 'Mappe', editor: 'canvas', icon: '≺', layout: 'right', description: 'Un effetto e le sue cause, a rami.' },
  { id: 'cycle', name: 'Ciclo', family: 'Sequenze', editor: 'canvas', icon: '↻', layout: 'cycle', description: 'Fasi che si ripetono in cerchio.' },
  { id: 'steps', name: 'Processo a passi', family: 'Sequenze', editor: 'canvas', icon: '➜', layout: 'right', description: 'Un passo dopo l’altro, da sinistra a destra.' },
  { id: 'timeline', name: 'Linea del tempo', family: 'Sequenze', editor: 'canvas', icon: '⟶', layout: 'timeline', description: 'Eventi in ordine di data.' },
  { id: 'comparison_table', name: 'Tabella di confronto', family: 'Tabelle', editor: 'table', icon: '▦', description: 'Cose da confrontare in colonna, aspetti in riga.' },
  { id: 'category_grid', name: 'Griglia per categorie', family: 'Tabelle', editor: 'table', icon: '▤', description: 'Una colonna per categoria.' },
  { id: 'free_canvas', name: 'Tela libera', family: 'Spazio libero', editor: 'canvas', icon: '✎', layout: 'free', description: 'Parole, frasi e immagini dove vuoi tu.' },
  { id: 'venn', name: 'Insiemi (Venn)', family: 'Spazio libero', editor: 'canvas', icon: '◎', layout: 'free', description: 'Insiemi con gli elementi di ciascuno.' },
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
