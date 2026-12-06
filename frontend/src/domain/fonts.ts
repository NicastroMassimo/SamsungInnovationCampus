/**
 * CARATTERI PER IL TESTO DEGLI SCHEMI
 * -----------------------------------
 * Lo studente può cambiare il carattere di singoli elementi (righe, riquadri, celle).
 * Se un elemento non ne ha uno, usa quello scelto in "Lettura" per tutta l'app.
 * `word` è il nome usato nel file Word: se il computer non ha quel carattere, Word ne usa uno simile.
 */
export interface SchemaFont {
  id: string;
  label: string;
  css: string;
  word: string;
}

export const SCHEMA_FONTS: SchemaFont[] = [
  { id: 'lexend', label: 'Lexend', css: "'Lexend', system-ui, sans-serif", word: 'Lexend' },
  { id: 'atkinson', label: 'Atkinson Hyperlegible', css: "'Atkinson Hyperlegible', system-ui, sans-serif", word: 'Atkinson Hyperlegible' },
  { id: 'opendyslexic', label: 'OpenDyslexic', css: "'OpenDyslexic', system-ui, sans-serif", word: 'OpenDyslexic' },
  { id: 'verdana', label: 'Verdana', css: 'Verdana, Geneva, sans-serif', word: 'Verdana' },
  { id: 'arial', label: 'Arial', css: 'Arial, Helvetica, sans-serif', word: 'Arial' },
  { id: 'comic', label: 'Comic Sans', css: "'Comic Sans MS', 'Comic Neue', cursive", word: 'Comic Sans MS' },
  { id: 'times', label: 'Times New Roman', css: "'Times New Roman', Times, serif", word: 'Times New Roman' },
];

const BY_ID = new Map(SCHEMA_FONTS.map((f) => [f.id, f]));

/** Il carattere CSS di un elemento, o undefined per usare quello dell'app. */
export const fontCss = (id?: string) => (id ? BY_ID.get(id)?.css : undefined);
/** Il nome del carattere per il file Word, o undefined. */
export const fontWord = (id?: string) => (id ? BY_ID.get(id)?.word : undefined);
