/**
 * LE SLIDE DEL CAROSELLO DI BENVENUTO
 * -----------------------------------
 * Prima il problema, poi cosa fa l'app. I testi si possono cambiare qui senza toccare
 * il componente (`components/onboarding/WelcomeCarousel.tsx`).
 *
 * Le immagini stanno in `frontend/public/benvenuto/`: sono schermate dell'app con contenuti
 * generici di scuola (fotosintesi, Sistema solare, ciclo dell'acqua). NON contengono appunti
 * o schemi di studenti. Le due animazioni hanno anche un'immagine ferma (`still`) per la
 * pausa e per chi ha scelto "Riduci le animazioni".
 *
 * Per aggiungere un video: `media: { kind: 'video', src: 'benvenuto/x.mp4', poster: 'benvenuto/x.webp' }`.
 * I video partono solo con un clic, senza audio.
 *
 * `figures` (numeri grandi) è disponibile ma al momento non è usato.
 */
export type SlideMedia =
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'animation'; src: string; still: string; alt: string }
  | { kind: 'video'; src: string; poster?: string; alt: string }
  | { kind: 'figures'; figures: { value: string; label: string }[] };

export interface WelcomeSlide {
  id: string;
  /** "Il problema" o "Cosa fa marIA": l'etichetta sopra il titolo. */
  section: 'problema' | 'app';
  title: string;
  text: string;
  /** Facoltativo: senza, la slide mostra solo il testo, a tutta larghezza. */
  media?: SlideMedia;
}

export const WELCOME_SLIDES: WelcomeSlide[] = [
  {
    id: 'stili',
    section: 'problema',
    title: 'Ogni studente studia a modo suo',
    text:
      'Ognuno ha il proprio metodo per creare schemi efficaci: mappe concettuali, diagrammi, elenchi puntati.\n' +
      'In marIA hai a disposizione oltre 15 template da cui puoi scegliere.',
    media: { kind: 'image', src: 'benvenuto/tipi-di-schema.webp', alt: 'Esempi di schemi diversi: pagina a rientri, elenco puntato, elenco numerato, schema a graffe, appunti Cornell.' },
  },
  {
    id: 'costruire',
    section: 'problema',
    title: 'Schematizzare fa parte dello studio',
    text:
      'Uno schema generico e non personalizzabile non contribuisce alla memorizzazione e all’apprendimento. ' +
      'Lo schema migliore è quello che rispecchia il tuo stile.',
  },
  {
    id: 'stile',
    section: 'app',
    title: 'Lo stile è il cuore di marIA',
    text: 'Carica 3–5 schemi che hai già fatto, insieme agli appunti da cui li hai ricavati: marIA impara quante parole tieni, come le disponi e che struttura preferisci.',
    media: { kind: 'image', src: 'benvenuto/insegna-lo-stile.webp', alt: 'La schermata per caricare le coppie: fonte di partenza e schema associato.' },
  },
  {
    id: 'modifica',
    section: 'app',
    title: 'Si corregge con un clic',
    text: 'Tocca un riquadro: compaiono solo i comandi che servono. Con il “+” aggiungi un ramo e scrivi subito; colori, carattere e forma si scelgono da una tendina.',
    media: {
      kind: 'animation',
      src: 'benvenuto/nuovo-ramo.webp',
      still: 'benvenuto/nuovo-ramo-fermo.webp',
      alt: 'Su una mappa del Sistema solare si tocca il riquadro centrale, si preme “+” e si scrive “Pianeti nani” nel nuovo ramo.',
    },
  },
  {
    id: 'impara',
    section: 'app',
    title: 'Più la usi, più ti somiglia',
    text: 'Quando hai finito di correggere, “Salva e insegna al mio stile”: lo schema corretto diventa un esempio, e la proposta successiva ne tiene conto.',
    media: { kind: 'image', src: 'benvenuto/impara-dalle-correzioni.webp', alt: 'Dopo “Salva e insegna al mio stile” l’app conferma: imparato, una aggiunta.' },
  },
  {
    id: 'tipi',
    section: 'app',
    title: '17 modi di fare uno schema',
    text: 'Pagina a rientri, elenchi, mappe mentali e concettuali, linee del tempo, tabelle, tela libera… Scegli il tuo e cambialo quando vuoi, senza perdere niente.',
    media: { kind: 'image', src: 'benvenuto/scegli-il-tipo.webp', alt: 'La scelta del tipo di schema, con un esempio disegnato per ciascun tipo.' },
  },
  {
    id: 'lettura',
    section: 'app',
    title: 'Leggi come ti è più comodo',
    text: 'Sfondo, carattere e spaziatura li scegli tu, così puoi creare l’ambiente che più si adatta alle tue esigenze.',
    media: { kind: 'image', src: 'benvenuto/lettura.webp', alt: 'La schermata del comfort di lettura: sfondi, caratteri e spaziatura con un testo di prova.' },
  },
  {
    id: 'concentrati',
    section: 'app',
    title: 'Tutto lo schermo per studiare',
    text:
      'Puoi navigare nello schema con la visualizzazione a schermo intero.\n' +
      'I tuoi schemi sono salvati sul tuo dispositivo, divisi per materia e sono disponibili offline.',
    media: { kind: 'image', src: 'benvenuto/schermo-intero.webp', alt: 'Una mappa sulla fotosintesi a schermo intero, con i comandi piccoli ai bordi.' },
  },
];
