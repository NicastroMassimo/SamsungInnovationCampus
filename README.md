# marIA — I tuoi appunti, organizzati a modo tuo

**Samsung Innovation Campus 2026 · Gruppo 5** — Elio Torraj, Massimo Nicastro, Valentina Mandolfo, Davide Malloggi
Tema: *Tecnologia per l'inclusione* — apprendimento inclusivo per studenti con DSA.

Web app (PC e tablet, installabile) che trasforma i testi di studio in schemi personalizzati sullo stile dello studente e impara dalle sue correzioni.

**Prova l'app:** https://samsunginnovationcampus.vercel.app/

- [Parte 1 — Sezione tecnica](#parte-1--sezione-tecnica)
- [Parte 2 — Come funziona l'app (per tutti)](#parte-2--come-funziona-lapp-per-tutti)

---

# Parte 1 — Sezione tecnica

## 1.1 Architettura in breve

L'app è **local-first**: tutti i dati dello studente stanno nel suo browser. Il backend è **senza stato**: riceve a ogni richiesta quello che gli serve, chiama l'AI e risponde, senza conservare niente degli studenti.

```mermaid
flowchart LR
  subgraph B["Browser dello studente — PWA React (Vercel)"]
    UI["Pagine ed editor"] --> DB[("IndexedDB<br/>schemi · PDF · impostazioni<br/>profilo di stile + esempi")]
  end
  subgraph S["Backend FastAPI — senza stato (Render)"]
    API["/api/..."] --> LLM["llm_client"]
  end
  UI -- "testo + profilo intero, a ogni richiesta" --> API
  API -- "schema / esempi / profilo aggiornato" --> UI
  LLM -- "prompt con al massimo 10 esempi" --> G["Google Gemini"]
  DB <-. "Esporta / Importa da file (.json)" .-> F["File di riserva"]
```

**Dove stanno i dati**

| Dato | Dove | Note |
| :--- | :--- | :--- |
| Schemi, PDF, impostazioni di lettura | Browser (IndexedDB, Dexie) | Funziona anche offline |
| Profilo di stile: tipo scelto, indicazioni, misure | Browser | Uno per studente, quello attivo in `settings.activeStyleProfileId` |
| Esempi dalle correzioni (`profile.examples`, max 20) | Browser | Messi per primi nel prompt |
| Esempi dagli schemi già fatti (`profile.uploadedExamples`) | Browser | Il backend li ricava dai file e li restituisce, senza salvarli |
| Registro dei costi (`backend/local_data/usage.csv`) | Disco del backend | Unico file scritto dal backend; su Render gratuito si perde a ogni riavvio |
| Chiave Gemini | Solo `backend/.env` (o variabili di Render) | Mai nel frontend né su git |

**Conseguenze di questa scelta**
- Il backend può girare su un server che cancella il disco a ogni riavvio (Render gratuito) senza perdere niente.
- Ogni richiesta all'AI porta con sé il profilo intero: con molti schemi caricati può arrivare a 1–2 MB. Il prompt a Gemini però resta piccolo (al massimo `MAX_EXAMPLES` esempi), quindi i costi non cambiano.
- L'unica copia dei dati è nel browser: **"Esporta questo stile"** (pagina *Il mio stile*) è la copia di riserva. Gli schemi si esportano uno per uno in Word o JSON.

## 1.2 Avviare il progetto in locale

**Requisiti:** Node.js **22 LTS** o superiore (Vite 8 richiede almeno la 20.19) e npm; Python **3.11+** per il backend.

**Frontend** (porta 5173):
```bash
git clone https://github.com/NicastroMassimo/SamsungInnovationCampus.git
cd SamsungInnovationCampus/frontend
npm install          # da rifare ogni volta che cambia package.json
npm run dev          # apri http://localhost:5173
```

**Backend** (porta 8000), in un secondo terminale:
```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate   # su Windows: python -m venv .venv && .venv\Scripts\activate
pip install -r requirements.txt                      # da rifare ogni volta che cambia requirements.txt
cp .env.example .env                                 # poi inserire GEMINI_API_KEY (solo in .env, mai in .env.example)
pytest                                               # nessun test chiama l'LLM
uvicorn app.main:app --reload --port 8000            # documentazione su http://localhost:8000/docs
```

In sviluppo il frontend cerca il backend da solo su `http://localhost:8000`; altrimenti usa `VITE_API_BASE_URL`. **Senza backend l'app funziona lo stesso:** si apre lo schema di esempio, la galleria dei tipi, e i nuovi schemi si costruiscono a mano con il testo originale accanto. Su Ubuntu/Debian il comando è `python3`: senza ambiente virtuale `pip` si rifiuta di installare (*externally-managed-environment*).

| Comando (da `frontend/`) | Cosa fa |
| :--- | :--- |
| `npm run dev` | Server di sviluppo con aggiornamento automatico |
| `npm test` | Test automatici (contratto dati, modifiche, disposizione sulla tela, editor, formato del testo, file dello stile, salvataggio locale) |
| `npm run build` | Controllo dei tipi TypeScript + build di produzione + service worker PWA |
| `npm run preview` | Prova la build di produzione (anche offline e "Installa app") |
| `npm run format` | Formatta il codice con Prettier |

**Stack frontend:** React 18 + TypeScript + Vite · Tailwind CSS · Dexie.js (IndexedDB) · Zod · `@xyflow/react` · PDF.js · `docx` · `html-to-image` · vite-plugin-pwa.
**Stack backend:** Python 3.11+ · FastAPI · Pydantic v2 · PyMuPDF · `google-genai` (Gemini) · `pyspellchecker` (correzione ortografica in locale, gratuita).
Le motivazioni delle scelte sono in [`Architettura_App_Mappe_Concettuali_Local_First.md`](Architettura_App_Mappe_Concettuali_Local_First.md); i dettagli del codice frontend in [`frontend/README.md`](frontend/README.md).

## 1.3 Schema della repository

```text
SamsungInnovationCampus/
├── README.md                                   # Questo file
├── CLAUDE.md / AGENTS.md                       # Regole e contesto per gli agenti AI
├── render.yaml                                 # Configurazione del backend su Render (Blueprint)
├── docs/                                       # Un documento per ogni modifica importante (parte tecnica + parte per tutti)
├── Specifiche.md · Architettura_*.md · Spiegazione_Modifiche_Architettura.md · RicercaDSA.md
│
├── frontend/                                   # PWA React (Massimo)
│   └── src/
│       ├── domain/
│       │   ├── study-schema.ts                 # ⚠ CONTRATTO CONDIVISO (Zod) ↔ backend/app/schemas/study_schema.py
│       │   ├── catalog.ts                      # ⚠ tipi di schema ↔ backend/app/schemas/catalog.py
│       │   ├── style-dna.ts                    # ⚠ profilo di stile ↔ backend/app/schemas/style_dna.py
│       │   ├── fonts.ts · settings.ts          # caratteri disponibili · preferenze di lettura
│       ├── data/demo/                          # schema di esempio + esempi dei 17 tipi (generici, non sono lo stile di nessuno)
│       ├── api/backend-client.ts               # Tutte le chiamate a FastAPI
│       ├── repositories/                       # Dexie/IndexedDB dietro interfacce (Repository Pattern)
│       ├── services/
│       │   ├── schema-ops.ts                   # Tutte le modifiche allo schema (con annulla)
│       │   ├── rich-text.ts                    # Formato di singole parole o lettere (grassetto, colore, carattere…)
│       │   ├── layout.ts                       # Disposizione automatica sulla tela per ogni tipo
│       │   ├── export.ts · text-markers.ts     # Word (.docx), PNG, JSON
│       │   ├── profile-file.ts                 # Esporta / importa lo stile come file (controllo Zod)
│       │   ├── correction-stats.ts             # Quante correzioni ha fatto lo studente
│       │   └── pdf-extractor.ts · offline-draft.ts · demo-loader.ts · text-lists.ts
│       ├── hooks/                              # useSchemaEditor (stato, annulla, autosalvataggio), useSettings, ...
│       └── components/
│           ├── editors/                        # TextEditor · CanvasEditor · TableEditor · RichLine · TextFormatBar · TypeChooser
│           ├── chat/ChatPage.tsx               # Pagina principale: chat che crea uno schema per richiesta (docs/Progetto_UI_DSA-1.pdf)
│           ├── layout/                         # Barra laterale (materie, mappe recenti) + intestazione
│           ├── onboarding/                     # Presentazione iniziale (4 schermate, da docs/Progetto_UI_DSA.pdf)
│           ├── library/                        # Schemi di una materia o di tutte + TypeGallery (galleria dei 17 tipi)
│           ├── style/StylePage.tsx             # "Il mio stile": schemi caricati, 3 proposte, descrizione, esporta/importa
│           ├── style/ExamplesPage.tsx          # "Appunti e schemi caricati": le coppie, con i file, da togliere in parte o del tutto
│           ├── pdf/PdfImporter.tsx             # "Selezione avanzata": pagine e paragrafi del PDF, parole chiave, correzione, suddivisione
│           └── editor/ · settings/ · common/
│
├── backend/                                    # FastAPI (Elio), senza stato
│   ├── app/
│   │   ├── main.py · config.py · usage.py · api/routes.py
│   │   ├── schemas/                            # study_schema.py · catalog.py · style_dna.py
│   │   ├── text/                               # testo e rientri dai PDF, allineamento testo ↔ schema, ortografia, Gulpease
│   │   ├── style/                              # examples.py (esempi dello stile) · stats.py (misure dello stile)
│   │   ├── ai/                                 # prompt e chiamate a Gemini (anche lettura di immagini)
│   │   └── generation/schema_builder.py        # risposta dell'LLM → StudySchema controllato
│   ├── scripts/                                # import_pair.py (testo + schema → file da importare) · usage_report.py (costi)
│   ├── tests/                                  # pytest (nessun test chiama l'LLM né usa dati reali)
│   ├── experiments/                            # esperimenti misurati sui dati reali
│   └── local_data/                             # solo usage.csv (NON su git); nessun dato degli studenti
```

## 1.4 Backend

Il backend riceve il testo, il **tipo di schema** e il **profilo di stile** completo, e chiede a Gemini di produrre lo schema imitando gli esempi reali dello studente. La risposta viene controllata e convertita nello `StudySchema` (id unici, niente genitori o frecce inesistenti, provenienza "copiato/riscritto" calcolata dal codice e non dichiarata dall'LLM). Se l'AI non risponde, l'errore arriva allo studente (**503** con il motivo): nessun ripiego nascosto.

| Endpoint | Cosa fa |
| :--- | :--- |
| `POST /api/generate-schema` | `{title, paragraphs, userKeywords, styleProfile, schemaType, mode}` → `StudySchema`. `mode: "draft"` = bozza completa; `"assist"` = solo parole suggerite nel testo (disattivata nell'interfaccia). |
| `POST /api/learn-from-files` | `originalPdf` + `schemaFiles` (PDF con testo, PDF di immagini o foto) → riepilogo + `examples`. **Non li salva**: il frontend li aggiunge a `profile.uploadedExamples`. |
| `POST /api/style/analyze` | Profilo → descrizione dello stile, indicazioni e **tutti** i tipi del catalogo ordinati dal più vicino. |
| `POST /api/style/preview` | Anteprima di un tipo su un brano; se il brano è un suo esempio, quell'esempio non viene mostrato all'LLM e torna indietro per il confronto. |
| `POST /api/style/from-description` | Descrizione a parole → tipo + indicazioni + 2 alternative. |
| `POST /api/learn-from-correction` | Profilo + schema corretto → profilo aggiornato, con i nuovi esempi per primi. |
| `POST /api/suggest-sections` | Testo lungo (paragrafi + titoli) → sezioni di significato, con una sola chiamata all'AI. |
| `POST /api/correct-text` | Correzione ortografica in locale con `pyspellchecker`: nessuna AI, nessun costo. |
| `GET /api/catalog` · `GET /api/health` | Tipi di schema · stato del servizio (modello e presenza della chiave). |
| `GET /api/usage` | Token e costo medio di ogni tipo di operazione. |

**Da sapere**
- **Modello.** `GEMINI_MODEL` in `backend/.env` (o nelle variabili di Render). Gli esperimenti del 12/11 hanno usato `gemini-3.7-flash`.
- **Costi.** Ogni chiamata all'AI viene registrata in `backend/local_data/usage.csv`. Con i prezzi in `.env` (`PRICE_INPUT_PER_MILLION`, `PRICE_OUTPUT_PER_MILLION`), `python scripts/usage_report.py` stampa il costo medio di ogni operazione.
- **Tempi.** Un capitolo lungo viene diviso in gruppi da 4.000 parole, una chiamata per gruppo: può richiedere qualche minuto.
- **Contratto.** `study_schema.py` ↔ `study-schema.ts`, `style_dna.py` ↔ `style-dna.ts` e `catalog.py` ↔ `catalog.ts` vanno modificati insieme (un test controlla il catalogo), poi `npm test` e `pytest`.
- **Schemi già fatti da riga di comando.** `python scripts/import_pair.py <file.json> testo.pdf schema.pdf` scrive gli esempi in un file da caricare con *Importa da file*. *Importa da file* accetta anche i vecchi archivi `local_data/examples/<id>.json` (prima del 15/11).
- **Esperimenti.** Le misure sui dati reali sono in [`backend/experiments/`](backend/experiments/README.md).

## 1.5 Il percorso delle chiamate

Le quattro fasi dell'app, con il punto del codice dove avviene ciascun passaggio. Tutte le chiamate al backend passano da `postJson` / `request` in [`backend-client.ts`](frontend/src/api/backend-client.ts); tutte le chiamate a Gemini passano da `_call_json` in [`llm_client.py`](backend/app/ai/llm_client.py), che registra anche i costi.

1. **Insegnare lo stile** — [`ExamplesPage.tsx`](frontend/src/components/style/ExamplesPage.tsx) e [`StylePage.tsx`](frontend/src/components/style/StylePage.tsx)
   `createPair` / `readPair` ([`example-pairs.ts`](frontend/src/services/example-pairs.ts)) → `learnFromFiles` → `learn_from_files` ([`routes.py`](backend/app/api/routes.py)) → `examples_from_files` ([`examples.py`](backend/app/style/examples.py)): con testo `schema_layout` + `align` + `elements_from_lines`; con immagini `transcribe_images` (Gemini). Il risultato torna al browser → esempi con `pairId` → `mergeExamples` → `styleProfileRepository.save`.
   Poi `analyzeStyle` → `analyze_style`, `previewStyle` → `style_preview` → `_generate`, `styleFromDescription` → `style_from_description`.
2. **Creare uno schema** — dalla chat ([`useChat.tsx`](frontend/src/hooks/useChat.tsx)): `send` → testo incollato (`paragraphsFromText`) o PDF intero (`extractPdfText`, salvato tra i documenti) → `generateSchema` → `schemaRepository.create(schema, 'ai', subjectId)`. Oppure dalla selezione avanzata ([`PdfImporter.tsx`](frontend/src/components/pdf/PdfImporter.tsx)):
   testo da `extractPdfText` (PDF.js, nel browser) o incollato (`correctText` → `spelling.correct_text`). Per i testi lunghi `suggestSections` → `suggest_sections`.
   `createSchema` / `generateSections` → `generateSchema` → `_generate`: `choose_examples` (correzioni prima, poi schemi caricati, max 10) → `measure` → `generate_elements` (Gemini) → `raw_to_elements` → `build_schema` → `apply_layout_style`. Il risultato è validato con Zod e salvato con `schemaRepository.create`.
3. **Correggere** — [`EditorPage.tsx`](frontend/src/components/editor/EditorPage.tsx)
   Solo nel browser: `useSchemaEditor` (stato, annulla, autosalvataggio) e le operazioni di `schema-ops.ts` / `rich-text.ts`.
4. **Imparare** — `EditorPage.learn`
   `countCorrections` → `learnFromCorrection` → `learn_from_correction` (`examples_from_schema`, nuovi esempi in testa) → profilo aggiornato salvato nel browser → `rebaseInitial`. La generazione successiva mostra quell'esempio per primo.

## 1.6 Pubblicazione online

| Parte | Dove | Configurazione |
| :--- | :--- | :--- |
| Frontend | Vercel — https://samsunginnovationcampus.vercel.app/ | Cartella `frontend`, comando `npm run build`, uscita `dist`. Variabile `VITE_API_BASE_URL` = indirizzo del backend, senza `/` finale. Dopo averla cambiata serve un **Redeploy**: Vite la scrive nel codice durante la build. |
| Backend | Render — https://schemi-dsa-backend.onrender.com | [`render.yaml`](render.yaml) (Render → *New* → *Blueprint*). Nella dashboard: `GEMINI_API_KEY` e `CORS_ORIGINS` (l'indirizzo esatto del frontend). |

- **Controllo:** https://schemi-dsa-backend.onrender.com/api/health deve rispondere `"status":"ok"` e `"llmKeyConfigured":true`.
- **Piano gratuito di Render:** il backend si addormenta dopo ~15 minuti senza richieste, e la prima risposta richiede circa un minuto. Prima di una demo, aprire `/api/health` per svegliarlo.
- **Le anteprime di Vercel** (un indirizzo per ogni ramo) non sono in `CORS_ORIGINS`: l'AI funziona solo sull'indirizzo di produzione.
- **Aggiornamenti:** frontend e backend vanno pubblicati insieme quando cambia il contratto delle API. Dopo un aggiornamento la PWA può mostrare per un momento la versione in cache: basta ricaricare la pagina.
- **Sicurezza:** il backend non ha login, quindi chi conosce l'indirizzo può usare la chiave Gemini. Impostare un limite di spesa nella console di Google.

---

# Parte 2 — Come funziona l'app (per tutti)

## Il problema
Ogni studente con DSA studia a modo suo. Maria, il nostro caso studio, non usa le classiche mappe a rettangoli. Dai suoi schemi reali (7 fascicoli, misure in [`AGENTS.md`](AGENTS.md), sezione 2) risulta che:
- **tiene circa l'11% delle parole** del testo: non toglie solo articoli e preposizioni, sceglie quali fatti tenere;
- dispone le parole sulla pagina con **rientri liberi**, 2–3 parole per riga, a volte collegate da frecce disegnate a mano;
- usa ogni tanto **simboli** (`+`, `=`, `→`) e **domande tra parentesi** come *(come?)*: la domanda è il gancio che le fa ripartire la frase;
- **costruire lo schema è il suo modo di studiare**, e all'esame porta il foglio per uno sguardo rapido.

Un'altra studentessa, invece, fa **mappe mentali** con frasi quasi complete: lo stile opposto. Altri usano elenchi puntati, tabelle, linee del tempo, disegni. Per questo l'app non impone nessuno stile, nemmeno quello di Maria.

Prepararsi gli schemi a mano richiede tantissimo tempo. I programmi esistenti generano invece mappe rigide, tutte uguali e già "pronte", che lo studente non sente sue.

## La nostra soluzione
Un'app che si apre dal browser, su PC o tablet, e che si può anche installare come una normale app. L'app:
1. **parte dal testo dello studente**: un PDF del libro o degli appunti, oppure un testo scritto o incollato;
2. **propone uno schema nello stile dello studente**, con l'aiuto dell'Intelligenza Artificiale;
3. permette di **correggerlo con un clic**, come in un programma di videoscrittura, senza dover scrivere richieste all'AI;
4. **impara dalle correzioni**, così lo schema successivo è più vicino al metodo dello studente.

## Dove restano i dati
Pensiamo l'app come un **quaderno personale**: tutto quello che lo studente crea resta **sul suo dispositivo**, dentro il browser. Restano lì i suoi schemi, i suoi PDF, le sue preferenze di lettura e il suo "stile", cioè quello che l'app ha imparato su di lui. Non servono account né password.

Quando lo studente chiede uno schema, l'app manda il testo e il suo stile al nostro server, che li passa all'Intelligenza Artificiale (Google Gemini) e restituisce lo schema. **Il nostro server non tiene copia di niente**: legge, risponde e dimentica.

C'è però un rovescio della medaglia. Se si cancellano i dati del browser o si cambia dispositivo, quello che c'era sparisce. Per questo nella pagina **"Il mio stile"** c'è il pulsante **"Esporta questo stile"**, che salva tutto lo stile in un file. Con **"Importa da file"** lo si ritrova, anche su un altro computer o tablet. Conviene esportarlo ogni tanto, come si fa una fotocopia degli appunti importanti.

## Passo per passo

### 0. La prima volta: la presentazione
Chi apre l'app per la prima volta viene accompagnato in quattro schermate:
- **benvenuto**, con un carosello che racconta il problema e cosa fa l'app (immagini e brevi animazioni dell'app vera; si sfoglia a mano);
- **comfort di lettura:** sfondo, carattere e spaziatura, provati subito su un testo di esempio;
- **il tuo modo di imparare:** tutti i 17 tipi di schema, ciascuno con un esempio, per scegliere il proprio;
- **insegna all'app il tuo stile:** si caricano una o più coppie *testo + schema già fatto*, oppure si preme **Salta per ora**.

Tutto si può cambiare dopo, e la presentazione si può rivedere dalla pagina *Lettura*. Il disegno originale è in [`docs/Progetto_UI_DSA.pdf`](docs/Progetto_UI_DSA.pdf).

### 1. La chat e le materie
La pagina principale è una **chat**: «Quale documento schematizziamo?». Lo studente **incolla un testo** o **allega un PDF**, sceglie la **materia** e il **suo modello** (il suo stile), e invia. Ogni richiesta diventa **uno schema**: nella conversazione compare un'anteprima con **«Apri e modifica»**, e lo schema si corregge nell'editor come sempre. Due pulsanti «Prova con» riempiono la casella con un testo di esempio. Se il server non risponde, l'app lo dice e propone «Riprova» o «Costruiscilo a mano». Il disegno originale è in [`docs/Progetto_UI_DSA-1.pdf`](docs/Progetto_UI_DSA-1.pdf).

A sinistra la **barra laterale** raccoglie:
- **Nuovo schema**;
- le **materie**: cartelle con un colore, che si creano con «+ Nuova»;
- le **mappe recenti**;
- le **conversazioni** con la chat: restano anche dopo aver ricaricato la pagina, si riaprono con un clic e si cancellano con 🗑 (gli schemi creati restano);
- **Impostazioni e stile**: *Il mio stile*, *Appunti e schemi caricati* e *Lettura*.

Aprendo una materia si vedono i suoi schemi; ogni schema si sposta di materia con un menu, anche dall'editor. Eliminare una materia non cancella i suoi schemi.

**Tutte le materie** mostra tutti gli schemi (quelli nati dallo stesso libro stanno insieme, nell'ordine dei capitoli), lo schema di esempio, i PDF caricati e la **galleria dei 17 tipi di schema**: per ognuno un esempio disegnato su un argomento di scuola qualunque (il ciclo dell'acqua, la cellula, il Sistema solare…) e il pulsante **"Prova a modificarlo"**, per toccarlo con mano senza rovinare niente.

![Libreria](docs/images/00-libreria.png)

> Le schermate di questa pagina vanno aggiornate: l'interfaccia è cambiata tra il 12 e il 15 novembre 2026.

### 2. Lo studente insegna all'app il suo stile
Nella pagina **"Appunti e schemi caricati"** (a cui porta anche il punto 1 di **"Il mio stile"**) carica alcuni suoi schemi già fatti, ciascuno con il testo da cui l'ha ricavato. Lo schema può essere un PDF, oppure foto o immagini se è fatto a mano o con un programma di mappe. Dopo aver caricato gli schemi:
- l'app gli dice con parole semplici **cosa ha capito** del suo modo di fare schemi;
- gli propone **tre tipi di schema**, ciascuno già provato su un pezzo del suo testo, con accanto il suo schema vero dello stesso pezzo per confrontarli;
- se nessuno va bene, può chiederne altri, oppure **descrivere a parole** come lo vorrebbe, anche dettando a voce o con pulsanti come «più corto» o «con domande tra parentesi».

Il tipo scelto vale da lì in poi per tutti i suoi schemi; si può comunque cambiare per un singolo schema con "Cambia". Su uno stesso dispositivo possono lavorare più studenti, ognuno con il proprio stile.

È l'unico posto dove si caricano e si tolgono le coppie: lo studente vede tutte le coppie che ha caricato, con i file che può riaprire. Con un solo pulsante, **«Rimuovi…»**, sceglie se togliere solo gli appunti, solo lo schema o tutta la coppia. Una coppia insegna solo quando è completa: al posto della parte tolta compare la casella per caricarne una nuova, e la coppia viene riletta.

### 3. Selezione avanzata del testo
La chat usa sempre tutto il testo o tutto il PDF. Per scegliere con precisione cosa schematizzare c'è **«Selezione avanzata»** (dalla chat o da una materia), con due strade:
- **1a. Carica un PDF.** Lo studente vede le pagine vere del suo libro e clicca sui paragrafi che gli interessano; con **"📑 Seleziona capitolo"** prende un intero capitolo in un colpo solo. Può anche evidenziare le parole importanti, come con un evidenziatore.
- **1b. Oppure incolla il testo.** È la strada preferita da Maria. Mentre scrive, **"Correggi mentre scrivo"** sistema le parole sbagliate appena finite, con "annulla" accanto; **"✓ Correggi gli errori"** corregge tutto in una volta. La correzione è gratuita e non usa l'Intelligenza Artificiale.

![Selezione di un capitolo sul PDF](docs/images/02-selezione-capitolo.png)

**Per un libro intero**, "Consiglia suddivisione" divide il testo per capitoli e argomenti (mai a pezzi di lunghezza fissa). Lo studente sceglie di quali sezioni vuole lo schema, e ne ottiene uno per sezione.

### 4. Lo schema arriva nel suo stile, e si corregge come un foglio Word
I tipi disponibili sono molti: pagina a rientri, elenchi puntati e numerati, schemi a graffe, appunti Cornell, mappe mentali e concettuali, alberi, diagrammi di flusso, lisca di pesce, cicli, processi a passi, linee del tempo, tabelle, tela libera e insiemi.
- Chi usa la **pagina a rientri** scrive direttamente sul foglio: Invio per andare a capo, Tab per rientrare. Le righe si spostano trascinandole.
- Chi usa una **mappa** sposta, collega, colora e ingrandisce i riquadri con le dita o il mouse. I comandi compaiono **solo sul riquadro toccato**: sopra di lui una barra piccola (testo, colori, forma, ⋯) e ai lati due **"+"** per un nuovo ramo. In basso sulla tela una barra piccola con zoom, annulla, "＋ Aggiungi" e "⋯" (collega, selezione multipla, "✦ Sistema la mappa", colori per ramo).
- Con **"⛶ Schermo intero"** lo schema prende tutto lo schermo del dispositivo: sulle mappe resta solo la tela, con i comandi sopra.
- In **ogni tipo** c'è la barra "Testo", compatta: carattere, grassetto/corsivo/sottolineato, e in tendina dimensione, allineamento e colore. **Senza selezionare niente vale per tutto lo schema**; con alcune righe (o riquadri) selezionati vale per quelli; con una parola o lettera selezionata solo per quella, come in Word.
- **⛶ Schermo intero** apre l'editor su tutto lo schermo; si esce con «✕ Esci da schermo intero» o con Esc.
- Si possono aggiungere **immagini** dal dispositivo.
- Il **testo originale** resta accanto, e una parte selezionata si aggiunge allo schema con un clic.

Lo schema si scarica in **Word** (con tutti i formati), come **immagine** o in **PDF**. Tutto questo funziona anche senza connessione.

È prevista anche una seconda modalità, pensata per chi impara costruendo lo schema: l'AI non scrive lo schema ma **evidenzia nel testo le parole che le sembrano importanti**, e lo studente sceglie quali tenere e dove metterle. Per ora è disattivata: ne vogliamo discutere prima di farla provare a Maria.

### 5. L'app impara dalle correzioni
Quando ha finito di correggere, lo studente preme **"Salva e insegna al mio stile"**. Lo schema corretto diventa un nuovo esempio del suo stile, e dalla generazione successiva l'AI lo guarda per primo. L'app conta anche quante cose sono state aggiunte, tolte, cambiate o spostate: è il dato che useremo per misurare le prove con gli studenti.

### 6. Lettura su misura
La ricerca dice che non esiste un font "migliore per tutti" per la dislessia. Per questo nella pagina **"Lettura"** lo studente sceglie da sé **carattere** (Lexend, Atkinson Hyperlegible, OpenDyslexic...), **dimensione**, **spaziatura** (una barra che scorre: lettere, parole e righe si allargano insieme, in proporzione) e **colore dello sfondo**. Non ci sono sfondi bianchi abbaglianti né corsivi, e il testo è sempre allineato a sinistra.

![Impostazioni di lettura](docs/images/09-impostazioni-lettura.png)

### 7. Anche su tablet, e installabile
L'app si adatta allo schermo. Dal browser si installa come una normale app: "Installa app" in Chrome o Edge, "Aggiungi a Home" su tablet (ad esempio un Samsung Galaxy Tab).

<img src="docs/images/10-tablet.png" alt="L'app su tablet in verticale" width="420">

## Stato del progetto (22 novembre 2026)

| Parte | Stato |
| :--- | :--- |
| Modello dati unico per 17 tipi di schema, editor di testo / tela / tabella, immagini, download Word/PNG/PDF | ✅ Fatto e usato da Elio con i dati veri |
| Galleria dei tipi nella pagina iniziale, tipo scelto una volta nello stile | ✅ Fatto |
| Scelta dello stile: caricamento schemi, 3 proposte con anteprima, descrizione a parole | ✅ Fatto e provato con gli schemi di Maria (schemi fatti di immagini non ancora provati su dati veri) |
| Generazione nel tipo scelto ("bozza completa") e apprendimento dalle correzioni | ✅ Provato su fascicoli mai visti (6; poi 3 e 4) |
| Testo incollato con correzione ortografica, formato del testo anche su singole parole | ✅ Fatto su richiesta di Maria |
| Suddivisione di un libro in sezioni, uno schema per sezione | ✅ Fatto |
| Prova di Maria | ✅ 13/11: le dà **9 su 10**; preferisce incollare il testo invece di caricare il PDF |
| Dati solo nel browser, con esportazione e importazione dello stile | ✅ Fatto il 15/11 |
| App online (frontend su Vercel, backend su Render) | ✅ Fatto |
| Presentazione iniziale per i nuovi utenti (dal progetto grafico) | ✅ Fatta il 22/11; da provare con uno studente nuovo. Nome dell'app da decidere |
| Chat come pagina principale, materie (cartelle) e barra laterale | ✅ Fatte il 22/11; da provare con Maria |
| Conversazioni salvate e cancellabili, schermo intero nell'editor, formato su tutto lo schema, spaziatura continua, pagina delle coppie caricate | ✅ Fatte il 23/11 (`docs/2026-11-23_Editor_chat_e_coppie.md`) |
| Conteggio dei costi per operazione | ✅ Attivo; una giornata di prove intensa è costata 1,09 € |
| Modalità "Suggerimenti, costruisco io" | ⏸ Disattivata: da discutere prima di provarla |
| Prova con gli schemi a immagini dell'amica di Valentina | ⏳ Da fare |
| Immagini generate dall'AI | Sviluppo futuro |

Cosa abbiamo fatto e scoperto, giorno per giorno, è in [`docs/`](docs/): ogni documento ha una parte per tutti e una tecnica.
