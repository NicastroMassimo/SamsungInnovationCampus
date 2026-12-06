/**
 * Preferenze di accessibilità e variante UI disponibili in tutta l'app.
 * Al cambio di un'impostazione: salvataggio in IndexedDB + applicazione
 * immediata su <html> (variante, tema, barra chiara/scura, font, dimensione, spaziatura).
 *
 * Supporta link diretti su Vercel: `?ui=a`, `?ui=b`, `?ui=c` aprono subito quella proposta
 * mantenendo intatti gli schemi e lo stile salvati nel browser.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import {
  DEFAULT_SETTINGS,
  FONT_OPTIONS,
  FONT_SIZE_OPTIONS,
  UI_VARIANTS,
  resolveRequestedUiVariant,
  spacingFor,
  type AppSettings,
  type UiVariant,
} from '../domain/settings';
import { settingsRepository } from '../repositories/style-repository';

interface SettingsContextValue {
  settings: AppSettings;
  /** Variante attiva risolta (`a`, `b` o `c`). */
  uiVariant: UiVariant;
  /** false finché le preferenze non sono lette da IndexedDB. */
  loaded: boolean;
  updateSettings: (patch: Partial<AppSettings>) => void;
  /** Cambia proposta UI (applica palette, font e tono barra della proposta, aggiorna `?ui=`). */
  selectUiVariant: (variant: UiVariant) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

function applyToDocument(s: AppSettings) {
  const root = document.documentElement;
  const variant = s.uiVariant ?? 'b';
  const preset = UI_VARIANTS[variant];
  const railTone = s.railTone ?? preset.railTone;

  root.dataset.theme = s.theme;
  if (s.accent && s.accent !== 'default') root.dataset.accent = s.accent;
  else delete root.dataset.accent;
  root.dataset.uiVariant = variant;
  root.dataset.railTone = railTone;
  root.dataset.reduceMotion = String(s.reduceMotion);

  const font = FONT_OPTIONS.find((f) => f.value === s.font) ?? FONT_OPTIONS[0];
  const size = FONT_SIZE_OPTIONS.find((f) => f.value === s.fontSize) ?? FONT_SIZE_OPTIONS[0];
  const spacing = spacingFor(s.spacingLevel);
  root.style.setProperty('--app-font', font.css);
  // Fredoka sui titoli per l'identità morbida di marIA; se lo studente sceglie OpenDyslexic o Atkinson
  // rispettiamo la sua scelta di accessibilità anche sui titoli.
  const keepAccessibleHeadings = s.font === 'opendyslexic' || s.font === 'atkinson';
  const headingFont = keepAccessibleHeadings ? font.css : "'SimboliLogici', 'Fredoka', 'Lexend', system-ui, sans-serif";
  root.style.setProperty('--app-heading-font', headingFont);
  root.style.fontSize = `${size.px}px`;
  root.style.setProperty('--app-letter-spacing', `${spacing.letter}em`);
  root.style.setProperty('--app-word-spacing', `${spacing.word}em`);
  root.style.setProperty('--app-line-height', String(spacing.line));
}

function syncUrlVariant(variant: UiVariant) {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('ui', variant);
    window.history.replaceState(null, '', url.toString());
  } catch {
    /* ambienti senza history completa (es. test) */
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(() => {
    const req = resolveRequestedUiVariant();
    if (!req) return DEFAULT_SETTINGS;
    const p = UI_VARIANTS[req];
    return { ...DEFAULT_SETTINGS, uiVariant: req, theme: p.theme, font: p.font, railTone: p.railTone };
  });
  const [loaded, setLoaded] = useState(false);
  const early = useRef<Partial<AppSettings> | null>({});
  const saving = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    let active = true;
    settingsRepository
      .get()
      .then((saved) => {
        if (!active) return;
        const req = resolveRequestedUiVariant();
        let merged: AppSettings = { ...DEFAULT_SETTINGS, ...saved, ...early.current };
        // Se l'URL chiede esplicitamente `?ui=a|b|c`, applichiamo il preset di quella proposta
        if (req && req !== saved.uiVariant) {
          const p = UI_VARIANTS[req];
          merged = { ...merged, uiVariant: req, theme: p.theme, font: p.font, railTone: p.railTone };
          void settingsRepository.save(merged);
        } else if (!merged.uiVariant) {
          merged = { ...merged, uiVariant: 'b' };
        }
        setSettings(merged);
        early.current = null;
        setLoaded(true);
      })
      .catch(() => {
        if (!active) return;
        early.current = null;
        setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => applyToDocument(settings), [settings]);

  const updateSettings = useCallback((patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    if (early.current) early.current = { ...early.current, ...patch };
    saving.current = saving.current.then(async () => {
      const current = await settingsRepository.get();
      await settingsRepository.save({ ...current, ...patch });
    });
  }, []);

  const selectUiVariant = useCallback(
    (variant: UiVariant) => {
      const p = UI_VARIANTS[variant];
      syncUrlVariant(variant);
      updateSettings({ uiVariant: variant, theme: p.theme, font: p.font, railTone: p.railTone });
    },
    [updateSettings],
  );

  const uiVariant = settings.uiVariant ?? 'b';
  return <SettingsContext.Provider value={{ settings, uiVariant, loaded, updateSettings, selectUiVariant }}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings va usato dentro <SettingsProvider>');
  return ctx;
}
