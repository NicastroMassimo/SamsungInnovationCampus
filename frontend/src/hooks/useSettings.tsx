/**
 * Preferenze di accessibilità disponibili in tutta l'app.
 * Al cambio di un'impostazione: salvataggio in IndexedDB + applicazione
 * immediata su <html> (tema, font, dimensione, spaziatura).
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { DEFAULT_SETTINGS, FONT_OPTIONS, FONT_SIZE_OPTIONS, SPACING_OPTIONS, type AppSettings } from '../domain/settings';
import { settingsRepository } from '../repositories/style-repository';

interface SettingsContextValue {
  settings: AppSettings;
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

  useEffect(() => {
    settingsRepository.get().then(setSettings);
  }, []);

  useEffect(() => applyToDocument(settings), [settings]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      void settingsRepository.save(next);
      return next;
    });
  }, []);

  return <SettingsContext.Provider value={{ settings, updateSettings }}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings va usato dentro <SettingsProvider>');
  return ctx;
}
