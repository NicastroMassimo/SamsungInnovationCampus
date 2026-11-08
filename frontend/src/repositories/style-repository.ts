/** Repository dei profili di stile (Style DNA) e delle preferenze di accessibilità. */
import { db, type AppDatabase } from './db';
import { createMariaStyleProfile, type StyleProfile } from '../domain/style-dna';
import { DEFAULT_SETTINGS, type AppSettings } from '../domain/settings';

export interface StyleProfileRepository {
  list(): Promise<StyleProfile[]>;
  get(id: string): Promise<StyleProfile | undefined>;
  save(profile: StyleProfile): Promise<void>;
  /** Crea il profilo "Stile Maria" al primo avvio, se non esiste. */
  ensureDefaults(): Promise<void>;
}

export interface SettingsRepository {
  get(): Promise<AppSettings>;
  save(settings: AppSettings): Promise<void>;
}

export class DexieStyleProfileRepository implements StyleProfileRepository {
  constructor(private readonly database: AppDatabase = db) {}

  async list() {
    return this.database.styleProfiles.toArray();
  }

  async get(id: string) {
    return this.database.styleProfiles.get(id);
  }

  async save(profile: StyleProfile) {
    await this.database.styleProfiles.put({ ...profile, updatedAt: new Date().toISOString() });
  }

  async ensureDefaults() {
    const maria = createMariaStyleProfile();
    if (!(await this.database.styleProfiles.get(maria.id))) {
      await this.database.styleProfiles.put(maria);
    }
  }
}

export class DexieSettingsRepository implements SettingsRepository {
  constructor(private readonly database: AppDatabase = db) {}

  async get() {
    const saved = await this.database.settings.get('app');
    // Unione con i default: se aggiungiamo nuove preferenze, i vecchi salvataggi restano validi.
    return { ...DEFAULT_SETTINGS, ...saved };
  }

  async save(settings: AppSettings) {
    await this.database.settings.put(settings);
  }
}

export const styleProfileRepository: StyleProfileRepository = new DexieStyleProfileRepository();
export const settingsRepository: SettingsRepository = new DexieSettingsRepository();
