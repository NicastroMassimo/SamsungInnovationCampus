/**
 * DATABASE LOCALE (IndexedDB tramite Dexie.js)
 * --------------------------------------------
 * Tutto resta sul dispositivo dello studente (Local-First): niente login,
 * niente cloud. I componenti NON usano direttamente `db`: passano dai
 * Repository (schema-repository.ts, document-repository.ts, ...).
 *
 * Se cambi la struttura delle tabelle, aggiungi una nuova `this.version(N)`
 * invece di modificare quella esistente (così i dati salvati non si perdono).
 */
import Dexie, { type Table } from 'dexie';
import type { StudySchema } from '../domain/study-schema';
import type { StyleProfile } from '../domain/style-dna';
import type { AppSettings } from '../domain/settings';
import type { Subject } from '../domain/subject';
import type { Conversation } from '../domain/conversation';
import type { PdfBox, PdfWord } from '../services/pdf-extractor';

/** Uno schema salvato: versione corrente + versione originale proposta dall'AI. */
export interface SchemaRecord {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  sourceDocumentId?: string;
  /** Lo schema così come lo vede/modifica lo studente. */
  current: StudySchema;
  /** Lo schema così come l'ha proposto l'AI: serve a contare le correzioni. */
  initialAiSchema: StudySchema;
  /** Da dove arriva: demo, bozza offline, backend AI, file JSON importato. */
  origin: 'demo' | 'offline_draft' | 'ai' | 'import';
  /** Materia (cartella) in cui sta lo schema; assente = "Senza materia". Solo nel browser. */
  subjectId?: string;
  /** Preferito (stellina): resta in cima e filtrabile in "I miei schemi". Solo nel browser. */
  favorite?: boolean;
}

/** Un file salvato nel browser, con il suo nome. */
export interface StoredFile {
  name: string;
  size: number;
  file: Blob;
}

/**
 * Una coppia "appunti + schema già fatto" caricata per insegnare lo stile a un profilo.
 * I file restano nel browser, così si può togliere una delle due parti e sostituirla.
 * Gli esempi ricavati dalla coppia stanno nel profilo (`uploadedExamples`, con `pairId`):
 * una coppia insegna solo quando ha ENTRAMBE le parti.
 */
export interface ExamplePairRecord {
  id: string;
  profileId: string;
  createdAt: string;
  /** Nome personalizzato della coppia (facoltativo, es. "Storia TV · Cap. 1"). */
  name?: string;
  /** Gli appunti (testo di partenza, PDF). */
  source?: StoredFile;
  /** Lo schema già fatto: un PDF o una o più immagini. Vuoto = manca. */
  schema: StoredFile[];
}

/** Un PDF caricato dallo studente. */
export interface DocumentRecord {
  id: string;
  name: string;
  sizeBytes: number;
  pageCount: number;
  uploadedAt: string;
  file: Blob;
}

/** Testo estratto da un documento, diviso per pagina e paragrafo. */
export interface ExtractedTextRecord {
  id: string;
  documentId: string;
  page: number;
  paragraphIndex: number;
  text: string;
  /** Posizione sulla pagina e parole (assenti nei PDF caricati con versioni precedenti). */
  box?: PdfBox;
  words?: PdfWord[];
  fontSize?: number;
  isHeading?: boolean;
}

export class AppDatabase extends Dexie {
  schemas!: Table<SchemaRecord, string>;
  documents!: Table<DocumentRecord, string>;
  extractedTexts!: Table<ExtractedTextRecord, string>;
  styleProfiles!: Table<StyleProfile, string>;
  settings!: Table<AppSettings, string>;
  subjects!: Table<Subject, string>;
  conversations!: Table<Conversation, string>;
  examplePairs!: Table<ExamplePairRecord, string>;

  constructor(name = 'dsa-schemi-db') {
    super(name);
    // Solo i campi indicizzati vanno elencati qui (il primo è la chiave primaria).
    this.version(1).stores({
      schemas: 'id, updatedAt, sourceDocumentId',
      documents: 'id, uploadedAt',
      extractedTexts: 'id, documentId, [documentId+page]',
      styleProfiles: 'id',
      settings: 'id',
    });
    // Versione 2: nuovo contratto StudySchema (elementi + tipo di schema) e nuovo profilo di stile.
    // Gli schemi e i profili della versione 1 non sono convertibili: vengono cancellati.
    // I PDF caricati e le impostazioni restano.
    this.version(2)
      .stores({
        schemas: 'id, updatedAt, sourceDocumentId',
        documents: 'id, uploadedAt',
        extractedTexts: 'id, documentId, [documentId+page]',
        styleProfiles: 'id',
        settings: 'id',
      })
      .upgrade(async (tx) => {
        await tx.table('schemas').clear();
        await tx.table('styleProfiles').clear();
      });
    // Versione 3: le materie (cartelle degli schemi). Si aggiungono solo una tabella e un indice:
    // nessun dato viene toccato, gli schemi esistenti restano "Senza materia".
    this.version(3).stores({
      schemas: 'id, updatedAt, sourceDocumentId, subjectId',
      documents: 'id, uploadedAt',
      extractedTexts: 'id, documentId, [documentId+page]',
      styleProfiles: 'id',
      settings: 'id',
      subjects: 'id, createdAt',
    });
    // Versione 4: le conversazioni della chat (restano dopo un ricaricamento) e le coppie
    // appunti + schema caricate per lo stile, con i loro file. Nessun dato esistente viene toccato.
    this.version(4).stores({
      schemas: 'id, updatedAt, sourceDocumentId, subjectId',
      documents: 'id, uploadedAt',
      extractedTexts: 'id, documentId, [documentId+page]',
      styleProfiles: 'id',
      settings: 'id',
      subjects: 'id, createdAt',
      conversations: 'id, updatedAt',
      examplePairs: 'id, profileId, createdAt',
    });
  }
}

export const db = new AppDatabase();
