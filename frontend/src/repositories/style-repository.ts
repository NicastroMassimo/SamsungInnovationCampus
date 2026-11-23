/** Repository dei profili di stile e delle preferenze di accessibilità. */
import { db, type AppDatabase } from './db';
import { createStyleProfile, type StyleProfile } from '../domain/style-dna';
import { DEFAULT_SETTINGS, LEGACY_SPACING, type AppSettings } from '../domain/settings';

export interface StyleProfileRepository {
  list(): Promise<StyleProfile[]>;
  get(id: string): Promise<StyleProfile | undefined>;
  save(profile: StyleProfile): Promise<void>;
  delete(id: string): Promise<void>;
  /** Restituisce il profilo attivo; al primo avvio crea un profilo vuoto "Il mio stile". */
  getActive(): Promise<StyleProfile>;
  setActive(id: string): Promise<void>;
}

export interface SettingsRepository {
  get(): Promise<AppSettings>;
  save(settings: AppSettings): Promise<void>;
}

export class DexieSettingsRepository implements SettingsRepository {
  constructor(private readonly database: AppDatabase = db) {}

  async get() {
    const saved = await this.database.settings.get('app');
    // Unione con i default: se aggiungiamo nuove preferenze, i vecchi salvataggi restano validi.
    const merged: AppSettings & { spacing?: string } = { ...DEFAULT_SETTINGS, ...saved };
    // Prima del 23/11 la spaziatura era uno di tre preset: si converte nel livello corrispondente.
    if (saved && saved.spacingLevel === undefined && merged.spacing && merged.spacing in LEGACY_SPACING) {
      merged.spacingLevel = LEGACY_SPACING[merged.spacing];
    }
    delete merged.spacing;
    return merged;
  }

  async save(settings: AppSettings) {
    await this.database.settings.put(settings);
  }
}

export class DexieStyleProfileRepository implements StyleProfileRepository {
  constructor(
    private readonly database: AppDatabase = db,
    private readonly settings: SettingsRepository = new DexieSettingsRepository(database),
  ) {}

  async list() {
    return this.database.styleProfiles.toArray();
  }

  async get(id: string) {
    return this.database.styleProfiles.get(id);
  }

  async save(profile: StyleProfile) {
    await this.database.styleProfiles.put({ ...profile, updatedAt: new Date().toISOString() });
  }

  async delete(id: string) {
    await this.database.styleProfiles.delete(id);
  }

  async getActive() {
    const settings = await this.settings.get();
    const active = settings.activeStyleProfileId ? await this.get(settings.activeStyleProfileId) : undefined;
    if (active) return active;
    const first = (await this.list())[0] ?? createStyleProfile('Il mio stile');
    await this.database.styleProfiles.put(first);
    await this.settings.save({ ...settings, activeStyleProfileId: first.id });
    return first;
  }

  async setActive(id: string) {
    const settings = await this.settings.get();
    await this.settings.save({ ...settings, activeStyleProfileId: id });
  }
}

export const settingsRepository: SettingsRepository = new DexieSettingsRepository();
export const styleProfileRepository: StyleProfileRepository = new DexieStyleProfileRepository();
