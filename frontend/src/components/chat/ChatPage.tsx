/**
 * CHAT PER CREARE UNO SCHEMA (pagina principale)
 * ----------------------------------------------
 * - Mostra un avviso gentile se lo studente non ha ancora caricato 3–5 schemi nello stile.
 * - Riconosce automaticamente la materia tra quelle esistenti (sempre modificabile a mano).
 * - Se lo stile non è ancora allenato, apre il pop-up prima di generare ("3–5 schemi").
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type DragEvent, type RefObject } from 'react';
import { extractTextFromImages, isBackendConfigured } from '../../api/backend-client';
import { getSchemaType } from '../../domain/catalog';
import { getStyleReadiness, type StyleReadiness } from '../../domain/style-dna';
import type { AppMessage, ChatMessage } from '../../domain/conversation';
import type { StudySchema } from '../../domain/study-schema';
import { useChat } from '../../hooks/useChat';
import { navigate } from '../../hooks/useHashRoute';
import { useSettings } from '../../hooks/useSettings';
import { useStyleAnalysis } from '../../hooks/useStyleAnalysis';
import { conversationRepository } from '../../repositories/conversation-repository';
import { schemaRepository } from '../../repositories/schema-repository';
import { styleProfileRepository } from '../../repositories/style-repository';
import { subjectRepository } from '../../repositories/subject-repository';
import { suggestSubject } from '../../services/auto-subject';
import { checkLastWord, shouldTriggerLiveCorrect, type LiveFix } from '../../services/auto-correct';
import { SAMPLE_TEXTS } from '../../services/chat-request';
import { setPendingPdf } from '../../services/pending-pdf';
import { IconClose, IconFileText, IconImage, IconPaperclip, IconSend, IconSpark } from '../common/Icons';
import { countTextWords, LongGraphicWarning, shouldWarnLongGraphic } from '../common/LongGraphicWarning';
import { MariaMascot, useMascotMode } from '../common/MariaMascot';
import { SubjectPicker } from '../common/SubjectPicker';
import { Button } from '../common/ui';
import { UntrainedStyleModal } from '../common/UntrainedStyleModal';
import { SchemaView } from '../editors/SchemaView';
import { LazyPreview } from '../library/TypeGallery';

export function ChatPage({ conversationId }: { conversationId?: string }) {
  const conversation = useLiveQuery(
    async () => (conversationId ? ((await conversationRepository.get(conversationId)) ?? null) : undefined),
    [conversationId],
  );
  const activeProfile = useLiveQuery(() => styleProfileRepository.getActiveReadOnly(), []);
  const recentChats = useLiveQuery(() => conversationRepository.list(), []) ?? [];
  const deletedMatch = useLiveQuery(
    async () => (conversationId && conversation === null ? (await conversationRepository.listDeleted()).some((c) => c.id === conversationId) : false),
    [conversationId, conversation],
  );
  const { startAnalysis } = useStyleAnalysis();
  const { pick } = useMascotMode();
  const messages = conversation?.messages ?? [];
  const bottom = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');

  const readiness: StyleReadiness = activeProfile ? getStyleReadiness(activeProfile) : 'ready';

  const shape = messages.map((m) => (m.role === 'app' ? m.status : 's')).join();
  useEffect(() => {
    const toBottom = () => bottom.current?.scrollIntoView?.({ block: 'end' });
    toBottom();
    const timers = [400, 1200].map((ms) => setTimeout(toBottom, ms));
    return () => timers.forEach(clearTimeout);
  }, [shape]);
  const loading = !!conversationId && conversation === undefined;

  const trySample = (sample: string) => {
    setText(sample);
    composer.current?.focus();
  };

  const lastSchemaId = [...messages].reverse().find((m): m is AppMessage => m.role === 'app' && m.status === 'done' && !!m.schemaId)?.schemaId;
  const lastSchema = useLiveQuery(async () => (lastSchemaId ? ((await schemaRepository.get(lastSchemaId)) ?? null) : null), [lastSchemaId]);

  return (
    <div className="mx-auto flex min-h-[calc(100vh-5.5rem)] max-w-4xl flex-col gap-5">
      {/* Avviso gentile: ricorda di caricare 3–5 schemi o analizzarli se già caricati */}
      {readiness !== 'ready' && activeProfile && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-target px-4 py-3 text-sm">
          <p className="font-medium text-question">
            {readiness === 'needs_analysis' ? (
              <>
                <strong>Schemi caricati, manca l’analisi:</strong> fai analizzare le tue coppie all’IA per risultati fedeli al tuo stile.
              </>
            ) : (
              <>
                <strong>Ricorda di caricare 3–5 tuoi schemi:</strong> marIA genera risultati molto più fedeli quando conosce il tuo stile.
              </>
            )}
          </p>
          {readiness === 'needs_analysis' ? (
            <Button
              variant="primary"
              className="min-h-9 px-3.5 py-1.5 text-sm"
              onClick={() => {
                void startAnalysis(activeProfile);
                navigate({ page: 'style' });
              }}
            >
              Analizza ora →
            </Button>
          ) : (
            <Button variant="primary" className="min-h-9 px-3.5 py-1.5 text-sm" onClick={() => navigate({ page: 'examples' })}>
              Carica ora →
            </Button>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex-1" />
      ) : messages.length === 0 ? (
        <section className="flex flex-1 flex-col items-center justify-center gap-4 py-8 text-center">
          {conversation === null && (
            <p className="rounded-xl bg-surface-2 px-4 py-2 text-sm text-ink-soft">
              {deletedMatch ? (
                <>
                  Questa conversazione è stata spostata nel Cestino.{' '}
                  <button type="button" className="font-semibold text-accent underline" onClick={() => navigate({ page: 'trash' })}>
                    Apri il Cestino
                  </button>
                </>
              ) : (
                'Questa conversazione non esiste più.'
              )}
            </p>
          )}
          <MariaMascot mood={readiness !== 'ready' ? 'affamata' : 'base'} size="xl" animate="float" />
          <h1 className="text-3xl font-bold md:text-4xl">
            {pick('marIA ha fame di appunti!', 'Cosa vuoi schematizzare oggi?')}
          </h1>
          <p className="max-w-xl text-base text-ink-soft md:text-lg">
            Incolla i tuoi appunti, trascina un PDF o carica la foto di un libro qui sotto. La materia viene riconosciuta in automatico e puoi sempre cambiarla.
          </p>
          <div className="flex flex-wrap justify-center gap-2.5 pt-1">
            {SAMPLE_TEXTS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => trySample(s.text)}
                className="rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium hover:bg-surface-2"
              >
                Prova con: {s.label}
              </button>
            ))}
          </div>
          {recentChats.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-xs text-ink-soft">
              <span className="font-semibold">Riprendi una chat:</span>
              {recentChats.slice(0, 3).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => navigate({ page: 'chat', conversationId: c.id })}
                  className="max-w-48 truncate rounded-full border border-line bg-paper px-3 py-1 font-medium text-ink hover:border-accent hover:text-accent"
                >
                  {c.title}
                </button>
              ))}
              {recentChats.length > 3 && (
                <button
                  type="button"
                  onClick={() => navigate({ page: 'library', tab: 'chat' })}
                  className="font-semibold text-accent hover:underline"
                >
                  Tutte ({recentChats.length}) →
                </button>
              )}
            </div>
          )}
        </section>
      ) : (
        <section aria-label="Conversazione" aria-live="polite" className="flex flex-1 flex-col gap-4 pt-2">
          <h1 className="sr-only">{conversation?.title ?? 'Nuovo schema'}</h1>
          {messages.map((m) =>
            m.role === 'student' ? <StudentBubble key={m.id} message={m} /> : <AppReply key={m.id} conversationId={conversationId!} message={m} />,
          )}
        </section>
      )}
      <Composer
        text={text}
        setText={setText}
        textarea={composer}
        conversationId={conversation ? conversation.id : undefined}
        appendTarget={lastSchema ? { id: lastSchema.id, title: lastSchema.title } : undefined}
      />
      <div ref={bottom} />
    </div>
  );
}

function StudentBubble({ message }: { message: Extract<ChatMessage, { role: 'student' }> }) {
  const shown = message.text.length > 400 ? `${message.text.slice(0, 400)}…` : message.text;
  return (
    <div className="ml-auto flex max-w-[85%] flex-col gap-2 rounded-2xl rounded-br-md bg-accent-soft px-4 py-3">
      {message.fileName && <span className="font-semibold text-accent">{message.fileName}</span>}
      {shown && <p className="whitespace-pre-line">{shown}</p>}
    </div>
  );
}

function WorkingBubble({ progress }: { progress?: string }) {
  const { pick } = useMascotMode();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), 14_000);
    return () => window.clearTimeout(t);
  }, []);
  return (
    <div className="flex max-w-[85%] flex-col gap-1 rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3">
      <div className="flex items-center gap-3">
        <MariaMascot
          mood="mastica"
          size="sm"
          fallback={<span aria-hidden="true" className="h-3 w-3 shrink-0 animate-pulse rounded-full bg-accent" />}
        />
        <span className="font-medium">
          {progress ?? pick('marIA sta masticando i tuoi appunti… ci vorrà ancora qualche secondo!', 'Preparo lo schema…')}
        </span>
      </div>
      {slow && <p className="pl-6 text-xs text-ink-soft">Il server si sta svegliando o sta elaborando con calma: resisti qualche secondo…</p>}
    </div>
  );
}

function AppReply({ conversationId, message }: { conversationId: string; message: AppMessage }) {
  const { retry, buildByHand } = useChat();
  const { pick } = useMascotMode();
  const subject = useLiveQuery(async () => (message.request.subjectId ? subjectRepository.get(message.request.subjectId) : undefined), [message.request.subjectId]);
  const record = useLiveQuery(async () => (message.schemaId ? ((await schemaRepository.get(message.schemaId)) ?? null) : undefined), [message.schemaId]);

  if (message.status === 'working') {
    return <WorkingBubble progress={message.progress} />;
  }
  if (message.status === 'error') {
    return (
      <div className="flex max-w-[85%] items-start gap-3 rounded-2xl rounded-bl-md border border-danger bg-surface px-4 py-3">
        <MariaMascot mood="affamata" size="sm" />
        <div className="flex flex-1 flex-col gap-3">
          <p>
            <strong className="text-danger">{pick('Ops! A marIA è andato di traverso qualcosa.', 'Lo schema non è stato preparato.')}</strong> {message.error}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void retry(conversationId, message.id)}>Riprova</Button>
            {message.prepared && (
              <Button
                onClick={async () => {
                  const id = await buildByHand(conversationId, message.id);
                  if (id) navigate({ page: 'editor', schemaId: id });
                }}
              >
                Costruiscilo a mano
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }
  if (record === undefined) return null;
  if (record === null) {
    return (
      <p className="max-w-[85%] rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3 text-ink-soft">
        Lo schema creato qui è stato eliminato dalla libreria.
      </p>
    );
  }
  const schema = record.current;
  return (
    <article className="flex w-full max-w-2xl flex-col gap-3 rounded-2xl rounded-bl-md border border-line bg-surface p-4 shadow-sm">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-xl font-semibold">{schema.title}</h2>
        <span className="text-sm text-ink-soft">
          {getSchemaType(schema.schemaType).name} · {schema.elements.length} elementi
        </span>
        {subject && (
          <span className="flex items-center gap-1.5 text-sm">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: subject.color }} />
            {subject.name}
          </span>
        )}
      </header>
      <div className="rounded-xl bg-paper p-2">
        <SchemaPreview schema={schema} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="primary" onClick={() => navigate({ page: 'editor', schemaId: schema.id })}>
          Apri e modifica
        </Button>
        <div className="flex items-center gap-2 text-sm text-ink-soft">
          {record.origin === 'ai' && <MariaMascot mood="entusiasta" size="xs" />}
          <span>
            {record.origin === 'ai'
              ? pick('marIA è sazia! Proposta pronta da rifinire', 'Proposta pronta da rifinire')
              : 'Da costruire a mano, con il testo accanto'}
            {subject ? ` · salvato in ${subject.name}` : ''}.
          </span>
        </div>
      </div>
    </article>
  );
}

export function SchemaPreview({ schema, height = 220 }: { schema: StudySchema; height?: number }) {
  const type = getSchemaType(schema.schemaType);
  return (
    <LazyPreview label={`Anteprima dello schema ${schema.title}`} height={height}>
      {type.editor === 'table' ? (
        <div style={{ width: '160%', transform: 'scale(0.625)', transformOrigin: 'top left' }}>
          <SchemaView schema={schema} readOnly />
        </div>
      ) : (
        <SchemaView schema={schema} readOnly canvasHeight={height} />
      )}
    </LazyPreview>
  );
}

function Composer({
  text,
  setText,
  textarea,
  conversationId,
  appendTarget,
}: {
  text: string;
  setText: (t: string) => void;
  textarea: RefObject<HTMLTextAreaElement>;
  conversationId?: string;
  appendTarget?: { id: string; title: string };
}) {
  const { send } = useChat();
  const { startAnalysis } = useStyleAnalysis();
  const { settings, updateSettings } = useSettings();
  const { pick } = useMascotMode();
  const profiles = useLiveQuery(() => styleProfileRepository.list(), []) ?? [];
  const subjects = useLiveQuery(() => subjectRepository.list(), []) ?? [];
  const schemas = useLiveQuery(() => schemaRepository.list(), []) ?? [];
  const [activeProfile, setActiveProfile] = useState<string | undefined>();
  const [subjectId, setSubjectId] = useState<string | undefined>(settings.lastSubjectId);
  const [manualSubject, setManualSubject] = useState(false);
  const [autoDetected, setAutoDetected] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [pdfPages, setPdfPages] = useState<number | undefined>(undefined);
  const [fileError, setFileError] = useState<string | null>(null);
  const [transcribingPhotos, setTranscribingPhotos] = useState(false);
  const [photoNotice, setPhotoNotice] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [popupReason, setPopupReason] = useState<'empty' | 'needs_analysis' | null>(null);
  const [lastFix, setLastFix] = useState<LiveFix | null>(null);
  const [appendMode, setAppendMode] = useState(true);
  const fileInput = useRef<HTMLInputElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);

  const liveCorrect = settings.autoCorrect ?? true;

  const correctLastChatWord = async (value: string, caret: number) => {
    const fix = await checkLastWord(value, caret);
    if (!fix) return;
    const ta = textarea.current;
    if (!ta || ta.value.slice(fix.at, fix.at + fix.before.length) !== fix.before) return;
    const next = ta.value.slice(0, fix.at) + fix.after + ta.value.slice(fix.at + fix.before.length);
    const delta = fix.after.length - fix.before.length;
    const caretNow = ta.selectionStart;
    setText(next);
    setLastFix(fix);
    requestAnimationFrame(() => ta.setSelectionRange(caretNow + delta, caretNow + delta));
  };

  const undoLastFix = () => {
    if (!lastFix) return;
    const { at, before, after } = lastFix;
    if (text.slice(at, at + after.length) === after) setText(text.slice(0, at) + before + text.slice(at + after.length));
    setLastFix(null);
  };

  useEffect(() => {
    void styleProfileRepository.getActive().then((p) => setActiveProfile(p.id));
  }, []);

  useEffect(() => {
    if (!manualSubject && !autoDetected) setSubjectId(settings.lastSubjectId);
  }, [settings.lastSubjectId, manualSubject, autoDetected]);

  // Riconoscimento automatico della materia mentre si incolla testo o si allega un PDF
  useEffect(() => {
    if (manualSubject) return;
    if (!text.trim() && !file) {
      setAutoDetected(false);
      return;
    }
    const guessed = suggestSubject({ text, fileName: file?.name }, subjects, schemas);
    if (guessed) {
      setSubjectId(guessed);
      setAutoDetected(true);
    }
  }, [text, file, subjects, schemas, manualSubject]);

  const isImageFile = (f: File) =>
    ['image/png', 'image/jpeg', 'image/webp'].includes(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name);
  const isPdfFile = (f: File) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');

  const attach = (f: File | undefined) => {
    if (!f) return;
    if (!isPdfFile(f)) {
      setFileError('Si possono allegare solo file PDF o foto di libri (PNG, JPG, WebP).');
      return;
    }
    setFileError(null);
    setPhotoNotice(null);
    setFile(f);
  };

  const attachPhotos = async (incoming: File[]) => {
    const valid = incoming.filter(isImageFile);
    if (valid.length === 0) {
      setFileError('Carica solo foto PNG, JPG o WebP.');
      return;
    }
    if (!isBackendConfigured()) {
      setFileError('Il server dell’app non è collegato: per trasformare le foto in testo serve l’AI.');
      return;
    }
    setFileError(null);
    setPhotoNotice(null);
    setFile(null);
    setTranscribingPhotos(true);
    try {
      const result = await extractTextFromImages(valid);
      const body = result.text.trim();
      const title = result.title.trim();
      const withTitle =
        title && !body.toLowerCase().startsWith(title.toLowerCase()) ? `${title}\n\n${body}` : body;
      const merged = text.trim() ? `${text.trim()}\n\n${withTitle}` : withTitle;
      setText(merged);
      setPhotoNotice(
        `Testo trascritto da ${result.pages === 1 ? '1 foto' : `${result.pages} foto`} — controllalo o modificalo prima di creare lo schema.`,
      );
      requestAnimationFrame(() => textarea.current?.focus());
    } catch (err) {
      setFileError((err as Error).message);
    } finally {
      setTranscribingPhotos(false);
    }
  };

  const canSend = !transcribingPhotos && (text.trim() !== '' || file !== null) && !!(activeProfile ?? profiles[0]?.id);
  const effectiveProfileId = activeProfile ?? profiles[0]?.id;

  // Conta velocemente le pagine di un PDF allegato per avvisare se lo stile attivo è una mappa/grafico
  useEffect(() => {
    if (!file) {
      setPdfPages(undefined);
      return;
    }
    let cancelled = false;
    void import('../../services/pdf-extractor')
      .then(({ loadPdf }) => loadPdf(file))
      .then(async (loaded) => {
        if (!cancelled) setPdfPages(loaded.doc.numPages);
        await loaded.destroy();
      })
      .catch(() => {
        if (!cancelled) setPdfPages(undefined);
      });
    return () => {
      cancelled = true;
    };
  }, [file]);

  const targetSchemaType =
    (appendTarget && appendMode ? schemas.find((s) => s.id === appendTarget.id)?.current.schemaType : undefined) ??
    profiles.find((p) => p.id === effectiveProfileId)?.schemaType;
  const textWords = countTextWords(text);
  const showGraphicWarning = shouldWarnLongGraphic({
    schemaType: targetSchemaType,
    pages: pdfPages,
    words: textWords,
    forcePdf: !!file && pdfPages === undefined && file.size > 150_000,
  });

  const doSend = (overrideProfileId?: string) => {
    const pid = overrideProfileId ?? effectiveProfileId;
    if (!canSend || !pid) return;
    const appendToSchemaId = appendTarget && appendMode ? appendTarget.id : undefined;
    const sent = send({ text, file: file ?? undefined, subjectId, styleProfileId: pid, appendToSchemaId }, conversationId);
    setText('');
    setFile(null);
    setPhotoNotice(null);
    setLastFix(null);
    setManualSubject(false);
    setAutoDetected(false);
    if (!conversationId) void sent.then((id) => navigate({ page: 'chat', conversationId: id }));
  };

  const handleSubmit = () => {
    if (!canSend || !effectiveProfileId) return;
    const prof = profiles.find((p) => p.id === effectiveProfileId);
    const r = prof ? getStyleReadiness(prof) : 'ready';
    if (r !== 'ready') {
      setPopupReason(r);
      return;
    }
    doSend();
  };

  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const dropped = Array.from(e.dataTransfer.files);
    if (dropped.length === 0) return;
    const images = dropped.filter(isImageFile);
    if (images.length > 0) {
      void attachPhotos(images);
      return;
    }
    attach(dropped[0]);
  };

  return (
    <div className="flex flex-col gap-2 bg-paper pb-2 sm:sticky sm:bottom-0 sm:pb-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSubmit();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={`flex flex-col gap-2 rounded-2xl border bg-surface p-3.5 shadow-sm ${over ? 'border-accent ring-2 ring-accent/30' : 'border-line'}`}
      >
        <label htmlFor="chat-text" className="sr-only">
          Testo da schematizzare
        </label>
        {appendTarget && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-paper px-3 py-2 text-xs">
            <span className="font-semibold text-ink-soft">Dove vuoi mettere i nuovi appunti?</span>
            <button
              type="button"
              onClick={() => setAppendMode(true)}
              className={`rounded-full px-3 py-1 font-semibold ${appendMode ? 'bg-accent text-accent-ink' : 'border border-line bg-surface text-ink-soft hover:text-ink'}`}
            >
              ＋ Integra in «{appendTarget.title}»
            </button>
            <button
              type="button"
              onClick={() => setAppendMode(false)}
              className={`rounded-full px-3 py-1 font-semibold ${!appendMode ? 'bg-accent text-accent-ink' : 'border border-line bg-surface text-ink-soft hover:text-ink'}`}
            >
              Nuovo schema separato
            </button>
          </div>
        )}
        <textarea
          id="chat-text"
          ref={textarea}
          value={text}
          onChange={(e) => {
            const value = e.target.value;
            const caret = e.target.selectionStart;
            const prev = text;
            setText(value);
            setLastFix(null);
            if (liveCorrect && shouldTriggerLiveCorrect(prev, value, caret)) void correctLastChatWord(value, caret);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          spellCheck={settings.spellcheck}
          autoCorrect={settings.spellcheck ? 'on' : 'off'}
          lang="it"
          rows={3}
          placeholder={file ? 'Titolo dello schema (facoltativo)…' : 'Incolla qui un testo, allega un PDF o carica la foto di un libro da schematizzare…'}
          className="max-h-72 min-h-20 resize-y rounded-lg bg-transparent px-2 py-1 outline-none"
        />
        {transcribingPhotos && (
          <div role="status" aria-live="polite" className="flex items-center gap-2.5 self-start rounded-xl bg-accent-soft px-3.5 py-2 text-sm font-medium text-accent">
            <MariaMascot mood="mastica" size="xs" fallback={<span aria-hidden="true" className="h-2.5 w-2.5 animate-pulse rounded-full bg-accent" />} />
            <span>{pick('marIA sta leggendo la foto del libro…', 'Trascrivo il testo dalla foto…')}</span>
          </div>
        )}
        {photoNotice && !transcribingPhotos && (
          <div className="flex items-center gap-2 self-start rounded-full bg-accent-soft px-3.5 py-1 text-xs font-medium text-accent">
            <span>✓ {photoNotice}</span>
            <button type="button" aria-label="Chiudi avviso foto" onClick={() => setPhotoNotice(null)} className="rounded-full p-0.5 hover:bg-surface">
              <IconClose size={13} />
            </button>
          </div>
        )}
        {lastFix && (
          <div className="flex items-center gap-2 self-start rounded-full bg-accent-soft px-3 py-1 text-xs">
            <span>
              Corretto: <s className="text-ink-soft">{lastFix.before}</s> → <strong>{lastFix.after}</strong>
            </span>
            <button type="button" onClick={undoLastFix} className="font-semibold underline">
              annulla
            </button>
          </div>
        )}
        {file && (
          <div className="flex flex-wrap items-center gap-2 self-start">
            <div className="flex items-center gap-2 rounded-full bg-accent-soft px-3.5 py-1 text-sm font-medium text-accent">
              <span>{file.name}</span>
              <button type="button" aria-label={`Togli ${file.name}`} onClick={() => setFile(null)} className="rounded-full p-0.5 hover:bg-surface">
                <IconClose size={14} />
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                setPendingPdf(file);
                navigate({ page: 'import' });
              }}
              className="rounded-full border border-accent/50 bg-surface px-3 py-1 text-xs font-semibold text-accent hover:bg-accent-soft"
            >
              Scegli solo alcune pagine →
            </button>
          </div>
        )}
        {showGraphicWarning && targetSchemaType && (
          <LongGraphicWarning
            schemaType={targetSchemaType}
            pages={pdfPages}
            words={textWords || undefined}
            context={appendTarget && appendMode ? 'append' : 'create'}
            action={
              file ? (
                <button
                  type="button"
                  onClick={() => {
                    setPendingPdf(file);
                    navigate({ page: 'import' });
                  }}
                  className="shrink-0 rounded-lg border border-amber-600/40 bg-surface px-3 py-1.5 text-xs font-bold text-question hover:bg-surface-2"
                >
                  Scegli solo alcune pagine →
                </button>
              ) : undefined
            }
          />
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
          <Button className="min-h-10 rounded-full px-3.5 py-1.5 text-sm" disabled={transcribingPhotos} onClick={() => fileInput.current?.click()}>
            <IconPaperclip size={15} /> Allega PDF
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            aria-label="PDF da schematizzare"
            onChange={(e) => {
              attach(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <Button className="min-h-10 rounded-full px-3.5 py-1.5 text-sm" disabled={transcribingPhotos} onClick={() => photoInput.current?.click()}>
            <IconImage size={15} /> Allega foto
          </Button>
          <input
            ref={photoInput}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            className="hidden"
            aria-label="Foto di un libro da schematizzare"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (files.length > 0) void attachPhotos(files);
            }}
          />
          <div className="flex items-center gap-1.5">
            <SubjectPicker
              id="chat-subject"
              label="Materia del nuovo schema"
              value={subjectId}
              onChange={(id) => {
                setSubjectId(id);
                setManualSubject(true);
                setAutoDetected(false);
                updateSettings({ lastSubjectId: id });
              }}
            />
            {autoDetected && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent">auto</span>}
          </div>
          <div className="flex min-w-0 flex-1 basis-48 items-center gap-1.5 rounded-full border border-accent/50 bg-accent-soft/60 px-3 py-1 sm:ml-auto sm:flex-none sm:basis-auto">
            <IconSpark size={14} className="shrink-0 text-accent" />
            <select
              aria-label="Il tuo stile"
              value={activeProfile ?? ''}
              onChange={async (e) => {
                setActiveProfile(e.target.value);
                await styleProfileRepository.setActive(e.target.value);
              }}
              className="min-h-8 min-w-0 flex-1 bg-transparent text-sm font-semibold text-accent outline-none"
            >
              {profiles.map((p) => (
                <option key={p.id} value={p.id} className="bg-surface text-ink">
                  {p.name} ({getSchemaType(p.schemaType).name})
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Crea lo schema"
            title="Crea lo schema (Ctrl+Invio)"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-accent-ink hover:opacity-90 disabled:opacity-40"
          >
            <IconSend size={18} />
          </button>
        </div>
      </form>
      {fileError && <p className="text-sm text-danger">{fileError}</p>}
      <div className="flex flex-wrap items-center justify-center gap-3 text-sm text-ink-soft">
        <button
          type="button"
          onClick={() => {
            if (file) setPendingPdf(file);
            navigate({ page: 'import' });
          }}
          className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1.5 font-semibold text-accent shadow-xs hover:bg-accent-soft"
        >
          <IconFileText size={15} /> Scegli solo alcune pagine o paragrafi da un PDF
        </button>
        <span className="hidden text-xs sm:inline">Ctrl+Invio per inviare</span>
      </div>

      {popupReason && (() => {
        const currentProf = profiles.find((p) => p.id === effectiveProfileId);
        const readyAlt = profiles.find((p) => p.id !== effectiveProfileId && getStyleReadiness(p) === 'ready');
        return (
          <UntrainedStyleModal
            reason={popupReason}
            activeStyleName={currentProf?.name}
            readyAlternative={readyAlt ? { id: readyAlt.id, name: readyAlt.name } : undefined}
            onUseAlternative={async (id) => {
              setPopupReason(null);
              setActiveProfile(id);
              await styleProfileRepository.setActive(id);
              doSend(id);
            }}
            onClose={() => setPopupReason(null)}
            onGoToExamples={() => {
              setPopupReason(null);
              navigate({ page: 'examples' });
            }}
            onAnalyzeNow={() => {
              setPopupReason(null);
              if (currentProf) void startAnalysis(currentProf);
              navigate({ page: 'style' });
            }}
            onContinueAnyway={() => {
              setPopupReason(null);
              doSend();
            }}
          />
        );
      })()}
    </div>
  );
}
