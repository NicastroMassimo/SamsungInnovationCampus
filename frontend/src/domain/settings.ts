/**
 * PREFERENZE DI ACCESSIBILITÀ E VARIANTI UI
 * -----------------------------------------
 * Basate su RicercaDSA.md: nessun font è "universalmente migliore", quindi
 * lasciamo scegliere font, dimensione, spaziatura e sfondo allo studente.
 *
 * Per le prove con studenti con DSA supportiamo 3 varianti UI selezionabili
 * direttamente via URL (`?ui=a`, `?ui=b`, `?ui=c`), variabile d'ambiente
 * (`VITE_DEFAULT_UI_VARIANT`) o dalla pagina Lettura:
 *  - Variante A ("Nordic Light"): Perla azzurra + Lexend + Icon Rail chiara + Editor normale.
 *  - Variante B ("Obsidian Focus"): Pietra neutra + DM Sans + Icon Rail scura + Editor normale.
 *  - Variante C ("Focus Full-Screen"): Perla ghiaccio + DM Sans/Lexend + Icon Rail + Editor subito a schermo intero.
 */
export type FontChoice = 'lexend' | 'dmsans' | 'atkinson' | 'opendyslexic' | 'system';
export type FontSize = 'm' | 'l' | 'xl' | 'xxl';
export type ThemeChoice = 'maria' | 'perla' | 'pietra' | 'ghiaccio' | 'crema' | 'chiaro' | 'azzurro' | 'scuro';
export type AccentChoice = 'default' | 'viola' | 'blu' | 'verde' | 'corallo' | 'ambra';
export type UiVariant = 'a' | 'b' | 'c';
export type RailTone = 'light' | 'dark';
export type MascotMode = 'playful' | 'calm' | 'logo_only';

export interface AppSettings {
  id: 'app';
  font: FontChoice;
  fontSize: FontSize;
  /** Spaziatura da 0 (compatta) a 100 (molto ampia): lettere, parole e righe crescono insieme. */
  spacingLevel: number;
  theme: ThemeChoice;
  /** Colore principale dell'interfaccia (default = quello del tema). */
  accent?: AccentChoice;
  /** Controllo ortografico (parole sottolineate e correzioni) mentre si scrive. */
  spellcheck: boolean;
  /** Correzione automatica locale (senza AI) mentre si scrive in chat e incolla testo. */
  autoCorrect?: boolean;
  /** Profilo di stile usato per i nuovi schemi (uno per studente sullo stesso dispositivo). */
  activeStyleProfileId?: string;
  /** Riduce animazioni e transizioni (WCAG / COGA: meno distrazioni). */
  reduceMotion: boolean;
  /** Presentazione iniziale completata o saltata. */
  onboardingDone: boolean;
  /** Guida rapida al primo ingresso nella home completata o saltata. */
  tourDone?: boolean;
  /** Avviso mostrato la prima volta che si prova a cambiare tipo di schema. */
  typeSwitchGuideDone?: boolean;
  /** Ultima materia scelta per i nuovi schemi (chat e selezione avanzata). */
  lastSubjectId?: string;
  /** Variante di interfaccia attiva (`b` di default). */
  uiVariant?: UiVariant;
  /** Tonalità della barra icone laterale (`light` o `dark`), sempre commutabile dall'utente. */
  railTone?: RailTone;
  /** Personalità e presenza della mascotte marIA: giocosa (default), sobria o solo logo. */
  mascotMode?: MascotMode;
}

export interface UiVariantPreset {
  id: UiVariant;
  name: string;
  shortLabel: string;
  description: string;
  theme: ThemeChoice;
  font: FontChoice;
  headingFontCss: string;
  railTone: RailTone;
  autoFullScreenEditor: boolean;
  welcomeLayout: 'spatial' | 'split';
}

export const UI_VARIANTS: Record<UiVariant, UiVariantPreset> = {
  a: {
    id: 'a',
    name: 'Nordic Light',
    shortLabel: 'Proposta A',
    description: 'Perla azzurra · Font Lexend · Barra icone chiara · Editor normale pulito',
    theme: 'perla',
    font: 'lexend',
    headingFontCss: "'SimboliLogici', 'Lexend', system-ui, sans-serif",
    railTone: 'light',
    autoFullScreenEditor: false,
    welcomeLayout: 'spatial',
  },
  b: {
    id: 'b',
    name: 'Obsidian Focus',
    shortLabel: 'Proposta B',
    description: 'Pietra neutra · Font Lexend · Barra icone scura · Editor normale pulito',
    theme: 'pietra',
    font: 'lexend',
    headingFontCss: "'SimboliLogici', 'Lexend', system-ui, sans-serif",
    railTone: 'dark',
    autoFullScreenEditor: false,
    welcomeLayout: 'split',
  },
  c: {
    id: 'c',
    name: 'Focus Full-Screen',
    shortLabel: 'Proposta C',
    description: 'Perla ghiaccio · DM Sans + Lexend · Barra icone · Editor subito a schermo intero',
    theme: 'ghiaccio',
    font: 'lexend',
    headingFontCss: "'SimboliLogici', 'DM Sans', system-ui, sans-serif",
    railTone: 'dark',
    autoFullScreenEditor: true,
    welcomeLayout: 'spatial',
  },
};

export const UI_VARIANT_LIST: UiVariantPreset[] = [UI_VARIANTS.a, UI_VARIANTS.b, UI_VARIANTS.c];

export function isUiVariant(v: unknown): v is UiVariant {
  return v === 'a' || v === 'b' || v === 'c';
}

/** Legge la variante richiesta da URL (`?ui=a|b|c`) o variabile d'ambiente Vercel (`VITE_DEFAULT_UI_VARIANT`). */
export function resolveRequestedUiVariant(): UiVariant | undefined {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('ui')?.toLowerCase();
    if (isUiVariant(param)) return param;
  }
  const envVal = (import.meta.env.VITE_DEFAULT_UI_VARIANT as string | undefined)?.toLowerCase();
  if (isUiVariant(envVal)) return envVal;
  return undefined;
}

export const DEFAULT_SETTINGS: AppSettings = {
  id: 'app',
  font: 'lexend',
  fontSize: 'm',
  spacingLevel: 35,
  theme: 'maria',
  accent: 'default',
  reduceMotion: false,
  spellcheck: true,
  autoCorrect: true,
  onboardingDone: false,
  tourDone: false,
  typeSwitchGuideDone: false,
  uiVariant: 'b',
  railTone: 'light',
  mascotMode: 'playful',
};

export const MASCOT_MODE_OPTIONS: { value: MascotMode; label: string; description: string }[] = [
  { value: 'playful', label: 'Giocosa', description: 'Mascotte marIA e frasi simpatiche ("ha fame di appunti", "sta masticando")' },
  { value: 'calm', label: 'Sobria', description: 'Mascotte marIA con tono neutro e diretto' },
  { value: 'logo_only', label: 'Solo logo', description: 'Solo il logo nella barra: nessuna illustrazione nelle pagine' },
];

export const ACCENT_OPTIONS: { value: AccentChoice; label: string; swatch: string }[] = [
  { value: 'default', label: 'Del tema', swatch: '#196edf' },
  { value: 'viola', label: 'Viola', swatch: '#5847c4' },
  { value: 'blu', label: 'Blu', swatch: '#196edf' },
  { value: 'verde', label: 'Verde bosco', swatch: '#236b58' },
  { value: 'corallo', label: 'Corallo', swatch: '#c04b40' },
  { value: 'ambra', label: 'Ambra', swatch: '#9c5c12' },
];

export const FONT_OPTIONS: { value: FontChoice; label: string; css: string }[] = [
  { value: 'lexend', label: 'Lexend', css: "'SimboliLogici', 'Lexend', system-ui, sans-serif" },
  { value: 'dmsans', label: 'DM Sans', css: "'SimboliLogici', 'DM Sans', system-ui, sans-serif" },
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

const SPACING_MIN = { letter: 0, word: 0, line: 1.5 };
const SPACING_MAX = { letter: 0.06, word: 0.24, line: 1.9 };

export const SPACING_MARKS = [
  { level: 0, label: 'Compatta' },
  { level: 50, label: 'Bilanciata' },
  { level: 100, label: 'Ampia' },
];

export function spacingFor(level: number): { letter: number; word: number; line: number } {
  const t = Math.min(100, Math.max(0, level)) / 100;
  const mix = (a: number, b: number) => a + (b - a) * t;
  return {
    letter: Math.round(mix(SPACING_MIN.letter, SPACING_MAX.letter) * 1000) / 1000,
    word: Math.round(mix(SPACING_MIN.word, SPACING_MAX.word) * 1000) / 1000,
    line: Math.round(mix(SPACING_MIN.line, SPACING_MAX.line) * 100) / 100,
  };
}

export function spacingName(level: number): string {
  return SPACING_MARKS.reduce((best, m) => (Math.abs(m.level - level) < Math.abs(best.level - level) ? m : best)).label;
}

export const LEGACY_SPACING: Record<string, number> = { standard: 0, ampia: 50, molto_ampia: 100 };

export const THEME_OPTIONS: { value: ThemeChoice; label: string; paper: string; ink: string }[] = [
  { value: 'maria', label: 'marIA (crema e blu)', paper: '#fff8e5', ink: '#003f81' },
  { value: 'perla', label: 'Perla azzurra', paper: '#f3f6fa', ink: '#1a2438' },
  { value: 'pietra', label: 'Pietra neutra', paper: '#f2f3f5', ink: '#18191e' },
  { value: 'ghiaccio', label: 'Perla ghiaccio', paper: '#f4f7fb', ink: '#182235' },
  { value: 'crema', label: 'Crema caldo', paper: '#f3efe5', ink: '#2b2925' },
  { value: 'chiaro', label: 'Bianco morbido', paper: '#fafafa', ink: '#1f2328' },
  { value: 'azzurro', label: 'Azzurro tenue', paper: '#e6f0f5', ink: '#1f2a30' },
  { value: 'scuro', label: 'Notte', paper: '#1e1e24', ink: '#e9e4d8' },
];
