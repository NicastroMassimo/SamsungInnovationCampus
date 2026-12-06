/**
 * CONVERSAZIONI DELLA CHAT
 * ------------------------
 * Ogni conversazione è salvata nel browser (IndexedDB, tabella `conversations`), così resta
 * dopo un ricaricamento della pagina e si può riaprire o cancellare dalla barra laterale.
 * Non va al backend e non fa parte di `StudySchema`: gli schemi creati sono salvati a parte
 * (la conversazione ne conserva solo l'id). Cancellare una conversazione NON cancella i suoi schemi.
 */

export interface ChatRequest {
  text: string;
  /** Il PDF allegato. Si tiene solo finché non è stato letto: poi resta il testo (`prepared`). */
  file?: File;
  fileName?: string;
  subjectId?: string;
  styleProfileId: string;
  /** Se valorizzato, i nuovi appunti vengono integrati/accodati in questo schema esistente. */
  appendToSchemaId?: string;
}

/** Il testo letto dalla richiesta: serve a "Riprova" e a "Costruiscilo a mano" dopo un errore. */
export interface PreparedText {
  title: string;
  paragraphs: string[];
  sourceDocumentId?: string;
}

export type ChatMessage =
  | { id: string; role: 'student'; text: string; fileName?: string }
  | {
      id: string;
      role: 'app';
      request: ChatRequest;
      status: 'working' | 'done' | 'error';
      progress?: string;
      /** Lo schema creato (salvato tra gli schemi). */
      schemaId?: string;
      error?: string;
      prepared?: PreparedText;
    };

export type AppMessage = Extract<ChatMessage, { role: 'app' }>;

export interface Conversation {
  id: string;
  /** Il titolo della prima richiesta. */
  title: string;
  createdAt: string;
  updatedAt: string;
  /** Se valorizzato, la conversazione è nel Cestino e si può ripristinare o eliminare del tutto. */
  deletedAt?: string;
  messages: ChatMessage[];
}

/** Il messaggio mostrato quando una richiesta è stata interrotta da un ricaricamento della pagina. */
export const INTERRUPTED = 'La pagina è stata ricaricata prima che lo schema fosse pronto. Premi «Riprova» per ricominciare.';
