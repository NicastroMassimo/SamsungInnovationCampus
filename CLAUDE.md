# CLAUDE.md — Guida per Agenti AI (Samsung Innovation Campus 2026 - Gruppo 5)

Questo file fornisce il contesto completo del progetto, le decisioni architetturali vincolanti e le convenzioni di sviluppo per qualsiasi agente AI (Antigravity, Claude Code, ecc.) che lavora su questo repository.

---

## 1. Contesto e Obiettivo del Progetto
- **Programma:** Samsung Innovation Campus 2026 (Samsung + Università di Pisa).
- **Tema:** Tecnologia per l'inclusione — **Apprendimento inclusivo per studenti con DSA**.
- **Scadenza Consegna Project Work:** **7 Dicembre 2026** (Closing Event: **16 Dicembre 2026**).
- **Team (Gruppo 5):**
  - **Elio Torraj** (Magistrale AI, UniPi)
  - **Massimo Nicastro** (Triennale Informatica, UniPi)
  - **Valentina Mandolfo** (Ing. Biomedica, UniPi)
  - **Davide Malloggi** (Ing. Elettronica, UniPi)

### Cosa rende unico questo progetto (Da NON perdere mai di vista)
Non stiamo costruendo un semplice generatore di mappe concettuali standard (come *Algor Education*). Il nostro progetto risolve due problemi specifici:
1. **Adattamento allo stile idiosincratico dello studente DSA (Caso studio principale: "Stile Maria"):**
   - Maria non usa alberi di rettangoli e frecce, ma un **metodo ibrido** composto da:
     - **Caviardage / Svuotamento sintattico:** cancellazione di articoli, preposizioni e verbi ausiliari lasciando solo i concetti portanti e operatori simbolici (`=`, `≠`, `+`, `//`, `→`).
     - **Griglia spaziale a 3 colonne:** `Ancora (es. Autore/Tema)` a sinistra | `Concetto/Azione` al centro | `Conseguenza/Target` a destra.
     - **Domande-Trigger tra parentesi:** invece di scrivere subito il complemento chiave, inserisce una domanda attiva (es. `(da chi?)`, `(contro cosa?)`, `(quale?)`) con risposta nascosta per costringersi a ricordare attivamente durante la ripetizione.
2. **Risoluzione del "Paradosso Pedagogico" e Modificabilità Zero-Prompt:**
   - Lo schema proposto dall'AI deve essere modificabile all'istante con un clic/drag offline (senza rifare prompt).
   - Quando l'utente modifica lo schema nell'editor e salva, il sistema calcola il **diff** tra lo schema proposto dall'AI e quello modificato dall'utente per aggiornare il suo profilo di stile (`Style DNA` + esempi *Few-Shot*).

---

## 2. Stack Tecnologico Vincolante

### Frontend (`/frontend`)
- **Framework:** `React 18` + `TypeScript` + `Vite` (NON usare Vanilla TypeScript manipolando il DOM manualmente).
- **Styling:** `Tailwind CSS` con attenzione all'accessibilità DSA (font ad alta leggibilità come *Lexend* / *OpenDyslexic*, contrasto morbido, spaziatura generosa).
- **Viste Editor (basate sullo stesso JSON `StudySchema`):**
  1. `MariaGridView`: Componenti React/HTML su griglia CSS a 3 colonne con editing inline e toggle delle domande-trigger.
  2. `CaviardageView`: Testo originale tokenizzato dove ogni parola è cliccabile per barrarla/riattivarla (`kept: true/false`).
  3. `ConceptGraphView`: Libreria **`@xyflow/react` (React Flow)** con Custom Nodes HTML (NON usare `Cytoscape.js` perché disegna su `<canvas>` e impedisce l'editing HTML inline agevole e il caviardage).
- **Storage Locale (Local-First):** `Dexie.js` (`IndexedDB`) incapsulato dietro il **Repository Pattern**.
- **Validazione Client:** `Zod`.

### Backend (`/backend`)
- **Framework:** `Python 3.11+` + `FastAPI` + `Pydantic v2`.
- **Pipeline NLP (Obbligatoria nel flusso):**
  - `spaCy` (`it_core_news_md` o `it_core_news_sm`): POS-tagging e Dependency Parsing in italiano per identificare automaticamente parole vuote (articoli, preposizioni, ausiliari) per il caviardage e ruoli sintattici (soggetto/verbo/complemento).
  - `KeyBERT` + `sentence-transformers` (`paraphrase-multilingual-MiniLM-L12-v2`): estrazione di keyword semantiche, allineamento automatico paragrafo-libro ↔ pagina-schema di Maria, e selezione dinamica dei 3 esempi *Few-Shot* più simili.
  - **Metriche di leggibilità:** Calcolo dell'**Indice Gulpease** (specifico per la lingua italiana) e del tasso di compressione prima e dopo lo schema.
- **Provider AI:** Client LLM modulare (es. Google Gemini 2.5 Flash / Pro tramite SDK ufficiale `google-genai` o OpenAI) con output strutturato validato da `Pydantic`.

---

## 3. Regole di Codifica per gli Agenti AI

1. **Unico Contratto Dati Polimorfico e Multi-Granulare (`StudySchema`):**
   - Qualsiasi modifica allo schema JSON deve essere sincronizzata tra `backend/app/schemas/study_schema.py` (Pydantic) e `frontend/src/domain/study-schema.ts` (TypeScript + Zod).
   - Lo schema deve sempre contenere:
     - i dati per supportare le 3 viste (`caviardageTokens`, `mariaRow`, `graphRepresentation`);
     - **le 3 varianti di granularità testuale (`keyword`, `phrase`, `full`)** per ogni concetto/risposta, così che nessuno studente DSA perda informazioni utili e chiunque possa espandere o comprimere la densità del testo (globalmente o sul singolo nodo con `[+]/[-]`) istantaneamente e offline (zero nuove chiamate API).
   - Quando l'utente espande/comprime blocchi o modifica il testo, il `DiffCalculator` registra anche la preferenza di granularità (`telegraphic` vs `conceptual_phrases` vs `full_discourse`) per aggiornare il `Style DNA`.
2. **Nessuna Chiave API nel Frontend:**
   - Le chiavi API LLM vanno lette esclusivamente da `backend/.env` (mai committato su git; mantenere sempre aggiornato `backend/.env.example`).
3. **Modalità Offline / Demo-Safe:**
   - Prevedere sempre un fallback o dataset pre-caricato del caso studio di Maria così che l'interfaccia e la demo funzionino anche senza connessione o senza consumare crediti API durante lo sviluppo UI.
4. **Codice Semplice, Modulare e Leggibile da 4 Studenti:**
   - Evitare astrazioni eccessive. Commentare chiaramente i passaggi chiave della pipeline NLP e dei componenti UI così che tutti i membri del gruppo (inclusi chi fa UX/presentazione) possano leggere e modificare i parametri.

---

## 4. Documenti di Riferimento nel Repository
Leggere sempre questi file prima di proporre modifiche strutturali:
1. `Specifiche.md` — Obiettivi funzionali, feature e blocchi di lavoro aggiornati.
2. `Architettura_App_Mappe_Concettuali_Local_First.md` — Architettura tecnica dettagliata, modello JSON polimorfico, struttura cartelle e API.

---

## 5. Knowledge Graph del Progetto (graphify)
Nella cartella `graphify-out/` c'è un grafo della conoscenza dell'intero repository: codice, documenti e screenshot.
- **Quando usarlo:** per domande che attraversano più file o documenti (es. "come si collega X a Y", "cosa dipende da `StudySchema`", "quale documento motiva questa scelta") e per domande strutturali (moduli, ponti tra comunità, dipendenze). Interrogalo **prima** di leggere i file uno a uno, con `graphify query "<domanda>"` (oppure `/graphify query`, `/graphify path`, `/graphify explain`), e cita il `source_location` dei fatti riportati.
- **Quando NON usarlo:** per ricerche puntuali ("dov'è definita la funzione X") basta una ricerca nel codice, più veloce e precisa.
- **Il grafo può essere vecchio:** è una fotografia del repository al momento in cui è stato generato (vedi la data in `graphify-out/cost.json`). Prima di fidarti di una risposta, controlla se i file coinvolti sono cambiati dopo quella data (es. `git log --since=<data> --stat`). Se sono cambiati, verifica direttamente sul codice e proponi all'utente di aggiornare il grafo con `/graphify . --update` (rielabora solo i file nuovi o modificati).
- Se `graphify-out/` non esiste, rispondi come al solito e, se la domanda lo giustifica, proponi di generarlo con `/graphify .`.
