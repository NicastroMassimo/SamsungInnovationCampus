/**
 * DALLA RICHIESTA IN CHAT AL TESTO DA SCHEMATIZZARE
 * -------------------------------------------------
 * Una richiesta è un testo incollato, un PDF allegato, o entrambi. Il PDF si usa
 * sempre per intero (scelta del gruppo); per scegliere pagine e paragrafi c'è la
 * "Selezione avanzata" (PdfImporter). Se c'è un PDF, il testo scritto fa da titolo.
 */

/** Paragrafi di un testo incollato: separati da una riga vuota, spazi in più tolti. */
export function paragraphsFromText(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

const MAX_TITLE = 80;

/** Il titolo dello schema: il testo scritto accanto al PDF, il nome del file, o l'inizio del testo. */
export function titleFor(text: string, fileName?: string): string {
  const firstLine = text.trim().split('\n')[0]?.trim() ?? '';
  if (fileName) {
    if (firstLine && firstLine.length <= MAX_TITLE) return firstLine;
    return fileName.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim() || 'Nuovo schema';
  }
  // Testo con una prima riga breve seguita da altro: è un titolo
  const rest = text.trim().slice(firstLine.length).trim();
  if (firstLine && firstLine.length <= MAX_TITLE && rest) return firstLine;
  const words = text.trim().split(/\s+/).slice(0, 6).join(' ');
  return words ? `${words}…` : 'Nuovo schema';
}

/**
 * Testi di prova per i pulsanti "Prova con". Sono testi scolastici generici scritti da noi:
 * non sono appunti di nessuno studente e non imitano lo stile di nessuno.
 */
export const SAMPLE_TEXTS: { label: string; text: string }[] = [
  {
    label: 'Fotosintesi clorofilliana',
    text: `Fotosintesi clorofilliana

La fotosintesi è il processo con cui le piante verdi, le alghe e alcuni batteri producono sostanze organiche usando l'energia della luce. Avviene nei cloroplasti, organuli presenti soprattutto nelle cellule delle foglie, che contengono un pigmento verde chiamato clorofilla.

Nella fase luminosa la clorofilla cattura l'energia della luce solare. Questa energia serve a scindere le molecole d'acqua assorbite dalle radici: si libera ossigeno, che esce dalla foglia attraverso gli stomi, e si producono molecole ricche di energia (ATP e NADPH).

Nella fase oscura, chiamata anche ciclo di Calvin, la pianta usa l'ATP e il NADPH per trasformare l'anidride carbonica presa dall'aria in glucosio. Il glucosio è usato come fonte di energia o immagazzinato sotto forma di amido.

La fotosintesi è fondamentale per la vita sulla Terra: produce l'ossigeno che respiriamo e la materia organica alla base di quasi tutte le catene alimentari.`,
  },
  {
    label: 'Memoria di lavoro',
    text: `Memoria di lavoro (modello di Baddeley)

La memoria di lavoro è il sistema che mantiene e manipola per breve tempo le informazioni necessarie a svolgere un compito, come fare un calcolo a mente o seguire una conversazione. Nel 1974 Alan Baddeley e Graham Hitch proposero un modello formato da più componenti.

L'esecutivo centrale coordina il sistema: dirige l'attenzione, decide quali informazioni elaborare e passa da un compito all'altro. Ha una capacità limitata e non conserva informazioni da solo.

Il circuito fonologico conserva le informazioni verbali e sonore. Comprende un magazzino fonologico, che trattiene i suoni per circa due secondi, e un processo di ripetizione subvocalica che li mantiene attivi.

Il taccuino visuo-spaziale conserva immagini e posizioni nello spazio, per esempio quando si immagina un percorso. Nel 2000 Baddeley aggiunse il buffer episodico, che unisce informazioni di tipo diverso e le collega alla memoria a lungo termine.`,
  },
];
