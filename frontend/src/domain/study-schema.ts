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

/** Colore esadecimale sicuro (blocca CSS injection / url() da file .json importati). */
export const SAFE_HEX_COLOR = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const SafeColorSchema = z.string().regex(SAFE_HEX_COLOR, 'colore non valido').optional();
const SafeImageDataSchema = z
  .string()
  .regex(/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/, 'formato immagine non consentito')
  .max(4_000_000, 'immagine troppo grande')
  .optional();

export const LookSchema = z.object({
  color: SafeColorSchema,
  /** Dimensione del testo a passi (quella che può proporre l'AI). */
  size: z.enum(['s', 'm', 'l', 'xl']).optional(),
  /** Carattere (id di `fonts.ts`); se manca, quello scelto in "Lettura". */
  font: z.string().max(40).optional(),
  /** Dimensione del testo in pixel, scelta dallo studente: vince su `size`. */
  fontSize: z.number().min(8).max(96).optional(),
  textColor: SafeColorSchema,
  align: z.enum(['left', 'center', 'right']).optional(),
  /** Allineamento verticale nei riquadri della tela. */
  valign: z.enum(['top', 'middle', 'bottom']).optional(),
  /** Interlinea (es. 1, 1.5, 2) per le righe dell'editor di testo. */
  lineSpacing: z.number().min(0.8).max(4).optional(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  shape: z.enum(['rect', 'pill', 'circle', 'none']).optional(),
  /** Dimensioni del riquadro sulla tela, in pixel (quando lo studente lo ridimensiona). */
  width: z.number().optional(),
  height: z.number().optional(),
});
export type Look = z.infer<typeof LookSchema>;

/**
 * Formato di un pezzo del testo, come in Word: caratteri da `start` (compreso) a `end`
 * (escluso). Vince sul formato dell'intero elemento (`look`). Il testo resta testo semplice.
 */
export const TextMarkSchema = z.object({
  start: z.number().int(),
  end: z.number().int(),
  bold: z.boolean().optional(),
  italic: z.boolean().optional(),
  underline: z.boolean().optional(),
  font: z.string().max(40).optional(),
  fontSize: z.number().min(8).max(96).optional(),
  textColor: SafeColorSchema,
  /** Interlinea della porzione selezionata (es. 1, 1.5, 2). */
  lineSpacing: z.number().min(0.8).max(4).optional(),
});
export type TextMark = z.infer<typeof TextMarkSchema>;

/** Lato di aggancio di una freccia su un elemento: sopra, destra, sotto, sinistra. */
export const HANDLE_SIDES = ['t', 'r', 'b', 'l'] as const;
export const HandleSideSchema = z.enum(HANDLE_SIDES);
export type HandleSide = z.infer<typeof HandleSideSchema>;

/** Aspetto di una freccia o di un ramo sulla tela. */
export const LinkLookSchema = z.object({
  line: z.enum(['solid', 'dashed', 'dotted']).optional(),
  /** Spessore della linea in pixel. */
  width: z.number().optional(),
  color: SafeColorSchema,
  /** Punta: nessuna, alla fine, a entrambi i capi. */
  arrow: z.enum(['none', 'end', 'both']).optional(),
  /** Forma: curva (smooth) o dritta (straight). */
  curve: z.enum(['smooth', 'straight']).optional(),
  /** Lato scelto dallo studente per la partenza e l'arrivo della freccia (se assenti: automatico). */
  sourceSide: HandleSideSchema.optional(),
  targetSide: HandleSideSchema.optional(),
});
export type LinkLook = z.infer<typeof LinkLookSchema>;

export const SchemaElementSchema = z.object({
  id: z.string(),
  parentId: z.string().nullable().optional(),
  text: z.string().default(''),
  kind: ElementKindSchema.default('text'),
  indent: z.number().int().optional(),
  /** Immagine come data URL raster sicura (solo kind = "image"). */
  imageData: SafeImageDataSchema,
  origin: ElementOriginSchema.optional(),
  sourceIndex: z.number().int().optional(),
  date: z.string().optional(),
  cell: CellSchema.optional(),
  position: PositionSchema.optional(),
  look: LookSchema.optional(),
  /** Formato di singole lettere o parole dentro `text`. */
  marks: z.array(TextMarkSchema).optional(),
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

/** Più schemi nati dallo stesso testo diviso in sezioni (es. i capitoli di un libro). */
export const CollectionSchema = z.object({
  id: z.string(),
  /** Titolo del libro o del documento. */
  title: z.string(),
  /** Posizione della sezione, da 1. */
  index: z.number().int(),
  /** Quante sezioni ha il testo. */
  total: z.number().int(),
});
export type Collection = z.infer<typeof CollectionSchema>;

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
  background: SafeColorSchema.optional(),
  /** Disposizione sulla tela imparata dai suoi schemi; se manca, quella del tipo di schema. */
  arrangement: ArrangementSchema.optional(),
  /** Se lo schema è una sezione di un testo più lungo (vedi "Consiglia suddivisione"). */
  collection: CollectionSchema.optional(),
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
