# Frontend — Schemi DSA (PWA Local-First)

Applicazione web (PC e tablet) per creare e correggere schemi di studio nello stile del singolo studente con DSA.
Stack: **React 18 + TypeScript + Vite + Tailwind CSS**, **Dexie.js** (IndexedDB), **Zod**, **@xyflow/react**, **PDF.js**, **docx**, **html-to-image**, **vite-plugin-pwa**.

## Avvio rapido

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173 (cerca il backend su http://localhost:8000)
```

| Comando | Cosa fa |
| :--- | :--- |
| `npm run dev` | Server di sviluppo con aggiornamento automatico |
| `npm test` | Test (contratto, operazioni di modifica, disposizione sulla tela, editor di testo, repository) |
| `npm run build` | Controllo dei tipi + build di produzione + service worker PWA |
| `npm run preview` | Prova la build (anche offline e "Installa app") |
| `npm run format` | Formatta il codice con Prettier |

Senza backend l'app funziona lo stesso: schema di esempio generico e schemi costruiti a mano con il testo accanto.

## L'idea in una riga

Un solo JSON (`StudySchema`): una lista di **elementi** (testo, domanda, titolo, immagine) con proprietà facoltative (genitore, rientro, frecce, data, cella, posizione, aspetto). Il **tipo di schema** (`domain/catalog.ts`, 17 tipi) decide solo come disporli e quale editor usare. Si cambia tipo senza perdere nulla.

## Cosa c'è

- **Il mio stile** (`components/style/StylePage.tsx`): più profili (uno per studente); caricamento di testo + schema già fatto (PDF o immagini); analisi dell'AI con 3 proposte provate sul testo dello studente, confrontabili con il suo schema vero; altre proposte; descrizione a parole (anche dettata, con pulsanti rapidi); indicazioni modificabili a mano; misure del suo stile.
- **Nuovo schema** (`components/pdf/PdfImporter.tsx`): PDF o testo incollato, scelta di paragrafi/capitoli/pagine o **tutto il PDF** e delle parole chiave; la barra si nasconde scorrendo verso il basso. Con "Consiglia suddivisione" l'AI divide il testo in sezioni di significato (capitoli, argomenti), lo studente spunta quelle che vuole e ottiene uno schema per sezione, raccolti insieme nella libreria (`StudySchema.collection`). Si sceglie il tipo e si genera la **bozza completa** ("suggerimenti, costruisco io" è visibile ma disattivata). Se l'AI fallisce lo dice e offre "Faccio da solo, senza AI".
- **Paragrafi dal PDF** (`services/pdf-extractor.ts`): l'interlinea si misura su ogni pagina (funziona con interlinea singola, 1,5, doppia); si scartano solo i frammenti senza lettere.
- **Pagina iniziale** (`components/library/`): schemi salvati, raccolte per sezioni, PDF e la **galleria dei 17 tipi** (`TypeGallery.tsx`): per ogni tipo nome, descrizione, anteprima disegnata dall'editor vero (solo quando arriva sullo schermo) e "Prova a modificarlo" (copia nella libreria). Gli esempi sono in `data/demo/type-examples.ts` (generici; un test controlla che ci sia un esempio valido per ogni tipo del catalogo); il tipo del profilo attivo è segnato "il tuo tipo".
- **Tipo dello schema**: nell'editor e in "Nuovo schema" si vede solo il tipo attuale con "Cambia" (`TypeChooser` in `components/editors/TypePicker.tsx`); il menu completo (`TypePicker`) resta nella scelta dello stile.
- **Editor** (`components/editor/EditorPage.tsx` + `components/editors/`):
  - `TextEditor` "tipo Word" per pagina a rientri, elenchi, graffe, Cornell: Invio, Tab (rientro a inizio riga, un passo di spazio in mezzo), Maiusc+Tab, Backspace, frecce; gli stessi comandi come pulsanti per il tablet; immagini. Foglio centrato proporzionato all'A4 (carattere, rientri e TAB in `cqw`, stessa griglia per rientri e TAB), zoom A−/A+. Righe trascinabili con la maniglia ⠿, anche più insieme (clic, Maiusc+clic, Ctrl+clic). "• Elenco" e "1. Numerato" sulle righe selezionate; Invio continua l'elenco, Invio su una voce vuota lo chiude (`services/text-lists.ts`).
  - `CanvasEditor` per mappe, alberi, flussi, lisca di pesce, cicli, processi, linee del tempo, tela libera, insiemi: barra dei comandi sopra la tela; trascina, ridimensiona dagli angoli, doppio clic per scrivere, rami, frecce con etichetta; "＋ Testo libero" (testo senza riquadro, anche forma "Solo testo"); per il testo grassetto/corsivo/sottolineato, elenco puntato o numerato, dimensione in px, allineamento, colore; per il riquadro forma e colore (6 colori pronti + 🎨 colore libero + ✕); tutto vale per la selezione multipla (Ctrl+clic su PC, "☑ Seleziona più elementi" su tablet, rettangolo trascinando sul vuoto). Collegare: trascinando (anche col dito) da un pallino fino all'altro elemento, oppure "↗ Collega" e due tocchi. Toccando una freccia o un ramo: linea piena/tratteggiata/a puntini, spessore, colore, punta (nessuna, fine, entrambi i capi), etichetta. "✦ Sistema la mappa" (disposizione ordinata con le misure vere, mappa mentale = bilanciata a due lati) e "🎨 Colori per ramo"; la disposizione imparata dagli schemi dello studente arriva in `schema.arrangement`. Le linee partono dal lato rivolto verso l'altro elemento; alla prima modifica le posizioni visibili vengono fissate, così nulla si sposta da solo.
  - Sfondo del foglio o della tela scelto nella barra dell'editor: resta nella stampa, nel PNG e nel Word.
  - `TableEditor` per tabelle di confronto e griglie.
  - `SourcePanel`: testo originale accanto; suggerimenti cliccabili (modalità assistenza) e "aggiungi la selezione".
  - Cambio di tipo dalla barra, Annulla/Ripristina, autosalvataggio, **Scarica**: Word, PNG (tele), stampa/PDF, JSON.
  - **"Salva e insegna al mio stile"**: conta le correzioni e manda lo schema al backend, che lo trasforma in esempi del profilo.
- **Testo libero (1b)**: controllo ortografico in italiano, "Correggi mentre scrivo" (a fine parola, con annulla) e "✓ Correggi gli errori" (tutto il testo), tramite `POST /api/correct-text` senza AI.
- **Formattazione in ogni schema**: `components/editors/controls.tsx` → `TextFormatBar` (carattere da `domain/fonts.ts`, G/C/S, dimensione, allineamento, colore) in pagina, tabella e tela; anche nel Word. Con alcune lettere selezionate vale solo per quelle (`StudySchema` → `marks`), altrimenti per la riga/riquadro/cella intera. Ctrl+B/I/U. Le caselle di testo sono `components/editors/RichLine.tsx` (contentEditable); le operazioni sui pezzi sono in `services/rich-text.ts`.
- **Lettura** (accessibilità): font, dimensione, spaziatura a preset, 4 sfondi, riduzione delle animazioni.

## Struttura delle cartelle

```text
src/
├── domain/
│   ├── study-schema.ts  # ⚠ CONTRATTO CONDIVISO con backend/app/schemas/study_schema.py
│   ├── catalog.ts       # ⚠ tipi di schema, stessi id di backend/app/schemas/catalog.py
│   ├── style-dna.ts     # profilo di stile
│   └── settings.ts      # preferenze di accessibilità + profilo attivo
├── data/demo/           # esempio-generico.json e type-examples.ts (non sono lo stile di nessuno studente)
├── repositories/        # Dexie (IndexedDB) dietro interfacce
├── services/
│   ├── schema-ops.ts       # tutte le modifiche allo schema (ricette Immer, annulla gratis)
│   ├── layout.ts           # disposizione automatica sulla tela per tipo
│   ├── text-markers.ts     # pallini e numeri degli elenchi
│   ├── rich-text.ts        # formato di singole lettere/parole (marks) e casella modificabile
│   ├── export.ts           # Word, JSON (il PNG lo fornisce CanvasEditor)
│   ├── correction-stats.ts # aggiunte / tolte / cambiate / spostate
│   ├── pdf-extractor.ts · offline-draft.ts · demo-loader.ts
├── api/backend-client.ts   # chiamate a FastAPI, risposte validate con Zod
├── hooks/               # useSchemaEditor, useSettings, useHashRoute
└── components/
    ├── editors/         # TextEditor, CanvasEditor, TableEditor, SourcePanel, SchemaView, TypePicker
    ├── style/           # StylePage
    ├── editor/  pdf/  library/  settings/  layout/  common/
```

## Dove modificare cosa

- **Nuovo tipo di schema**: una voce in `domain/catalog.ts` e una in `backend/app/schemas/catalog.py` (stesso `id`). Se serve una disposizione nuova, aggiungerla in `services/layout.ts`.
- **Colori e temi**: variabili in `src/index.css`. **Colori dei nodi**: `COLORS` in `CanvasEditor.tsx`.
- **Font, dimensioni, spaziature**: `src/domain/settings.ts`.
- **Database locale**: se cambia il contratto, nuova `this.version(N)` in `repositories/db.ts` (la versione 2 ha cancellato gli schemi del vecchio formato).

## Collegamento con il backend

- Indirizzo: `VITE_API_BASE_URL` in `.env`; se vuoto, in sviluppo si usa `http://localhost:8000`.
- Le risposte di `generate-schema` e `style/preview` sono validate con Zod; un tipo di schema sconosciuto viene rifiutato.
- Gli errori del backend (`{ detail }`) sono mostrati allo studente così come sono.
