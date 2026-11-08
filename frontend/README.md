# Frontend — Schemi DSA (PWA Local-First)

Applicazione web (PC e tablet) per creare, modificare e studiare schemi personalizzati per studenti con DSA.
Stack: **React 18 + TypeScript + Vite + Tailwind CSS**, **Dexie.js** (IndexedDB), **Zod**, **@xyflow/react**, **PDF.js**, **vite-plugin-pwa**.

## Avvio rapido

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

| Comando | Cosa fa |
| :--- | :--- |
| `npm run dev` | Server di sviluppo con aggiornamento automatico |
| `npm test` | Test (contratto dati, modifiche, DiffCalculator, repository) |
| `npm run build` | Controllo dei tipi + build di produzione + service worker PWA |
| `npm run preview` | Prova la build (anche offline e "Installa app") |
| `npm run format` | Formatta il codice con Prettier |

L'app funziona **senza backend**: usa lo schema demo di Maria e, per i nuovi testi, una bozza offline.

## Cosa c'è

- **Libreria**: elenco degli schemi e dei PDF salvati sul dispositivo; importa ed esporta JSON (`StudySchema`).
- **Editor con 3 viste sullo stesso JSON**:
  1. **Griglia Stile Maria**: Ancora | Concetto | Simbolo | Conseguenza o (domanda-trigger?), con modifica tramite clic, `−/+` per ogni cella, `[?]` per creare una domanda-trigger, 👁️ per svelare la risposta, sotto-righe.
  2. **Caviardage**: clic su una parola per barrarla o riattivarla, barra o riattiva un tipo grammaticale intero, anteprima del testo ridotto con i simboli.
  3. **Mappa**: nodi HTML modificabili (React Flow), trascinamento, frecce, eliminazione. Zoom in alto a sinistra. Il pulsante **🏷 Etichetta freccia** (oppure un clic sulla freccia) apre un riquadro con le etichette pronte (→ = ≠ + // perché…).
- **Zoom semantico**: lo slider globale passa da *Parole chiave* a *Sintagmi* e *Frasi complete*; i tasti `−/+` agiscono sulla singola cella.
- **Studio Attivo**: le risposte delle domande-trigger restano nascoste finché lo studente non le svela.
- **Annulla/Ripristina** (Ctrl+Z / Ctrl+Y) e **autosalvataggio** in IndexedDB.
- **"Salva e aggiorna il mio stile"**: calcola il diff tra la proposta iniziale e lo schema modificato e aggiorna lo **Style DNA** locale (pagina *Il mio stile*).
- **Importazione PDF**: estrae paragrafi e posizioni nel browser con PDF.js; il file non lascia il dispositivo. Lo studente vede le pagine vere del PDF e sopra sceglie **paragrafi, pagine o capitoli interi** (riconosciuti dai titoli) ed **evidenzia le parole chiave**. Con "Salva e continua" si apre l'editor: nella bozza restano le parole evidenziate e le altre sono barrate.
- **Lettura** (accessibilità): font (Lexend, Atkinson Hyperlegible, OpenDyslexic, sistema), dimensione, spaziatura a preset coerenti, 4 sfondi, riduzione delle animazioni.

## Struttura delle cartelle

```text
src/
├── domain/              # Tipi + validatori Zod
│   ├── study-schema.ts  # ⚠ CONTRATTO CONDIVISO con backend/app/schemas/study_schema.py
│   ├── style-dna.ts     # Profilo di stile e risultato del diff
│   └── settings.ts      # Preferenze di accessibilità (font, spaziatura, temi)
├── data/demo/           # estetica-hegel.json: schema demo di Maria (modalità offline)
├── repositories/        # Dexie (IndexedDB) dietro interfacce (Repository Pattern)
├── services/
│   ├── schema-service.ts   # Tutte le modifiche allo schema (toggleToken, stepCellLevel, ...)
│   ├── diff-calculator.ts  # Diff proposta AI ↔ modifiche + aggiornamento Style DNA
│   ├── pdf-extractor.ts    # PDF.js → paragrafi, titoli e posizioni di parole
│   ├── offline-draft.ts    # Bozza senza AI (barra solo le parole vuote più comuni)
│   └── demo-loader.ts
├── api/backend-client.ts   # Chiamate a FastAPI (predisposte, attive solo con VITE_API_BASE_URL)
├── hooks/               # useSchemaEditor (stato, undo, autosalvataggio), useSettings, useHashRoute
└── components/
    ├── views/           # MariaGridView, CaviardageView, ConceptGraphView (+ graph/StudyNode)
    ├── editor/          # EditorPage (barra strumenti e cambio vista)
    ├── pdf/             # PdfImporter (caricamento) + PdfSelector (PDF con selezioni sovrapposte)
    ├── library/  settings/  style-trainer/  layout/  common/
```

## Dove modificare cosa

- **Colori e temi**: le variabili in `src/index.css` (`--paper`, `--ink`, `--accent`, ...). Ogni tema ha un proprio blocco.
- **Font, dimensioni, spaziature**: `src/domain/settings.ts`.
- **Simboli disponibili** (`→ = ≠ + //`): `LOGICAL_OPERATORS` in `src/domain/study-schema.ts`.
- **Testi dell'interfaccia**: si trovano direttamente nei componenti, in italiano.

## Collegamento con il backend (Elio)

1. Copia `.env.example` in `.env` e imposta `VITE_API_BASE_URL=http://localhost:8000`.
2. Al momento della creazione di uno schema, l'app chiama `POST /api/generate-schema` con `{ title, paragraphs, sourceDocumentId, styleProfile }` e valida la risposta con Zod. Se il backend non risponde, crea la bozza offline.
3. `learnFromDiff()` (`POST /api/learn-from-diff`) è già pronta in `api/backend-client.ts` ma non è ancora richiamata: il punto in cui collegarla è segnato con un `TODO` in `components/editor/EditorPage.tsx`.

Per provare un JSON prodotto dal backend senza collegamenti: **Libreria → Importa JSON**. Se il file non rispetta il contratto, l'app indica quale campo è sbagliato.

### Note sul contratto `StudySchema`
- Il JSON demo segue alla lettera l'esempio in `Architettura_App_Mappe_Concettuali_Local_First.md`.
- Campi resi opzionali per tollerare il JSON d'esempio: `subRows[].leftAnchor`, `caviardageTokens[].pos/role/symbolReplacement/isHiddenAnswer`, `graph nodes[].questionText/isRevealed`.
- Il frontend aggiunge il valore di `pos` `"FUNC"` (parola vuota riconosciuta dalla bozza offline, senza spaCy).
