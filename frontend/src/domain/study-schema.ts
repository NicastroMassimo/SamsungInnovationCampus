/**
 * CONTRATTO DATI CONDIVISO: StudySchema
 * ------------------------------------
 * Questo file è lo "specchio" TypeScript + Zod del modello Pydantic in
 * `backend/app/schemas/study_schema.py` (curato da Elio).
 * Qualsiasi modifica qui va sincronizzata anche nel backend!
 *
 * Un unico JSON alimenta tutte e 3 le viste:
 *   - caviardageTokens     -> Vista Caviardage
 *   - mariaRow             -> Vista Griglia "Stile Maria"
 *   - graphRepresentation  -> Vista Mappa a Nodi (React Flow)
 *
 * Ogni testo concettuale conserva 3 livelli di granularità
 * (keyword | phrase | full) così lo "zoom" del testo funziona offline.
 */
import { z } from 'zod';

// ---------------------------------------------------------------------------
// Costanti di base
// ---------------------------------------------------------------------------

/** I 3 livelli di densità del testo, dal più sintetico al più discorsivo. */
export const GRANULARITY_LEVELS = ['keyword', 'phrase', 'full'] as const;
export const GranularitySchema = z.enum(GRANULARITY_LEVELS);
export type Granularity = z.infer<typeof GranularitySchema>;

/** Etichette leggibili mostrate nell'interfaccia. */
export const GRANULARITY_LABELS: Record<Granularity, string> = {
  keyword: 'Parole chiave',
  phrase: 'Sintagmi',
  full: 'Frasi complete',
};

/** Le 3 viste dell'editor. */
export const VIEW_TYPES = ['maria_grid', 'caviardage', 'concept_graph'] as const;
export const ViewTypeSchema = z.enum(VIEW_TYPES);
export type ViewType = z.infer<typeof ViewTypeSchema>;

/** Operatori logici/simbolici usati da Maria tra le colonne. */
export const LOGICAL_OPERATORS = ['→', '=', '≠', '+', '//'] as const;

// ---------------------------------------------------------------------------
// Testo a 3 granularità
// ---------------------------------------------------------------------------

/** Le 3 varianti di uno stesso concetto. Il testo può contenere **grassetto**. */
export const TextVariantsSchema = z.object({
  keyword: z.string(),
  phrase: z.string(),
  full: z.string(),
});
export type TextVariants = z.infer<typeof TextVariantsSchema>;

/** Un concetto con le sue varianti e il livello attualmente mostrato. */
export const ConceptCellSchema = z.object({
  activeLevel: GranularitySchema,
  variants: TextVariantsSchema,
});
export type ConceptCell = z.infer<typeof ConceptCellSchema>;

// ---------------------------------------------------------------------------
// Vista Caviardage
// ---------------------------------------------------------------------------

export const CaviardageTokenSchema = z.object({
  id: z.string(),
  text: z.string(),
  /** true = parola tenuta nello schema, false = parola barrata/sbiadita. */
  kept: z.boolean(),
  /** Part-of-Speech calcolato da spaCy (DET, ADP, NOUN, VERB...). */
  pos: z.string().optional(),
  /** Ruolo sintattico/spaziale: anchor (colonna sx), concept (centro), target (dx). */
  role: z.string().optional(),
  /** Simbolo che sostituisce la parola (es. "più" -> "+"). */
  symbolReplacement: z.string().optional(),
  /** La parola è la risposta nascosta di una domanda-trigger. */
  isHiddenAnswer: z.boolean().optional(),
});
export type CaviardageToken = z.infer<typeof CaviardageTokenSchema>;

// ---------------------------------------------------------------------------
// Vista Griglia "Stile Maria"
// ---------------------------------------------------------------------------

/** Colonna destra: risposta esplicita oppure domanda-trigger con risposta nascosta. */
export const RightTargetSchema = z.object({
  isTriggerQuestion: z.boolean(),
  questionText: z.string().optional().default(''),
  answerVariants: TextVariantsSchema,
  activeLevel: GranularitySchema,
  /** Se la risposta di una domanda-trigger è attualmente visibile. */
  isRevealed: z.boolean().optional().default(false),
});
export type RightTarget = z.infer<typeof RightTargetSchema>;

/** Sotto-riga: continua il ragionamento della riga principale (ancora opzionale). */
export const MariaSubRowSchema = z.object({
  leftAnchor: z.string().optional(),
  centerConcept: ConceptCellSchema,
  logicalOperator: z.string().default('→'),
  rightTarget: RightTargetSchema,
});
export type MariaSubRow = z.infer<typeof MariaSubRowSchema>;

export const MariaRowSchema = z.object({
  leftAnchor: z.string(),
  centerConcept: ConceptCellSchema,
  logicalOperator: z.string().default('→'),
  rightTarget: RightTargetSchema,
  subRows: z.array(MariaSubRowSchema).optional().default([]),
});
export type MariaRow = z.infer<typeof MariaRowSchema>;

// ---------------------------------------------------------------------------
// Vista Mappa a Nodi
// ---------------------------------------------------------------------------

export const GraphNodeSchema = z.object({
  id: z.string(),
  /** anchor | concept | question (string libera per supportare nuovi stili). */
  kind: z.string(),
  activeLevel: GranularitySchema,
  variants: TextVariantsSchema,
  /** Presente solo per i nodi "question": la domanda-trigger. */
  questionText: z.string().optional(),
  isRevealed: z.boolean().optional(),
  position: z.object({ x: z.number(), y: z.number() }),
});
export type GraphNode = z.infer<typeof GraphNodeSchema>;

export const GraphEdgeSchema = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  label: z.string().optional(),
});
export type GraphEdge = z.infer<typeof GraphEdgeSchema>;

export const GraphRepresentationSchema = z.object({
  nodes: z.array(GraphNodeSchema),
  edges: z.array(GraphEdgeSchema),
});
export type GraphRepresentation = z.infer<typeof GraphRepresentationSchema>;

// ---------------------------------------------------------------------------
// Blocco e Schema completo
// ---------------------------------------------------------------------------

/** Un blocco = un paragrafo del libro con le sue 3 rappresentazioni. */
export const StudyBlockSchema = z.object({
  id: z.string(),
  order: z.number(),
  sourceParagraph: z.string(),
  caviardageTokens: z.array(CaviardageTokenSchema),
  mariaRow: MariaRowSchema,
  graphRepresentation: GraphRepresentationSchema,
});
export type StudyBlock = z.infer<typeof StudyBlockSchema>;

export const StudySchemaSchema = z.object({
  id: z.string(),
  title: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  sourceDocumentId: z.string().optional(),
  styleProfileId: z.string().optional(),
  activeView: ViewTypeSchema.default('maria_grid'),
  defaultGranularity: GranularitySchema.default('keyword'),
  blocks: z.array(StudyBlockSchema),
});
export type StudySchema = z.infer<typeof StudySchemaSchema>;

// ---------------------------------------------------------------------------
// Validazione
// ---------------------------------------------------------------------------

/**
 * Valida un oggetto sconosciuto (es. JSON dal backend o da file).
 * Restituisce lo schema tipizzato oppure un messaggio d'errore leggibile.
 */
export function parseStudySchema(data: unknown): { ok: true; schema: StudySchema } | { ok: false; error: string } {
  const result = StudySchemaSchema.safeParse(data);
  if (result.success) return { ok: true, schema: result.data };
  const first = result.error.issues
    .slice(0, 3)
    .map((i) => `${i.path.join('.') || '(radice)'}: ${i.message}`)
    .join('; ');
  return { ok: false, error: `JSON non valido — ${first}` };
}
