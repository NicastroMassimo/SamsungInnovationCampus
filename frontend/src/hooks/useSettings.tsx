/**
 * Preferenze di accessibilità disponibili in tutta l'app.
 * Al cambio di un'impostazione: salvataggio in IndexedDB + applicazione
 * immediata su <html> (tema, font, dimensione, spaziatura).
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, FONT_OPTIONS, FONT_SIZE_OPTIONS, SPACING_OPTIONS, type AppSettings } from '../domain/settings';
import { settingsRepository } from '../repositories/style-repository';

interface SettingsContextValue {
  settings: AppSettings;
  /** false finché le preferenze non sono lette da IndexedDB (prima ci sono i valori di default). */
  loaded: boolean;
  updateSettings: (patch: Partial<AppSettings>) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function applyToDocument(s: AppSettings) {
  const root = document.documentElement;
  root.dataset.theme = s.theme;
  root.dataset.reduceMotion = String(s.reduceMotion);
  const font = FONT_OPTIONS.find((f) => f.value === s.font) ?? FONT_OPTIONS[0];
  const size = FONT_SIZE_OPTIONS.find((f) => f.value === s.fontSize) ?? FONT_SIZE_OPTIONS[1];
  const spacing = SPACING_OPTIONS.find((o) => o.value === s.spacing) ?? SPACING_OPTIONS[1];
  root.style.setProperty('--app-font', font.css);
  root.style.fontSize = `${size.px}px`;
  root.style.setProperty('--app-letter-spacing', spacing.letter);
  root.style.setProperty('--app-word-spacing', spacing.word);
  root.style.setProperty('--app-line-height', String(spacing.line));
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  // Modifiche fatte prima che le preferenze siano lette: si riapplicano sopra quelle salvate.
  const early = useRef<Partial<AppSettings> | null>({});
  // I salvataggi avvengono uno dopo l'altro, nell'ordine in cui sono chiesti.
  const saving = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    settingsRepository.get().then((saved) => {
      setSettings({ ...saved, ...early.current });
      early.current = null;
      setLoaded(true);
    });
  }, []);

  useEffect(() => applyToDocument(settings), [settings]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    if (early.current) early.current = { ...early.current, ...patch };
    // Si salva solo la modifica, sopra quello che c'è in IndexedDB: così non si cancellano
    // valori scritti da altre parti dell'app (es. il profilo attivo, da styleProfileRepository).
    saving.current = saving.current.then(async () => {
      const current = await settingsRepository.get();
      await settingsRepository.save({ ...current, ...patch });
    });
  }, []);

  return <SettingsContext.Provider value={{ settings, loaded, updateSettings }}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings va usato dentro <SettingsProvider>');
  return ctx;
}
