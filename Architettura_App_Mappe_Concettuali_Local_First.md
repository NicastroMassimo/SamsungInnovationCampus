# Architettura dell'Applicazione Adattiva di Schemi e Mappe per DSA (Local-First)

> **Correzione dell'11 novembre 2026.** In questo documento lo "Stile Maria" è descritto come *griglia a 3 colonne, svuotamento sintattico, domande-trigger sistematiche con risposta nascosta, niente frecce*. Quella descrizione era stata generata da un assistente AI e **non corrisponde agli schemi reali di Maria**. Lo stile misurato sui suoi PDF è in `AGENTS.md`, sezione 2: fa fede quella. Inoltre spaCy, KeyBERT e sentence-transformers **non sono obbligatori**. Il resto del documento (obiettivi, scelte del frontend, contratto dati) resta valido.

> **Aggiornamento del 12 novembre 2026.** Anche il contratto dati descritto qui (blocchi con `mariaRow`, tre viste fisse, livelli keyword/phrase/full, risposte nascoste) è **superato**. Ora lo schema è un insieme di elementi che può essere disposto in 17 tipi diversi (pagina a rientri, elenchi, mappe, linee del tempo, tabelle, tela libera...), e lo stile di ogni studente si impara dai suoi schemi. Fanno fede `CLAUDE.md` (sezione 3) e `docs/2026-11-12_Schemi_per_tutti_gli_stili.md`. Questo documento resta valido per il problema, gli obiettivi e le scelte di accessibilità.

## 1. Obiettivo e Principi Architetturali

L'applicazione è una **PWA Local-First** per PC e tablet progettata per studenti con DSA. Permette di importare PDF (libri, dispense), estrarne il testo, analizzarlo con tecniche **NLP** (`spaCy` + `KeyBERT` + `sentence-transformers`) e generare tramite **LLM** schemi altamente personalizzati sullo stile cognitivo dell'utente (con focus primario sullo **"Stile Maria"**: *griglia spaziale 2D + caviardage + domande-trigger attive*, affiancato dalla *mappa concettuale a nodi*).

Il cloud/backend viene usato solo per l'elaborazione NLP/AI: nell'MVP non sono previsti account utente, login o database cloud obbligatori.

**Principi cardine:**
- **Local-First:** i PDF, gli schemi generati, i profili di stile dell'utente (`Style DNA`), gli esempi storici (*Few-Shot*) e le modifiche restano salvati sul dispositivo in `IndexedDB`.
- **Sicurezza:** il frontend non contiene chiavi API; tutte le chiamate al modello AI passano dal backend `FastAPI`.
- **Separazione Logica ↔ Vista (JSON Polimorfico):** l'AI e la pipeline NLP producono un **unico modello JSON semantico astratto** (`StudySchema`), indipendente dalla libreria grafica. Il frontend può "vestire" lo stesso JSON in 3 viste interattive diverse senza rigenerare nulla:
  1. **Vista Stile Maria (Griglia Spaziale 2D + Domande-Trigger)**
  2. **Vista Caviardage Didattico (Riduzione interattiva del testo)**
  3. **Vista Mappa a Nodi (Grafo interattivo)**
- **Zero Prompt-Loop (Modificabilità immediata):** ogni blocco, parola o domanda è un vero elemento HTML modificabile con un clic, doppio clic o trascinamento offline.
- **Apprendimento dalle modifiche (Diff Loop):** quando l'utente modifica lo schema proposto dall'AI nell'editor, il sistema confronta `schema_proposto` e `schema_modificato` per aggiornare automaticamente il profilo stile dell'utente.

---

## 2. Strumenti Scelti e Motivazioni

### Frontend e Interfaccia Utente

| Tecnologia | Utilizzo | Perché |
| :--- | :--- | :--- |
| **React 18 + TypeScript** | Architettura UI e gestione stato | Permette di costruire blocchi interattivi (parole cliccabili per il caviardage, caselle domanda-risposta, griglie dinamiche) come componenti HTML dichiarativi. È inoltre lo stack su cui gli assistenti AI (Claude Code / Antigravity) generano codice più pulito e affidabile. |
| **Vite** | Dev server e bundler | Avvio istantaneo, configurazione minimale e build ottimizzata. |
| **Tailwind CSS** | Styling responsive e accessibile | Ideale per creare rapidamente interfacce pulite ad alta leggibilità per DSA (contrasto controllato, spaziatura ampia, font dedicati come *OpenDyslexic* / *Lexend*). |
| **vite-plugin-pwa** | Funzionalità PWA e offline | Gestisce manifest, service worker e installabilità su tablet (es. Samsung Galaxy Tab) e PC. |

**Perché React invece di Vanilla TypeScript?**
In un'applicazione dove la modifica di un nodo o di una parola deve aggiornare contemporaneamente la vista a griglia, la vista caviardage, la vista grafo, la barra degli strumenti e l'autosalvataggio su IndexedDB, usare Vanilla TypeScript richiederebbe centinaia di manipolazioni manuali del DOM (`document.getElementById`, listener manuali) soggette a bug di sincronizzazione. Con React la vista è una funzione diretta del JSON dello schema.

---

### Motori di Visualizzazione ed Editing (Le 3 Viste)

| Tecnologia | Utilizzo | Perché |
| :--- | :--- | :--- |
| **Componenti HTML/React + CSS Grid** | **Vista 1: Stile Maria** (Griglia 2D + Domande-Trigger) e **Vista 2: Caviardage** | Lo stile di Maria usa l'allineamento spaziale in colonne (`Ancora` \| `Concetto + Simboli` \| `(Domanda?)`) e la cancellazione selettiva di parole dal testo. Usando veri elementi DOM (`<div>`, `<span>`, `contentEditable`), il testo va a capo da solo, non si sovrappone mai e permette bottoni interni (es. svela risposta `👁️` o clicca parola per barrarla). |
| **React Flow (`@xyflow/react`)** | **Vista 3: Mappa Concettuale a Nodi** | A differenza di `Cytoscape.js` (che disegna pixel su un `<canvas>` rendendo complesso l'editing inline del testo e l'inserimento di bottoni/domande dentro i nodi), in React Flow **ogni nodo è un componente React/HTML completo**. Supporta nativamente drag-and-drop, zoom, frecce con etichette e layout automatico (`dagre`). |

---

### Storage Locale

| Tecnologia | Utilizzo | Perché |
| :--- | :--- | :--- |
| **IndexedDB** | Database locale del browser | Memorizza dati strutturati e `Blob` binari (PDF, schemi JSON, profili di stile, esempi passati). |
| **Dexie.js** | Wrapper per IndexedDB | Semplifica query, transazioni, reattività (`useLiveQuery`) e versionamento dello schema locale. |

**Tabelle in IndexedDB:**
- `schemas`: JSON completo dello schema (`StudySchema`), versione originale proposta dall'AI (`initialAiSchema` per calcolare il diff), titolo, date e metadati;
- `documents`: metadati e `Blob` dei PDF caricati;
- `extractedTexts`: testo estratto diviso per pagina/paragrafo con riferimento al documento;
- `styleProfiles`: profili di stile dell'utente (es. `"Stile Maria"`, regole `Style DNA`, simboli preferiti, livello di compressione, esempi *Few-Shot* allineati e statistiche dei diff passati);
- `settings`: preferenze di accessibilità (font DSA, spaziatura, vista predefinita, modalità Studio Attivo).

**Repository Pattern:** i componenti e i servizi applicativi dialogano con interfacce (`SchemaRepository`, `DocumentRepository`, `StyleProfileRepository`, `SettingsRepository`), implementate tramite Dexie.

---

### Backend, NLP e AI

| Tecnologia | Utilizzo | Perché |
| :--- | :--- | :--- |
| **Python 3.11+** | Linguaggio Backend | Ecosistema di riferimento per NLP (`spaCy`, `KeyBERT`), calcolo di embeddings ed elaborazione PDF. |
| **FastAPI** | API HTTP asincrone | Leggero, veloce, genera automaticamente la documentazione OpenAPI/Swagger e si integra nativamente con Pydantic. |
| **Pydantic v2** | Validazione e Structured Outputs | Garantisce che l'output dell'LLM rispetti al 100% il contratto JSON (`StudySchema`) atteso dal frontend. |
| **spaCy (`it_core_news_md`)** | Analisi morfosintattica e **Svuotamento Sintattico** | Esegue POS-tagging e Dependency Parsing in italiano: identifica oggettivamente articoli, preposizioni e verbi ausiliari (per proporre il *caviardage* automatico) e individua Soggetto, Verbo e Complementi per guidare la struttura a colonne di Maria. |
| **KeyBERT + `sentence-transformers`** | Estrazione concetti semantici e **Data Alignment** | Usa modelli multilingue (es. `paraphrase-multilingual-MiniLM-L12-v2`) per: 1) estrarre concetti chiave contestuali (molto più precisi del solo YAKE statistico); 2) allineare automaticamente i paragrafi del libro di Maria con le pagine dei suoi schemi storici; 3) recuperare i 3 esempi passati di Maria semanticamente più vicini al nuovo testo (*Few-Shot RAG*). |
| **Provider LLM / Vision (es. Gemini 2.5 Flash/Pro o OpenAI)** | Generazione adattiva e OCR avanzato | Trasforma il testo + analisi NLP + `Style DNA` + esempi *Few-Shot* nello schema JSON finale e legge eventuali schemi scritti a mano. |

---

### PDF e OCR

1. **Nel browser (Default per PDF digitali):** `PDF.js` (`pdfjs-dist`) legge, visualizza ed estrae il testo diviso per pagine/paragrafi direttamente sul dispositivo senza inviare l'intero PDF al server.
2. **Per pagine scansionate o schemi manoscritti (Caso studio Maria):**
   - `PyMuPDF` (`fitz`) per estrazione veloce lato Python durante la preparazione del dataset di Maria;
   - Modello Vision multimodale (o `Tesseract` come fallback) per trascrivere pagine fotografate o schemi fatti a mano/iPad mantenendo la struttura spaziale.

### Validazione Condivisa
- **Pydantic** valida e forza lo schema JSON nel backend prima di inviare la risposta;
- **Zod** valida lo stesso schema JSON nel frontend TypeScript prima di salvarlo in IndexedDB o renderizzarlo.

---

## 3. Architettura Complessiva

```text
+-------------------------------------------------------------------+
|                        DISPOSITIVO (Client)                       |
|                                                                   |
|  PWA: React + TypeScript + Vite + Tailwind CSS                    |
|  +-------------------------------------------------------------+  |
|  | Editor Multi-Vista (stesso JSON, 3 rappresentazioni):       |  |
|  |  1. Vista Stile Maria (Griglia 3 colonne + Domande-Trigger) |  |
|  |  2. Vista Caviardage (Testo con parole cliccabili/barrate)  |  |
|  |  3. Vista Mappa a Nodi (@xyflow/react)                      |  |
|  +------------------------------+------------------------------+  |
|                                 |                                 |
|  +------------------------------v------------------------------+  |
|  | Services: SchemaService, StyleDiffService, PdfExtractor     |  |
|  +------------------------------+------------------------------+  |
|                                 |                                 |
|  +------------------------------v------------------------------+  |
|  | Repositories -> Dexie.js (IndexedDB)                        |  |
|  | [schemas, documents, styleProfiles, extractedTexts, settings]|  |
|  +-------------------------------------------------------------+  |
+---------------------------------+---------------------------------+
                                  |
                                  | HTTPS (JSON: testo, Style DNA,
                                  |        few-shot examples, diff)
                                  v
+-------------------------------------------------------------------+
|                      BACKEND (Python + FastAPI)                   |
|                                                                   |
|  +-------------------------------------------------------------+  |
|  | Pipeline NLP Locale (spaCy + KeyBERT + SentenceTransformers)|  |
|  |  - POS Tagging / Svuotamento sintattico (pre-caviardage)    |  |
|  |  - Estrazione concetti semantici e similarità Few-Shot      |  |
|  |  - Allineamento automatico Testo Libro <-> Schema Utente    |  |
|  +------------------------------+------------------------------+  |
|                                 |                                 |
|  +------------------------------v------------------------------+  |
|  | Orchestratore AI (Prompt Builder + Validazione Pydantic)    |  |
|  |  - Inietta Style DNA (es. Stile Maria) + Esempi Few-Shot    |  |
|  |  - Genera JSON strutturato con domande-trigger e simboli    |  |
|  +------------------------------+------------------------------+  |
|                                 |                                 |
|                                 v                                 |
|                        Provider LLM / Vision                      |
+-------------------------------------------------------------------+
```

---

## 4. Il Modello Dati JSON Polimorfico e Multi-Granulare (`StudySchema`)

Non tutti gli studenti con DSA usano solo parole chiave: chi soffre di *visual crowding* (sovraccarico visivo) vuole **1-3 parole chiave + simboli**, mentre chi ha difficoltà di accesso lessicale o ansia da esposizione orale ha bisogno di **sintagmi medi** o **frasi intere semplificate** con le parole chiave in grassetto. Inoltre, anche uno studente sintetico può voler espandere un singolo blocco difficile (es. una definizione rigorosa).

Per non perdere mai informazioni a monte (*architettura lossless*) e permettere sia il cambio istantaneo tra **Vista Stile Maria**, **Vista Caviardage** e **Vista Mappa a Nodi**, sia lo **Zoom Semantico di Granularità (`keyword` | `phrase` | `full`)** offline, il modello dati salva le 3 varianti di densità per ogni concetto:

```json
{
  "id": "schema_001",
  "title": "Estetica di Hegel - Cap. 1",
  "createdAt": "2026-11-05T10:00:00Z",
  "updatedAt": "2026-11-05T10:15:00Z",
  "sourceDocumentId": "doc_estetica_01",
  "styleProfileId": "style_maria_v1",
  "activeView": "maria_grid",
  "defaultGranularity": "keyword",
  "blocks": [
    {
      "id": "block_01",
      "order": 1,
      "sourceParagraph": "Hegel muove gli attacchi più duri contro il romanticismo estetico, affermando una nuova categoria.",
      "caviardageTokens": [
        { "id": "t1", "text": "Hegel", "kept": true, "pos": "PROPN", "role": "anchor" },
        { "id": "t2", "text": "muove", "kept": false, "pos": "VERB" },
        { "id": "t3", "text": "gli", "kept": false, "pos": "DET" },
        { "id": "t4", "text": "attacchi", "kept": true, "pos": "NOUN", "role": "concept" },
        { "id": "t5", "text": "più", "kept": true, "pos": "ADV", "symbolReplacement": "+" },
        { "id": "t6", "text": "duri", "kept": true, "pos": "ADJ", "role": "concept" },
        { "id": "t7", "text": "contro", "kept": false, "pos": "ADP" },
        { "id": "t8", "text": "il", "kept": false, "pos": "DET" },
        { "id": "t9", "text": "romanticismo", "kept": false, "pos": "NOUN", "isHiddenAnswer": true }
      ],
      "mariaRow": {
        "leftAnchor": "Hegel",
        "centerConcept": {
          "activeLevel": "keyword",
          "variants": {
            "keyword": "attacchi + duri",
            "phrase": "muove gli attacchi più duri",
            "full": "Hegel muove gli **attacchi più duri** contro la corrente romantica"
          }
        },
        "logicalOperator": "→",
        "rightTarget": {
          "isTriggerQuestion": true,
          "questionText": "(contro cosa?)",
          "answerVariants": {
            "keyword": "romanticismo estetico",
            "phrase": "contro il romanticismo estetico",
            "full": "contro il **romanticismo estetico** dell'epoca"
          },
          "activeLevel": "keyword",
          "isRevealed": false
        },
        "subRows": [
          {
            "centerConcept": {
              "activeLevel": "keyword",
              "variants": {
                "keyword": "nuova categoria estetica",
                "phrase": "afferma nuova categoria estetica",
                "full": "afferma una **nuova categoria estetica** fondata sullo spirito"
              }
            },
            "logicalOperator": "→",
            "rightTarget": {
              "isTriggerQuestion": true,
              "questionText": "(quale?)",
              "answerVariants": {
                "keyword": "bello artistico",
                "phrase": "il bello artistico come spirito",
                "full": "il **bello artistico** inteso come manifestazione dello spirito"
              },
              "activeLevel": "keyword",
              "isRevealed": false
            }
          }
        ]
      },
      "graphRepresentation": {
        "nodes": [
          {
            "id": "n1",
            "kind": "anchor",
            "activeLevel": "keyword",
            "variants": { "keyword": "Hegel", "phrase": "G.W.F. Hegel", "full": "Il filosofo **Hegel**" },
            "position": { "x": 100, "y": 100 }
          },
          {
            "id": "n2",
            "kind": "concept",
            "activeLevel": "keyword",
            "variants": {
              "keyword": "Attacchi + duri",
              "phrase": "Muove attacchi più duri",
              "full": "Muove gli **attacchi più duri**"
            },
            "position": { "x": 320, "y": 100 }
          },
          {
            "id": "n3",
            "kind": "question",
            "questionText": "(contro cosa?)",
            "activeLevel": "keyword",
            "variants": {
              "keyword": "Romanticismo estetico",
              "phrase": "Il romanticismo estetico",
              "full": "Contro il **romanticismo estetico**"
            },
            "position": { "x": 560, "y": 100 }
          }
        ],
        "edges": [
          { "id": "e1", "source": "n1", "target": "n2", "label": "azione" },
          { "id": "e2", "source": "n2", "target": "n3", "label": "→" }
        ]
      }
    }
  ]
}
```

### Come funzionano le modifiche offline su questo JSON:
1. **Zoom Semantico (`[+] / [-]` o Slider Globale):** L'utente può cambiare `defaultGranularity` in alto (`Parole Chiave` ↔ `Sintagmi` ↔ `Frasi Complete`) per espandere o comprimere tutto lo schema, oppure cliccare `[+]` su un singolo blocco difficile per passare da `keyword` a `full` senza alcuna chiamata al server.
2. **In Vista Caviardage:** L'utente vede le parole di `caviardageTokens`. Quelle con `"kept": false` appaiono barrate/sbiadite. Cliccando su una parola si inverte `kept` (`true ↔ false`) e si aggiorna il testo visibile.
3. **In Vista Stile Maria:** L'utente vede una tabella pulita a 3 colonne (`leftAnchor` | `centerConcept` | `rightTarget`). Può fare clic su qualsiasi cella per riscriverla al volo, cambiare la granularità con `[+]/[-]`, cambiare l'operatore (`=`, `≠`, `+`, `//`, `→`), oppure cliccare sul bottone `[?]` per trasformare una risposta esplicita in una **domanda-trigger** (o viceversa).
4. **In Vista Mappa a Nodi (`@xyflow/react`):** L'utente trascina i nodi, ne modifica il testo o il livello di dettaglio (`keyword`/`phrase`/`full`) dentro il componente React o tira nuove frecce.

---

## 5. Flussi di Esecuzione Principali

### 5.1 Fase 0 (Offline/Dataset): Allineamento Libro ↔ Schemi di Maria
Per sfruttare subito il materiale reale di Maria senza dover ritagliare a mano 40 pagine di schemi:
1. Uno script Python nel backend (`backend/scripts/align_maria_dataset.py`) legge il PDF del libro (con `PyMuPDF`) e il PDF degli schemi di Maria.
2. `sentence-transformers` calcola gli embedding di ogni paragrafo del libro e di ogni blocco/pagina dello schema di Maria.
3. Tramite *Cosine Similarity* accoppia automaticamente ogni schema di Maria al paragrafo originale corrispondente, salvando un file `maria_few_shot_dataset.json` e generando il profilo iniziale `maria_style_dna.json`.

### 5.2 Generazione di uno Schema da un Nuovo Testo
1. L'utente importa un PDF (o incolla un capitolo) nella PWA.
2. `PDF.js` estrae il testo nel browser e lo salva in `IndexedDB`.
3. L'utente seleziona i paragrafi da schematizzare e lo stile (es. *"Stile Maria - Caviardage + Domande"*).
4. Il frontend invia a `POST /api/generate-schema`:
   - il testo selezionato;
   - il `Style DNA` corrente dell'utente;
   - eventuali esempi personalizzati salvati dall'utente.
5. Il backend `FastAPI`:
   - esegue **`spaCy`** sul testo per pre-etichettare i token (`caviardageTokens`: articoli/ausiliari vs nomi/concetti chiave);
   - esegue **`KeyBERT` / `sentence-transformers`** per estrarre le keyword semantiche e recuperare i 3 esempi di Maria più simili al testo corrente;
   - compone il prompt strutturato e chiama l'LLM chiedendo un output conforme allo schema `Pydantic`;
   - restituisce il JSON validato al frontend.
6. Il frontend valida con `Zod`, salva una copia in `initialAiSchema` (per il futuro calcolo del diff) e mostra lo schema nell'editor.

### 5.3 Ciclo di Feedback: Apprendimento dalle Modifiche dell'Utente (Diff Loop)
1. Maria (o un altro utente) corregge lo schema nell'editor: ad esempio cancella 2 verbi rimasti, sostituisce `"differente da"` con `"≠"`, e trasforma un nodo finale in `"(perché?)"`.
2. Quando clicca **"Salva e Aggiorna il mio Stile"**, il servizio `StyleDiffService` confronta `initialAiSchema` con `currentSchema`.
3. Il diff (insieme alla coppia `paragrafo_originale -> schema_corretto_dall_utente`) viene aggiunto ai `fewShotExamples` del profilo utente e usato per raffinare le regole del `Style DNA` (es. *"Grado di sintesi richiesto aumentato; preferenza per simbolo ≠; frequenza domande-trigger: alta"*).

---

## 6. Struttura delle Directory

```text
SamsungInnovationCampus/
|
+-- AGENTS.md                        # Guida architetturale e operativa per gli agenti AI
+-- Specifiche.md                    # Specifiche funzionali e obiettivi del progetto
+-- Architettura_App_Mappe_Concettuali_Local_First.md
|
+-- data/                            # Dataset locale per esperimenti (es. caso studio Maria)
|   +-- raw/                         # PDF libro originale e PDF schemi di Maria (in .gitignore se pesanti)
|   +-- processed/                   # Coppie (paragrafo -> schema) allineate e Style DNA JSON
|
+-- backend/                         # Backend Python + FastAPI + NLP + AI
|   +-- pyproject.toml / requirements.txt
|   +-- scripts/
|   |   +-- align_maria_dataset.py   # Script NLP per allineare libro e schemi di Maria
|   |   +-- test_nlp_pipeline.py     # Script di test rapido per spaCy + KeyBERT + LLM
|   +-- app/
|       +-- main.py                  # Entrypoint FastAPI + CORS
|       +-- api/
|       |   +-- routes/
|       |       +-- generate_schema.py
|       |       +-- analyze_diff.py
|       |       +-- expand_block.py
|       |       +-- style_profiles.py
|       +-- schemas/
|       |   +-- study_schema.py      # Modelli Pydantic condivisi (Caviardage, MariaRow, Graph)
|       |   +-- style_dna.py         # Modello Pydantic per il profilo stile utente
|       +-- nlp/
|       |   +-- spacy_processor.py   # POS tagging, svuotamento sintattico, token caviardage
|       |   +-- semantic_matcher.py  # KeyBERT + sentence-transformers per keyword e Few-Shot
|       |   +-- readability.py       # Metriche linguistiche (es. Indice Gulpease pre/post)
|       +-- ai/
|       |   +-- llm_client.py        # Client Gemini / OpenAI con structured outputs
|       |   +-- prompt_builder.py    # Costruzione dinamica prompt (Style DNA + Few-Shot)
|       |   +-- prompts/             # Template base e Style DNA predefiniti
|       +-- core/
|       |   +-- config.py
|       +-- tests/
|
+-- frontend/                        # PWA React + TypeScript + Vite + Tailwind
    +-- package.json
    +-- vite.config.ts
    +-- src/
        +-- main.tsx
        +-- App.tsx
        +-- domain/
        |   +-- study-schema.ts      # Tipi TypeScript e validatori Zod dello schema
        |   +-- style-dna.ts         # Tipi per i profili di stile e diff
        +-- components/
        |   +-- layout/              # Navbar, Sidebar documenti, Selettore Stile/Vista
        |   +-- views/
        |   |   +-- MariaGridView.tsx      # Vista 1: Griglia 3 colonne + Domande-Trigger
        |   |   +-- CaviardageView.tsx     # Vista 2: Testo interattivo con parole barrabili
        |   |   +-- ConceptGraphView.tsx   # Vista 3: Grafo @xyflow/react con nodi custom
        |   +-- pdf/
        |   |   +-- PdfImporter.tsx        # Importazione e selezione testo con PDF.js
        |   +-- style-trainer/
        |       +-- DiffFeedbackModal.tsx  # Mostra cosa l'AI ha imparato dalle modifiche
        +-- services/
        |   +-- schema-service.ts
        |   +-- diff-calculator.ts   # Calcola le differenze tra output AI e modifiche utente
        |   +-- pdf-extractor.ts
        +-- repositories/
        |   +-- db.ts                # Configurazione Dexie.js (IndexedDB)
        |   +-- schema-repository.ts
        |   +-- style-repository.ts
        +-- api/
            +-- backend-client.ts    # Chiamate HTTP a FastAPI
```

---

## 7. API Backend Iniziali

| Metodo | Endpoint | Funzione |
| :--- | :--- | :--- |
| `POST` | `/api/generate-schema` | Riceve testo + `styleProfile` + `fewShotExamples`, esegue `spaCy` + `KeyBERT` + LLM e restituisce il `StudySchema` JSON completo e le metriche di riduzione/leggibilità. |
| `POST` | `/api/learn-from-diff` | Riceve lo schema iniziale dell'AI e lo schema modificato dall'utente, estrae le preferenze implicite e restituisce il `StyleDNA` aggiornato. |
| `POST` | `/api/extract-style-from-examples` | (Opzionale/Onboarding) Analizza coppie `(testo, foto/PDF schema utente)` con un modello multimodale per creare un nuovo `StyleDNA`. |
| `GET` | `/api/default-styles` | Restituisce i profili pre-addestrati (es. *"Stile Maria"*, *"Caviardage Puro"*, *"Mappa Concettuale Classica"*). |

---

## 8. Riepilogo Tecnologico Finale

| Area | Scelta Definitiva per l'MVP (Consegna 7 Dicembre) |
| :--- | :--- |
| **Applicazione** | PWA Local-First (PC e Tablet) |
| **Frontend** | React 18 + TypeScript + Vite + Tailwind CSS |
| **Editor Multi-Vista** | 1) Griglia HTML/CSS (*Stile Maria*), 2) *Caviardage* interattivo, 3) `@xyflow/react` (*Grafo*) |
| **Storage Locale** | IndexedDB + Dexie.js (con Repository Pattern) |
| **Backend** | Python 3.11 + FastAPI |
| **Pipeline NLP** | `spaCy` (`it_core_news_md`) + `KeyBERT` + `sentence-transformers` + Indice Gulpease |
| **AI / LLM** | Modello LLM/Vision con Structured Outputs validati da `Pydantic` (backend) e `Zod` (frontend) |
| **Personalizzazione** | *Style DNA* + *Few-Shot semantico* (da esempi di Maria) + *Apprendimento dal Diff* nell'editor |
