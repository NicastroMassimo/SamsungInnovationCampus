/**
 * CONTRATTO DATI CONDIVISO: StudySchema (versione 2)
 * --------------------------------------------------
 * Specchio Zod del modello Pydantic in `backend/app/schemas/study_schema.py`.
 * Ogni modifica va fatta in ENTRAMBI i file, poi `npm test`.
 *
 * Un solo modello per TUTTI i tipi di schema (vedi `catalog.ts`): ogni schema è un
 * insieme di ELEMENTI con, se servono, alcune proprietà in più. Il tipo di schema
 * decide quali usare e come disegnarle; cambiando tipo i dati restano gli stessi.
 *
 *  - parentId:    l'elemento dipende da un altro (rientro, ramo). null = radice
 *  - indent:      rientro visivo in "passi", per i tipi testuali
 *  - links:       frecce tra elementi qualsiasi, con etichetta facoltativa
 *  - date / cell: linee del tempo / tabelle
 *  - position:    coordinate sulla tela, quando lo studente sposta un elemento
 *  - look:        colore, dimensione del testo e del riquadro, forma, grassetto, corsivo, sottolineato
 *  - origin:      copiato dal testo, riscritto, o scritto dallo studente
 *  - sourceIndex: da quale paragrafo del testo originale nasce l'elemento
 *
 * L'ordine degli elementi nella lista è l'ordine di lettura.
 * Dentro `text`, il TAB separa gruppi di parole sulla stessa riga.
 */
import { z } from 'zod';
import { CATALOG } from './catalog';

const KNOWN_TYPES = new Set(CATALOG.map((t) => t.id));

export const ELEMENT_KINDS = ['text', 'question', 'title', 'image'] as const;
export const ElementKindSchema = z.enum(ELEMENT_KINDS);
export type ElementKind = z.infer<typeof ElementKindSchema>;

export const ELEMENT_KIND_LABELS: Record<ElementKind, string> = {
  text: 'Testo',
  question: 'Domanda',
  title: 'Titolo',
  image: 'Immagine',
};

export const ElementOriginSchema = z.enum(['copied', 'rewritten', 'student']);
export type ElementOrigin = z.infer<typeof ElementOriginSchema>;

export const SchemaModeSchema = z.enum(['draft', 'assist']);

/** Come disporre gli elementi sulla tela (vedi services/layout.ts). */
export const ARRANGEMENTS = ['balanced', 'radial', 'tree', 'right', 'timeline', 'cycle', 'free'] as const;
export const ArrangementSchema = z.enum(ARRANGEMENTS);
export type Arrangement = z.infer<typeof ArrangementSchema>;
export type SchemaMode = z.infer<typeof SchemaModeSchema>;

export const PositionSchema = z.object({ x: z.number(), y: z.number() });
export type Position = z.infer<typeof PositionSchema>;

export const CellSchema = z.object({ row: z.number().int(), col: z.number().int() });
export type Cell = z.infer<typeof CellSchema>;

export const LookSchema = z.object({
  color: z.string().optional(),
  /** Dimensione del testo a passi (quella che può proporre l'AI). */
  size: z.enum(['s', 'm', 'l', 'xl']).optional(),
  /** Dimensione del testo in pixel, scelta dallo studente: vince su `size`. */
  fontSize: z.number().optional(),
  textColor: z.string().optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  shape: z.enum(['rect', 'pill', 'circle', 'none']).optional(),
  /** Dimensioni del riquadro sulla tela, in pixel (quando lo studente lo ridimensiona). */
  width: z.number().optional(),
  height: z.number().optional(),
});
export type Look = z.infer<typeof LookSchema>;

/** Aspetto di una freccia o di un ramo sulla tela. */
export const LinkLookSchema = z.object({
  line: z.enum(['solid', 'dashed', 'dotted']).optional(),
  /** Spessore della linea in pixel. */
  width: z.number().optional(),
  color: z.string().optional(),
  /** Punta: nessuna, alla fine, a entrambi i capi. */
  arrow: z.enum(['none', 'end', 'both']).optional(),
});
export type LinkLook = z.infer<typeof LinkLookSchema>;

export const SchemaElementSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable().optional(),
  text: z.string().default(''),
  kind: ElementKindSchema.default('text'),
  indent: z.number().int().optional(),
  /** Immagine come data URL (solo kind = "image"). */
  imageData: z.string().optional(),
  origin: ElementOriginSchema.optional(),
  sourceIndex: z.number().int().optional(),
  date: z.string().optional(),
  cell: CellSchema.optional(),
  position: PositionSchema.optional(),
  look: LookSchema.optional(),
  /** Aspetto del ramo che arriva a questo elemento dal suo genitore. */
  branchLook: LinkLookSchema.optional(),
});
export type SchemaElement = z.infer<typeof SchemaElementSchema>;

export const SchemaLinkSchema = z.object({
  id: z.string(),
  source: z.string(),
  target: z.string(),
  label: z.string().optional(),
  look: LinkLookSchema.optional(),
});
export type SchemaLink = z.infer<typeof SchemaLinkSchema>;

/** Un paragrafo del testo originale; `candidates` = parole suggerite (modalità assistenza). */
export const SourceParagraphSchema = z.object({
  text: z.string(),
  candidates: z.array(z.string()).default([]),
});
export type SourceParagraph = z.infer<typeof SourceParagraphSchema>;

export const StudySchemaSchema = z.object({
  formatVersion: z.literal(2).default(2),
  id: z.string(),
  title: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  sourceDocumentId: z.string().optional(),
  styleProfileId: z.string().optional(),
  /** id del catalogo (`catalog.ts`). */
  schemaType: z.string().refine((id) => KNOWN_TYPES.has(id), { message: 'tipo di schema sconosciuto' }),
  mode: SchemaModeSchema.default('draft'),
  /** Colore di sfondo del foglio o della tela (resta anche in stampa e nei file scaricati). */
  background: z.string().optional(),
  /** Disposizione sulla tela imparata dai suoi schemi; se manca, quella del tipo di schema. */
  arrangement: ArrangementSchema.optional(),
  sources: z.array(SourceParagraphSchema).default([]),
  elements: z.array(SchemaElementSchema).default([]),
  links: z.array(SchemaLinkSchema).default([]),
});
export type StudySchema = z.infer<typeof StudySchemaSchema>;

/**
 * Valida un oggetto sconosciuto (JSON dal backend o da file).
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
