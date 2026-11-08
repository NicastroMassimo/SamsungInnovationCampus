/** Repository dei PDF caricati e del testo estratto. */
import { db, type AppDatabase, type DocumentRecord, type ExtractedTextRecord } from './db';

export interface DocumentRepository {
  list(): Promise<DocumentRecord[]>;
  get(id: string): Promise<DocumentRecord | undefined>;
  /** Salva il PDF e tutti i paragrafi estratti in un'unica transazione. */
  saveWithText(doc: DocumentRecord, texts: Omit<ExtractedTextRecord, 'id' | 'documentId'>[]): Promise<void>;
  getTexts(documentId: string): Promise<ExtractedTextRecord[]>;
  delete(id: string): Promise<void>;
}

export class DexieDocumentRepository implements DocumentRepository {
  constructor(private readonly database: AppDatabase = db) {}

  async list() {
    return this.database.documents.orderBy('uploadedAt').reverse().toArray();
  }

  async get(id: string) {
    return this.database.documents.get(id);
  }

  async saveWithText(doc: DocumentRecord, texts: Omit<ExtractedTextRecord, 'id' | 'documentId'>[]) {
    await this.database.transaction('rw', this.database.documents, this.database.extractedTexts, async () => {
      await this.database.documents.put(doc);
      await this.database.extractedTexts.bulkPut(
        texts.map((t) => ({
          ...t,
          id: `${doc.id}_p${t.page}_${t.paragraphIndex}`,
          documentId: doc.id,
        })),
      );
    });
  }

  async getTexts(documentId: string) {
    const rows = await this.database.extractedTexts.where('documentId').equals(documentId).toArray();
    return rows.sort((a, b) => a.page - b.page || a.paragraphIndex - b.paragraphIndex);
  }

  async delete(id: string) {
    await this.database.transaction('rw', this.database.documents, this.database.extractedTexts, async () => {
      await this.database.extractedTexts.where('documentId').equals(id).delete();
      await this.database.documents.delete(id);
    });
  }
}

export const documentRepository: DocumentRepository = new DexieDocumentRepository();
