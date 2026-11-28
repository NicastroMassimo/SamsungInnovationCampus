/** Repository delle conversazioni della chat (solo nel browser), con Cestino recuperabile. */
import { db, type AppDatabase } from './db';
import { INTERRUPTED, type AppMessage, type ChatMessage, type Conversation } from '../domain/conversation';
import { newId } from '../services/schema-ops';

export interface ConversationRepository {
  /** Le conversazioni attive (fuori dal Cestino), la più recente prima. */
  list(): Promise<Conversation[]>;
  /** Le conversazioni nel Cestino, la più recentemente spostata prima. */
  listDeleted(): Promise<Conversation[]>;
  /** Restituisce una conversazione attiva (o undefined se inesistente o nel Cestino). */
  get(id: string): Promise<Conversation | undefined>;
  create(title: string, messages: ChatMessage[]): Promise<Conversation>;
  append(id: string, messages: ChatMessage[]): Promise<void>;
  patchMessage(id: string, messageId: string, change: Partial<AppMessage>): Promise<void>;
  /** Sposta la conversazione nel Cestino (recuperabile). Gli schemi creati restano. */
  delete(id: string): Promise<void>;
  /** Ripristina una conversazione dal Cestino. */
  restore(id: string): Promise<void>;
  /** Elimina definitivamente una conversazione dal Cestino. */
  deletePermanently(id: string): Promise<void>;
  /** Svuota del tutto il Cestino. */
  emptyTrash(): Promise<void>;
  markInterrupted(): Promise<void>;
}

export class DexieConversationRepository implements ConversationRepository {
  constructor(private readonly database: AppDatabase = db) {}

  async list() {
    const all = await this.database.conversations.orderBy('updatedAt').reverse().toArray();
    return all.filter((c) => !c.deletedAt);
  }

  async listDeleted() {
    const all = await this.database.conversations.toArray();
    return all
      .filter((c) => !!c.deletedAt)
      .sort((a, b) => (b.deletedAt ?? '').localeCompare(a.deletedAt ?? ''));
  }

  async get(id: string) {
    const c = await this.database.conversations.get(id);
    return c && !c.deletedAt ? c : undefined;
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
    await this.database.conversations
      .where('id')
      .equals(id)
      .modify((c) => {
        c.messages = c.messages.map((m) => (m.id === messageId && m.role === 'app' ? ({ ...m, ...change } as AppMessage) : m));
      });
  }

  async delete(id: string) {
    await this.database.conversations
      .where('id')
      .equals(id)
      .modify((c) => {
        c.deletedAt = new Date().toISOString();
      });
  }

  async restore(id: string) {
    await this.database.conversations
      .where('id')
      .equals(id)
      .modify((c) => {
        delete c.deletedAt;
      });
  }

  async deletePermanently(id: string) {
    await this.database.conversations.delete(id);
  }

  async emptyTrash() {
    const trashed = await this.listDeleted();
    await this.database.conversations.bulkDelete(trashed.map((c) => c.id));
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
