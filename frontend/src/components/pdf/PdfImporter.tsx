/**
 * IMPORTAZIONE PDF / TESTO
 * ------------------------
 * 1. Lo studente carica un PDF (resta sul dispositivo) o incolla un testo.
 *    L'esito del caricamento compare DENTRO la casella di caricamento.
 * 2. PDF.js estrae paragrafi e posizioni, salvati in IndexedDB.
 * 3. Fase dimostrativa sul PDF vero: si scelgono paragrafi/capitoli e si
 *    evidenziano le parole chiave direttamente sulle pagine.
 * 4. Si sceglie il tipo di schema (di default quello del proprio stile) e quanto
 *    deve fare l'AI: bozza completa, oppure solo suggerimenti e lo schema lo
 *    costruisce lo studente. Se l'AI non risponde lo si dice chiaramente e lo
 *    studente può decidere di continuare a mano.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { generateSchema, isBackendConfigured } from '../../api/backend-client';
import { navigate } from '../../hooks/useHashRoute';
import { documentRepository } from '../../repositories/document-repository';
import { schemaRepository } from '../../repositories/schema-repository';
import { styleProfileRepository } from '../../repositories/style-repository';
import { createManualSchema } from '../../services/offline-draft';
import { newId } from '../../services/schema-ops';
import { Button, Card } from '../common/ui';
import { TypePicker } from '../editors/TypePicker';
import type { SelectableParagraph, SelectionMode } from './PdfSelector';

// PDF.js è pesante: il visualizzatore viene caricato solo quando serve.
const PdfSelector = lazy(() => import('./PdfSelector').then((m) => ({ default: m.PdfSelector })));

interface Paragraph extends SelectableParagraph {
  /** 0 = testo incollato (nessuna pagina). */
  page: number;
}

type UploadState =
  { kind: 'idle' } | { kind: 'loading'; message: string } | { kind: 'done'; fileName: string; detail: string } | { kind: 'error'; message: string };

// Oltre questo numero di parole il backend divide il testo in più richieste all'AI (vedi llm_client.py)
const WORDS_PER_AI_CALL = 4000;

export function PdfImporter({ documentId }: { documentId?: string }) {
  const [paragraphs, setParagraphs] = useState<Paragraph[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [keywords, setKeywords] = useState<Map<string, Set<number>>>(new Map());
  const [pdfFile, setPdfFile] = useState<Blob | null>(null);
  const [mode, setMode] = useState<SelectionMode>('paragraphs');
  const [listView, setListView] = useState(false);
  const [title, setTitle] = useState('');
  const [sourceId, setSourceId] = useState<string | undefined>(documentId);
  const [pasted, setPasted] = useState('');
  const [upload, setUpload] = useState<UploadState>({ kind: 'idle' });
  const [pasteStatus, setPasteStatus] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [schemaType, setSchemaType] = useState<string | null>(null);
  const [aiMode, setAiMode] = useState<'draft' | 'assist'>('draft');
  const [aiError, setAiError] = useState<string | null>(null);
  const selectionRef = useRef<HTMLDivElement>(null);

  /** Mostra il PDF (o l'elenco) appena caricato e ci porta lo sguardo. */
  const showDocument = (doc: { id: string; name: string; file: Blob }, items: Paragraph[]) => {
    setSourceId(doc.id);
    setTitle(doc.name.replace(/\.pdf$/i, ''));
    setPdfFile(doc.file);
    setParagraphs(items);
    setSelected(new Set());
    setKeywords(new Map());
    setMode('paragraphs');
    // Senza posizioni (PDF caricati con la versione precedente) si usa l'elenco
    setListView(!items.some((p) => p.box));
    setTimeout(() => selectionRef.current?.scrollIntoView({ block: 'start' }), 50);
  };

  // Se arriviamo da "Crea schema" su un PDF già salvato, lo riapriamo.
  useEffect(() => {
    if (!documentId) return;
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
        setUpload({ kind: 'error', message: 'Non ho trovato testo: il PDF potrebbe essere una scansione. (L’OCR arriverà con il backend.)' });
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
        { id, name: file.name, file },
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
    setSelected(new Set(parts.map((_, i) => `pasted_${i}`)));
    setKeywords(new Map());
    setPdfFile(null);
    setListView(true);
    setSourceId(undefined);
    if (!title) setTitle('Nuovo schema');
    setPasteStatus(`✅ ${parts.length} ${parts.length === 1 ? 'paragrafo pronto' : 'paragrafi pronti'}: controllali qui sotto.`);
    setTimeout(() => selectionRef.current?.scrollIntoView({ block: 'start' }), 50);
  };

  // ---------------------------------------------------------------------
  // Selezione: paragrafi, capitoli, pagine, parole chiave
  // ---------------------------------------------------------------------

  /** Seleziona (o deseleziona, se sono già tutti scelti) un gruppo di paragrafi. */
  const toggleGroup = (keys: string[]) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (keys.every((k) => next.has(k))) keys.forEach((k) => next.delete(k));
      else keys.forEach((k) => next.add(k));
      return next;
    });

  const toggleParagraph = (key: string) => toggleGroup([key]);
  const selectAll = () => setSelected(new Set(paragraphs.map((p) => p.key)));

  // La barra di selezione sparisce quando si scorre verso il basso (per vedere tutto il PDF)
  // e ricompare appena si torna un po' su.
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

  /** Capitolo = un titolo + tutti i paragrafi che lo seguono fino al titolo successivo. */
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
    // Evidenziare una parola sceglie anche il suo paragrafo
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

  // Paragrafi scelti nell'ordine del documento, con le loro parole chiave
  const chosen = useMemo(
    () =>
      paragraphs
        .filter((p) => selected.has(p.key))
        .map((p) => ({
          text: p.text,
          keywords: [...(keywords.get(p.key) ?? [])].sort((a, b) => a - b).map((i) => p.words?.[i]?.text ?? ''),
        })),
    [paragraphs, selected, keywords],
  );
  const keywordCount = chosen.reduce((n, p) => n + p.keywords.length, 0);
  const wordCount = chosen.reduce((n, p) => n + p.text.split(/\s+/).filter(Boolean).length, 0);

  // Il tipo di schema parte da quello del profilo di stile attivo
  useEffect(() => {
    void styleProfileRepository.getActive().then((p) => setSchemaType((t) => t ?? p.schemaType));
  }, []);

  const createSchema = async () => {
    if (!chosen.length || !schemaType) return;
    setBusy(true);
    setAiError(null);
    const schemaTitle = title.trim() || 'Nuovo schema';
    const profile = await styleProfileRepository.getActive();
    try {
      setNotice(
        aiMode === 'draft'
          ? 'Sto preparando la bozza nel tuo stile… (un capitolo lungo può richiedere qualche minuto)'
          : 'Sto cercando le parole da suggerirti…',
      );
      const schema = await generateSchema({
        title: schemaTitle,
        paragraphs: chosen.map((p) => p.text),
        userKeywords: chosen.map((p) => p.keywords),
        sourceDocumentId: sourceId,
        styleProfile: profile,
        schemaType,
        mode: aiMode,
      });
      await schemaRepository.create(schema, 'ai');
      navigate({ page: 'editor', schemaId: schema.id });
    } catch (err) {
      setNotice(null);
      setAiError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  /** Scelta esplicita dello studente: niente AI, lo schema si costruisce dal testo. */
  const createManually = async () => {
    if (!chosen.length || !schemaType) return;
    const profile = await styleProfileRepository.getActive();
    const schema = createManualSchema(chosen, { title: title.trim() || 'Nuovo schema', schemaType, sourceDocumentId: sourceId, styleProfileId: profile.id });
    await schemaRepository.create(schema, 'offline_draft');
    navigate({ page: 'editor', schemaId: schema.id });
  };

  // Paragrafi raggruppati per pagina (vista elenco)
  const pages = useMemo(() => {
    const map = new Map<number, Paragraph[]>();
    for (const p of paragraphs) map.set(p.page, [...(map.get(p.page) ?? []), p]);
    return [...map.entries()];
  }, [paragraphs]);

  const showPdf = !!pdfFile && !listView;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <h1 className="text-3xl font-semibold">Nuovo schema</h1>

      {!isBackendConfigured() && (
        <p className="rounded-lg border border-line bg-target px-4 py-3">
          <strong>Senza AI:</strong> il backend non è collegato. Potrai costruire lo schema a mano, con il testo accanto e le parole che evidenzi sul PDF.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">1a. Carica un PDF</h2>
          <UploadBox state={upload} busy={busy} onFile={handlePdf} />
        </Card>

        <Card className="flex flex-col gap-3">
          <h2 className="text-xl font-semibold">1b. Oppure incolla il testo</h2>
          <label htmlFor="pasted" className="text-sm text-ink-soft">
            Separa i paragrafi con una riga vuota.
          </label>
          <textarea id="pasted" value={pasted} onChange={(e) => setPasted(e.target.value)} rows={5} className="rounded-lg border border-line bg-paper p-3" />
          <Button onClick={usePasted} disabled={!pasted.trim()}>
            Usa questo testo
          </Button>
          {pasteStatus && (
            <p role="status" className="rounded-lg bg-accent-soft px-3 py-2 font-semibold">
              {pasteStatus}
            </p>
          )}
        </Card>
      </div>

      {paragraphs.length > 0 && (
        <div ref={selectionRef} className="flex scroll-mt-4 flex-col gap-4">
          {/* Barra strumenti in alto: si nasconde scorrendo verso il basso, ricompare tornando su */}
          <div
            className={`sticky top-0 z-30 flex flex-col gap-3 rounded-xl border border-line bg-surface px-4 py-3 shadow-sm transition-transform duration-200 ${barHidden ? 'pointer-events-none -translate-y-[110%]' : ''}`}
          >
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-xl font-semibold">2. Scegli cosa schematizzare</h2>
              {pdfFile && (
                <button
                  type="button"
                  onClick={() => setListView((v) => !v)}
                  className="ml-auto rounded-md px-2 py-1 text-sm font-semibold text-accent hover:bg-surface-2"
                  disabled={!paragraphs.some((p) => p.box)}
                >
                  {listView ? '📄 Mostra il PDF' : '☰ Mostra come elenco'}
                </button>
              )}
            </div>

            {showPdf && (
              <div role="radiogroup" aria-label="Cosa vuoi selezionare" className="flex flex-wrap gap-2">
                <ModeButton active={mode === 'paragraphs'} onClick={() => setMode('paragraphs')} icon="▭" label="Paragrafi e capitoli" />
                <ModeButton active={mode === 'keywords'} onClick={() => setMode('keywords')} icon="🖍" label="Parole chiave" />
              </div>
            )}
            {showPdf && (
              <p className="text-sm text-ink-soft">
                {mode === 'paragraphs'
                  ? 'Clicca sui paragrafi del PDF per sceglierli. Sui titoli trovi “📑 Seleziona capitolo”.'
                  : 'Clicca sulle parole importanti per evidenziarle: entreranno di sicuro nello schema.'}
              </p>
            )}

            <div className="flex flex-wrap items-end gap-3">
              <p className="font-semibold" aria-live="polite">
                {chosen.length} {chosen.length === 1 ? 'paragrafo' : 'paragrafi'} · {keywordCount} {keywordCount === 1 ? 'parola chiave' : 'parole chiave'}
                {wordCount > WORDS_PER_AI_CALL && (
                  <span className="block text-sm font-normal text-ink-soft">
                    {wordCount.toLocaleString('it-IT')} parole: l’AI le leggerà in {Math.ceil(wordCount / WORDS_PER_AI_CALL)} parti, può volerci qualche minuto.
                  </span>
                )}
              </p>
              <button type="button" onClick={selectAll} className="rounded-md px-2 py-1 text-sm font-semibold text-accent hover:bg-surface-2">
                {pdfFile ? 'Seleziona tutto il PDF' : 'Seleziona tutto'}
              </button>
              {chosen.length > 0 && (
                <button type="button" onClick={clearSelection} className="rounded-md px-2 py-1 text-sm text-danger hover:bg-surface-2">
                  Annulla selezione
                </button>
              )}
              <label className="ml-auto flex min-w-56 flex-1 flex-col gap-1 sm:max-w-sm">
                <span className="text-sm font-semibold">Titolo dello schema</span>
                <input value={title} onChange={(e) => setTitle(e.target.value)} className="rounded-lg border border-line bg-paper px-3 py-2" />
              </label>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-sm font-semibold">Tipo di schema</span>
                {schemaType && <TypePicker id="new-schema-type" value={schemaType} onChange={setSchemaType} />}
              </label>
              <div role="radiogroup" aria-label="Quanto deve fare l'AI" className="flex flex-wrap gap-2">
                <ModeButton active={aiMode === 'draft'} onClick={() => setAiMode('draft')} icon="✨" label="Bozza completa" />
                {/* Modalità "assistenza alla costruzione": per ora visibile ma non attiva, va discussa nel gruppo prima di provarla */}
                <ModeButton active={false} onClick={() => undefined} icon="🖍" label="Suggerimenti, costruisco io (presto)" disabled />
              </div>
              <Button variant="primary" className="ml-auto" onClick={createSchema} disabled={busy || chosen.length === 0 || !isBackendConfigured()}>
                {busy ? 'Ci sto lavorando…' : 'Crea lo schema →'}
              </Button>
              <Button onClick={createManually} disabled={busy || chosen.length === 0}>
                Faccio da solo, senza AI
              </Button>
            </div>
            {aiError && (
              <p role="alert" className="rounded-lg border border-danger px-3 py-2 text-danger">
                L’AI non ha potuto creare lo schema: {aiError} Puoi riprovare, oppure scegliere «Faccio da solo, senza AI».
              </p>
            )}
            {notice && (
              <p role="status" className="rounded-lg bg-accent-soft px-3 py-2">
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
            <Card className="flex flex-col gap-4">
              {pages.map(([page, items]) => (
                <fieldset key={page} className="flex flex-col gap-2">
                  {page > 0 && <legend className="mb-1 font-semibold text-ink-soft">Pagina {page}</legend>}
                  {items.map((p) => (
                    <label
                      key={p.key}
                      className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${selected.has(p.key) ? 'border-accent bg-accent-soft' : 'border-line'} ${p.isHeading ? 'font-semibold' : ''}`}
                    >
                      <input
                        type="checkbox"
                        className="mt-1.5 h-5 w-5 shrink-0 accent-accent"
                        checked={selected.has(p.key)}
                        onChange={() => toggleParagraph(p.key)}
                      />
                      <span>{p.text}</span>
                    </label>
                  ))}
                </fieldset>
              ))}
            </Card>
          )}
        </div>
      )}
    </div>
  );
}

function ModeButton({ active, onClick, icon, label, disabled }: { active: boolean; onClick: () => void; icon: string; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      disabled={disabled}
      title={disabled ? 'Non ancora disponibile: ne stiamo discutendo nel gruppo' : undefined}
      onClick={onClick}
      className={`rounded-lg border-2 px-4 py-2 font-semibold disabled:cursor-not-allowed disabled:opacity-50 ${active ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface text-ink hover:bg-surface-2'}`}
    >
      <span aria-hidden="true">{icon}</span> {label}
    </button>
  );
}

/** Casella di caricamento: mostra al suo interno l'esito (in corso, fatto, errore). */
function UploadBox({ state, busy, onFile }: { state: UploadState; busy: boolean; onFile: (f: File) => void }) {
  const [dragOver, setDragOver] = useState(false);
  const tone =
    state.kind === 'done'
      ? 'border-solid border-accent bg-accent-soft'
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
        if (f && !busy) onFile(f);
      }}
    >
      <div role="status" aria-live="polite" className="flex flex-col items-center gap-2">
        {state.kind === 'idle' && (
          <>
            <span className="text-3xl" aria-hidden="true">
              📄
            </span>
            <span className="font-semibold">Scegli un PDF o trascinalo qui</span>
            <span className="text-sm text-ink-soft">Il file resta sul tuo dispositivo</span>
          </>
        )}
        {state.kind === 'loading' && (
          <>
            <span className="h-9 w-9 animate-spin rounded-full border-4 border-line border-t-accent" aria-hidden="true" />
            <span className="font-semibold">{state.message}</span>
          </>
        )}
        {state.kind === 'done' && (
          <>
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-accent text-xl font-bold text-accent-ink" aria-hidden="true">
              ✓
            </span>
            <span className="text-lg font-semibold">PDF caricato!</span>
            <span className="break-all">{state.fileName}</span>
            <span className="text-sm text-ink-soft">{state.detail}</span>
            <span className="font-semibold text-accent">Ora scegli i paragrafi qui sotto ↓</span>
            <span className="text-sm text-ink-soft underline">Carica un altro PDF</span>
          </>
        )}
        {state.kind === 'error' && (
          <>
            <span className="text-3xl" aria-hidden="true">
              ⚠️
            </span>
            <span className="font-semibold text-danger">{state.message}</span>
            <span className="text-sm text-ink-soft underline">Prova con un altro file</span>
          </>
        )}
      </div>
      <input
        type="file"
        accept="application/pdf"
        className="sr-only"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = '';
        }}
      />
    </label>
  );
}
