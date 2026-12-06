/**
 * MATERIE (cartelle degli schemi)
 * -------------------------------
 * Lo studente raccoglie i suoi schemi per materia (Biologia, Diritto privato...), come
 * nel progetto grafico docs/Progetto_UI_DSA-1.pdf. Una materia vive solo nel browser:
 * non fa parte di `StudySchema` e il backend non la vede.
 */
export interface Subject {
  id: string;
  name: string;
  /** Uno dei colori di SUBJECT_COLORS: il pallino accanto al nome. */
  color: string;
  createdAt: string;
}

/** I cinque colori del progetto grafico. */
export const SUBJECT_COLORS: { hex: string; label: string }[] = [
  { hex: '#c39a3a', label: 'Ocra' },
  { hex: '#4f7ca8', label: 'Blu' },
  { hex: '#2c6150', label: 'Verde' },
  { hex: '#b65a44', label: 'Rosso' },
  { hex: '#7a5f9b', label: 'Viola' },
];

/** Nelle rotte: gli schemi che non stanno in nessuna materia. */
export const NO_SUBJECT = 'senza-materia';

/** Il colore per una nuova materia: il primo non ancora usato, poi si ricomincia. */
export function nextSubjectColor(existing: Subject[]): string {
  const used = new Set(existing.map((s) => s.color));
  return (SUBJECT_COLORS.find((c) => !used.has(c.hex)) ?? SUBJECT_COLORS[existing.length % SUBJECT_COLORS.length]).hex;
}
