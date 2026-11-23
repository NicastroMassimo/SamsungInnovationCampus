/**
 * LA CONVERSAZIONE DELLA CHAT
 * ---------------------------
 * Ogni messaggio dello studente (testo incollato e/o un PDF) diventa UNO schema, salvato
 * nella materia scelta. Lo schema non si cambia con altri messaggi: si corregge a mano
 * nell'editor, come sempre. La conversazione sta in un contesto sopra le pagine, così una
 * generazione continua anche se lo studente apre un altro schema mentre aspetta.
 * Resta in memoria finché la pagina è aperta: gli schemi, invece, sono salvati in IndexedDB.
 *
 * Niente ripieghi nascosti: se il server non c'è o l'AI non risponde, il messaggio lo dice
 * e offre "Riprova" o "Costruiscilo a mano" (schema vuoto con il testo accanto).
 */
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { generateSchema, isBackendConfigured } from '../api/backend-client';
import type { StudySchema } from '../domain/study-schema';
import { documentRepository } from '../repositories/document-repository';
import { schemaRepository } from '../repositories/schema-repository';
import { styleProfileRepository } from '../repositories/style-repository';
import { paragraphsFromText, titleFor } from '../services/chat-request';
import { createManualSchema } from '../services/offline-draft';
import { newId } from '../services/schema-ops';

export interface ChatRequest {
  text: string;
  file?: File;
  subjectId?: string;
  styleProfileId: string;
}

export type ChatMessage =
  | { id: string; role: 'student'; text: string; fileName?: string }
  | {
      id: string;
      role: 'app';
      request: ChatRequest;
      status: 'working' | 'done' | 'error';
      progress?: string;
      schema?: StudySchema;
      error?: string;
      /** Il testo letto (serve a "Costruiscilo a mano" dopo un errore). */
      prepared?: Prepared;
    };

interface Prepared {
  title: string;
  paragraphs: string[];
  sourceDocumentId?: string;
}

interface ChatContextValue {
  messages: ChatMessage[];
  send: (request: ChatRequest) => void;
  retry: (messageId: string) => void;
  /** Crea lo schema a mano (senza AI) con il testo della richiesta; restituisce il suo id. */
  buildByHand: (messageId: string) => Promise<string | undefined>;
  /** "Nuovo schema": svuota la conversazione (gli schemi creati restano). */
  reset: () => void;
}

const ChatContext = createContext<ChatContextValue | null>(null);

/** Legge il testo della richiesta: il PDF per intero (salvato anche tra "I miei PDF"), o il testo incollato. */
async function prepare(request: ChatRequest, onProgress: (msg: string) => void): Promise<Prepared> {
  if (request.file) {
    const { extractPdfText } = await import('../services/pdf-extractor');
    const result = await extractPdfText(request.file, (page, total) => onProgress(`Leggo la pagina ${page} di ${total}…`));
    if (result.paragraphs.length === 0) throw new Error('Non ho trovato testo nel PDF: potrebbe essere una scansione.');
    const id = newId('doc');
    await documentRepository.saveWithText(
      { id, name: request.file.name, sizeBytes: request.file.size, pageCount: result.pageCount, uploadedAt: new Date().toISOString(), file: request.file },
      result.paragraphs,
    );
    // Il testo scritto accanto al PDF fa da titolo; il PDF si usa tutto
    return { title: titleFor(request.text, request.file.name), paragraphs: result.paragraphs.map((p) => p.text), sourceDocumentId: id };
  }
  const paragraphs = paragraphsFromText(request.text);
  if (paragraphs.length === 0) throw new Error('Scrivi o incolla un testo, oppure allega un PDF.');
  return { title: titleFor(request.text), paragraphs };
}

export function ChatProvider({ children }: { children: ReactNode }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  // Le richieste si eseguono una alla volta, nell'ordine in cui sono inviate
  const queue = useRef<Promise<void>>(Promise.resolve());

  const patch = useCallback((id: string, change: Partial<Extract<ChatMessage, { role: 'app' }>>) => {
    setMessages((all) => all.map((m) => (m.id === id && m.role === 'app' ? { ...m, ...change } : m)));
  }, []);

  const run = useCallback(
    (id: string, request: ChatRequest) => {
      patch(id, { status: 'working', error: undefined, progress: 'In coda…' });
      queue.current = queue.current.then(async () => {
        let prepared: Prepared | undefined;
        try {
          patch(id, { progress: request.file ? 'Apro il PDF…' : 'Leggo il testo…' });
          prepared = await prepare(request, (progress) => patch(id, { progress }));
          patch(id, { prepared });
          if (!isBackendConfigured()) throw new Error('Il server dell’app non è collegato, quindi l’AI non può preparare lo schema.');
          const profile = (await styleProfileRepository.get(request.styleProfileId)) ?? (await styleProfileRepository.getActive());
          const words = prepared.paragraphs.join(' ').split(/\s+/).length;
          patch(id, {
            progress: words > 4000 ? `Preparo lo schema nel tuo stile… (${words} parole: può volerci qualche minuto)` : 'Preparo lo schema nel tuo stile…',
          });
          const schema = await generateSchema({
            title: prepared.title,
            paragraphs: prepared.paragraphs,
            userKeywords: prepared.paragraphs.map(() => []),
            sourceDocumentId: prepared.sourceDocumentId,
            styleProfile: profile,
            schemaType: profile.schemaType,
            mode: 'draft',
          });
          await schemaRepository.create(schema, 'ai', request.subjectId);
          patch(id, { status: 'done', schema, progress: undefined });
        } catch (err) {
          patch(id, { status: 'error', error: (err as Error).message, progress: undefined, prepared });
        }
      });
    },
    [patch],
  );

  const send = useCallback(
    (request: ChatRequest) => {
      const replyId = newId('msg');
      setMessages((all) => [
        ...all,
        { id: newId('msg'), role: 'student', text: request.text.trim(), fileName: request.file?.name },
        { id: replyId, role: 'app', request, status: 'working' },
      ]);
      run(replyId, request);
    },
    [run],
  );

  const retry = useCallback(
    (messageId: string) => {
      const message = messages.find((m) => m.id === messageId);
      if (message?.role === 'app') run(messageId, message.request);
    },
    [messages, run],
  );

  const buildByHand = useCallback(
    async (messageId: string) => {
      const message = messages.find((m) => m.id === messageId);
      if (message?.role !== 'app' || !message.prepared) return undefined;
      const profile = (await styleProfileRepository.get(message.request.styleProfileId)) ?? (await styleProfileRepository.getActive());
      const { title, paragraphs, sourceDocumentId } = message.prepared;
      const schema = createManualSchema(
        paragraphs.map((text) => ({ text, keywords: [] })),
        { title, schemaType: profile.schemaType, sourceDocumentId, styleProfileId: profile.id },
      );
      await schemaRepository.create(schema, 'offline_draft', message.request.subjectId);
      return schema.id;
    },
    [messages],
  );

  const reset = useCallback(() => setMessages([]), []);

  return <ChatContext.Provider value={{ messages, send, retry, buildByHand, reset }}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat va usato dentro <ChatProvider>');
  return ctx;
}
