/** Repository delle materie (cartelle degli schemi). */
import { db, type AppDatabase } from './db';
import { nextSubjectColor, type Subject } from '../domain/subject';
import { newId } from '../services/schema-ops';

export interface SubjectRepository {
  list(): Promise<Subject[]>;
  get(id: string): Promise<Subject | undefined>;
  /** Crea una materia con il primo colore libero. */
  create(name: string): Promise<Subject>;
  save(subject: Subject): Promise<void>;
  /** Cancella la materia; i suoi schemi NON si cancellano: tornano "Senza materia". */
  delete(id: string): Promise<void>;
}

export class DexieSubjectRepository implements SubjectRepository {
  constructor(private readonly database: AppDatabase = db) {}

  async list() {
    return this.database.subjects.orderBy('createdAt').toArray();
  }

  async get(id: string) {
    return this.database.subjects.get(id);
  }

  async create(name: string) {
    const subject: Subject = { id: newId('materia'), name, color: nextSubjectColor(await this.list()), createdAt: new Date().toISOString() };
    await this.database.subjects.put(subject);
    return subject;
  }

  async save(subject: Subject) {
    await this.database.subjects.put(subject);
  }

  async delete(id: string) {
    await this.database.transaction('rw', this.database.subjects, this.database.schemas, this.database.settings, async () => {
      await this.database.schemas.where('subjectId').equals(id).modify((record) => {
        delete record.subjectId;
      });
      await this.database.subjects.delete(id);
      const settings = await this.database.settings.get('app');
      if (settings?.lastSubjectId === id) {
        const next = { ...settings };
        delete next.lastSubjectId;
        await this.database.settings.put(next);
      }
    });
  }
}

export const subjectRepository: SubjectRepository = new DexieSubjectRepository();
