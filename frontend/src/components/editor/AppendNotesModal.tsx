/**
 * MODALE "AGGIUNGI ALTRI APPUNTI" (nell'editor)
 * ---------------------------------------------
 * Permette di continuare lo stesso schema in tre modi chiari:
 *   1. "PDF iniziale" (se lo schema viene da un PDF già salvato nel browser):
 *      apre lo stesso selettore di pagine/paragrafi evidenziando cosa è già nello schema,
 *      con scorciatoia "Da pag. X a Y" e "Dalla pagina successiva in poi".
 *   2. "Incolla o scrivi testo": casella rapida con correzione ortografica dal vivo.
 *   3. "Carica un altro PDF": estrae il PDF e fa scegliere SOLO le pagine/paragrafi voluti
 *      (non genera mai l'intero PDF di colpo).
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { extractTextFromImages, generateSchema, isBackendConfigured } from '../../api/backend-client';
import type { StudySchema } from '../../domain/study-schema';
import { useSettings } from '../../hooks/useSettings';
import { documentRepository } from '../../repositories/document-repository';
import { styleProfileRepository } from '../../repositories/style-repository';
import { checkLastWord, shouldTriggerLiveCorrect } from '../../services/auto-correct';
import { paragraphsFromText } from '../../services/chat-request';
import { newId } from '../../services/schema-ops';
import { DropZone } from '../common/DropZone';
import { IconClose, IconImage, IconSpark } from '../common/Icons';
import { LongGraphicWarning, shouldWarnLongGraphic } from '../common/LongGraphicWarning';
import { Button } from '../common/ui';
import type { SelectableParagraph, SelectionMode } from '../pdf/PdfSelector';

const PdfSelector = lazy(() => import('../pdf/PdfSelector').then((m) => ({ default: m.PdfSelector })));

type Tab = 'existing' | 'paste' | 'upload';

interface LoadedDoc {
  id: string;
  name: string;
  file: Blob;
  pageCount: number;
  paragraphs: SelectableParagraph[];
}

function normalizeText(s: string): string {
  return s.replace(/\s+/g, ' ').trim().toLowerCase();
}

function countWords(texts: string[]): number {
  return texts.reduce((sum, t) => sum + (t.trim() ? t.trim().split(/\s+/).length : 0), 0);
}

interface Props {
  schema: StudySchema;
  onClose: () => void;
  onAppend: (incoming: StudySchema) => void;
}

export function AppendNotesModal({ schema, onClose, onAppend }: Props) {
  const { settings } = useSettings();
  const dialogRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [existingDoc, setExistingDoc] = useState<LoadedDoc | null>(null);
  const [loadingExisting, setLoadingExisting] = useState(Boolean(schema.sourceDocumentId));
  const [tab, setTab] = useState<Tab>(schema.sourceDocumentId ? 'existing' : 'paste');

  // Stato del PDF caricato nella scheda "Carica un altro PDF"
  const [uploadedDoc, setUploadedDoc] = useState<LoadedDoc | null>(null);
  const [uploadStatus, setUploadStatus] = useState<{ kind: 'idle' | 'loading' | 'error'; message?: string }>({ kind: 'idle' });

  // Stato della selezione nel PDF attivo (existing o upload)
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [keywords, setKeywords] = useState<Map<string, Set<number>>>(new Map());
  const [mode, setMode] = useState<SelectionMode>('paragraphs');
  const [listView, setListView] = useState(false);
  const [pageFrom, setPageFrom] = useState('1');
  const [pageTo, setPageTo] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  // Stato della scheda "Incolla o scrivi testo" (+ lettura da foto di un libro)
  const [pastedText, setPastedText] = useState('');
  const [readingPhoto, setReadingPhoto] = useState(false);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const handlePhotoToText = async (files: File[]) => {
    if (!files.length) return;
    if (!isBackendConfigured()) {
      setError('Il server dell’app non è collegato: per leggere il testo dalle foto serve l’AI.');
      return;
    }
    setError(null);
    setReadingPhoto(true);
    try {
      const res = await extractTextFromImages(files);
      const body = res.text.trim();
      const title = res.title.trim();
      const block = title && !body.toLowerCase().startsWith(title.toLowerCase()) ? `${title}\n\n${body}` : body;
      setPastedText((prev) => (prev.trim() ? `${prev.trim()}\n\n${block}` : block));
      requestAnimationFrame(() => textareaRef.current?.focus());
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setReadingPhoto(false);
    }
  };

  // Invio all'AI
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    const el = dialogRef.current;
    if (el && !el.contains(document.activeElement)) el.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busyRef.current) onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Carica il PDF originale collegato allo schema, se presente nel browser
  useEffect(() => {
    if (!schema.sourceDocumentId) {
      setLoadingExisting(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const doc = await documentRepository.get(schema.sourceDocumentId!);
        if (!doc) {
          if (!cancelled) {
            setExistingDoc(null);
            setTab('paste');
          }
          return;
        }
        const texts = await documentRepository.getTexts(doc.id);
        const paragraphs: SelectableParagraph[] = texts.map((t) => ({
          key: t.id,
          page: t.page,
          text: t.text,
          box: t.box,
          words: t.words,
          isHeading: t.isHeading,
        }));
        if (!cancelled) {
          setExistingDoc({
            id: doc.id,
            name: doc.name,
            file: doc.file,
            pageCount: doc.pageCount || Math.max(0, ...paragraphs.map((p) => p.page)),
            paragraphs,
          });
          setListView(!paragraphs.some((p) => p.box));
        }
      } catch {
        if (!cancelled) {
          setExistingDoc(null);
          setTab('paste');
        }
      } finally {
        if (!cancelled) setLoadingExisting(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [schema.sourceDocumentId]);

  const activeDoc = tab === 'existing' ? existingDoc : tab === 'upload' ? uploadedDoc : null;

  // Quando si cambia scheda PDF si azzera la selezione per evitare di mescolare documenti
  const switchTab = (next: Tab) => {
    setTab(next);
    setSelected(new Set());
    setKeywords(new Map());
    setNotice(null);
    setError(null);
    const nextDoc = next === 'existing' ? existingDoc : next === 'upload' ? uploadedDoc : null;
    if (nextDoc) {
      setListView(!nextDoc.paragraphs.some((p) => p.box));
      setPageFrom('1');
      setPageTo(String(nextDoc.pageCount || 1));
    }
  };

  // Paragrafi del PDF iniziale già inclusi in questo schema
  const existingSourceSet = useMemo(() => new Set(schema.sources.map((s) => normalizeText(s.text)).filter(Boolean)), [schema.sources]);

  const alreadyIncluded = useMemo(() => {
    if (!activeDoc || tab !== 'existing') return new Set<string>();
    const set = new Set<string>();
    for (const p of activeDoc.paragraphs) {
      if (existingSourceSet.has(normalizeText(p.text))) set.add(p.key);
    }
    return set;
  }, [activeDoc, tab, existingSourceSet]);

  const lastIncludedPage = useMemo(() => {
    if (!activeDoc || alreadyIncluded.size === 0) return 0;
    let max = 0;
    for (const p of activeDoc.paragraphs) {
      if (alreadyIncluded.has(p.key) && p.page > max) max = p.page;
    }
    return max;
  }, [activeDoc, alreadyIncluded]);

  const chapters = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!activeDoc) return map;
    let current: string | null = null;
    for (const p of activeDoc.paragraphs) {
      if (p.isHeading) {
        current = p.key;
        map.set(current, [p.key]);
      } else if (current) {
        map.get(current)!.push(p.key);
      }
    }
    return map;
  }, [activeDoc]);

  const toggleGroup = (keys: string[]) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (keys.every((k) => next.has(k))) keys.forEach((k) => next.delete(k));
      else keys.forEach((k) => next.add(k));
      return next;
    });

  const toggleParagraph = (key: string) => toggleGroup([key]);
  const toggleChapter = (headingKey: string) => toggleGroup(chapters.get(headingKey) ?? [headingKey]);
  const togglePage = (page: number) => {
    if (!activeDoc) return;
    toggleGroup(activeDoc.paragraphs.filter((p) => p.page === page).map((p) => p.key));
  };

  const toggleWord = (key: string, wordIndex: number) => {
    if (!selected.has(key)) toggleParagraph(key);
    setKeywords((prev) => {
      const next = new Map(prev);
      const set = new Set(next.get(key));
      if (set.has(wordIndex)) set.delete(wordIndex);
      else set.add(wordIndex);
      next.set(key, set);
      return next;
    });
  };

  const selectRange = (from: number, to: number) => {
    if (!activeDoc) return;
    const lo = Math.max(1, Math.min(from, to));
    const hi = Math.min(activeDoc.pageCount || to, Math.max(from, to));
    const keys = activeDoc.paragraphs.filter((p) => p.page >= lo && p.page <= hi).map((p) => p.key);
    if (!keys.length) {
      setNotice(`Nessun paragrafo trovato tra pagina ${lo} e ${hi}.`);
      return;
    }
    setSelected(new Set(keys));
    setPageFrom(String(lo));
    setPageTo(String(hi));
    setNotice(`Selezionate le pagine da ${lo} a ${hi} (${keys.length} paragrafi).`);
  };

  const handleUploadPdf = async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setUploadStatus({ kind: 'error', message: 'Scegli un file PDF (.pdf).' });
      return;
    }
    setUploadStatus({ kind: 'loading', message: 'Apro il PDF…' });
    setError(null);
    try {
      const { extractPdfText } = await import('../../services/pdf-extractor');
      const result = await extractPdfText(file, (page, total) => setUploadStatus({ kind: 'loading', message: `Leggo la pagina ${page} di ${total}…` }));
      if (!result.paragraphs.length) {
        setUploadStatus({ kind: 'error', message: 'Non ho trovato testo selezionabile: questo PDF potrebbe essere una scansione.' });
        return;
      }
      const id = newId('doc');
      await documentRepository.saveWithText(
        { id, name: file.name, sizeBytes: file.size, pageCount: result.pageCount, uploadedAt: new Date().toISOString(), file },
        result.paragraphs,
      );
      const paragraphs: SelectableParagraph[] = result.paragraphs.map((p) => ({
        key: `${id}_p${p.page}_${p.paragraphIndex}`,
        page: p.page,
        text: p.text,
        box: p.box,
        words: p.words,
        isHeading: p.isHeading,
      }));
      setUploadedDoc({ id, name: file.name, file, pageCount: result.pageCount, paragraphs });
      setSelected(new Set());
      setKeywords(new Map());
      setListView(!paragraphs.some((p) => p.box));
      setPageFrom('1');
      setPageTo(String(result.pageCount));
      setNotice('PDF caricato! Scegli solo le pagine o i paragrafi che vuoi integrare.');
      setUploadStatus({ kind: 'idle' });
    } catch (err) {
      setUploadStatus({ kind: 'error', message: `Non riesco a leggere questo PDF (${(err as Error).message}).` });
    }
  };

  const chosenPdfParagraphs = useMemo(() => {
    if (!activeDoc) return [];
    return activeDoc.paragraphs.filter((p) => selected.has(p.key));
  }, [activeDoc, selected]);

  const pastedParagraphs = useMemo(() => paragraphsFromText(pastedText), [pastedText]);

  const readyParagraphs = tab === 'paste' ? pastedParagraphs : chosenPdfParagraphs.map((p) => p.text);
  const readyWords = useMemo(() => countWords(readyParagraphs), [readyParagraphs]);
  const selectedPagesCount = useMemo(
    () => (tab === 'paste' ? 0 : new Set(chosenPdfParagraphs.map((p) => p.page).filter((n) => n > 0)).size),
    [tab, chosenPdfParagraphs],
  );
  const showTooLargeWarning = shouldWarnLongGraphic({
    schemaType: schema.schemaType,
    pages: selectedPagesCount,
    words: readyWords,
  });
  const showDocLongHint =
    !showTooLargeWarning &&
    tab !== 'paste' &&
    !!activeDoc &&
    shouldWarnLongGraphic({ schemaType: schema.schemaType, pages: activeDoc.pageCount });
  const canSubmit = !busy && isBackendConfigured() && readyParagraphs.length > 0;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const userKeywords =
        tab === 'paste'
          ? readyParagraphs.map(() => [])
          : chosenPdfParagraphs.map((p) => {
              const idxs = keywords.get(p.key);
              if (!idxs?.size || !p.words) return [];
              return [...idxs]
                .sort((a, b) => a - b)
                .map((i) => p.words![i]?.text)
                .filter(Boolean);
            });
      const profile =
        (schema.styleProfileId && (await styleProfileRepository.get(schema.styleProfileId))) ||
        (await styleProfileRepository.getActive());
      const incoming = await generateSchema({
        title: schema.title,
        paragraphs: readyParagraphs,
        userKeywords,
        sourceDocumentId: activeDoc?.id,
        styleProfile: profile,
        schemaType: schema.schemaType,
        mode: 'draft',
      });
      onAppend(incoming);
    } catch (err) {
      setError(`Non ho potuto integrare i nuovi appunti: ${(err as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const tabClass = (active: boolean) =>
    `inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
      active ? 'bg-accent text-accent-ink shadow-sm' : 'bg-paper text-ink hover:bg-surface-2'
    }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-5" onClick={() => !busy && onClose()}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Aggiungi altri appunti a ${schema.title}`}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl outline-none"
      >
        {/* Intestazione fissa */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <h2 className="truncate text-xl font-bold">Aggiungi altri appunti a «{schema.title}»</h2>
            <p className="mt-0.5 text-sm text-ink-soft">
              Scegli solo i paragrafi o le pagine che ti servono: i nuovi concetti si aggiungono in fondo a questo stesso schema.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Chiudi"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-paper text-ink-soft hover:bg-surface-2 hover:text-ink disabled:opacity-40"
          >
            <IconClose size={18} />
          </button>
        </div>

        {/* Schede di scelta sorgente */}
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line/70 bg-paper/50 px-5 py-3" role="tablist">
          {(loadingExisting || existingDoc) && (
            <button type="button" role="tab" aria-selected={tab === 'existing'} onClick={() => switchTab('existing')} className={tabClass(tab === 'existing')}>
              📄 Continua dal PDF iniziale
            </button>
          )}
          <button type="button" role="tab" aria-selected={tab === 'paste'} onClick={() => switchTab('paste')} className={tabClass(tab === 'paste')}>
            📝 Incolla o scrivi testo
          </button>
          <button type="button" role="tab" aria-selected={tab === 'upload'} onClick={() => switchTab('upload')} className={tabClass(tab === 'upload')}>
            ➕ Carica un altro PDF
          </button>
        </div>

        {/* Corpo scorrevole */}
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {error && (
            <p role="alert" className="mb-3 rounded-xl border border-danger/30 bg-danger/10 px-4 py-2.5 text-sm font-medium text-danger">
              {error}
            </p>
          )}

          {tab === 'paste' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button className="min-h-9 rounded-full px-3.5 py-1.5 text-sm" disabled={readingPhoto || busy} onClick={() => photoInputRef.current?.click()}>
                  <IconImage size={15} /> {readingPhoto ? 'Leggo la foto…' : 'Allega foto'}
                </Button>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  className="hidden"
                  aria-label="Foto di un libro da trascrivere"
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    e.target.value = '';
                    if (files.length > 0) void handlePhotoToText(files);
                  }}
                />
                {readingPhoto && <span className="text-xs font-medium text-accent">Trascrivo il testo dalla foto con l’AI…</span>}
              </div>
              <textarea
                ref={textareaRef}
                value={pastedText}
                onChange={(e) => {
                  const value = e.target.value;
                  const caret = e.target.selectionStart;
                  const prev = pastedText;
                  setPastedText(value);
                  if ((settings.autoCorrect ?? true) && shouldTriggerLiveCorrect(prev, value, caret)) {
                    void checkLastWord(value, caret).then((fix) => {
                      const ta = textareaRef.current;
                      if (!fix || !ta || ta.value.slice(fix.at, fix.at + fix.before.length) !== fix.before) return;
                      const next = ta.value.slice(0, fix.at) + fix.after + ta.value.slice(fix.at + fix.before.length);
                      const delta = fix.after.length - fix.before.length;
                      const nowCaret = ta.selectionStart;
                      setPastedText(next);
                      requestAnimationFrame(() => ta.setSelectionRange(nowCaret + delta, nowCaret + delta));
                    });
                  }
                }}
                rows={10}
                lang="it"
                spellCheck={settings.spellcheck}
                placeholder="Scrivi o incolla qui la lezione o il paragrafo successivo… (separa i paragrafi con una riga vuota)"
                className="w-full rounded-xl border border-line bg-paper p-3.5 text-base leading-relaxed outline-none focus:border-accent"
              />
              <p className="text-xs text-ink-soft">
                Suggerimento: puoi aggiungere un paragrafo alla volta mentre studi. I nuovi elementi arriveranno già nel formato del tuo schema.
              </p>
            </div>
          )}

          {tab === 'existing' && loadingExisting && <p className="py-12 text-center text-ink-soft">Apro il PDF originale…</p>}

          {tab === 'upload' && !uploadedDoc && (
            <div className="mx-auto flex max-w-xl flex-col gap-3 py-6">
              <DropZone
                accept="application/pdf,.pdf"
                label="Trascina qui un PDF o clicca per sceglierlo"
                files={[]}
                disabled={uploadStatus.kind === 'loading'}
                onFiles={(files) => void handleUploadPdf(files)}
              />
              <p className="text-center text-xs text-ink-soft">
                Dopo il caricamento potrai selezionare solo le pagine o i paragrafi che ti interessano.
              </p>
              {uploadStatus.kind === 'loading' && <p className="text-center text-sm font-medium text-accent">{uploadStatus.message}</p>}
              {uploadStatus.kind === 'error' && (
                <p role="alert" className="rounded-xl bg-danger/10 px-4 py-2.5 text-sm text-danger">
                  {uploadStatus.message}
                </p>
              )}
            </div>
          )}

          {activeDoc && (tab === 'existing' || tab === 'upload') && (
            <div className="flex flex-col gap-3">
              {/* Info PDF + barra rapida pagine */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper px-3.5 py-2.5 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <strong className="truncate max-w-xs">{activeDoc.name}</strong>
                  <span className="text-ink-soft">
                    {activeDoc.pageCount} {activeDoc.pageCount === 1 ? 'pagina' : 'pagine'} · {activeDoc.paragraphs.length} paragrafi
                  </span>
                  {alreadyIncluded.size > 0 && (
                    <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                      ✓ {alreadyIncluded.size} già nello schema
                    </span>
                  )}
                </div>
                {tab === 'upload' && (
                  <button
                    type="button"
                    onClick={() => {
                      setUploadedDoc(null);
                      setSelected(new Set());
                      setKeywords(new Map());
                      setNotice(null);
                    }}
                    className="rounded-lg px-2.5 py-1 text-xs font-semibold text-accent hover:bg-surface-2"
                  >
                    Cambia PDF
                  </button>
                )}
              </div>

              {/* Comandi di selezione */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-sm">
                {activeDoc.pageCount > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-ink-soft">Da pag.</span>
                    <input
                      type="number"
                      min={1}
                      max={activeDoc.pageCount}
                      value={pageFrom}
                      onChange={(e) => setPageFrom(e.target.value)}
                      aria-label="Pagina iniziale"
                      className="w-16 rounded-lg border border-line bg-paper px-2 py-1 text-center text-sm"
                    />
                    <span className="text-xs font-semibold text-ink-soft">a</span>
                    <input
                      type="number"
                      min={1}
                      max={activeDoc.pageCount}
                      value={pageTo}
                      onChange={(e) => setPageTo(e.target.value)}
                      placeholder={String(activeDoc.pageCount)}
                      aria-label="Pagina finale"
                      className="w-16 rounded-lg border border-line bg-paper px-2 py-1 text-center text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => selectRange(Number(pageFrom) || 1, Number(pageTo || pageFrom) || 1)}
                      className="rounded-lg border border-accent/40 bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent hover:bg-accent hover:text-accent-ink"
                    >
                      Seleziona pagine
                    </button>
                  </div>
                )}

                {lastIncludedPage > 0 && lastIncludedPage < activeDoc.pageCount && (
                  <button
                    type="button"
                    onClick={() => selectRange(lastIncludedPage + 1, activeDoc.pageCount)}
                    className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/20"
                  >
                    Continua da pag. {lastIncludedPage + 1} in poi
                  </button>
                )}

                <div className="ml-auto flex flex-wrap items-center gap-1.5">
                  {!listView && activeDoc.paragraphs.some((p) => p.words?.length) && (
                    <div className="inline-flex rounded-lg border border-line bg-paper p-0.5 text-xs">
                      <button
                        type="button"
                        onClick={() => setMode('paragraphs')}
                        className={`rounded-md px-2 py-1 font-semibold ${mode === 'paragraphs' ? 'bg-accent text-accent-ink' : 'text-ink-soft'}`}
                      >
                        Paragrafi
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode('keywords')}
                        className={`rounded-md px-2 py-1 font-semibold ${mode === 'keywords' ? 'bg-accent text-accent-ink' : 'text-ink-soft'}`}
                      >
                        Parole chiave
                      </button>
                    </div>
                  )}

                  {activeDoc.paragraphs.some((p) => p.box) && (
                    <button
                      type="button"
                      onClick={() => setListView((v) => !v)}
                      className="rounded-lg border border-line bg-paper px-2.5 py-1 text-xs font-semibold hover:bg-surface-2"
                    >
                      {listView ? 'Vista PDF' : 'Elenco testo'}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setSelected(new Set(activeDoc.paragraphs.map((p) => p.key)))}
                    className="rounded-lg px-2 py-1 text-xs font-semibold text-accent hover:bg-surface-2"
                  >
                    Tutto
                  </button>
                  {selected.size > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelected(new Set());
                        setKeywords(new Map());
                      }}
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-ink-soft hover:bg-surface-2"
                    >
                      Deseleziona
                    </button>
                  )}
                </div>
              </div>

              {notice && <p className="rounded-lg bg-accent-soft/70 px-3 py-1.5 text-xs font-medium text-accent">{notice}</p>}

              {/* Area di selezione vera e propria */}
              {!listView && activeDoc.paragraphs.some((p) => p.box) ? (
                <Suspense fallback={<p className="py-10 text-center text-ink-soft">Carico le pagine del PDF…</p>}>
                  <PdfSelector
                    file={activeDoc.file}
                    paragraphs={activeDoc.paragraphs}
                    selected={selected}
                    alreadyIncluded={alreadyIncluded}
                    keywords={keywords}
                    mode={mode}
                    onToggleParagraph={toggleParagraph}
                    onToggleWord={toggleWord}
                    onToggleChapter={toggleChapter}
                    onTogglePage={togglePage}
                  />
                </Suspense>
              ) : (
                <div className="flex flex-col gap-2">
                  {activeDoc.paragraphs.map((p) => {
                    const isSel = selected.has(p.key);
                    const isAlready = !isSel && alreadyIncluded.has(p.key);
                    return (
                      <button
                        key={p.key}
                        type="button"
                        role="checkbox"
                        aria-checked={isSel}
                        onClick={() => toggleParagraph(p.key)}
                        className={`flex flex-col gap-1 rounded-xl border p-3 text-left text-sm transition-colors ${
                          isSel
                            ? 'border-accent bg-accent-soft/60 ring-2 ring-accent/40'
                            : isAlready
                              ? 'border-emerald-500/40 bg-emerald-500/5 hover:bg-emerald-500/10'
                              : 'border-line bg-paper hover:bg-surface-2'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-ink-soft">
                          <span>
                            Pagina {p.page} {p.isHeading ? '· Titolo' : ''}
                          </span>
                          {isSel && <span className="font-bold text-accent">✓ Selezionato</span>}
                          {isAlready && <span className="font-semibold text-emerald-700">✓ Già nello schema</span>}
                        </div>
                        <span className="line-clamp-3 leading-relaxed text-ink">{p.text}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Piè di pagina fisso con eventuale avviso leggibilità (mappe/tabelle) e azione principale */}
        <div className="flex shrink-0 flex-col gap-2.5 border-t border-line bg-paper/70 px-5 py-3.5">
          {(showTooLargeWarning || showDocLongHint) && (
            <LongGraphicWarning
              schemaType={schema.schemaType}
              pages={showTooLargeWarning ? selectedPagesCount || undefined : activeDoc?.pageCount}
              words={showTooLargeWarning ? readyWords : undefined}
              context="append"
            />
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-ink-soft">
              {readyParagraphs.length > 0 ? (
                <>
                  <strong className="text-ink">
                    {readyParagraphs.length} {readyParagraphs.length === 1 ? 'paragrafo pronto' : 'paragrafi pronti'}
                  </strong>{' '}
                  (~{readyWords.toLocaleString('it-IT')} parole)
                </>
              ) : (
                'Seleziona almeno un paragrafo o incolla un testo per continuare.'
              )}
            </span>
            <div className="flex items-center gap-2">
              <Button variant="secondary" disabled={busy} onClick={onClose}>
                Annulla
              </Button>
              <Button variant="primary" disabled={!canSubmit} onClick={() => void submit()}>
                <IconSpark size={15} /> {busy ? 'Integro nello schema…' : 'Integra in questo schema'}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
