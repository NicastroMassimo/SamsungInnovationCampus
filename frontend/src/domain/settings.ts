/**
 * PREFERENZE DI ACCESSIBILITÀ
 * ---------------------------
 * Basate su RicercaDSA.md: nessun font è "universalmente migliore", quindi
 * lasciamo scegliere font, dimensione, spaziatura e sfondo allo studente.
 * La spaziatura è a preset coerenti: aumentare solo lo spazio tra le lettere
 * senza aumentare quello tra le parole può peggiorare la lettura.
 */
export type FontChoice = 'lexend' | 'atkinson' | 'opendyslexic' | 'system';
export type FontSize = 'm' | 'l' | 'xl' | 'xxl';
export type SpacingPreset = 'standard' | 'ampia' | 'molto_ampia';
export type ThemeChoice = 'crema' | 'chiaro' | 'azzurro' | 'scuro';

export interface AppSettings {
  id: 'app';
  font: FontChoice;
  fontSize: FontSize;
  spacing: SpacingPreset;
  theme: ThemeChoice;
  /** Controllo ortografico (parole sottolineate e correzioni) mentre si scrive. */
  spellcheck: boolean;
  /** Profilo di stile usato per i nuovi schemi (uno per studente sullo stesso dispositivo). */
  activeStyleProfileId?: string;
  /** Riduce animazioni e transizioni (WCAG / COGA: meno distrazioni). */
  reduceMotion: boolean;
  /** Presentazione iniziale (benvenuto, lettura, tipo di schema, esempi) completata o saltata. */
  onboardingDone: boolean;
  /** Ultima materia scelta per i nuovi schemi (chat e selezione avanzata). */
  lastSubjectId?: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app',
  font: 'lexend',
  fontSize: 'l',
  spacing: 'ampia',
  theme: 'crema',
  reduceMotion: false,
  spellcheck: true,
  onboardingDone: false,
};

export const FONT_OPTIONS: { value: FontChoice; label: string; css: string }[] = [
  { value: 'lexend', label: 'Lexend', css: "'SimboliLogici', 'Lexend', system-ui, sans-serif" },
  { value: 'atkinson', label: 'Atkinson Hyperlegible', css: "'SimboliLogici', 'Atkinson Hyperlegible', system-ui, sans-serif" },
  { value: 'opendyslexic', label: 'OpenDyslexic', css: "'SimboliLogici', 'OpenDyslexic', system-ui, sans-serif" },
  { value: 'system', label: 'Font di sistema (Arial/Verdana)', css: "'SimboliLogici', Verdana, Arial, system-ui, sans-serif" },
];

export const FONT_SIZE_OPTIONS: { value: FontSize; label: string; px: number }[] = [
  { value: 'm', label: 'Medio', px: 16 },
  { value: 'l', label: 'Grande', px: 18 },
  { value: 'xl', label: 'Molto grande', px: 20 },
  { value: 'xxl', label: 'Enorme', px: 23 },
];

/** Ogni preset aumenta insieme lettere, parole e righe (in proporzione). */
export const SPACING_OPTIONS: {
  value: SpacingPreset;
  label: string;
  letter: string;
  word: string;
  line: number;
}[] = [
  { value: 'standard', label: 'Standard', letter: '0em', word: '0em', line: 1.5 },
  { value: 'ampia', label: 'Ampia', letter: '0.03em', word: '0.12em', line: 1.7 },
  { value: 'molto_ampia', label: 'Molto ampia', letter: '0.06em', word: '0.24em', line: 1.9 },
];

/**
 * Sfondi. Crema, Bianco morbido e Notte vengono dal progetto grafico (docs/Progetto_UI_DSA.pdf):
 * ciascuno ha preso il posto del colore più vicino dell'app; Azzurro tenue è rimasto com'era.
 * I `value` non cambiano, così le preferenze già salvate restano valide.
 */
export const THEME_OPTIONS: { value: ThemeChoice; label: string; paper: string; ink: string }[] = [
  { value: 'crema', label: 'Crema', paper: '#f3efe5', ink: '#2b2925' },
  { value: 'chiaro', label: 'Bianco morbido', paper: '#fafafa', ink: '#1f2328' },
  { value: 'azzurro', label: 'Azzurro tenue', paper: '#e6f0f5', ink: '#1f2a30' },
  { value: 'scuro', label: 'Notte', paper: '#1e1e24', ink: '#e9e4d8' },
];
