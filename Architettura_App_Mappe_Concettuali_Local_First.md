# Architettura dell'applicazione di mappe concettuali assistite da AI

## 1. Obiettivo

L'applicazione è una **PWA Local-First** per PC e tablet. Permette di
importare PDF, estrarne il testo, generare mappe concettuali con un LLM,
modificarle manualmente e salvarle sul dispositivo. Il cloud viene usato
solo per le richieste AI: nell'MVP non sono previsti account, database
cloud, archiviazione cloud dei PDF o sincronizzazione tra dispositivi.

Principi: - i PDF, le mappe e le modifiche restano sul dispositivo; - il
frontend non contiene chiavi API; - l'AI riceve solo il testo e il
contesto necessari; - la mappa è un JSON indipendente dalla libreria
grafica; - interfaccia, logica applicativa, storage e servizi esterni
sono separati tramite moduli e interfacce.

## 2. Strumenti scelti e motivazioni

### Frontend

  -----------------------------------------------------------------------
  Tecnologia              Utilizzo                Perché
  ----------------------- ----------------------- -----------------------
  **Vanilla TypeScript**  Logica frontend         Tipizzazione e
                                                  modularità senza
                                                  introdurre un framework
                                                  UI; riduce complessità
                                                  e tempi dell'MVP.

  **Vite**                Dev server e build      Avvio rapido,
                                                  configurazione semplice
                                                  e build ottimizzata.

  **HTML/CSS**            Interfaccia             Standard web, senza
                                                  dipendenze aggiuntive.

  **Tailwind CSS**        Styling responsive      Consente di creare
                                                  rapidamente
                                                  un'interfaccia coerente
                                                  per PC e tablet.

  **vite-plugin-pwa**     PWA e offline           Semplifica manifest,
                                                  service worker e
                                                  installabilità.
  -----------------------------------------------------------------------

**Perché PWA e non Flutter?** Una sola applicazione web può funzionare
sui browser di PC e tablet. In un progetto di circa un mese riduce la
necessità di gestire frontend e build distinti. Flutter potrà essere
valutato in futuro, mantenendo il backend indipendente.

### Editor grafico

  -----------------------------------------------------------------------
  Tecnologia              Utilizzo                Perché
  ----------------------- ----------------------- -----------------------
  **Cytoscape.js**        Visualizzazione e       È specializzato in
                          interazione con la      grafi: nodi, archi,
                          mappa                   selezione,
                                                  trascinamento, layout e
                                                  interazioni. Non
                                                  richiede React o altri
                                                  framework.

  -----------------------------------------------------------------------

Cytoscape.js mostra e manipola la rappresentazione grafica; non deve
essere l'unica fonte dei dati. Il modello della mappa rimane un JSON
autonomo, così da poterlo salvare, validare, esportare o visualizzare in
futuro con un'altra libreria.

L'editor deve consentire: aggiunta, modifica ed eliminazione di nodi;
creazione e rimozione di collegamenti; modifica delle etichette;
spostamento dei nodi; personalizzazione grafica; autosalvataggio.

### Storage locale

  -----------------------------------------------------------------------
  Tecnologia              Utilizzo                Perché
  ----------------------- ----------------------- -----------------------
  **IndexedDB**           Database locale del     Memorizza dati
                          browser                 strutturati e Blob,
                                                  quindi mappe JSON, PDF
                                                  e immagini. È
                                                  disponibile nei browser
                                                  moderni su PC e tablet.

  **Dexie.js**            API per IndexedDB       Semplifica query,
                                                  transazioni, schemi e
                                                  versionamento, evitando
                                                  di gestire direttamente
                                                  l'API IndexedDB.
  -----------------------------------------------------------------------

Non usare `localStorage` per PDF o dati voluminosi: è più adatto a
piccole preferenze.

Tabelle indicative: - `maps`: JSON delle mappe, titolo, date e
metadati; - `documents`: metadati e Blob dei PDF; - `extractedTexts`:
testo estratto e riferimento al documento; - `images`: immagini
associate alle mappe; - `settings`: preferenze locali.

**Repository Pattern:** i servizi non devono usare Dexie direttamente.
Definire interfacce `MapRepository`, `DocumentRepository`,
`ImageRepository` e `SettingsRepository`, con implementazioni
Dexie/IndexedDB. In futuro si potrà sostituire lo storage senza
modificare la logica dell'app.

### Backend e AI

  -----------------------------------------------------------------------
  Tecnologia              Utilizzo                Perché
  ----------------------- ----------------------- -----------------------
  **Python**              Backend                 Ecosistema maturo per
                                                  AI, NLP ed elaborazione
                                                  documentale.

  **FastAPI**             API HTTP                Framework leggero,
                                                  asincrono e integrabile
                                                  con Pydantic.

  **Pydantic**            Validazione backend     Verifica richieste e
                                                  risposte e impone uno
                                                  schema ai dati
                                                  restituiti dall'LLM.

  **Google Cloud Run**    Hosting FastAPI         Esegue il backend senza
                                                  amministrare un server;
                                                  adatto a un servizio
                                                  API iniziale.
  -----------------------------------------------------------------------

FastAPI riceve testo e parametri, seleziona il prompt/template, chiama
il provider LLM, valida il JSON e restituisce il risultato. Le chiavi
del provider devono rimanere esclusivamente sul backend. Nell'MVP prompt
e template possono essere file JSON versionati nel repository: non serve
un database cloud o un sistema RAG.

### PDF e OCR: due alternative

**Opzione A --- nel browser (preferita per Local-First)**

  -----------------------------------------------------------------------
  Tecnologia              Utilizzo                Perché
  ----------------------- ----------------------- -----------------------
  **PDF.js                Lettura, rendering ed   Permette di lavorare
  (`pdfjs-dist`)**        estrazione testo PDF    sul PDF direttamente
                                                  nel browser.

  **Tesseract.js**        OCR delle pagine        Riconosce testo quando
                          immagine                il PDF non contiene un
                                                  livello testuale.
  -----------------------------------------------------------------------

Vantaggio: il PDF originale non viene inviato al backend. Limite: OCR e
rendering possono essere lenti su tablet meno potenti.

**Opzione B --- nel backend**

  -----------------------------------------------------------------------
  Tecnologia              Utilizzo                Perché
  ----------------------- ----------------------- -----------------------
  **PyMuPDF (`fitz`)**    Estrazione testo PDF    Libreria Python
                                                  efficiente per leggere
                                                  PDF.

  **Tesseract +           OCR server-side         Riconoscimento testo
  pytesseract**                                   delle pagine
                                                  scannerizzate.

  **Pillow**              Preparazione immagini   Operazioni preliminari
                                                  sulle immagini prima
                                                  dell'OCR.
  -----------------------------------------------------------------------

Questa opzione sfrutta le risorse server, ma richiede l'invio del PDF al
backend. PyMuPDF non gira nel browser.

**Scelta consigliata:** iniziare con PDF.js e Tesseract.js, verificando
le prestazioni sui dispositivi target. Se l'OCR locale risultasse troppo
lento, introdurre un adattatore alternativo per l'elaborazione
server-side. Non implementare entrambe le pipeline nell'MVP.

### NLP e keyword

  ----------------------------------------------------------------------------------------------
  Tecnologia                  Utilizzo                Perché
  --------------------------- ----------------------- ------------------------------------------
  **YAKE**                    Estrazione keyword      Leggero e non richiede modelli
                                                      Transformer: buon punto di partenza.

  **KeyBERT**                 Keyword semantiche      Alternativa da valutare se YAKE non offre
                                                      qualità sufficiente.

  **spaCy**                   Preprocessing           Tokenizzazione e preparazione del testo.
                              linguistico             

  **sentence-transformers**   Embedding e similarità  Da valutare per confrontare semanticamente
                                                      concetti; possibile modello multilingue
                                                      `paraphrase-multilingual-MiniLM-L12-v2`.
  ----------------------------------------------------------------------------------------------

Non è necessario introdurli tutti subito. Partire da YAKE e aggiungere
gli altri solo dopo test su testi italiani. L'estrazione delle keyword
non costruisce da sola una mappa: individua concetti candidati, mentre
gerarchia e relazioni vengono proposte dall'LLM.

### Validazione frontend

**Zod** valida nel frontend la struttura JSON ricevuta prima di
visualizzarla o salvarla. Pydantic valida lato backend; Zod ricontrolla
lato client. Non considerare mai automaticamente valido l'output di un
modello linguistico.

## 3. Architettura complessiva

``` text
+------------------------------------+
|             DISPOSITIVO            |
|                                    |
|  PWA: Vanilla TypeScript + Vite    |
|  +------------------------------+  |
|  | UI / Map Editor              |  |
|  | Cytoscape.js                 |  |
|  +--------------+---------------+  |
|                 |                  |
|  +--------------v---------------+  |
|  | Services / Domain / Repos    |  |
|  +--------------+---------------+  |
|                 |                  |
|  +--------------v---------------+  |
|  | Dexie.js -> IndexedDB        |  |
|  | PDF, testi, mappe, immagini  |  |
|  +------------------------------+  |
+-----------------+------------------+
                  |
                  | HTTPS: testo e parametri AI
                  v
+------------------------------------+
|           CLOUD / BACKEND          |
|  FastAPI su Google Cloud Run       |
|  +------------------------------+  |
|  | Prompt e template versionati |  |
|  | Validazione Pydantic         |  |
|  | Client provider LLM          |  |
|  +--------------+---------------+  |
|                 |                  |
|                 v                  |
|             Provider LLM           |
+------------------------------------+
```

## 4. Flusso di esecuzione

### 4.1 Avvio e apertura di una mappa

``` text
+---------------------+
| Utente apre la PWA  |
+----------+----------+
           |
           v
+---------------------+
| Avvio UI e servizi  |
+----------+----------+
           |
           v
+---------------------+
| Inizializza Dexie   |
| e IndexedDB         |
+----------+----------+
           |
           v
+---------------------+
| Carica elenco mappe |
| tramite repository  |
+----------+----------+
           |
           v
+---------------------+
| Utente apre mappa   |
+----------+----------+
           |
           v
+---------------------+
| Carica JSON locale  |
+----------+----------+
           |
           v
+---------------------+
| Cytoscape renderizza|
| nodi e collegamenti |
+----------+----------+
           |
           v
+---------------------+
| Modifica manuale    |
| di nodi, archi,     |
| layout e stile      |
+----------+----------+
           |
           v
+---------------------+
| Map Service aggiorna|
| il modello JSON     |
+----------+----------+
           |
           v
+---------------------+
| Repository salva    |
| in IndexedDB        |
+---------------------+
```

### 4.2 Importazione PDF e generazione AI (pipeline browser)

``` text
+----------------------+
| Utente importa PDF   |
+----------+-----------+
           |
           v
+----------------------+
| Salva PDF in locale  |
| (IndexedDB)          |
+----------+-----------+
           |
           v
+----------------------+
| PDF.js legge pagine  |
+----------+-----------+
           |
           v
     +-----+------+
     | Testo      |
     | estraibile?|
     +--+------+--+
       sì      no
        |       |
        v       v
+-----------+ +------------------+
| Estrai    | | Render pagine e  |
| testo     | | OCR Tesseract.js |
+-----+-----+ +--------+---------+
      |                |
      +-------+--------+
              |
              v
+----------------------+
| Preprocessing testo  |
| ed estrazione keyword|
| (es. YAKE)           |
+----------+-----------+
           |
           v
+----------------------+
| Utente sceglie       |
| template/opzioni    |
+----------+-----------+
           |
           v
+----------------------+
| Invia testo e        |
| parametri a FastAPI  |
+----------+-----------+
           |
           v
+----------------------+
| FastAPI compone      |
| prompt e chiama LLM  |
+----------+-----------+
           |
           v
+----------------------+
| LLM restituisce JSON |
+----------+-----------+
           |
           v
+----------------------+
| Pydantic valida      |
| output nel backend   |
+----------+-----------+
           |
           v
+----------------------+
| PWA riceve JSON      |
+----------+-----------+
           |
           v
+----------------------+
| Zod valida nel       |
| frontend             |
+----------+-----------+
           |
           v
+----------------------+
| Salva mappa in       |
| IndexedDB            |
+----------+-----------+
           |
           v
+----------------------+
| Cytoscape mostra     |
| la mappa nell'editor |
+----------------------+
```

### 4.3 Modifica manuale e modifica AI

``` text
             +-------------------+
             | Mappa nell'editor |
             +---------+---------+
                       |
                       v
             +-------------------+
             | Utente modifica   |
             +---------+---------+
                       |
              +--------+--------+
              |                 |
              v                 v
   +------------------+  +-------------------+
   | Modifica manuale |  | Richiesta AI      |
   | locale/offline   |  | espandi/riassumi/ |
   |                  |  | riorganizza       |
   +--------+---------+  +---------+---------+
            |                      |
            |                      v
            |            +-------------------+
            |            | FastAPI + LLM     |
            |            +---------+---------+
            |                      |
            |                      v
            |            +-------------------+
            |            | Risposta JSON     |
            |            | validata          |
            |            +---------+---------+
            |                      |
            +-----------+----------+
                        |
                        v
             +-------------------+
             | Aggiorna modello  |
             | JSON della mappa  |
             +---------+---------+
                       |
                       v
             +-------------------+
             | Salva in IndexedDB|
             +-------------------+
```

Le modifiche manuali funzionano offline. Le funzioni AI richiedono
Internet e inviano al backend il testo/contesto necessario. Le risposte
AI dovrebbero essere modifiche strutturate e circoscritte, così da non
sovrascrivere indiscriminatamente le modifiche manuali dell'utente.

## 5. Struttura delle directory

``` text
mindmap-app/
|
+-- frontend/
|   +-- public/
|   |   +-- icons/
|   |   +-- manifest.webmanifest
|   |
|   +-- src/
|       +-- app/
|       |   +-- main.ts
|       |   +-- app.ts
|       |   +-- router.ts
|       |
|       +-- components/
|       |   +-- toolbar/
|       |   +-- sidebar/
|       |   +-- dialogs/
|       |   +-- common/
|       |
|       +-- features/
|       |   +-- map-editor/
|       |   |   +-- map-editor.ts
|       |   |   +-- cytoscape-adapter.ts
|       |   |   +-- node-actions.ts
|       |   |   +-- edge-actions.ts
|       |   |   +-- layout-actions.ts
|       |   |
|       |   +-- documents/
|       |   |   +-- document-import.ts
|       |   |   +-- pdf-viewer.ts
|       |   |   +-- pdf-text-extractor.ts
|       |   |   +-- ocr-service.ts
|       |   |
|       |   +-- map-generation/
|       |   |   +-- generation-form.ts
|       |   |   +-- generation-service.ts
|       |   |   +-- ai-map-client.ts
|       |   |
|       |   +-- map-library/
|       |       +-- map-list.ts
|       |       +-- map-details.ts
|       |
|       +-- domain/
|       |   +-- map.ts
|       |   +-- node.ts
|       |   +-- edge.ts
|       |   +-- document.ts
|       |   +-- template.ts
|       |   +-- schemas.ts
|       |
|       +-- services/
|       |   +-- map-service.ts
|       |   +-- document-service.ts
|       |   +-- keyword-service.ts
|       |   +-- autosave-service.ts
|       |
|       +-- repositories/
|       |   +-- interfaces/
|       |   |   +-- map-repository.ts
|       |   |   +-- document-repository.ts
|       |   |   +-- image-repository.ts
|       |   |   +-- settings-repository.ts
|       |   |
|       |   +-- dexie/
|       |       +-- database.ts
|       |       +-- dexie-map-repository.ts
|       |       +-- dexie-document-repository.ts
|       |       +-- dexie-image-repository.ts
|       |       +-- dexie-settings-repository.ts
|       |
|       +-- infrastructure/
|       |   +-- api/
|       |   |   +-- http-client.ts
|       |   |   +-- ai-api.ts
|       |   +-- pdf/
|       |   |   +-- pdfjs-adapter.ts
|       |   |   +-- tesseract-adapter.ts
|       |   +-- config/
|       |       +-- environment.ts
|       |
|       +-- styles/
|       |   +-- main.css
|       |   +-- editor.css
|       |
|       +-- utils/
|           +-- ids.ts
|           +-- dates.ts
|           +-- errors.ts
|
+-- backend/
|   +-- app/
|       +-- main.py
|       +-- api/
|       |   +-- routes/
|       |       +-- generate_map.py
|       |       +-- expand_node.py
|       |       +-- summarize.py
|       |       +-- templates.py
|       +-- schemas/
|       |   +-- map_schema.py
|       |   +-- generation_schema.py
|       |   +-- request_schema.py
|       +-- services/
|       |   +-- map_generation_service.py
|       |   +-- prompt_service.py
|       |   +-- keyword_service.py
|       +-- ai/
|       |   +-- llm_client.py
|       |   +-- providers/
|       |   +-- prompts/
|       |       +-- map_generation.json
|       |       +-- node_expansion.json
|       |       +-- summarization.json
|       +-- nlp/
|       |   +-- keyword_extractor.py
|       |   +-- text_preprocessor.py
|       +-- document_processing/
|       |   +-- pdf_extractor.py
|       |   +-- ocr_processor.py
|       +-- core/
|       |   +-- config.py
|       |   +-- logging.py
|       |   +-- security.py
|       +-- tests/
|           +-- test_generation.py
|           +-- test_schemas.py
|
+-- docs/
|   +-- architecture.md
|   +-- api.md
|   +-- data-model.md
|
+-- .gitignore
+-- README.md
```

La struttura è una proposta modulare, non significa che ogni file debba
esistere dal primo giorno. `domain` contiene modelli indipendenti dalle
librerie; `features` raggruppa le funzionalità utente; `services`
coordina la logica; `repositories/interfaces` definisce i contratti;
`repositories/dexie` implementa lo storage; `infrastructure` contiene
adattatori esterni. La cartella backend `document_processing` serve solo
se si adotta anche l'elaborazione PDF server-side; può essere rimossa se
tutta l'estrazione avviene nel browser.

## 6. API backend iniziali

  Metodo   Endpoint              Funzione
  -------- --------------------- ------------------------------------
  `POST`   `/api/generate-map`   Genera una mappa dal testo
  `POST`   `/api/expand-node`    Propone l'espansione di un nodo
  `POST`   `/api/summarize`      Riassume testo o porzione di mappa
  `GET`    `/api/templates`      Restituisce i template disponibili

Per l'MVP basta iniziare da `POST /api/generate-map`; gli altri endpoint
si aggiungono quando vengono implementate le rispettive funzioni.

## 7. Modello dati indicativo

``` json
{
  "id": "map_001",
  "title": "La fotosintesi",
  "createdAt": "2026-11-03T10:00:00Z",
  "updatedAt": "2026-11-03T10:30:00Z",
  "sourceDocumentId": "doc_001",
  "nodes": [
    {
      "id": "node_001",
      "label": "Fotosintesi",
      "type": "central",
      "position": { "x": 400, "y": 250 },
      "style": {}
    },
    {
      "id": "node_002",
      "label": "Clorofilla",
      "type": "concept",
      "position": { "x": 220, "y": 120 },
      "style": {}
    }
  ],
  "edges": [
    {
      "id": "edge_001",
      "source": "node_001",
      "target": "node_002",
      "label": "richiede"
    }
  ]
}
```

Il modello definitivo deve essere descritto da uno schema condiviso
TypeScript/Zod e Pydantic. Nodi, identificativi e archi costituiscono la
struttura concettuale; coordinate e stili sono proprietà di
presentazione.

## 8. Privacy e limiti del Local-First

Local-First non significa che nessun dato lasci il dispositivo: per
usare l'AI, il testo o il contesto richiesto viene inviato a FastAPI e
al provider LLM.

Misure da prevedere: - non inviare il PDF se l'estrazione avviene nel
browser; - trasmettere solo il testo necessario; - conservare le chiavi
LLM sul backend; - evitare di scrivere nei log contenuti di PDF, mappe e
testi; - informare l'utente quando il contenuto viene trasmesso a un
servizio AI; - usare HTTPS e gestire limiti di dimensione e durata delle
richieste.

IndexedDB è legato al browser e all'origine dell'app: non è un backup
garantito. Dati del browser possono essere cancellati dall'utente, dal
browser o dal sistema. Implementare quindi esportazione/importazione
JSON o archivio, valutare `navigator.storage.persist()` e controllare lo
spazio con `navigator.storage.estimate()`.

Senza account e sincronizzazione, le mappe non si trasferiscono
automaticamente tra dispositivi. L'utente può trasferirle tramite backup
esportato.

## 9. Piano di sviluppo indicativo (quattro settimane)

  -----------------------------------------------------------------------
  Periodo                 Attività                Risultato
  ----------------------- ----------------------- -----------------------
  Settimana 1             Setup Vite/TS/PWA,      Editor che visualizza e
                          layout responsive,      modifica una mappa di
                          schema JSON, primo      prova
                          Cytoscape editor        

  Settimana 2             Dexie, repository,      Documenti e mappe
                          import PDF, PDF.js e    locali; estrazione
                          prova OCR               testo

  Settimana 3             FastAPI, LLM,           Generazione AI
                          prompt/template,        funzionante
                          validazione JSON        

  Settimana 4             Autosave, editing       MVP end-to-end
                          completo, error         
                          handling, test          
                          PC/tablet,              
                          export/import           
  -----------------------------------------------------------------------

La priorità è completare il percorso: importare un PDF, estrarre testo,
generare una mappa, modificarla e ritrovarla dopo aver riaperto l'app.

## 10. Da sviluppare dopo che l'MVP è fatto

Account e autenticazione, sincronizzazione cloud, database e storage.
cloud, RAG su raccolte documentali, template personalizzati complessi,
generazione immagini


## 11. Riepilogo

  Area                     Scelta MVP
  ------------------------ ---------------------------------------
  Applicazione             PWA Local-First
  Frontend                 Vanilla TypeScript + Vite
  UI                       HTML/CSS + Tailwind CSS
  Editor                   Cytoscape.js
  PWA/offline              vite-plugin-pwa
  Storage                  IndexedDB + Dexie.js
  Architettura storage     Repository Pattern
  Backend                  Python + FastAPI
  Hosting                  Google Cloud Run
  AI                       Provider LLM chiamato dal backend
  Prompt/template          File versionati nel backend
  PDF browser              PDF.js
  OCR browser              Tesseract.js
  Keyword iniziali         YAKE
  NLP opzionale            KeyBERT, spaCy, sentence-transformers
  Validazione              Zod (frontend), Pydantic (backend)
  Database cloud e login   Non previsti nell'MVP

**Risultato atteso:** una PWA per PC e tablet che consente di generare
mappe concettuali con AI, modificarle liberamente e conservarle sul
dispositivo, anche offline. La connessione è necessaria soltanto per le
operazioni AI.
