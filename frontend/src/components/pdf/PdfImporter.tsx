/**
 * SELEZIONE AVANZATA PDF / TESTO (semplificata)
 * ---------------------------------------------
 * - Tutti i comandi principali raccolti in una barra ordinata in alto (niente pulsanti sparsi).
 * - Rimossi "Bozza completa", "Suggerimenti, costruisco io (presto)" e "Consiglia suddivisione".
 * - Se il PDF è lungo e si sta usando una mappa/tela, mostra un avviso gentile che consiglia
 *   di selezionare solo alcuni paragrafi o un capitolo prima di generare.
 * - Materia riconosciuta automaticamente (sempre modificabile a mano).
 * - Pop-up se lo stile non è ancora allenato ("Carica 3–5 schemi").
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { correctText, generateSchema, isBackendConfigured, type WordChange } from '../../api/backend-client';
import { getStyleReadiness } from '../../domain/style-dna';
import { navigate } from '../../hooks/useHashRoute';
import { useSettings } from '../../hooks/useSettings';
import { useStyleAnalysis } from '../../hooks/useStyleAnalysis';
import { documentRepository } from '../../repositories/document-repository';
import { schemaRepository } from '../../repositories/schema-repository';
import { styleProfileRepository } from '../../repositories/style-repository';
import { subjectRepository } from '../../repositories/subject-repository';
import { suggestSubject } from '../../services/auto-subject';
import { checkLastWord, shouldTriggerLiveCorrect } from '../../services/auto-correct';
import { createManualSchema } from '../../services/offline-draft';
import { consumePendingPdf } from '../../services/pending-pdf';
import { newId } from '../../services/schema-ops';
import { SubjectPicker } from '../common/SubjectPicker';
import { LongGraphicWarning, shouldWarnLongGraphic } from '../common/LongGraphicWarning';
import { Button, Card } from '../common/ui';
import { UntrainedStyleModal } from '../common/UntrainedStyleModal';
import { TypeChooser } from '../editors/TypePicker';
import type { SelectableParagraph, SelectionMode } from './PdfSelector';

const PdfSelector = lazy(() => import('./PdfSelector').then((m) => ({ default: m.PdfSelector })));

interface Paragraph extends SelectableParagraph {
  page: number;
}

type UploadState =
  | { kind: 'idle' }
  | { kind: 'loading'; message: string }
  | { kind: 'done'; fileName: string; detail: string }
  | { kind: 'error'; message: string };

const WORDS_PER_AI_CALL = 4000;

export function PdfImporter({ documentId }: { documentId?: string }) {
  const { settings, updateSettings } = useSettings();
  const { startAnalysis } = useStyleAnalysis();
  const subjects = useLiveQuery(() => subjectRepository.list(), []) ?? [];
  const existingSchemas = useLiveQuery(() => schemaRepository.list(), []) ?? [];

  const [paragraphs, setParagraphs] = useState<Paragraph[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [keywords, setKeywords] = useState<Map<string, Set<number>>>(new Map());
  const [pdfFile, setPdfFile] = useState<Blob | null>(null);
  const [mode, setMode] = useState<SelectionMode>('paragraphs');
  const [listView, setListView] = useState(false);
  const [title, setTitle] = useState('');
  const [subjectId, setSubjectId] = useState<string | undefined>(settings.lastSubjectId);
  const [autoSubject, setAutoSubject] = useState(false);
  const [sourceId, setSourceId] = useState<string | undefined>(documentId);
  const [pasted, setPasted] = useState('');
  const [upload, setUpload] = useState<UploadState>({ kind: 'idle' });
  const [pasteStatus, setPasteStatus] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [schemaType, setSchemaType] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [popupReason, setPopupReason] = useState<'empty' | 'needs_analysis' | null>(null);
  const [pageFrom, setPageFrom] = useState('1');
  const [pageTo, setPageTo] = useState('');
  const selectionRef = useRef<HTMLDivElement>(null);

  const applyAutoSubject = (docTitle: string, sampleText: string, fileName?: string) => {
    const guessed = suggestSubject({ title: docTitle, fileName, text: sampleText }, subjects, existingSchemas);
    if (guessed) {
      setSubjectId(guessed);
      setAutoSubject(true);
    } else {
      setSubjectId(settings.lastSubjectId);
      setAutoSubject(false);
    }
  };

  const showDocument = (doc: { id: string; name: string; file: Blob; pageCount?: number }, items: Paragraph[]) => {
    const cleanTitle = doc.name.replace(/\.pdf$/i, '');
    setSourceId(doc.id);
    setTitle(cleanTitle);
    setPdfFile(doc.file);
    setPageCount(doc.pageCount ?? Math.max(0, ...items.map((p) => p.page)));
    setParagraphs(items);
    setSelected(new Set());
    setKeywords(new Map());
    setMode('paragraphs');
    setListView(!items.some((p) => p.box));
    applyAutoSubject(cleanTitle, items.slice(0, 12).map((p) => p.text).join(' '), doc.name);
    setTimeout(() => selectionRef.current?.scrollIntoView({ block: 'start' }), 50);
  };

  useEffect(() => {
    if (documentId) {
      void (async () => {
        const doc = await documentRepository.get(documentId);
        if (!doc) return;
        const texts = await documentRepository.getTexts(documentId);
        setUpload({ kind: 'done', fileName: doc.name, detail: `${doc.pageCount} pagine · ${texts.length} paragrafi` });
        showDocument(
          doc,
          texts.map((t) => ({ key: t.id, page: t.page, text: t.text, box: t.box, words: t.words, isHeading: t.isHeading })),
        );
      })();
      return;
    }
    // Se lo studente arrivava dalla chat con un PDF già allegato, lo apriamo subito senza farglielo ricaricare
    const pending = consumePendingPdf();
    if (pending) void handlePdf(pending);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentId]);

  const handlePdf = async (file: File) => {
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setUpload({ kind: 'error', message: 'Questo file non è un PDF.' });
      return;
    }
    setBusy(true);
    setUpload({ kind: 'loading', message: 'Apro il PDF…' });
    try {
      const { extractPdfText } = await import('../../services/pdf-extractor');
      const result = await extractPdfText(file, (page, total) => setUpload({ kind: 'loading', message: `Leggo la pagina ${page} di ${total}…` }));
      if (result.paragraphs.length === 0) {
        setUpload({ kind: 'error', message: 'Non ho trovato testo: il PDF potrebbe essere una scansione.' });
        return;
      }
      const id = newId('doc');
      await documentRepository.saveWithText(
        { id, name: file.name, sizeBytes: file.size, pageCount: result.pageCount, uploadedAt: new Date().toISOString(), file },
        result.paragraphs,
      );
      const headings = result.paragraphs.filter((p) => p.isHeading).length;
      setUpload({
        kind: 'done',
        fileName: file.name,
        detail: `${result.pageCount} pagine · ${result.paragraphs.length} paragrafi${headings ? ` · ${headings} titoli` : ''}`,
      });
      showDocument(
        { id, name: file.name, file, pageCount: result.pageCount },
        result.paragraphs.map((p) => ({ ...p, key: `${id}_p${p.page}_${p.paragraphIndex}` })),
      );
    } catch (err) {
      setUpload({ kind: 'error', message: `Non riesco a leggere questo PDF (${(err as Error).message}).` });
    } finally {
      setBusy(false);
    }
  };

  const usePasted = () => {
    const parts = pasted
      .split(/\n\s*\n/)
      .map((p) => p.replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    setParagraphs(parts.map((text, i) => ({ key: `pasted_${i}`, page: 0, text })));
    setPageCount(0);
    setSelected(new Set(parts.map((_, i) => `pasted_${i}`)));
    setKeywords(new Map());
    setPdfFile(null);
    setListView(true);
    setSourceId(undefined);
    if (!title) setTitle('Nuovo schema');
    applyAutoSubject(title || 'Nuovo schema', parts.join(' '));
    setPasteStatus(`✓ ${parts.length} ${parts.length === 1 ? 'paragrafo pronto' : 'paragrafi pronti'}: controllali qui sotto.`);
    setTimeout(() => selectionRef.current?.scrollIntoView({ block: 'start' }), 50);
  };

  const toggleGroup = (keys: string[]) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (keys.every((k) => next.has(k))) keys.forEach((k) => next.delete(k));
      else keys.forEach((k) => next.add(k));
      return next;
    });

  const toggleParagraph = (key: string) => toggleGroup([key]);
  const selectAll = () => setSelected(new Set(paragraphs.map((p) => p.key)));

  const selectPageRange = () => {
    const a = Number(pageFrom);
    const b = Number(pageTo || pageFrom);
    if (!Number.isFinite(a) || !Number.isFinite(b) || a < 1 || b < 1) return;
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const keys = paragraphs.filter((p) => p.page >= lo && p.page <= hi).map((p) => p.key);
    if (keys.length === 0) return;
    setSelected(new Set(keys));
    setNotice(`Selezionate le pagine da ${lo} a ${hi} (${keys.length} paragrafi).`);
  };

  const [barHidden, setBarHidden] = useState(false);
  useEffect(() => {
    let lastY = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const top = selectionRef.current?.getBoundingClientRect().top ?? 0;
      if (y > lastY + 4 && top < 0) setBarHidden(true);
      else if (y < lastY - 4 || top >= 0) setBarHidden(false);
      lastY = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const chapters = useMemo(() => {
    const map = new Map<string, string[]>();
    let current: string | null = null;
    for (const p of paragraphs) {
      if (p.isHeading) {
        current = p.key;
        map.set(current, [p.key]);
      } else if (current) map.get(current)!.push(p.key);
    }
    return map;
  }, [paragraphs]);

  const toggleChapter = (headingKey: string) => toggleGroup(chapters.get(headingKey) ?? [headingKey]);
  const togglePage = (page: number) => toggleGroup(paragraphs.filter((p) => p.page === page).map((p) => p.key));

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

  const clearSelection = () => {
    setSelected(new Set());
    setKeywords(new Map());
  };

  const chosen = useMemo(
    () =>
      paragraphs
        .filter((p) => selected.has(p.key))
        .map((p) => ({
          text: p.text,
          isHeading: !!p.isHeading,
          keywords: [...(keywords.get(p.key) ?? [])].sort((a, b) => a - b).map((i) => p.words?.[i]?.text ?? ''),
        })),
    [paragraphs, selected, keywords],
  );
  const keywordCount = chosen.reduce((n, p) => n + p.keywords.length, 0);
  const wordCount = chosen.reduce((n, p) => n + p.text.split(/\s+/).filter(Boolean).length, 0);
  const totalDocWords = useMemo(() => paragraphs.reduce((n, p) => n + p.text.split(/\s+/).filter(Boolean).length, 0), [paragraphs]);

  useEffect(() => {
    void styleProfileRepository.getActive().then((p) => setSchemaType((t) => t ?? p.schemaType));
  }, []);

  // Correzione ortografica del testo incollato
  const [correcting, setCorrecting] = useState(false);
  const [correction, setCorrection] = useState<{ before: string; changes: WordChange[] } | null>(null);
  const [correctError, setCorrectError] = useState<string | null>(null);
  const liveCorrect = settings.autoCorrect ?? true;
  const setLiveCorrect = (v: boolean) => updateSettings({ autoCorrect: v });
  const [lastFix, setLastFix] = useState<{ at: number; before: string; after: string } | null>(null);
  const pastedRef = useRef<HTMLTextAreaElement>(null);

  const correctPasted = async () => {
    if (!pasted.trim()) return;
    setCorrecting(true);
    setCorrectError(null);
    try {
      const { text, changes } = await correctText(pasted);
      setCorrection({ before: pasted, changes });
      setPasted(text);
    } catch (err) {
      setCorrectError((err as Error).message);
    } finally {
      setCorrecting(false);
    }
  };

  const correctLastWord = async (value: string, caret: number) => {
    const fix = await checkLastWord(value, caret);
    if (!fix) return;
    const ta = pastedRef.current;
    if (!ta || ta.value.slice(fix.at, fix.at + fix.before.length) !== fix.before) return;
    const next = ta.value.slice(0, fix.at) + fix.after + ta.value.slice(fix.at + fix.before.length);
    const delta = fix.after.length - fix.before.length;
    const caretNow = ta.selectionStart;
    setPasted(next);
    setLastFix(fix);
    requestAnimationFrame(() => ta.setSelectionRange(caretNow + delta, caretNow + delta));
  };

  const undoLastFix = () => {
    if (!lastFix) return;
    const { at, before, after } = lastFix;
    if (pasted.slice(at, at + after.length) === after) setPasted(pasted.slice(0, at) + before + pasted.slice(at + after.length));
    setLastFix(null);
  };

  const runGenerate = async () => {
    if (!chosen.length || !schemaType) return;
    setBusy(true);
    setAiError(null);
    const schemaTitle = title.trim() || 'Nuovo schema';
    const profile = await styleProfileRepository.getActive();
    try {
      setNotice('Sto preparando la bozza nel tuo stile… (un capitolo lungo può richiedere qualche minuto)');
      const schema = await generateSchema({
        title: schemaTitle,
        paragraphs: chosen.map((p) => p.text),
        userKeywords: chosen.map((p) => p.keywords),
        sourceDocumentId: sourceId,
        styleProfile: profile,
        schemaType,
        mode: 'draft',
      });
      await schemaRepository.create(schema, 'ai', subjectId);
      navigate({ page: 'editor', schemaId: schema.id });
    } catch (err) {
      setNotice(null);
      setAiError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const requestCreateSchema = async () => {
    if (!chosen.length || !schemaType) return;
    const profile = await styleProfileRepository.getActive();
    const readiness = getStyleReadiness(profile);
    if (readiness !== 'ready') {
      setPopupReason(readiness);
      return;
    }
    await runGenerate();
  };

  const createManually = async () => {
    if (!chosen.length || !schemaType) return;
    const profile = await styleProfileRepository.getActive();
    const schema = createManualSchema(chosen, { title: title.trim() || 'Nuovo schema', schemaType, sourceDocumentId: sourceId, styleProfileId: profile.id });
    await schemaRepository.create(schema, 'offline_draft', subjectId);
    navigate({ page: 'editor', schemaId: schema.id });
  };

  const pages = useMemo(() => {
    const map = new Map<number, Paragraph[]>();
    for (const p of paragraphs) map.set(p.page, [...(map.get(p.page) ?? []), p]);
    return [...map.entries()];
  }, [paragraphs]);

  const showPdf = !!pdfFile && !listView;
  const selectedPageCount = useMemo(
    () => new Set(paragraphs.filter((p) => selected.has(p.key)).map((p) => p.page).filter((n) => n > 0)).size,
    [paragraphs, selected],
  );
  const showLongMapTip = shouldWarnLongGraphic({
    schemaType,
    pages: selectedPageCount || pageCount,
    words: wordCount || totalDocWords,
  });

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <h1 className="text-3xl font-bold">Selezione avanzata</h1>

      {!isBackendConfigured() && (
        <p className="rounded-xl border border-line bg-target px-4 py-3 text-sm">
          <strong>Senza AI:</strong> il backend non è collegato. Puoi comunque selezionare il testo e costruire lo schema a mano.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col gap-3 rounded-2xl">
          <h2 className="text-xl font-bold">1a. Carica un PDF</h2>
          <UploadBox state={upload} busy={busy} onFile={handlePdf} />
        </Card>

        <Card className="flex flex-col gap-3 rounded-2xl">
          <h2 className="text-xl font-bold">1b. Oppure incolla il testo</h2>
          <label htmlFor="pasted" className="text-sm text-ink-soft">
            Separa i paragrafi con una riga vuota.
          </label>
          <textarea
            id="pasted"
            value={pasted}
            ref={pastedRef}
            onChange={(e) => {
              const value = e.target.value;
              const caret = e.target.selectionStart;
              setPasted(value);
              setCorrection(null);
              if (liveCorrect && shouldTriggerLiveCorrect(pasted, value, caret)) void correctLastWord(value, caret);
            }}
            rows={7}
            lang="it"
            spellCheck={settings.spellcheck}
            autoCorrect={settings.spellcheck ? 'on' : 'off'}
            autoCapitalize="sentences"
            className="rounded-xl border border-line bg-paper p-3"
          />
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
              <input type="checkbox" className="h-4 w-4 accent-accent" checked={liveCorrect} onChange={(e) => setLiveCorrect(e.target.checked)} />
              Correggi mentre scrivo
            </label>
            {lastFix && (
              <span className="rounded-full bg-accent-soft px-3 py-1 text-xs">
                <s className="text-ink-soft">{lastFix.before}</s> → <strong>{lastFix.after}</strong>{' '}
                <button type="button" className="underline" onClick={undoLastFix}>
                  annulla
                </button>
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={correctPasted} disabled={!pasted.trim() || correcting || !isBackendConfigured()}>
              {correcting ? 'Correggo…' : '✓ Correggi errori'}
            </Button>
            <Button variant="primary" onClick={usePasted} disabled={!pasted.trim()}>
              Usa questo testo
            </Button>
          </div>
          {correctError && <p className="text-sm text-danger">{correctError}</p>}
          {correction && (
            <div role="status" className="flex flex-col gap-2 rounded-xl bg-accent-soft px-3 py-2 text-sm">
              {correction.changes.length === 0 ? (
                <span>Nessun errore trovato.</span>
              ) : (
                <>
                  <span className="font-semibold">
                    {correction.changes.length} {correction.changes.length === 1 ? 'parola corretta' : 'parole corrette'}:
                  </span>
                  <ul className="flex flex-wrap gap-x-4 gap-y-1">
                    {correction.changes.slice(0, 30).map((c, i) => (
                      <li key={i}>
                        <s className="text-ink-soft">{c.before}</s> → <strong>{c.after}</strong>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <button
                type="button"
                className="self-start text-xs underline"
                onClick={() => {
                  setPasted(correction.before);
                  setCorrection(null);
                }}
              >
                Annulla la correzione
              </button>
            </div>
          )}
          {pasteStatus && (
            <p role="status" className="rounded-xl bg-accent-soft px-3 py-2 text-sm font-semibold text-accent">
              {pasteStatus}
            </p>
          )}
        </Card>
      </div>

      {paragraphs.length > 0 && (
        <div ref={selectionRef} className="flex scroll-mt-4 flex-col gap-4">
          {/* Barra unica e compatta in alto: tutti i controlli raccolti qui, zero opzioni inutili */}
          <div
            className={`sticky top-0 z-20 flex flex-col gap-3 rounded-2xl border border-line bg-surface px-4 py-3.5 shadow-sm transition-transform duration-200 ${
              barHidden ? 'pointer-events-none -translate-y-[115%]' : ''
            }`}
          >
            <div className="flex flex-wrap items-center gap-3">
              {showPdf && (
                <div role="radiogroup" aria-label="Modalità di selezione" className="inline-flex rounded-xl bg-paper p-1">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={mode === 'paragraphs'}
                    onClick={() => setMode('paragraphs')}
                    className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold ${mode === 'paragraphs' ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft'}`}
                  >
                    Paragrafi e capitoli
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={mode === 'keywords'}
                    onClick={() => setMode('keywords')}
                    className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold ${mode === 'keywords' ? 'bg-surface text-ink shadow-sm' : 'text-ink-soft'}`}
                  >
                    Parole chiave
                  </button>
                </div>
              )}

              <span className="text-sm font-semibold" aria-live="polite">
                {chosen.length} {chosen.length === 1 ? 'paragrafo' : 'paragrafi'}
                {keywordCount > 0 ? ` · ${keywordCount} parole chiave` : ''}
              </span>

              <button type="button" onClick={selectAll} className="rounded-lg px-2 py-1 text-sm font-semibold text-accent hover:bg-surface-2">
                {pdfFile ? 'Seleziona tutto' : 'Tutti'}
              </button>
              {pageCount > 1 && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    selectPageRange();
                  }}
                  className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border border-line bg-paper px-2.5 py-1 text-sm"
                >
                  <span className="text-ink-soft">Da pag.</span>
                  <input
                    type="number"
                    min={1}
                    max={pageCount}
                    value={pageFrom}
                    onChange={(e) => setPageFrom(e.target.value)}
                    aria-label="Pagina iniziale"
                    className="w-14 rounded-lg border border-line bg-surface px-2 py-0.5 text-center font-semibold"
                  />
                  <span className="text-ink-soft">a</span>
                  <input
                    type="number"
                    min={1}
                    max={pageCount}
                    value={pageTo}
                    placeholder={String(pageCount)}
                    onChange={(e) => setPageTo(e.target.value)}
                    aria-label="Pagina finale"
                    className="w-14 rounded-lg border border-line bg-surface px-2 py-0.5 text-center font-semibold"
                  />
                  <button type="submit" className="rounded-lg bg-accent px-2.5 py-0.5 text-xs font-bold text-accent-ink hover:opacity-90">
                    Seleziona
                  </button>
                </form>
              )}
              {chosen.length > 0 && (
                <button type="button" onClick={clearSelection} className="rounded-lg px-2 py-1 text-sm text-danger hover:bg-surface-2">
                  Deseleziona
                </button>
              )}

              {pdfFile && (
                <button
                  type="button"
                  onClick={() => setListView((v) => !v)}
                  disabled={!paragraphs.some((p) => p.box)}
                  className="ml-auto rounded-lg px-2.5 py-1 text-sm font-medium text-ink-soft hover:bg-surface-2 hover:text-ink"
                >
                  {listView ? 'Mostra il PDF' : 'Vista elenco'}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 border-t border-line/70 pt-2.5">
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                aria-label="Titolo dello schema"
                placeholder="Titolo dello schema"
                className="min-h-10 min-w-44 flex-1 rounded-xl border border-line bg-paper px-3 text-sm font-medium sm:max-w-xs"
              />
              {schemaType && <TypeChooser id="new-schema-type" value={schemaType} onChange={setSchemaType} />}
              <div className="flex items-center gap-1.5">
                <SubjectPicker
                  id="new-schema-subject"
                  label="Materia"
                  value={subjectId}
                  onChange={(id) => {
                    setSubjectId(id);
                    setAutoSubject(false);
                    updateSettings({ lastSubjectId: id });
                  }}
                />
                {autoSubject && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">auto</span>}
              </div>

              <div className="ml-auto flex flex-wrap items-center gap-2">
                <Button variant="secondary" className="min-h-10 px-3.5 text-sm" onClick={createManually} disabled={busy || chosen.length === 0}>
                  Faccio da solo
                </Button>
                <Button
                  variant="primary"
                  className="min-h-10 px-5 text-sm"
                  onClick={() => void requestCreateSchema()}
                  disabled={busy || chosen.length === 0 || !isBackendConfigured()}
                >
                  {busy ? 'Ci sto lavorando…' : 'Crea lo schema →'}
                </Button>
              </div>
            </div>

            {/* Avviso per documenti/selezioni lunghe quando si usano schemi grafici o tabellari */}
            {showLongMapTip && schemaType && (
              <LongGraphicWarning
                schemaType={schemaType}
                pages={selectedPageCount || pageCount || undefined}
                words={wordCount || totalDocWords || undefined}
                context="create"
              />
            )}

            {wordCount > WORDS_PER_AI_CALL && (
              <p className="text-xs text-ink-soft">
                Hai selezionato {wordCount.toLocaleString('it-IT')} parole: l’AI le elaborerà in {Math.ceil(wordCount / WORDS_PER_AI_CALL)} parti.
              </p>
            )}

            {aiError && (
              <p role="alert" className="rounded-xl border border-danger px-3 py-2 text-sm text-danger">
                L’AI non ha potuto creare lo schema: {aiError} Puoi riprovare oppure scegliere «Faccio da solo».
              </p>
            )}
            {notice && (
              <p role="status" className="rounded-xl bg-accent-soft px-3 py-2 text-sm font-medium text-accent">
                {notice}
              </p>
            )}
          </div>

          {showPdf ? (
            <Suspense fallback={<p className="py-10 text-center text-ink-soft">Apro il PDF…</p>}>
              <PdfSelector
                file={pdfFile}
                paragraphs={paragraphs}
                selected={selected}
                keywords={keywords}
                mode={mode}
                onToggleParagraph={toggleParagraph}
                onToggleWord={toggleWord}
                onToggleChapter={toggleChapter}
                onTogglePage={togglePage}
              />
            </Suspense>
          ) : (
            <Card className="flex flex-col gap-4 rounded-2xl">
              {pages.map(([page, items]) => (
                <fieldset key={page} className="flex flex-col gap-2">
                  {page > 0 && <legend className="mb-1 font-semibold text-ink-soft">Pagina {page}</legend>}
                  {items.map((p) => (
                    <label
                      key={p.key}
                      className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${selected.has(p.key) ? 'border-accent bg-accent-soft' : 'border-line'} ${p.isHeading ? 'font-semibold' : ''}`}
                    >
                      <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-accent" checked={selected.has(p.key)} onChange={() => toggleParagraph(p.key)} />
                      <span>{p.text}</span>
                    </label>
                  ))}
                </fieldset>
              ))}
            </Card>
          )}
        </div>
      )}

      {popupReason && (
        <UntrainedStyleModal
          reason={popupReason}
          onClose={() => setPopupReason(null)}
          onGoToExamples={() => {
            setPopupReason(null);
            navigate({ page: 'examples' });
          }}
          onAnalyzeNow={async () => {
            const profile = await styleProfileRepository.getActive();
            setPopupReason(null);
            void startAnalysis(profile);
            navigate({ page: 'style' });
          }}
          onContinueAnyway={() => {
            setPopupReason(null);
            void runGenerate();
          }}
        />
      )}
    </div>
  );
}

function UploadBox({ state, busy, onFile }: { state: UploadState; busy: boolean; onFile: (f: File) => void }) {
  const [dragOver, setDragOver] = useState(false);
  const tone =
    state.kind === 'done'
      ? 'border-solid border-accent bg-accent-soft/60'
      : state.kind === 'error'
        ? 'border-solid border-danger'
        : dragOver
          ? 'border-accent bg-surface-2'
          : 'border-line hover:bg-surface-2';

  return (
    <label
      className={`flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-4 text-center ${tone} ${busy ? 'cursor-wait' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const f = e.dataTransfer.files[0];
        if (f) onFile(f);
      }}
    >
      <input
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) onFile(f);
        }}
      />
      {state.kind === 'idle' && (
        <>
          <span className="font-semibold">Trascina qui un PDF o tocca per sceglierlo</span>
          <span className="text-sm text-ink-soft">Il PDF resta sul tuo dispositivo: all’AI arriva solo il testo che scegli.</span>
        </>
      )}
      {state.kind === 'loading' && <span className="font-semibold text-accent">{state.message}</span>}
      {state.kind === 'done' && (
        <>
          <span className="font-semibold text-accent">✓ {state.fileName}</span>
          <span className="text-sm text-ink-soft">{state.detail} · Tocca per cambiare file</span>
        </>
      )}
      {state.kind === 'error' && <span className="font-semibold text-danger">{state.message}</span>}
    </label>
  );
}
