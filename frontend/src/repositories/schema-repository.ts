/**
 * Repository degli schemi di studio.
 * L'interfaccia separa "cosa" salviamo da "come" (Dexie): se un domani
 * aggiungiamo una sincronizzazione cloud basterà una nuova implementazione.
 */
import { db, type AppDatabase, type SchemaRecord } from './db';
import type { StudySchema } from '../domain/study-schema';

export interface SchemaRepository {
  list(): Promise<SchemaRecord[]>;
  get(id: string): Promise<SchemaRecord | undefined>;
  /** Crea un nuovo record: lo schema passato diventa anche `initialAiSchema`. */
  create(schema: StudySchema, origin: SchemaRecord['origin'], subjectId?: string): Promise<SchemaRecord>;
  /** Sposta lo schema in un'altra materia (undefined = "Senza materia"). */
  setSubject(id: string, subjectId: string | undefined): Promise<void>;
  /** Mette o toglie la stellina dei preferiti. */
  toggleFavorite(id: string): Promise<void>;
  /** Salva la versione corrente (autosalvataggio) senza toccare `initialAiSchema`. */
  saveCurrent(schema: StudySchema): Promise<void>;
  /** Dopo il "Salva e aggiorna il mio stile": la versione corrente diventa la nuova base del diff. */
  rebaseInitial(id: string): Promise<void>;
  delete(id: string): Promise<void>;
}

export class DexieSchemaRepository implements SchemaRepository {
  constructor(private readonly database: AppDatabase = db) {}

  async list() {
    return this.database.schemas.orderBy('updatedAt').reverse().toArray();
  }

  async get(id: string) {
    return this.database.schemas.get(id);
  }

  async create(schema: StudySchema, origin: SchemaRecord['origin'], subjectId?: string) {
    const record: SchemaRecord = {
      ...(subjectId ? { subjectId } : {}),
      id: schema.id,
      title: schema.title,
      createdAt: schema.createdAt,
      updatedAt: schema.updatedAt,
      sourceDocumentId: schema.sourceDocumentId,
      current: schema,
      initialAiSchema: structuredClone(schema),
      origin,
    };
    await this.database.schemas.put(record);
    return record;
  }

  async saveCurrent(schema: StudySchema) {
    await this.database.schemas.update(schema.id, {
      current: schema,
      title: schema.title,
      updatedAt: schema.updatedAt,
    });
  }

  async rebaseInitial(id: string) {
    const record = await this.database.schemas.get(id);
    if (!record) return;
    await this.database.schemas.update(id, { initialAiSchema: structuredClone(record.current) });
  }

  async setSubject(id: string, subjectId: string | undefined) {
    // Dexie: un campo impostato a undefined viene tolto dal record
    await this.database.schemas.update(id, { subjectId });
  }

  async toggleFavorite(id: string) {
    const record = await this.database.schemas.get(id);
    if (!record) return;
    await this.database.schemas.update(id, { favorite: record.favorite ? undefined : true });
  }

  async delete(id: string) {
    await this.database.schemas.delete(id);
  }
}

export const schemaRepository: SchemaRepository = new DexieSchemaRepository();
