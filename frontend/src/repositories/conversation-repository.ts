/** Repository delle conversazioni della chat (solo nel browser). */
import { db, type AppDatabase } from './db';
import { INTERRUPTED, type AppMessage, type ChatMessage, type Conversation } from '../domain/conversation';
import { newId } from '../services/schema-ops';

export interface ConversationRepository {
  /** Le conversazioni, la più recente prima. */
  list(): Promise<Conversation[]>;
  get(id: string): Promise<Conversation | undefined>;
  create(title: string, messages: ChatMessage[]): Promise<Conversation>;
  /** Aggiunge messaggi in fondo. */
  append(id: string, messages: ChatMessage[]): Promise<void>;
  /** Cambia un messaggio dell'app (stato, avanzamento, schema creato...). Se la conversazione non c'è più, non fa niente. */
  patchMessage(id: string, messageId: string, change: Partial<AppMessage>): Promise<void>;
  /** Cancella la conversazione. Gli schemi creati restano. */
  delete(id: string): Promise<void>;
  /** All'avvio: le richieste rimaste "in corso" sono state interrotte dal ricaricamento della pagina. */
  markInterrupted(): Promise<void>;
}

export class DexieConversationRepository implements ConversationRepository {
  constructor(private readonly database: AppDatabase = db) {}

  async list() {
    return this.database.conversations.orderBy('updatedAt').reverse().toArray();
  }

  async get(id: string) {
    return this.database.conversations.get(id);
  }

  async create(title: string, messages: ChatMessage[]) {
    const now = new Date().toISOString();
    const conversation: Conversation = { id: newId('chat'), title, createdAt: now, updatedAt: now, messages };
    await this.database.conversations.put(conversation);
    return conversation;
  }

  async append(id: string, messages: ChatMessage[]) {
    await this.database.conversations
      .where('id')
      .equals(id)
      .modify((c) => {
        c.messages.push(...messages);
        c.updatedAt = new Date().toISOString();
      });
  }

  async patchMessage(id: string, messageId: string, change: Partial<AppMessage>) {
    // modify() legge e scrive nella stessa transazione: due cambi vicini non si cancellano a vicenda
    await this.database.conversations
      .where('id')
      .equals(id)
      .modify((c) => {
        c.messages = c.messages.map((m) => (m.id === messageId && m.role === 'app' ? ({ ...m, ...change } as AppMessage) : m));
      });
  }

  async delete(id: string) {
    await this.database.conversations.delete(id);
  }

  async markInterrupted() {
    await this.database.conversations
      .filter((c) => c.messages.some((m) => m.role === 'app' && m.status === 'working'))
      .modify((c) => {
        c.messages = c.messages.map((m) => (m.role === 'app' && m.status === 'working' ? { ...m, status: 'error', progress: undefined, error: INTERRUPTED } : m));
      });
  }
}

export const conversationRepository: ConversationRepository = new DexieConversationRepository();
