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
 * La seconda slide parla degli schemi di UNA studentessa (vedi CLAUDE.md, sezione 2): per questo
 * li presenta come "uno dei casi che abbiamo studiato", non come regola generale.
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
      'Molti studenti universitari con DSA si costruiscono schemi personali: a rientri, a elenco, a mappa, con domande o con frasi quasi intere. ' +
      'Gli strumenti più diffusi propongono invece a tutti la stessa mappa a riquadri e frecce.',
    media: { kind: 'image', src: 'benvenuto/tipi-di-schema.webp', alt: 'Esempi di schemi diversi: pagina a rientri, elenco puntato, elenco numerato, schema a graffe, appunti Cornell.' },
  },
  {
    id: 'costruire',
    section: 'problema',
    title: 'Fare lo schema è già studiare',
    text:
      'Prepararlo a mano richiede molto tempo; riceverlo già fatto toglie la parte in cui si impara. ' +
      'In uno dei casi che abbiamo studiato, lo schema tiene poche parole del testo, scelte con cura e quasi mai riscritte.',
    // Solo testo (scelta del gruppo, 28/11)
  },
  {
    id: 'chat',
    section: 'app',
    title: 'Dal testo allo schema, in una chat',
    text: 'Incolla i tuoi appunti o allega un PDF, scegli la materia e invia: marIA prepara una proposta di schema nel tuo stile e la salva nella cartella giusta.',
    media: {
      kind: 'animation',
      src: 'benvenuto/chat-allo-schema.webp',
      still: 'benvenuto/chat-allo-schema-fermo.webp',
      alt: 'Nella chat si incolla un testo sulla fotosintesi; dopo pochi secondi compare la mappa mentale, salvata nella materia Biologia.',
    },
  },
  {
    id: 'stile',
    section: 'app',
    title: 'Impara dai tuoi schemi',
    text: 'Carica qualche schema che hai già fatto, insieme al testo da cui l’hai ricavato: marIA impara quanto scrivi, come disponi le parole e che tipo di schema usi.',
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
    text: 'Sfondo, carattere e spaziatura li scegli tu, provandoli subito su un testo di prova. Non esiste una scelta giusta per tutti.',
    media: { kind: 'image', src: 'benvenuto/lettura.webp', alt: 'La schermata del comfort di lettura: sfondi, caratteri e spaziatura con un testo di prova.' },
  },
  {
    id: 'concentrati',
    section: 'app',
    title: 'Tutto lo schermo per studiare',
    text: 'A schermo intero resta solo lo schema. I tuoi schemi stanno sul tuo dispositivo, divisi per materia, e si aprono anche senza connessione.',
    media: { kind: 'image', src: 'benvenuto/schermo-intero.webp', alt: 'Una mappa sulla fotosintesi a schermo intero, con i comandi piccoli ai bordi.' },
  },
];
