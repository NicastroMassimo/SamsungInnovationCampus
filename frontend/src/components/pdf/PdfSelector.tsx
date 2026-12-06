/**
 * VISUALIZZATORE PDF CON SELEZIONE (fase dimostrativa)
 * ----------------------------------------------------
 * Mostra le pagine vere del PDF e, sopra, dei riquadri cliccabili:
 *   - Modalità "Paragrafi":     clic su un paragrafo per sceglierlo;
 *                               "📑 Seleziona capitolo" sceglie un titolo + i paragrafi che lo seguono.
 *   - Modalità "Parole chiave": clic su una parola per evidenziarla (come un evidenziatore).
 *
 * Le pagine vengono disegnate solo quando si avvicinano allo schermo
 * (IntersectionObserver), così anche i libri lunghi restano fluidi.
 */
import { useEffect, useRef, useState } from 'react';
import { loadPdf, type LoadedPdf, type PdfBox, type PdfWord } from '../../services/pdf-extractor';

export interface SelectableParagraph {
  key: string;
  page: number;
  text: string;
  box?: PdfBox;
  words?: PdfWord[];
  isHeading?: boolean;
}

export type SelectionMode = 'paragraphs' | 'keywords';

interface Props {
  file: Blob;
  paragraphs: SelectableParagraph[];
  selected: Set<string>;
  /** Paragrafi già presenti nello schema corrente (mostrati con un badge verde discreto). */
  alreadyIncluded?: Set<string>;
  /** Parole chiave: chiave del paragrafo -> indici delle parole evidenziate. */
  keywords: Map<string, Set<number>>;
  mode: SelectionMode;
  onToggleParagraph: (key: string) => void;
  onToggleWord: (key: string, wordIndex: number) => void;
  onToggleChapter: (headingKey: string) => void;
  onTogglePage: (page: number) => void;
}

type PdfPage = Awaited<ReturnType<LoadedPdf['getPage']>>;
type Viewport = ReturnType<PdfPage['getViewport']>;

/** Larghezza massima di una pagina sullo schermo (px). */
const MAX_PAGE_WIDTH = 900;

export function PdfSelector(props: Props) {
  const [pdf, setPdf] = useState<LoadedPdf | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [width, setWidth] = useState(0);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    let destroy: (() => Promise<void>) | null = null;
    loadPdf(props.file)
      .then((loaded) => {
        destroy = loaded.destroy;
        if (cancelled) void loaded.destroy();
        else setPdf(loaded.doc);
      })
      .catch((e: Error) => setError(e.message));
    return () => {
      cancelled = true;
      void destroy?.();
    };
  }, [props.file]);

  // La larghezza delle pagine segue quella dello schermo (tablet verticale/orizzontale)
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(Math.min(MAX_PAGE_WIDTH, Math.floor(entry.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (error) return <p className="rounded-lg bg-surface p-4 text-danger">Non riesco a mostrare il PDF ({error}).</p>;

  return (
    <div ref={wrapperRef} className="flex flex-col items-center gap-8">
      {!pdf || !width ? (
        <p className="py-10 text-ink-soft">Apro il PDF…</p>
      ) : (
        Array.from({ length: pdf.numPages }, (_, i) => i + 1).map((n) => (
          <PdfPageView key={n} pdf={pdf} pageNumber={n} width={width} {...props} paragraphs={props.paragraphs.filter((p) => p.page === n)} />
        ))
      )}
    </div>
  );
}

/** Larghezza stimata del pulsante "Seleziona capitolo". */
const CHIP_WIDTH = 200;

/** Il pulsante del capitolo va a destra del titolo; se non c'è spazio, sopra. */
function chipPosition(pos: { left: number; top: number; width: number; height: number }, pageWidth: number) {
  const right = pos.left + pos.width + 8;
  if (right + CHIP_WIDTH <= pageWidth) return { left: right, top: pos.top + pos.height / 2 - 15 };
  return { left: pos.left, top: Math.max(0, pos.top - 34) };
}

/** Converte un riquadro PDF (origine in basso) in coordinate CSS sulla pagina disegnata. */
function toCss(viewport: Viewport, box: PdfBox, pad = 0) {
  const [a, b, c, d, e, f] = viewport.transform;
  const pt = (x: number, y: number) => [a * x + c * y + e, b * x + d * y + f];
  const [x1, y1] = pt(box.x, box.y);
  const [x2, y2] = pt(box.x + box.w, box.y + box.h);
  return {
    left: Math.min(x1, x2) - pad,
    top: Math.min(y1, y2) - pad,
    width: Math.abs(x2 - x1) + pad * 2,
    height: Math.abs(y2 - y1) + pad * 2,
  };
}

function PdfPageView({
  pdf,
  pageNumber,
  width,
  paragraphs,
  selected,
  alreadyIncluded,
  keywords,
  mode,
  onToggleParagraph,
  onToggleWord,
  onToggleChapter,
  onTogglePage,
}: Props & { pdf: LoadedPdf; pageNumber: number; width: number }) {
  const [page, setPage] = useState<PdfPage | null>(null);
  const [visible, setVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    void pdf.getPage(pageNumber).then(setPage);
  }, [pdf, pageNumber]);

  // Disegniamo la pagina solo quando è vicina alla parte visibile dello schermo
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => entry.isIntersecting && setVisible(true), { rootMargin: '800px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const base = page?.getViewport({ scale: 1 });
  const viewport = page && base ? page.getViewport({ scale: width / base.width }) : null;

  useEffect(() => {
    if (!visible || !page || !viewport || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(viewport.width * dpr);
    canvas.height = Math.floor(viewport.height * dpr);
    const task = page.render({ canvas, viewport, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
    task.promise.catch(() => {}); // annullato quando la pagina viene ridisegnata
    return () => task.cancel();
  }, [visible, page, width]);

  const height = viewport ? viewport.height : width * 1.414;
  const allOnPageSelected = paragraphs.length > 0 && paragraphs.every((p) => selected.has(p.key));

  return (
    <section aria-label={`Pagina ${pageNumber}`} className="flex w-full flex-col items-center gap-2">
      <div className="flex w-full items-center justify-between gap-3" style={{ maxWidth: width }}>
        <span className="font-semibold text-ink-soft">Pagina {pageNumber}</span>
        {mode === 'paragraphs' && paragraphs.length > 0 && (
          <button type="button" onClick={() => onTogglePage(pageNumber)} className="rounded-md px-2 py-1 text-sm font-semibold text-accent hover:bg-surface-2">
            {allOnPageSelected ? 'Deseleziona la pagina' : 'Seleziona tutta la pagina'}
          </button>
        )}
      </div>

      <div ref={containerRef} className="relative bg-white shadow-md ring-1 ring-line" style={{ width, height }}>
        <canvas ref={canvasRef} className="absolute inset-0" style={{ width, height }} aria-hidden="true" />

        {visible &&
          viewport &&
          paragraphs.map((p) => {
            if (!p.box) return null;
            const isSelected = selected.has(p.key);
            const isAlready = !isSelected && (alreadyIncluded?.has(p.key) ?? false);
            const pos = toCss(viewport, p.box, 4);
            const kw = keywords.get(p.key);

            if (mode === 'paragraphs') {
              return (
                <div key={p.key}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isSelected}
                    aria-label={`${p.isHeading ? 'Titolo' : 'Paragrafo'}${isAlready ? ' (già nello schema)' : ''}: ${p.text.slice(0, 80)}`}
                    onClick={() => onToggleParagraph(p.key)}
                    style={pos}
                    className={`absolute rounded-md transition-colors ${
                      isSelected
                        ? 'bg-sky-500/15 ring-[3px] ring-accent'
                        : isAlready
                          ? 'bg-emerald-500/10 ring-2 ring-emerald-500/45 hover:bg-emerald-500/15'
                          : 'hover:bg-sky-500/10 hover:ring-2 hover:ring-accent/60'
                    }`}
                  >
                    {isSelected && (
                      <span className="absolute -left-8 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-ink shadow">
                        ✓
                      </span>
                    )}
                    {isAlready && (
                      <span className="pointer-events-none absolute right-1 top-1 rounded bg-emerald-600/90 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white shadow-sm">
                        ✓ Già nello schema
                      </span>
                    )}
                  </button>
                  {p.isHeading && (
                    <button
                      type="button"
                      onClick={() => onToggleChapter(p.key)}
                      style={chipPosition(pos, width)}
                      className="absolute z-10 rounded-md border border-accent bg-surface px-2 py-0.5 text-sm font-semibold text-accent shadow-sm hover:bg-accent-soft"
                    >
                      📑 Seleziona capitolo
                    </button>
                  )}
                </div>
              );
            }

            // Modalità "Parole chiave"
            return (
              <div key={p.key}>
                {isSelected && <div aria-hidden="true" style={pos} className="pointer-events-none absolute rounded-md ring-2 ring-accent/50" />}
                {p.words?.map((w, i) => {
                  const on = kw?.has(i) ?? false;
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={on}
                      aria-label={`Parola chiave: ${w.text}`}
                      onClick={() => onToggleWord(p.key, i)}
                      style={toCss(viewport, w.box, 1)}
                      className={`absolute rounded-sm ${on ? 'bg-yellow-300/60 mix-blend-multiply' : 'hover:bg-yellow-200/50 hover:mix-blend-multiply'}`}
                    />
                  );
                })}
              </div>
            );
          })}
      </div>
    </section>
  );
}
