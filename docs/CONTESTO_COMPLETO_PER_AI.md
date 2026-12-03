# marIA — Documento di Contesto Completo del Progetto (Samsung Innovation Campus 2026)

> **Scopo di questo file:** fornire a qualsiasi assistente AI (o nuovo collaboratore) tutto il contesto necessario — obiettivi, team, dati reali misurati, esperimenti, architettura software, stato attuale e decisioni aperte — per ragionare, progettare, fare brainstorming o lavorare sul progetto **marIA** senza dover leggere l'intero repository.
> **Ultimo aggiornamento:** 2 Dicembre 2026.

---

## 1. Contesto, Obiettivo e Scadenze

* **Programma:** Samsung Innovation Campus 2026 (Samsung Italia + Università di Pisa).
* **Tema:** Tecnologia per l'inclusione — **Apprendimento inclusivo per studenti con DSA** (Disturbi Specifici dell'Apprendimento).
* **Nome dell'app:** **marIA** (scritto esattamente così, con "IA" maiuscolo).
* **Scadenze:**
  * **7 Dicembre 2026:** Consegna del Project Work.
  * **16 Dicembre 2026:** Closing Event / presentazione finale.
* **Team (Gruppo 5 — Università di Pisa):**
  * **Elio Torraj** (Laurea Magistrale in AI) — backend, AI/LLM, esperimenti sui dati reali.
  * **Massimo Nicastro** (Laurea Triennale in Informatica) — frontend, editor e architettura client.
  * **Valentina Mandolfo** (Ingegneria Biomedica) — design, accessibilità, presentazione.
  * **Davide Malloggi** (Ingegneria Elettronica) — design, presentazione.

### Cosa valuta la giuria Samsung
Non si cerca un prodotto commerciale finito né un business plan complesso. Samsung valuta soprattutto che:
1. **La direzione progettuale sia ragionata e sostenuta da fatti reali ed esperimenti misurati** (anche quando un esperimento smentisce un'ipotesi iniziale!).
2. Ci sia una **customer journey chiara, credibile e realmente centrata sugli studenti con DSA**.
3. L'approccio sia **inclusivo, pratico e verificabile in demo**.

---

## 2. Il Problema, l'Idea e la Visione

### Il problema
Ogni studente con DSA costruisce nel tempo un proprio modo molto personale di schematizzare per studiare e ripassare all'esame. Gli strumenti compensativi esistenti (es. *Algor Education* e strumenti simili di mappe AI) impongono invece a tutti **lo stesso formato rigido** (mappe standard a rettangoli e frecce), costringendo lo studente ad adattarsi al software anziché il contrario. Inoltre, farsi consegnare uno schema "pronto all'uso" rischia di togliere allo studente proprio la fase attiva in cui impara.

### L'idea di marIA (3 pilastri)
1. **Imparare lo stile reale dello studente (senza regole scritte a mano):** lo studente carica 3–5 coppie di *appunti originali + propri schemi già fatti* (PDF testuali oppure foto di schemi scritti a mano/disegnati). L'app misura statisticamente come scrive, trascrive visivamente eventuali foto, descrive lo stile e propone i tipi di schema più vicini con un'anteprima reale affiancata al suo schema originale.
2. **Modifica istantanea, accessibile e offline-first:** lo schema generato è una **bozza di partenza**, non un prodotto chiuso. Si modifica all'istante con clic/trascinamento, formattazione fine, correzione ortografica locale gratuita, font e temi DSA, **senza riscrivere prompt** e anche senza connessione (salvataggio locale nel browser + export in Word `.docx`, PNG e stampa/PDF).
3. **Ciclo chiuso di apprendimento dalle correzioni (`Salva e insegna`):** quando lo studente corregge la proposta dell'AI e salva, la versione corretta entra in cima agli esempi del suo profilo (con priorità rispetto ai file caricati) e aggiorna le misure dello stile, entrando automaticamente nelle generazioni successive.

### Scenario della demo
1. **Studentessa 1 (Maria):** carica un testo mai visto, ottiene una *Pagina a rientri* telegrafica nel suo stile personale e la rifinisce in pochi minuti.
2. **Studentessa 2 (stile quasi opposto, da schemi scritti a mano su quaderno):** carica foto dei propri schemi manoscritti (titoli grandi in maiuscolo + frecce + paragrafi discorsivi lunghi copiati dal libro); l'app legge la calligrafia, riconosce lo stile e genera schemi completamente diversi da quelli di Maria.
3. **Studentessa 3 (mappe mentali radiali):** dimostra che il sistema non è costruito su uno studente singolo, ma copre 17 tipi di schema diversi con un unico modello dati.

---

## 3. Fatti Misurati sui Dati Reali ed Esperimenti

> **Principio cardine del progetto:** i dati reali vincono sempre sulle ipotesi. Le prime bozze teoriche descrivevano lo stile di Maria come *"griglia a 3 colonne + svuotamento sintattico + domande nascoste da svelare"*: misurando i suoi PDF reali si è scoperto che era tutto falso e l'intera architettura è stata ridisegnata attorno ai dati veri.

### Caso reale 1 — Maria (misure su 7 fascicoli reali)
Campione analizzato: ~**100.000 parole** di appunti originali, **11.400 parole** di schemi, **4.300 righe** di schema.

| Aspetto misurato | Valore reale osservato |
| :--- | :--- |
| **Quanto tiene del testo** | Circa **11%** delle parole (varia molto per materia: dal **6,3%** in letteratura/Tasso al **21,5%** in musica). |
| **Origine delle parole** | **~92%** delle parole dello schema compare identica nel testo originale (*selezione*, quasi mai parafrasi). |
| **Layout sulla pagina** | **Rientri liberi**, non colonne rigide. 43% righe con 1 gruppo, 41% con 2 gruppi, 14% con 3 gruppi. Media 2–3 parole/riga. Rientri e TAB seguono una griglia regolare di 36 pt. |
| **Domande tra parentesi** | Rare (**1,7 ogni 100 righe**, 74 in tutto), es. `(come?)`, `(perché va via?)`. Sono già il gancio mnemonico all'esame, non quiz nascosti. |
| **Simboli e frecce** | Simboli rari (`+` 57, `=` 20, `→` 9, `//` 9, `≠` 6 su 4.300 righe; `x` per "per", `no` per "non"). Frecce disegnate a mano presenti in almeno 2 fascicoli; pallini presenti in 4 fascicoli su 7. |

### Esperimento quantitativo su dati mai visti (12 Novembre 2026)
* **Compito:** predire quali parole del testo originale Maria tiene nello schema (`backend/experiments/`).
* **Split rigoroso:** 5 fascicoli per imparare (375 brani), **2 fascicoli tenuti completamente da parte** (`Appunti3` musica e `Appunti7` letteratura tedesca, 66 brani da ~250 parole).

| Metodo | Precisione | Richiamo | F1 | Parole tenute |
| :--- | ---: | ---: | ---: | ---: |
| 1. Casuale (stessa quantità di Maria) | 0,11 | 0,10 | 0,10 | 10% |
| 2. Svuotamento sintattico (spaCy: toglie articoli, preposizioni…) | 0,17 | 0,92 | 0,28 | 59% |
| 3. Solo nomi, nomi propri, numeri (spaCy) | 0,22 | 0,66 | 0,33 | 32% |
| 4. Classificatore su singole parole (Logistic Regression) | 0,23 | 0,72 | 0,35 | 33% |
| 5. LLM zero-shot (`gemini-3.7-flash`, nessun esempio) | 0,39 | 0,37 | **0,38** | 10% |
| 5. LLM con 3 esempi di Maria | 0,52 | 0,19 | 0,28 | 4% |
| 5. LLM con 10 esempi di Maria | 0,47 | 0,26 | 0,34 | 6% |
| 5. LLM con 30 esempi di Maria | 0,42 | 0,35 | **0,38** | 9% |

**Scoperte chiave (anche controintuitive!):**
1. Lo *"svuotamento sintattico"* (e spaCy/KeyBERT/sentence-transformers) **non funziona** su Maria: tiene il 59% delle parole contro il suo 10%, quindi è stato rimosso dal backend di produzione.
2. **Gli esempi presi a caso da altre materie NON hanno migliorato l'F1 rispetto allo zero-shot** (+0,006, non significativo): ciò che l'LLM copia soprattutto dagli esempi è la **quantità** e la **forma/struttura**, non quali singoli fatti siano rilevanti in una materia diversa. Per questo il sistema passa esplicitamente nel prompt anche le **statistiche misurate** (`stats.py`) e le **indicazioni testuali** (`styleNotes`).
3. Le parole su cui concordano più proposte sono molto più affidabili (**48% di precisione** vs 22–26%).
4. **Costi reali misurati:** 0,11 € per le 12 richieste dell'esperimento; **1,09 €** per un'intera giornata intensa di prove reali sull'app.

### Prova reale con Maria (13 Novembre 2026)
* Maria ha provato l'app personalmente e ha dato **9 su 10**.
* Preferisce **scrivere o incollare il testo** invece di caricare PDF.
* Ha chiesto esplicitamente due funzionalità, poi implementate:
  1. **Correzione ortografica mentre scrive** → implementata in locale con `pyspellchecker` (dizionario italiano, gratuita, zero chiamate AI).
  2. **Formattazione del testo in ogni schema** (font, G/C/S, dimensione, allineamento, colore anche su singole parole/lettere tramite `SchemaElement.marks`).

### Caso reale 2 — Schemi manoscritti su quaderno (prova del 2 Dicembre 2026)
Test su 4 fascicoli reali di storia/filosofia di una seconda studentessa (foto del libro + foto di schemi scritti a mano su quaderno ad anelli):
* **Stile osservato (opposto a Maria):** titoli in **MAIUSCOLO** a sinistra senza riquadri, 1–2 frecce (`→` a destra, `↓` verso il basso) collegate a **paragrafi discorsivi lunghi** (~25 parole per blocco, copiati quasi letteralmente dal testo) con mini-elenchi interni `- concetto -> spiegazione`.
* **Risultati della prova:**
  * La trascrizione visiva con Gemini multimodale (`transcribe_images`) ha letto la calligrafia quasi parola per parola e l'analisi dello stile ha descritto con grande precisione tutte le caratteristiche reali.
  * Il test su uno stile così diverso da Maria ha permesso di scovare e risolvere diversi bug reali:
    * layout con riquadri sovrapposti per paragrafi lunghi su `layered`/`grid`/`timeline` (ora dimensionati sulle misure reali dei nodi, fino a 460 px di larghezza per i blocchi discorsivi);
    * frecce diagonali su `free_canvas` con gerarchia (ora disposte da sinistra a destra per rami) ed eccesso di frecce trasversali/etichette inventate;
    * blocco dell'event loop su Render durante upload ravvicinati (`asyncio.to_thread`) e messaggio di errore in produzione;
    * conteggio delle correzioni in `Salva e insegna` (`correction-stats.ts`) che ignorava frecce rimosse/aggiunte/modificate;
    * tasto `Invio` dentro i riquadri della tela che chiudeva la scrittura invece di andare a capo (ora va a capo normalmente; `Esc`, `Ctrl+Invio` o clic fuori chiudono).

### Domanda pedagogica ancora aperta
Quanto deve fare l'AI? Nel backend esistono già due modalità:
* **`mode: "draft"` (attiva):** l'AI propone una bozza completa, lo studente la modifica.
* **`mode: "assist"` (implementata nel backend, disattivata in UI in attesa di confronto nel team):** l'AI evidenzia solo le parole candidate nel testo originale, lo studente le clicca e costruisce lo schema.

---

## 4. Architettura Software e Mappa del Codice

### Scelte architetturali fondamentali
1. **Un solo contratto dati per tutti i 17 tipi di schema (`StudySchema`):**
   * Ogni schema è una lista di `SchemaElement` (`text | question | title | image`) con campi facoltativi (`parentId`, `indent`, `date`, `cell`, `position`, `look`, `marks`, `sourceIndex`, `origin`) + `SchemaLink` (frecce con etichetta e aspetto) + `sources` (paragrafi originali con parole tenute/evidenziate) + `arrangement` (disposizione imparata).
   * Specchiato e validato rigorosamente in **Pydantic v2** (`backend/app/schemas/study_schema.py`) e **Zod v4** (`frontend/src/domain/study-schema.ts`).
   * Cambiare tipo di schema cambia solo il modo di visualizzare/disporre gli stessi elementi, **senza perdere dati**. Se invece lo studente sceglie *"Cambia → Rigenera con AI"* verso un formato che sta esplorando per la prima volta (senza uno stile salvato per quel tipo), l'AI genera in modo neutro per fargli scoprire il nuovo formato senza contaminarlo con lo stile precedente.
2. **Catalogo di 17 tipi, coperti da soli 3 editor:**
   * **Testo (`TextEditor`):** `indented_page` (Pagina a rientri), `bullet_list`, `numbered_list`, `brace` (Schema a graffe), `cornell` (Appunti Cornell).
   * **Tela (`CanvasEditor` con `@xyflow/react`):** `mind_map`, `concept_map`, `tree`, `flowchart`, `fishbone`, `cycle`, `steps`, `timeline`, `free_canvas`, `venn`.
   * **Tabella (`TableEditor`):** `comparison_table`, `category_grid`.
   * Un test automatico verifica che catalogo backend e frontend coincidano sempre.
3. **Privacy-by-design & Local-First (dal 15/11/2026):**
   * **Tutti i dati degli studenti restano solo nel browser** (IndexedDB via `Dexie.js`: schemi, documenti PDF, profili di stile, esempi caricati, coppie di file, materie, conversazioni chat, impostazioni).
   * Il profilo (`StyleProfile`, inclusi `examples` e `uploadedExamples`) viaggia nel body delle richieste verso il backend stateless.
   * Il backend **non salva alcun dato degli studenti su disco** (scrive solo `local_data/usage.csv` per contare token e costi anonimi per operazione). Può quindi girare senza disco persistente su Render free tier (`render.yaml`).
   * Backup/trasferimento: export e import del profilo di stile come file `.json` (`services/profile-file.ts`).
4. **Niente ripieghi silenziosi:** se manca la chiave API, il backend non risponde o il formato non è supportato, l'errore viene mostrato chiaramente all'utente.

### Stack Tecnologico
* **Frontend (`/frontend`, pubblicato su Vercel):**
  * `React 18` + `TypeScript` + `Vite 8` + `Tailwind CSS 4` + `vite-plugin-pwa`.
  * `Dexie.js` (IndexedDB, dietro Repository Pattern), `Immer`, `Zod`, `@xyflow/react`, `pdfjs-dist` (estrazione testo PDF nel browser), `docx` (export Word), `html-to-image` (export PNG).
  * Font inclusivi già integrati offline (`@fontsource`): `Lexend`, `Atkinson Hyperlegible`, `OpenDyslexic`.
  * **Test:** `143` test Vitest (`npm test` in `frontend/`).
* **Backend (`/backend`, pubblicato su Render via `render.yaml`):**
  * `Python 3.11+` (3.13 su Render), `FastAPI`, `Uvicorn`, `Pydantic v2`, `PyMuPDF` (`pymupdf`), `google-genai` (modello di default `gemini-3.5-flash` / configurabile in `.env`, nei test recenti `gemini-3.7-flash`), `pyspellchecker`.
  * **Test:** `38` test Pytest (`pytest` in `backend/`).

### Endpoint API del Backend (`backend/app/api/routes.py`)

| Metodo & Path | Funzione |
| :--- | :--- |
| `GET /api/health` | Stato del servizio (usato anche per svegliare Render free tier). |
| `GET /api/usage` | Riepilogo token e costi stimati per tipo di operazione (`local_data/usage.csv`). |
| `GET /api/catalog` | Restituisce i 17 tipi del catalogo. |
| `POST /api/learn-from-files` | Riceve `originalPdf` (PDF testuale) + `schemaFiles` (PDF testuale, PDF scansionato o foto JPG/PNG/WebP). Estrae rientri/TAB o trascrive le immagini con Gemini multimodale (`transcribe_images`), allinea al testo e restituisce gli `StyleExample` (senza salvarli). |
| `POST /api/style/analyze` | Analizza gli esempi + statistiche → restituisce descrizione in seconda persona, 3–8 indicazioni operative (`styleNotes`) e classifica di tutti i 17 tipi per somiglianza. |
| `POST /api/style/preview` | Genera un'anteprima di un tipo di schema su un brano di esempio (escludendo quello schema dagli esempi nel prompt) affiancata allo schema reale dello studente. |
| `POST /api/style/from-description` | Lo studente descrive a parole (o a voce) il proprio schema ideale → restituisce tipo consigliato + indicazioni. |
| `POST /api/generate-schema` | Genera uno `StudySchema` completo (`mode: "draft"`) o parole candidate (`mode: "assist"`) usando tipo, `styleNotes`, `stats` ed `examples` del profilo, applicando anche stile di layout/colori/forme appresi dalle immagini. |
| `POST /api/learn-from-correction` | Riceve lo schema corretto dallo studente, aggiorna `profile.examples` (in testa) e ricalcola `profile.stats`. |
| `POST /api/suggest-sections` | Divide testi lunghi per capitoli/argomenti semantici (una chiamata LLM) per generare uno schema per sezione raggruppato in una `collection`. |
| `POST /api/correct-text` | Correzione ortografica italiana locale via `pyspellchecker` (gratuita, senza AI). |

### Mappa sintetica dei file principali

```text
SamsungInnovationCampus/
├── AGENTS.md                           # Regole operative e fatti verificati per agenti AI
├── render.yaml                         # Blueprint deploy backend su Render
├── RicercaDSA.md                       # Ricerca su DSA, accessibilità e strumenti compensativi
├── docs/                               # Diari tecnici/di gruppo per ogni iterazione + mockup PDF
├── backend/
│   ├── app/
│   │   ├── main.py                     # App FastAPI + CORS
│   │   ├── config.py                   # Settings da .env (modello, timeout, CORS, prezzi)
│   │   ├── usage.py                    # Log token/costi in local_data/usage.csv
│   │   ├── api/routes.py               # Tutti gli endpoint REST
│   │   ├── ai/llm_client.py            # Client Google Gemini (JSON strutturato + visione + retry)
│   │   ├── ai/prompt_builder.py        # Tutti i prompt di sistema/utente e JSON schema
│   │   ├── generation/schema_builder.py# Conversione risposta LLM -> StudySchema, colori/layout
│   │   ├── schemas/                    # catalog.py, study_schema.py, style_dna.py
│   │   ├── style/examples.py           # Estrazione esempi da PDF/foto, merge, selezione
│   │   ├── style/stats.py              # Misure descrittive dello stile (zero soglie hardcoded)
│   │   └── text/                       # pdf_text.py, alignment.py, spelling.py, readability.py, words.py
│   ├── experiments/                    # Esperimenti misurati sui dati reali di Maria
│   └── tests/test_backend.py           # 38 test unitari/API
└── frontend/
    └── src/
        ├── App.tsx & index.css         # Routing hash, temi DSA CSS tokens, font
        ├── api/backend-client.ts       # Client HTTP tipizzato verso FastAPI
        ├── domain/                     # study-schema.ts, style-dna.ts, catalog.ts, settings.ts, ...
        ├── repositories/               # Dexie DB (schemi, documenti, stili, materie, chat, coppie)
        ├── services/                   # layout.ts, schema-ops.ts, rich-text.ts, export.ts, example-pairs.ts, ...
        ├── hooks/                      # useChat, useSchemaEditor, useSettings, useStyleAnalysis, useHashRoute
        └── components/
            ├── onboarding/             # OnboardingPage, WelcomeCarousel (slide con dati generici)
            ├── chat/                   # ChatPage (pagina principale #/: testo/PDF -> 1 schema)
            ├── editor/ & editors/      # EditorPage, TextEditor, CanvasEditor, TableEditor, controls
            ├── style/                  # StylePage ("I miei stili"), ExamplesPage ("Appunti e schemi caricati")
            ├── library/                # LibraryPage, TypeGallery (anteprime reali dei 17 tipi)
            ├── pdf/                    # PdfImporter ("Selezione avanzata" #/import)
            ├── settings/               # Impostazioni Lettura (font, temi, spaziatura 0-100, animazioni)
            └── layout/ & trash/        # Sidebar materie/chat, cestino ripristinabile
```

---

## 5. Stato Attuale (2 Dicembre 2026) e Prossimi Passi

### Cosa funziona già end-to-end
* Intera app web/PWA pubblicata (frontend Vercel + backend Render) e utilizzabile anche in locale.
* Onboarding con carosello di benvenuto (`WelcomeCarousel`) + caricamento coppie guidato.
* Chat principale (`#/`) con conversazioni salvate, materie, selezione avanzata PDF (`#/import`) e suddivisione automatica in sezioni per capitoli lunghi.
* Tre editor completi (`TextEditor`, `CanvasEditor`, `TableEditor`) con schermo intero, comandi compatti, rich-text parziale (`marks`), correzione ortografica locale, immagini importabili dal dispositivo, esportazione `.docx` / PNG / stampa PDF, undo/redo, cestino.
* Apprendimento stile da **PDF testuali**, da **foto/scansioni di schemi scritti a mano**, da **descrizione a parole** e dalle **correzioni** (`Salva e insegna`).
* Accessibilità DSA: 3 font ad alta leggibilità (`Lexend`, `Atkinson Hyperlegible`, `OpenDyslexic`), temi cromatici multipli, spaziatura continua `0–100`, opzione "Riduci le animazioni".

### Novità in arrivo: Identità visiva e Mascotte marIA (2 Dicembre 2026)
Un'amica illustratrice (Rebecca) ha provato l'app e ha proposto un restyling leggero dell'identità visiva per togliere l'effetto "sito AI generico" e sfruttare il nome di persona **marIA**:
* **Mascotte & logo:** personaggio amichevole con antennina + icona tonda `marIA` + pose espressive (*base*, *affamata*, *entusiasta*, *mastica*).
* **Palette calda DSA-friendly:** sfondo crema caldo `#FFF6DA` (riduce l'abbagliamento), blu `#196EDF`, navy `#003F81`, accento rosa pastello `#FFB2C9` *(con accortezza accessibilità: testo sempre `#003F81` sul rosa, mai bianco, per garantire contrasto > 6.5:1)*.
* **Tono personalizzabile:** frasi simpatiche di default (*"marIA ha fame di appunti!"*, *"marIA sta masticando..."*, *"marIA è sazia!"*), ma con impostazione in *Lettura* per regolarne lo stile (**Giocoso** / **Sobrio** / **Solo logo**), e mascotte assente dentro l'editor durante lo studio per evitare distrazioni cognitive.
* **Miglioria UX emersa dal feedback:** esplicitare chiaramente nell'interfaccia che gli **schemi** accettano anche foto/scritti a mano, mentre gli **appunti di partenza** richiedono oggi PDF testuale o testo incollato.

### Limiti noti e sfide aperte
1. **Appunti di partenza scritti a mano:** oggi `/api/learn-from-files` e la Chat accettano foto/scansioni solo per gli **schemi**, non per gli **appunti di partenza** (serve testo selezionabile o testo incollato).
2. **Stili ibridi "foglio di quaderno con blocchi discorsivi + frecce":** migliorati molto con il layout basato sulle misure reali dei riquadri (paragrafi fino a 460 px) e la rimozione di frecce trasversali forzate, ma resta la differenza intrinseca tra una tela a rami orizzontali e un quaderno verticale (dove anche `Appunti Cornell` o una futura vista ibrida sono ottime alternative).
3. **Apprendimento della disposizione geometrica dalle correzioni:** `Salva e insegna` impara contenuto, quantità, gerarchia e frecce, ma non ancora le coordinate x/y degli spostamenti manuali sulla tela.
4. **Prossimi esperimenti scientifici utili (se c'è tempo prima del 7/16 dicembre):**
   * Esempi presi dallo *stesso capitolo/fascicolo* (simula la correzione dei primi paragrafi → miglioramento sul resto del capitolo).
   * Valutazione alla cieca con studenti DSA reali (es. Maria e la studentessa degli schemi manoscritti).
   * Decisione definitiva su `mode: "assist"`.

---

## 6. Regole del Progetto (da rispettare sempre se si propone codice o idee)

1. **I dati reali vincono sulle ipotesi:** non inventare mai esempi spacciandoli per quelli di studenti reali.
2. **Nessun parametro di stile fissato a mano:** quantità di parole, frequenza di domande, simboli e layout vanno sempre misurati sugli esempi, mai hardcoded per uno specifico studente o documento.
3. **Nessun ripiego silenzioso:** errori di API o formati non supportati si comunicano chiaramente.
4. **Valutazione solo su dati mai visti:** tenere sempre almeno un fascicolo fuori dagli esempi quando si misura la qualità.
5. **Un solo contratto dati (`StudySchema`):** ogni modifica al modello dati va fatta insieme in Pydantic (`backend`) e Zod (`frontend`).
6. **Privacy totale:** mai mettere appunti, schemi reali di studenti o chiavi API dentro il repository git.
7. **Semplicità:** codice leggibile e manutenibile da un team di 4 studenti universitari.

---

## 7. Spunti utili per iniziare una conversazione con un'altra AI

Puoi incollare questo documento in un'altra chat AI e chiederle, ad esempio:
* *"Aiutami a strutturare lo storytelling e le slide per la presentazione finale del 16 dicembre (giuria Samsung: focus su dati reali, esperimenti anche controintuitivi, customer journey di 2–3 studenti con stili opposti e valore inclusivo DSA)."*
* *"Analizza l'architettura attuale di marIA e i limiti emersi nei test con Maria e con gli schemi manoscritti: quali sono i 2–3 miglioramenti con il miglior rapporto impatto/sforzo da fare entro il 7 dicembre?"*
* *"Come integreresti la nuova identità visiva con mascotte (tono giocoso ma personalizzabile) mantenendo alta accessibilità WCAG/DSA per studenti delle superiori e universitari?"*
* *"Suggerisci come impostare un micro-esperimento pulito e misurabile sui dati reali (es. correzione iniziale sul capitolo -> miglioramento del resto, o confronto tra due stili opposti) da riportare nel Project Work."*
