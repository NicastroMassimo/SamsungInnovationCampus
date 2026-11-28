/**
 * CHAT PER CREARE UNO SCHEMA (pagina principale)
 * ----------------------------------------------
 * - Mostra un avviso gentile se lo studente non ha ancora caricato 3–5 schemi nello stile.
 * - Riconosce automaticamente la materia tra quelle esistenti (sempre modificabile a mano).
 * - Se lo stile non è ancora allenato, apre il pop-up prima di generare ("3–5 schemi").
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type DragEvent, type RefObject } from 'react';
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
import { SAMPLE_TEXTS } from '../../services/chat-request';
import { IconClose, IconPaperclip, IconSend, IconSpark } from '../common/Icons';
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
  const activeProfile = useLiveQuery(() => styleProfileRepository.getActive(), []);
  const { startAnalysis } = useStyleAnalysis();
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
              Questa conversazione è stata spostata nel Cestino.{' '}
              <button type="button" className="font-semibold text-accent underline" onClick={() => navigate({ page: 'trash' })}>
                Apri il Cestino
              </button>
            </p>
          )}
          <h1 className="text-3xl font-bold md:text-4xl">Cosa vuoi schematizzare oggi?</h1>
          <p className="max-w-xl text-base text-ink-soft md:text-lg">
            Incolla i tuoi appunti o trascina un PDF qui sotto. La materia viene riconosciuta in automatico e puoi sempre cambiarla.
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
        </section>
      ) : (
        <section aria-label="Conversazione" aria-live="polite" className="flex flex-1 flex-col gap-4 pt-2">
          <h1 className="sr-only">{conversation?.title ?? 'Nuovo schema'}</h1>
          {messages.map((m) =>
            m.role === 'student' ? <StudentBubble key={m.id} message={m} /> : <AppReply key={m.id} conversationId={conversationId!} message={m} />,
          )}
        </section>
      )}
      <Composer text={text} setText={setText} textarea={composer} conversationId={conversation ? conversation.id : undefined} />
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

function AppReply({ conversationId, message }: { conversationId: string; message: AppMessage }) {
  const { retry, buildByHand } = useChat();
  const subject = useLiveQuery(async () => (message.request.subjectId ? subjectRepository.get(message.request.subjectId) : undefined), [message.request.subjectId]);
  const record = useLiveQuery(async () => (message.schemaId ? ((await schemaRepository.get(message.schemaId)) ?? null) : undefined), [message.schemaId]);

  if (message.status === 'working') {
    return (
      <div className="flex max-w-[85%] items-center gap-3 rounded-2xl rounded-bl-md border border-line bg-surface px-4 py-3">
        <span aria-hidden="true" className="h-3 w-3 animate-pulse rounded-full bg-accent" />
        <span>{message.progress ?? 'Preparo lo schema…'}</span>
      </div>
    );
  }
  if (message.status === 'error') {
    return (
      <div className="flex max-w-[85%] flex-col gap-3 rounded-2xl rounded-bl-md border border-danger bg-surface px-4 py-3">
        <p>
          <strong className="text-danger">Lo schema non è stato preparato.</strong> {message.error}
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
        <span className="text-sm text-ink-soft">
          {record.origin === 'ai' ? 'Proposta pronta da rifinire' : 'Da costruire a mano, con il testo accanto'}
          {subject ? ` · salvato in ${subject.name}` : ''}.
        </span>
      </div>
    </article>
  );
}

function SchemaPreview({ schema }: { schema: StudySchema }) {
  const type = getSchemaType(schema.schemaType);
  return (
    <LazyPreview label={`Anteprima dello schema ${schema.title}`}>
      {type.editor === 'table' ? (
        <div style={{ width: '160%', transform: 'scale(0.625)', transformOrigin: 'top left' }}>
          <SchemaView schema={schema} readOnly />
        </div>
      ) : (
        <SchemaView schema={schema} readOnly canvasHeight={220} />
      )}
    </LazyPreview>
  );
}

function Composer({
  text,
  setText,
  textarea,
  conversationId,
}: {
  text: string;
  setText: (t: string) => void;
  textarea: RefObject<HTMLTextAreaElement>;
  conversationId?: string;
}) {
  const { send } = useChat();
  const { startAnalysis } = useStyleAnalysis();
  const { settings, updateSettings } = useSettings();
  const profiles = useLiveQuery(() => styleProfileRepository.list(), []) ?? [];
  const subjects = useLiveQuery(() => subjectRepository.list(), []) ?? [];
  const schemas = useLiveQuery(() => schemaRepository.list(), []) ?? [];
  const [activeProfile, setActiveProfile] = useState<string | undefined>();
  const [subjectId, setSubjectId] = useState<string | undefined>(settings.lastSubjectId);
  const [manualSubject, setManualSubject] = useState(false);
  const [autoDetected, setAutoDetected] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [popupReason, setPopupReason] = useState<'empty' | 'needs_analysis' | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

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

  const attach = (f: File | undefined) => {
    if (!f) return;
    if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) {
      setFileError('Si possono allegare solo file PDF.');
      return;
    }
    setFileError(null);
    setFile(f);
  };

  const canSend = (text.trim() !== '' || file !== null) && !!(activeProfile ?? profiles[0]?.id);
  const effectiveProfileId = activeProfile ?? profiles[0]?.id;

  const doSend = () => {
    if (!canSend || !effectiveProfileId) return;
    const sent = send({ text, file: file ?? undefined, subjectId, styleProfileId: effectiveProfileId }, conversationId);
    setText('');
    setFile(null);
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
    attach(e.dataTransfer.files[0]);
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
        <textarea
          id="chat-text"
          ref={textarea}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          spellCheck={settings.spellcheck}
          lang="it"
          rows={3}
          placeholder={file ? 'Titolo dello schema (facoltativo)…' : 'Incolla qui un testo, una sbobina o i tuoi appunti da schematizzare…'}
          className="max-h-72 min-h-20 resize-y rounded-lg bg-transparent px-2 py-1 outline-none"
        />
        {file && (
          <div className="flex items-center gap-2 self-start rounded-full bg-accent-soft px-3.5 py-1 text-sm font-medium text-accent">
            <span>{file.name}</span>
            <button type="button" aria-label={`Togli ${file.name}`} onClick={() => setFile(null)} className="rounded-full p-0.5 hover:bg-surface">
              <IconClose size={14} />
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2.5">
          <Button className="min-h-10 rounded-full px-3.5 py-1.5 text-sm" onClick={() => fileInput.current?.click()}>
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
      <p className="text-center text-sm text-ink-soft">
        Ctrl+Invio per inviare ·{' '}
        <button type="button" className="font-semibold text-accent hover:underline" onClick={() => navigate({ page: 'import' })}>
          Selezione avanzata PDF
        </button>{' '}
        per scegliere solo alcuni paragrafi o parole chiave.
      </p>

      {popupReason && (
        <UntrainedStyleModal
          reason={popupReason}
          onClose={() => setPopupReason(null)}
          onGoToExamples={() => {
            setPopupReason(null);
            navigate({ page: 'examples' });
          }}
          onAnalyzeNow={() => {
            const prof = profiles.find((p) => p.id === effectiveProfileId);
            setPopupReason(null);
            if (prof) void startAnalysis(prof);
            navigate({ page: 'style' });
          }}
          onContinueAnyway={() => {
            setPopupReason(null);
            doSend();
          }}
        />
      )}
    </div>
  );
}
