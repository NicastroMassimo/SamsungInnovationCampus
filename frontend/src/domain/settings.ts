/**
 * PREFERENZE DI ACCESSIBILITÀ
 * ---------------------------
 * Basate su RicercaDSA.md: nessun font è "universalmente migliore", quindi
 * lasciamo scegliere font, dimensione, spaziatura e sfondo allo studente.
 * La spaziatura è UNA sola regolazione continua (da 0 a 100) che fa crescere insieme
 * lettere, parole e righe: aumentare solo lo spazio tra le lettere senza aumentare
 * quello tra le parole può peggiorare la lettura.
 */
export type FontChoice = 'lexend' | 'atkinson' | 'opendyslexic' | 'system';
export type FontSize = 'm' | 'l' | 'xl' | 'xxl';
export type ThemeChoice = 'crema' | 'chiaro' | 'azzurro' | 'scuro';

export interface AppSettings {
  id: 'app';
  font: FontChoice;
  fontSize: FontSize;
  /** Spaziatura da 0 (compatta) a 100 (molto ampia): lettere, parole e righe crescono insieme. */
  spacingLevel: number;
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
  spacingLevel: 50,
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

/**
 * Gli estremi della spaziatura. Il livello 0 è la spaziatura normale, 100 quella più ampia;
 * in mezzo i valori crescono in proporzione (50 = la vecchia "Ampia", che resta il default).
 */
const SPACING_MIN = { letter: 0, word: 0, line: 1.5 };
const SPACING_MAX = { letter: 0.06, word: 0.24, line: 1.9 };

/** Nomi mostrati sotto la barra, nei tre punti di riferimento (0, 50, 100). */
export const SPACING_MARKS = [
  { level: 0, label: 'Compatta' },
  { level: 50, label: 'Bilanciata' },
  { level: 100, label: 'Ampia' },
];

/** I tre valori di un livello: spazio tra le lettere e tra le parole in em, interlinea come moltiplicatore. */
export function spacingFor(level: number): { letter: number; word: number; line: number } {
  const t = Math.min(100, Math.max(0, level)) / 100;
  const mix = (a: number, b: number) => a + (b - a) * t;
  return {
    letter: Math.round(mix(SPACING_MIN.letter, SPACING_MAX.letter) * 1000) / 1000,
    word: Math.round(mix(SPACING_MIN.word, SPACING_MAX.word) * 1000) / 1000,
    line: Math.round(mix(SPACING_MIN.line, SPACING_MAX.line) * 100) / 100,
  };
}

/** Il nome del punto di riferimento più vicino (per chi legge la barra a voce). */
export function spacingName(level: number): string {
  return SPACING_MARKS.reduce((best, m) => (Math.abs(m.level - level) < Math.abs(best.level - level) ? m : best)).label;
}

/** Le preferenze salvate prima del 23/11 avevano tre preset: diventano il livello corrispondente. */
export const LEGACY_SPACING: Record<string, number> = { standard: 0, ampia: 50, molto_ampia: 100 };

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
