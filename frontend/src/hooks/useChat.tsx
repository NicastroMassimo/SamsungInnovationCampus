/**
 * LA CONVERSAZIONE DELLA CHAT
 * ---------------------------
 * Ogni messaggio dello studente (testo incollato e/o un PDF) diventa UNO schema, salvato
 * nella materia scelta. Lo schema non si cambia con altri messaggi: si corregge a mano
 * nell'editor, come sempre.
 *
 * Le conversazioni sono salvate nel browser (IndexedDB, `conversationRepository`): restano
 * dopo un ricaricamento della pagina e si riaprono dalla barra laterale. La pagina legge la
 * conversazione da lì; questo contesto, sopra le pagine, esegue le richieste, così una
 * generazione continua anche se lo studente apre un altro schema mentre aspetta.
 * Una richiesta interrotta da un ricaricamento viene segnata come errore, con "Riprova".
 *
 * Niente ripieghi nascosti: se il server non c'è o l'AI non risponde, il messaggio lo dice
 * e offre "Riprova" o "Costruiscilo a mano" (schema vuoto con il testo accanto).
 */
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { generateSchema, isBackendConfigured } from '../api/backend-client';
import type { AppMessage, ChatMessage, ChatRequest, PreparedText } from '../domain/conversation';
import { conversationRepository } from '../repositories/conversation-repository';
import { documentRepository } from '../repositories/document-repository';
import { schemaRepository } from '../repositories/schema-repository';
import { styleProfileRepository } from '../repositories/style-repository';
import { paragraphsFromText, titleFor } from '../services/chat-request';
import { createManualSchema } from '../services/offline-draft';
import { appendFromSchema, newId } from '../services/schema-ops';

export type { ChatMessage, ChatRequest } from '../domain/conversation';

interface ChatContextValue {
  /** Invia una richiesta. Senza `conversationId` crea una conversazione nuova. Restituisce l'id della conversazione. */
  send: (request: ChatRequest, conversationId?: string) => Promise<string>;
  retry: (conversationId: string, messageId: string) => Promise<void>;
  /** Crea lo schema a mano (senza AI) con il testo della richiesta; restituisce il suo id. */
  buildByHand: (conversationId: string, messageId: string) => Promise<string | undefined>;
  /** Sposta una conversazione nel Cestino (recuperabile). Gli schemi creati restano. */
  remove: (conversationId: string) => Promise<void>;
  restore: (conversationId: string) => Promise<void>;
  deletePermanently: (conversationId: string) => Promise<void>;
  emptyTrash: () => Promise<void>;
}

const ChatContext = createContext<ChatContextValue | null>(null);

/** Legge il testo della richiesta: il PDF per intero (salvato anche tra "I miei PDF"), o il testo incollato. */
async function prepare(request: ChatRequest, onProgress: (msg: string) => void): Promise<PreparedText> {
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
  // Un PDF che non c'è più (es. la pagina è stata ricaricata mentre lo si apriva): non si usa il solo titolo al suo posto
  if (request.fileName) throw new Error('Il PDF non è più disponibile: allegalo di nuovo in un nuovo messaggio.');
  const paragraphs = paragraphsFromText(request.text);
  if (paragraphs.length === 0) throw new Error('Scrivi o incolla un testo, oppure allega un PDF.');
  return { title: titleFor(request.text), paragraphs };
}

export function ChatProvider({ children }: { children: ReactNode }) {
  // All'avvio nessuna richiesta è in corso: quelle rimaste "in corso" sono state interrotte dal ricaricamento
  const [ready] = useState(() => conversationRepository.markInterrupted());
  // Le richieste si eseguono una alla volta, nell'ordine in cui sono inviate
  const queue = useRef<Promise<void>>(Promise.resolve());

  const run = useCallback((conversationId: string, messageId: string, request: ChatRequest, already?: PreparedText) => {
    const patch = (change: Partial<AppMessage>) => conversationRepository.patchMessage(conversationId, messageId, change);
    void patch({ status: 'working', error: undefined, progress: 'In coda…' });
    queue.current = queue.current.then(async () => {
      let prepared = already;
      try {
        if (!prepared) {
          await patch({ progress: request.file ? 'Apro il PDF…' : 'Leggo il testo…' });
          prepared = await prepare(request, (progress) => void patch({ progress }));
          // Il PDF ora è tra i documenti: nella conversazione resta solo il testo letto
          await patch({ prepared, request: { ...request, file: undefined } });
        }
        if (!isBackendConfigured()) throw new Error('Il server dell’app non è collegato, quindi l’AI non può preparare lo schema.');
        const profile = (await styleProfileRepository.get(request.styleProfileId)) ?? (await styleProfileRepository.getActive());
        const existingTarget = request.appendToSchemaId ? await schemaRepository.get(request.appendToSchemaId) : undefined;
        const targetType = existingTarget ? existingTarget.current.schemaType : profile.schemaType;
        const words = prepared.paragraphs.join(' ').split(/\s+/).length;
        await patch({
          progress: existingTarget
            ? `Integro i nuovi appunti in «${existingTarget.title}»…`
            : words > 4000
              ? `Preparo lo schema nel tuo stile… (${words} parole: può volerci qualche minuto)`
              : 'Preparo lo schema nel tuo stile…',
        });
        const generated = await generateSchema({
          title: existingTarget ? existingTarget.title : prepared.title,
          paragraphs: prepared.paragraphs,
          userKeywords: prepared.paragraphs.map(() => []),
          sourceDocumentId: prepared.sourceDocumentId,
          styleProfile: profile,
          schemaType: targetType,
          mode: 'draft',
        });
        if (existingTarget) {
          const updated = structuredClone(existingTarget.current);
          appendFromSchema(generated)(updated);
          updated.updatedAt = new Date().toISOString();
          await schemaRepository.saveCurrent(updated);
          await patch({ status: 'done', schemaId: existingTarget.id, progress: undefined });
        } else {
          await schemaRepository.create(generated, 'ai', request.subjectId);
          await patch({ status: 'done', schemaId: generated.id, progress: undefined });
        }
      } catch (err) {
        await patch({ status: 'error', error: (err as Error).message, progress: undefined, prepared });
      }
    });
  }, []);

  const send = useCallback(
    async (request: ChatRequest, conversationId?: string) => {
      await ready;
      const stored: ChatRequest = { ...request, fileName: request.file?.name };
      const student: ChatMessage = { id: newId('msg'), role: 'student', text: request.text.trim(), fileName: request.file?.name };
      const reply: ChatMessage = { id: newId('msg'), role: 'app', request: stored, status: 'working', progress: 'In coda…' };
      let id = conversationId && (await conversationRepository.get(conversationId)) ? conversationId : undefined;
      if (id) await conversationRepository.append(id, [student, reply]);
      else id = (await conversationRepository.create(titleFor(request.text, request.file?.name), [student, reply])).id;
      run(id, reply.id, stored);
      return id;
    },
    [ready, run],
  );

  const findReply = async (conversationId: string, messageId: string) => {
    const message = (await conversationRepository.get(conversationId))?.messages.find((m) => m.id === messageId);
    return message?.role === 'app' ? message : undefined;
  };

  const retry = useCallback(
    async (conversationId: string, messageId: string) => {
      const message = await findReply(conversationId, messageId);
      if (message) run(conversationId, messageId, message.request, message.prepared);
    },
    [run],
  );

  const buildByHand = useCallback(async (conversationId: string, messageId: string) => {
    const message = await findReply(conversationId, messageId);
    if (!message?.prepared) return undefined;
    const profile = (await styleProfileRepository.get(message.request.styleProfileId)) ?? (await styleProfileRepository.getActive());
    const { title, paragraphs, sourceDocumentId } = message.prepared;
    const schema = createManualSchema(
      paragraphs.map((text) => ({ text, keywords: [] })),
      { title, schemaType: profile.schemaType, sourceDocumentId, styleProfileId: profile.id },
    );
    await schemaRepository.create(schema, 'offline_draft', message.request.subjectId);
    // La risposta ora punta allo schema costruito a mano
    await conversationRepository.patchMessage(conversationId, messageId, { status: 'done', schemaId: schema.id, error: undefined });
    return schema.id;
  }, []);

  const remove = useCallback((conversationId: string) => conversationRepository.delete(conversationId), []);
  const restore = useCallback((conversationId: string) => conversationRepository.restore(conversationId), []);
  const deletePermanently = useCallback((conversationId: string) => conversationRepository.deletePermanently(conversationId), []);
  const emptyTrash = useCallback(() => conversationRepository.emptyTrash(), []);

  return <ChatContext.Provider value={{ send, retry, buildByHand, remove, restore, deletePermanently, emptyTrash }}>{children}</ChatContext.Provider>;
}

export function useChat(): ChatContextValue {
  const ctx = useContext(ChatContext);
  if (!ctx) throw new Error('useChat va usato dentro <ChatProvider>');
  return ctx;
}
