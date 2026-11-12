/**
 * ESPORTARE LO SCHEMA
 * -------------------
 * - Word (.docx): i tipi testuali diventano righe con il loro rientro (i gruppi
 *   separati da TAB restano distanziati), le tabelle una tabella Word, le mappe
 *   un'immagine della tela dentro il documento.
 * - Immagine (PNG): per le mappe e la tela libera.
 * - Stampa / PDF: la finestra di stampa del browser (si può scegliere "Salva come PDF").
 * - JSON: lo schema completo, per riaprirlo nell'app.
 */
import { AlignmentType, Document, ImageRun, Packer, Paragraph, Tab, Table, TableCell, TableRow, TextRun, WidthType } from 'docx';
import { getSchemaType } from '../domain/catalog';
import type { SchemaElement, StudySchema } from '../domain/study-schema';
import { cellElement, tableSize } from './schema-ops';
import { lineMarkers } from './text-markers';

// Un passo = 36 punti (1,27 cm), lo stesso passo usato per rientri e TAB: come negli schemi fatti con Pages/Word
const INDENT_TWIPS = 720;
const TAB_TWIPS = 720;

export function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const safeFileName = (title: string) => title.replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '') || 'schema';

function dataUrlToBytes(dataUrl: string): { data: Uint8Array; type: 'png' | 'jpg' | 'gif' } {
  const [head, b64] = dataUrl.split(',');
  const bin = atob(b64);
  const data = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) data[i] = bin.charCodeAt(i);
  const type = head.includes('jpeg') || head.includes('jpg') ? 'jpg' : head.includes('gif') ? 'gif' : 'png';
  return { data, type };
}

/** Dimensioni di un'immagine (per non deformarla nel documento). */
async function imageSize(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => resolve({ width: 400, height: 300 });
    img.src = dataUrl;
  });
}

async function imageRun(dataUrl: string, maxWidth: number): Promise<ImageRun> {
  const { width, height } = await imageSize(dataUrl);
  const scale = Math.min(1, maxWidth / width);
  const { data, type } = dataUrlToBytes(dataUrl);
  return new ImageRun({ type, data, transformation: { width: Math.round(width * scale), height: Math.round(height * scale) } });
}

/** Il testo di una riga: i TAB diventano tabulazioni vere di Word. */
function textRuns(element: SchemaElement, prefix: string): TextRun[] {
  const groups = element.text.split('\t');
  const children: (string | Tab)[] = [];
  groups.forEach((g, i) => {
    if (i > 0) children.push(new Tab());
    children.push(g);
  });
  return [
    ...(prefix ? [new TextRun({ text: prefix })] : []),
    new TextRun({
      children,
      bold: element.kind === 'title' || element.look?.bold,
      italics: element.look?.italic,
      underline: element.look?.underline ? {} : undefined,
      color: element.kind === 'question' ? '8A5300' : undefined,
      size: element.kind === 'title' ? 30 : 24,
    }),
  ];
}

async function textParagraphs(schema: StudySchema): Promise<Paragraph[]> {
  const markers = lineMarkers(schema);
  const out: Paragraph[] = [];
  for (const el of schema.elements) {
    const indent = { left: (el.indent ?? 0) * INDENT_TWIPS };
    if (el.kind === 'image' && el.imageData) {
      out.push(new Paragraph({ indent, children: [await imageRun(el.imageData, 450)] }));
      continue;
    }
    const tabStops = Array.from({ length: 16 }, (_, i) => ({ type: 'left' as const, position: (i + 1) * TAB_TWIPS }));
    out.push(new Paragraph({ indent, tabStops, spacing: { after: 80 }, children: textRuns(el, markers.get(el.id) ?? '') }));
  }
  return out;
}

function tableBlock(schema: StudySchema): Table {
  const { rows, cols } = tableSize(schema);
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: Array.from({ length: rows }, (_, row) =>
      new TableRow({
        children: Array.from({ length: cols }, (_, col) => {
          const el = cellElement(schema, { row, col });
          return new TableCell({
            children: [new Paragraph({ children: [new TextRun({ text: el?.text.trim() ?? '', bold: row === 0 })] })],
          });
        }),
      }),
    ),
  });
}

/**
 * Crea il documento Word. Per le mappe serve l'immagine della tela (`canvasPng`),
 * che l'editor della tela fornisce.
 */
export async function exportDocx(schema: StudySchema, canvasPng?: string): Promise<void> {
  const type = getSchemaType(schema.schemaType);
  const body: (Paragraph | Table)[] = [new Paragraph({ children: [new TextRun({ text: schema.title, bold: true, size: 32 })], spacing: { after: 240 } })];
  if (type.editor === 'text') body.push(...(await textParagraphs(schema)));
  else if (type.editor === 'table') body.push(tableBlock(schema));
  else if (canvasPng) body.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [await imageRun(canvasPng, 620)] }));
  const doc = new Document({
    ...(schema.background ? { background: { color: schema.background.replace('#', '') } } : {}),
    sections: [{ children: body }],
  });
  download(await Packer.toBlob(doc), `${safeFileName(schema.title)}.docx`);
}

export function exportJson(schema: StudySchema) {
  download(new Blob([JSON.stringify(schema, null, 2)], { type: 'application/json' }), `${safeFileName(schema.title)}.json`);
}
