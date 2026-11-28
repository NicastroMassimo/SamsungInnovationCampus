/**
 * CHAT PER CREARE UNO SCHEMA (pagina principale, da docs/Progetto_UI_DSA-1.pdf)
 * ----------------------------------------------------------------------------
 * Lo studente incolla un testo o allega un PDF, sceglie la materia e il suo modello
 * (profilo di stile) e invia. Ogni richiesta diventa UNO schema, mostrato nella
 * conversazione con un'anteprima e "Apri e modifica": si corregge nell'editor, come sempre.
 * Per scegliere pagine, paragrafi e parole chiave del PDF c'è la "Selezione avanzata".
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type DragEvent, type RefObject } from 'react';
import { getSchemaType } from '../../domain/catalog';
import type { AppMessage, ChatMessage } from '../../domain/conversation';
import type { StudySchema } from '../../domain/study-schema';
import { useChat } from '../../hooks/useChat';
import { navigate } from '../../hooks/useHashRoute';
import { useSettings } from '../../hooks/useSettings';
import { conversationRepository } from '../../repositories/conversation-repository';
import { schemaRepository } from '../../repositories/schema-repository';
import { styleProfileRepository } from '../../repositories/style-repository';
import { subjectRepository } from '../../repositories/subject-repository';
import { SAMPLE_TEXTS } from '../../services/chat-request';
import { SubjectPicker } from '../common/SubjectPicker';
import { Button } from '../common/ui';
import { SchemaView } from '../editors/SchemaView';
import { LazyPreview } from '../library/TypeGallery';

export function ChatPage({ conversationId }: { conversationId?: string }) {
  // La conversazione è salvata nel browser: dopo un ricaricamento si rilegge da lì.
  // null = l'indirizzo punta a una conversazione che non c'è più (cancellata).
  const conversation = useLiveQuery(
    async () => (conversationId ? ((await conversationRepository.get(conversationId)) ?? null) : undefined),
    [conversationId],
  );
  const messages = conversation?.messages ?? [];
  const bottom = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');

  // Si scorre in fondo quando arriva un messaggio o una risposta cambia stato (non a ogni avanzamento)
  const shape = messages.map((m) => (m.role === 'app' ? m.status : 's')).join();
  useEffect(() => {
    const toBottom = () => bottom.current?.scrollIntoView?.({ block: 'end' });
    toBottom();
    // L'anteprima dello schema si disegna un attimo dopo e allunga la scheda: si scorre di nuovo,
    // così "Apri e modifica" non resta nascosto sotto la casella in cui si scrive
    const timers = [400, 1200].map((ms) => setTimeout(toBottom, ms));
    return () => timers.forEach(clearTimeout);
  }, [shape]);
  const loading = !!conversationId && conversation === undefined;

  const trySample = (sample: string) => {
    setText(sample);
    composer.current?.focus();
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-5.5rem)] max-w-4xl flex-col gap-6">
      {loading ? (
        <div className="flex-1" />
      ) : messages.length === 0 ? (
        <section className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
          {conversation === null && <p className="rounded-lg bg-surface-2 px-4 py-2 text-ink-soft">Questa conversazione è stata cancellata. Puoi iniziarne una nuova.</p>}
          <h1 className="text-3xl font-bold">Quale documento schematizziamo?</h1>
          <p className="max-w-2xl text-lg text-ink-soft">Carica una dispensa o incolla i tuoi appunti qui sotto. Genererò lo schema seguendo il tuo modello personale.</p>
          <div className="flex flex-wrap justify-center gap-3">
            {SAMPLE_TEXTS.map((s) => (
              <button key={s.label} type="button" onClick={() => trySample(s.text)} className="rounded-full border border-line bg-surface px-4 py-2 text-sm hover:bg-surface-2">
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
      {/* Si scorre fin qui a ogni nuovo messaggio: l'ultima risposta resta sopra la casella, non sotto */}
      <div ref={bottom} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Messaggi
// ---------------------------------------------------------------------------

function StudentBubble({ message }: { message: Extract<ChatMessage, { role: 'student' }> }) {
  const shown = message.text.length > 400 ? `${message.text.slice(0, 400)}…` : message.text;
  return (
    <div className="ml-auto flex max-w-[85%] flex-col gap-2 rounded-2xl rounded-br-md bg-accent-soft px-4 py-3">
      {message.fileName && <span className="font-semibold">📄 {message.fileName}</span>}
      {shown && <p className="whitespace-pre-line">{shown}</p>}
    </div>
  );
}

function AppReply({ conversationId, message }: { conversationId: string; message: AppMessage }) {
  const { retry, buildByHand } = useChat();
  const subject = useLiveQuery(async () => (message.request.subjectId ? subjectRepository.get(message.request.subjectId) : undefined), [message.request.subjectId]);
  // Lo schema si legge dagli schemi salvati: l'anteprima mostra le correzioni fatte dopo.
  // null = lo schema è stato eliminato.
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
    <article className="flex w-full max-w-2xl flex-col gap-3 rounded-2xl rounded-bl-md border border-line bg-surface p-4">
      <header className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-xl font-semibold">{schema.title}</h2>
        <span className="text-sm text-ink-soft">
          {getSchemaType(schema.schemaType).name} · {schema.elements.length} elementi
        </span>
        {subject && (
          <span className="flex items-center gap-1 text-sm">
            <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ background: subject.color }} />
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
          {record.origin === 'ai' ? 'È una proposta: correggila come vuoi' : 'Da costruire a mano, con il testo accanto'}, è già salvato{subject ? ` in ${subject.name}` : ''}.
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

// ---------------------------------------------------------------------------
// Casella per scrivere la richiesta
// ---------------------------------------------------------------------------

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
  const { settings, updateSettings } = useSettings();
  const profiles = useLiveQuery(() => styleProfileRepository.list(), []) ?? [];
  const [activeProfile, setActiveProfile] = useState<string | undefined>();
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void styleProfileRepository.getActive().then((p) => setActiveProfile(p.id));
  }, []);

  const attach = (f: File | undefined) => {
    if (!f) return;
    if (f.type !== 'application/pdf' && !f.name.toLowerCase().endsWith('.pdf')) {
      setFileError('Si possono allegare solo file PDF.');
      return;
    }
    setFileError(null);
    setFile(f);
  };

  const canSend = (text.trim() !== '' || file !== null) && !!activeProfile;
  const submit = () => {
    if (!canSend || !activeProfile) return;
    const sent = send({ text, file: file ?? undefined, subjectId: settings.lastSubjectId, styleProfileId: activeProfile }, conversationId);
    setText('');
    setFile(null);
    // Una conversazione nuova prende il suo indirizzo: così resta aperta anche dopo un ricaricamento
    if (!conversationId) void sent.then((id) => navigate({ page: 'chat', conversationId: id }));
  };

  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    attach(e.dataTransfer.files[0]);
  };

  return (
    // Sul telefono la casella sta in fondo alla conversazione; da tablet in su resta ancorata in basso
    <div className="flex flex-col gap-2 bg-paper pb-2 sm:sticky sm:bottom-0 sm:pb-4">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={drop}
        className={`flex flex-col gap-2 rounded-2xl border bg-surface p-3 shadow-sm ${over ? 'border-accent ring-2 ring-accent/30' : 'border-line'}`}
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
            // Invio va a capo (si scrivono testi lunghi); Ctrl/⌘ + Invio invia
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              submit();
            }
          }}
          spellCheck={settings.spellcheck}
          lang="it"
          rows={3}
          placeholder={file ? 'Titolo dello schema (facoltativo)…' : 'Incolla qui un testo, una sbobina o i tuoi appunti da schematizzare…'}
          className="max-h-72 min-h-20 resize-y rounded-lg bg-transparent px-2 py-1 outline-none"
        />
        {file && (
          <div className="flex items-center gap-2 self-start rounded-lg bg-accent-soft px-3 py-1 text-sm">
            <span>📄 {file.name}</span>
            <button type="button" aria-label={`Togli ${file.name}`} onClick={() => setFile(null)} className="px-1 font-semibold">
              ✕
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2">
          <Button className="min-h-10 rounded-full px-4 py-1" onClick={() => fileInput.current?.click()}>
            📎 Allega file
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
          <SubjectPicker id="chat-subject" label="Materia del nuovo schema" value={settings.lastSubjectId} onChange={(id) => updateSettings({ lastSubjectId: id })} />
          <select
            aria-label="Il tuo modello (stile)"
            value={activeProfile ?? ''}
            onChange={async (e) => {
              setActiveProfile(e.target.value);
              await styleProfileRepository.setActive(e.target.value);
            }}
            className="min-h-10 min-w-0 flex-1 basis-48 rounded-full border-2 border-accent bg-surface px-3 font-semibold sm:ml-auto sm:flex-none sm:basis-auto"
          >
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                ✦ {p.name} ({getSchemaType(p.schemaType).name})
              </option>
            ))}
          </select>
          <button
            type="submit"
            disabled={!canSend}
            aria-label="Crea lo schema"
            title="Crea lo schema (Ctrl+Invio)"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-xl text-accent-ink disabled:opacity-40"
          >
            ↑
          </button>
        </div>
      </form>
      {fileError && <p className="text-sm text-danger">{fileError}</p>}
      <p className="text-center text-sm text-ink-soft">
        Ctrl+Invio per inviare · Il PDF si usa per intero.{' '}
        <button type="button" className="font-semibold underline" onClick={() => navigate({ page: 'import' })}>
          Selezione avanzata
        </button>{' '}
        per scegliere pagine, paragrafi e parole chiave.
      </p>
    </div>
  );
}
