/**
 * ESTRAZIONE TESTO DAI PDF (nel browser, con PDF.js)
 * --------------------------------------------------
 * Il PDF non lascia mai il dispositivo. Ricostruiamo righe e paragrafi a
 * partire dalle coordinate dei frammenti di testo restituiti da PDF.js.
 *
 * Oltre al testo salviamo anche la POSIZIONE di ogni paragrafo e di ogni
 * parola sulla pagina: così possiamo disegnare le selezioni direttamente
 * sopra il PDF (vedi components/pdf/PdfSelector.tsx).
 *
 * Per PDF scansionati (immagini) non c'è testo: servirà l'OCR del backend.
 */
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

/**
 * Rettangolo in coordinate PDF (punti tipografici, origine in BASSO a sinistra).
 * y = bordo inferiore, h = altezza.
 */
export interface PdfBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PdfWord {
  text: string;
  box: PdfBox;
}

export interface ExtractedParagraph {
  page: number;
  paragraphIndex: number;
  text: string;
  /** Posizione del paragrafo sulla pagina. */
  box?: PdfBox;
  /** Parole con la loro posizione (per evidenziare le parole chiave). */
  words?: PdfWord[];
  /** Altezza media del carattere: serve a riconoscere i titoli. */
  fontSize?: number;
  /** true = probabile titolo di capitolo/sezione (carattere più grande del testo). */
  isHeading?: boolean;
}

export interface PdfExtractionResult {
  pageCount: number;
  paragraphs: ExtractedParagraph[];
}

interface Line {
  y: number;
  height: number;
  text: string;
  words: PdfWord[];
}

/**
 * Un frammento senza lettere (numeri di pagina, trattini) non è testo da studiare e viene scartato.
 * Tutto il resto resta, anche se corto: una riga finale come "Salisburgo." fa parte del paragrafo.
 */
const HAS_LETTERS = /\p{L}/u;
/** Uno spazio verticale più grande di così, rispetto all'interlinea tipica della pagina, apre un nuovo paragrafo. */
const PARAGRAPH_GAP_RATIO = 1.4;
/** Un paragrafo è un titolo se il carattere è almeno il 20% più grande del testo normale. */
const HEADING_RATIO = 1.2;

/**
 * Apre un PDF con PDF.js (usato anche dal visualizzatore).
 * Chiamare `destroy()` quando non serve più, per liberare memoria e worker.
 */
export async function loadPdf(file: Blob) {
  const data = new Uint8Array(await file.arrayBuffer());
  const task = pdfjs.getDocument({ data });
  const doc = await task.promise;
  return { doc, destroy: () => task.destroy() };
}
export type LoadedPdf = Awaited<ReturnType<typeof loadPdf>>['doc'];

/** Il valore più frequente (con una tolleranza di 1 punto), oppure 0 se la lista è vuota. */
function mostFrequent(values: number[]): number {
  const counts = new Map<number, number>();
  for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
  let best = 0;
  let bestCount = 0;
  for (const [v, c] of counts) {
    const around = c + (counts.get(v - 1) ?? 0) + (counts.get(v + 1) ?? 0);
    if (around > bestCount) [best, bestCount] = [v, around];
  }
  return best;
}

/** Unisce più rettangoli in quello che li contiene tutti. */
function unionBox(boxes: PdfBox[]): PdfBox {
  const x1 = Math.min(...boxes.map((b) => b.x));
  const y1 = Math.min(...boxes.map((b) => b.y));
  const x2 = Math.max(...boxes.map((b) => b.x + b.w));
  const y2 = Math.max(...boxes.map((b) => b.y + b.h));
  return { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/**
 * Misura la larghezza di un testo con un certo font (usando un canvas nascosto).
 * Serve solo il RAPPORTO tra larghezze, quindi la dimensione del font non conta.
 */
let measureCtx: CanvasRenderingContext2D | null = null;
function measure(text: string, fontFamily: string): number {
  measureCtx ??= document.createElement('canvas').getContext('2d');
  if (!measureCtx) return text.length; // fallback: tutti i caratteri larghi uguali
  measureCtx.font = `100px ${fontFamily}`;
  return measureCtx.measureText(text).width;
}

/**
 * Divide un frammento di testo in parole e stima la posizione di ognuna.
 * PDF.js dà solo la larghezza del frammento intero: la ripartiamo misurando
 * il testo con un font simile a quello del PDF (serif, sans-serif...).
 */
function splitWords(str: string, x: number, y: number, width: number, height: number, fontFamily: string): PdfWord[] {
  const words: PdfWord[] = [];
  const total = measure(str, fontFamily) || 1;
  for (const m of str.matchAll(/\S+/g)) {
    const start = m.index ?? 0;
    const left = (width * measure(str.slice(0, start), fontFamily)) / total;
    const w = (width * measure(m[0], fontFamily)) / total;
    // Il riquadro scende un po' sotto la linea di base per coprire le lettere come "g" e "p"
    words.push({ text: m[0], box: { x: x + left, y: y - height * 0.2, w, h: height * 1.1 } });
  }
  return words;
}

export async function extractPdfText(file: Blob, onProgress?: (page: number, total: number) => void): Promise<PdfExtractionResult> {
  const { doc: pdf, destroy } = await loadPdf(file);
  const raw: ExtractedParagraph[] = [];
  try {
    for (let pageNo = 1; pageNo <= pdf.numPages; pageNo++) {
      onProgress?.(pageNo, pdf.numPages);
      const page = await pdf.getPage(pageNo);
      const content = await page.getTextContent();

      // 1) Raggruppa i frammenti in righe (stessa coordinata y)
      const lines: Line[] = [];
      for (const item of content.items) {
        if (!('str' in item)) continue;
        const x = item.transform[4];
        const y = item.transform[5];
        const height = item.height || Math.hypot(item.transform[2], item.transform[3]) || 10;
        const fontFamily = content.styles[item.fontName]?.fontFamily ?? 'sans-serif';
        const words = splitWords(item.str, x, y, item.width, height, fontFamily);
        const last = lines[lines.length - 1];
        if (last && Math.abs(last.y - y) < height * 0.5) {
          last.text += (item.hasEOL || last.text.endsWith(' ') || item.str.startsWith(' ') ? '' : ' ') + item.str;
          last.words.push(...words);
          last.height = Math.max(last.height, height);
        } else if (item.str.trim()) {
          lines.push({ y, height, text: item.str, words });
        }
      }

      // 2) Unisci le righe in paragrafi. L'interlinea cambia da un documento all'altro (singola,
      //    1,5, doppia...): la misuriamo sulla pagina (spazio più frequente tra due righe) e apriamo
      //    un nuovo paragrafo solo quando lo spazio è chiaramente più grande, o cambia il carattere.
      const gaps = lines
        .slice(1)
        .map((line, i) => Math.round(lines[i].y - line.y))
        .filter((g) => g > 0);
      const typicalGap = mostFrequent(gaps);
      const groups: Line[][] = [];
      lines.forEach((line, i) => {
        const prev = lines[i - 1];
        const gap = prev ? prev.y - line.y : 0;
        const limit = typicalGap ? typicalGap * PARAGRAPH_GAP_RATIO : prev ? prev.height * 1.8 : 0;
        const sizeChanged = prev && Math.max(prev.height, line.height) / Math.min(prev.height, line.height) > HEADING_RATIO;
        if (!prev || gap > limit || gap < 0 || sizeChanged) groups.push([line]);
        else groups[groups.length - 1].push(line);
      });

      for (const group of groups) {
        let text = '';
        for (const line of group) {
          // Ricompone le parole spezzate a fine riga con il trattino
          text = text.endsWith('-') ? text.slice(0, -1) + line.text.trim() : `${text} ${line.text.trim()}`;
        }
        text = text.replace(/\s+/g, ' ').trim();
        const words = group.flatMap((l) => l.words);
        if (!text || words.length === 0) continue;
        raw.push({
          page: pageNo,
          paragraphIndex: 0,
          text,
          words,
          box: unionBox(words.map((w) => w.box)),
          fontSize: group.reduce((s, l) => s + l.height, 0) / group.length,
        });
      }
    }
  } finally {
    void destroy();
  }

  // 3) Dimensione "normale" del testo = la più frequente (pesata sulla lunghezza dei paragrafi)
  const weights = new Map<number, number>();
  for (const p of raw) {
    const size = Math.round(p.fontSize ?? 0);
    weights.set(size, (weights.get(size) ?? 0) + p.text.length);
  }
  const bodySize = [...weights.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 10;

  // 4) Segna i titoli e scarta i frammenti troppo corti (numeri di pagina, intestazioni)
  const paragraphs: ExtractedParagraph[] = [];
  const indexPerPage = new Map<number, number>();
  for (const p of raw) {
    const isHeading = (p.fontSize ?? 0) >= bodySize * HEADING_RATIO && p.text.length >= 3 && p.text.length <= 120;
    if (!HAS_LETTERS.test(p.text)) continue;
    const idx = indexPerPage.get(p.page) ?? 0;
    indexPerPage.set(p.page, idx + 1);
    paragraphs.push({ ...p, paragraphIndex: idx, isHeading });
  }

  return { pageCount: pdf.numPages, paragraphs };
}
