# Schemi DSA — Studio Attivo

**Samsung Innovation Campus 2026 · Gruppo 5** — Elio Torraj, Massimo Nicastro, Valentina Mandolfo, Davide Malloggi
Tema: *Tecnologia per l'inclusione* — apprendimento inclusivo per studenti con DSA.

Web app (PC e tablet) che trasforma i testi di studio in schemi personalizzati sullo stile dello studente e impara dalle sue correzioni.

- [Parte 1 — Sezione tecnica](#parte-1--sezione-tecnica)
- [Parte 2 — Come funziona l'app (per tutti)](#parte-2--come-funziona-lapp-per-tutti)

---

# Parte 1 — Sezione tecnica

## 1.1 Avviare il progetto in locale

**Requisiti:** Node.js **22 LTS** o superiore (Vite 8 richiede almeno la 20.19) e npm.

```bash
git clone https://github.com/NicastroMassimo/SamsungInnovationCampus.git
cd SamsungInnovationCampus/frontend
npm install
npm run dev          # apri http://localhost:5173
```

Il frontend **funziona anche senza backend**: dalla Libreria si apre lo *schema demo di Maria* e, per i nuovi testi, l'app crea una *bozza offline*.

| Comando (da `frontend/`) | Cosa fa |
| :--- | :--- |
| `npm run dev` | Server di sviluppo con aggiornamento automatico |
| `npm test` | Test automatici (contratto dati, modifiche, diff, salvataggio locale) |
| `npm run build` | Controllo dei tipi TypeScript + build di produzione + service worker PWA |
| `npm run preview` | Prova la build di produzione (anche offline e "Installa app") |
| `npm run format` | Formatta il codice con Prettier |

**Stack frontend:** React 18 + TypeScript + Vite · Tailwind CSS · Dexie.js (IndexedDB) · Zod · `@xyflow/react` · PDF.js · vite-plugin-pwa.
**Stack backend (previsto):** Python 3.11+ · FastAPI · Pydantic v2 · spaCy · KeyBERT + sentence-transformers · LLM (Gemini/OpenAI).
Le motivazioni delle scelte sono in [`Architettura_App_Mappe_Concettuali_Local_First.md`](Architettura_App_Mappe_Concettuali_Local_First.md); i dettagli del codice frontend in [`frontend/README.md`](frontend/README.md).

## 1.2 Schema della repository

```text
SamsungInnovationCampus/
├── README.md                                   # Questo file
├── CLAUDE.md / AGENTS.md                       # Regole e contesto per gli agenti AI
├── Specifiche.md                               # Obiettivi funzionali e feature
├── Architettura_App_Mappe_Concettuali_Local_First.md   # Architettura tecnica + JSON StudySchema
├── Spiegazione_Modifiche_Architettura.md       # Evoluzione dell'architettura e divisione dei ruoli
├── RicercaDSA.md                               # Ricerca su DSA, accessibilità, UI/UX
├── docs/images/                                # Screenshot usati in questo README
│
├── frontend/                                   # ✅ PWA React (Massimo)
│   ├── .env.example                            # VITE_API_BASE_URL (URL del backend)
│   ├── index.html · vite.config.ts · package.json
│   └── src/
│       ├── domain/
│       │   ├── study-schema.ts                 # ⚠ CONTRATTO CONDIVISO (Zod) ↔ backend/app/schemas/study_schema.py
│       │   ├── style-dna.ts                    # Profilo di stile (StyleProfile) e risultato del diff
│       │   └── settings.ts                     # Preferenze di accessibilità
│       ├── data/demo/estetica-hegel.json       # Schema demo di Maria (modalità offline)
│       ├── api/backend-client.ts               # ⚠ Chiamate a FastAPI (generate-schema, learn-from-diff)
│       ├── repositories/                       # Dexie/IndexedDB dietro interfacce (Repository Pattern)
│       ├── services/
│       │   ├── schema-service.ts               # Tutte le modifiche allo schema (undo-friendly)
│       │   ├── diff-calculator.ts              # Diff proposta AI ↔ schema corretto + Style DNA locale
│       │   ├── pdf-extractor.ts                # PDF.js → paragrafi, titoli, posizioni delle parole
│       │   ├── offline-draft.ts                # Bozza senza AI (fallback)
│       │   └── demo-loader.ts
│       ├── hooks/                              # useSchemaEditor (stato, undo, autosalvataggio), useSettings, ...
│       └── components/
│           ├── views/                          # MariaGridView · CaviardageView · ConceptGraphView
│           ├── pdf/                            # PdfImporter (caricamento) · PdfSelector (selezione sul PDF)
│           ├── editor/ · library/ · settings/ · style-trainer/ · layout/ · common/
│
├── backend/                                    # ⏳ DA CREARE (Elio) — struttura prevista dall'architettura
│   ├── requirements.txt · .env.example
│   ├── scripts/align_maria_dataset.py
│   └── app/
│       ├── main.py                             # FastAPI + CORS
│       ├── api/routes/                         # generate_schema.py, analyze_diff.py, ...
│       ├── schemas/study_schema.py             # Pydantic, specchio di frontend/src/domain/study-schema.ts
│       ├── nlp/                                # spaCy, KeyBERT, Gulpease
│       └── ai/                                 # llm_client.py, prompt_builder.py
└── data/                                       # ⏳ Dataset di Maria (raw/ in .gitignore se pesante)
```

## 1.3 Integrazione del backend — cosa deve fare Elio

Il frontend è già pronto a parlare con FastAPI. Il client si trova in [`frontend/src/api/backend-client.ts`](frontend/src/api/backend-client.ts) e si attiva **solo** quando è impostato `VITE_API_BASE_URL`. Ecco i passi, in ordine.

### Passo 1 — Copiare il contratto `StudySchema` in Pydantic
La fonte di verità attuale è [`frontend/src/domain/study-schema.ts`](frontend/src/domain/study-schema.ts), che segue il JSON dell'architettura. Il modello Pydantic in `backend/app/schemas/study_schema.py` deve avere **gli stessi nomi di campo in camelCase**. In Pydantic v2 si possono usare `alias_generator=to_camel` e `populate_by_name=True`, poi serializzare con `by_alias=True`.

Dettagli da rispettare:

| Campo | Regola |
| :--- | :--- |
| `id`, `title`, `createdAt`, `updatedAt` | Obbligatori. `id` univoco, date in ISO 8601 |
| `activeView` | `"maria_grid"` \| `"caviardage"` \| `"concept_graph"` (default `maria_grid`) |
| `defaultGranularity`, ogni `activeLevel` | `"keyword"` \| `"phrase"` \| `"full"` |
| `variants` / `answerVariants` | Sempre **tutte e 3** le chiavi `keyword`, `phrase`, `full` (vale anche per i nodi della mappa) |
| `caviardageTokens[]` | `id`, `text`, `kept` obbligatori. Facoltativi: `pos`, `role`, `symbolReplacement`, `isHiddenAnswer`. La punteggiatura va come token a sé con `pos: "PUNCT"` |
| `mariaRow.subRows[]` | `leftAnchor` facoltativo; `logicalOperator` di default `"→"` |
| `rightTarget` | `isTriggerQuestion`, `answerVariants`, `activeLevel` obbligatori; `questionText` e `isRevealed` facoltativi |
| `graphRepresentation.nodes[]` | `kind`: `anchor` \| `concept` \| `question`; `position {x, y}` obbligatoria. Lasciare circa **380 px in orizzontale** tra le colonne di nodi (i nodi sono larghi 240 px) |
| `graphRepresentation.edges[]` | `source`/`target` = id di nodi **dello stesso blocco** |
| Grassetto | Nei testi si può usare `**parola**`: il frontend lo mostra in grassetto |

Un esempio completo e valido è [`frontend/src/data/demo/estetica-hegel.json`](frontend/src/data/demo/estetica-hegel.json).

### Passo 2 — Abilitare il CORS
Il frontend gira su `http://localhost:5173` in sviluppo e su `http://localhost:4173` con `npm run preview`.
```python
app.add_middleware(CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:4173"],
    allow_methods=["*"], allow_headers=["*"])
```

### Passo 3 — `POST /api/generate-schema`
È **già chiamato** dal frontend quando lo studente preme "Salva e continua" nella pagina *Nuovo schema*.

**Richiesta** (JSON):
```jsonc
{
  "title": "Estetica di Hegel",
  "paragraphs": ["Hegel muove gli attacchi più duri ...", "Per Hegel l'arte è ..."],
  "userKeywords": [["attacchi", "duri", "romanticismo"], []],   // parole evidenziate sul PDF, una lista per paragrafo
  "sourceDocumentId": "doc_...",                                // facoltativo
  "styleProfile": { /* StyleProfile, vedi frontend/src/domain/style-dna.ts */ }
}
```
- `userKeywords[i]` si riferisce a `paragraphs[i]`. Le parole sono così come compaiono nel PDF, a volte con la punteggiatura attaccata (`"assoluto,"`). Una lista vuota significa che lo studente non ha scelto parole.
- `styleProfile` contiene `rules`, `preferredGranularity` (`telegraphic` \| `conceptual_phrases` \| `full_discourse`), `symbolUsage`, `keptTokenRatio`, `triggerQuestionRatio` e `fewShotExamples` (coppie `sourceParagraph → userRow`). Sono i dati da usare per il prompt (Style DNA + few-shot).

**Risposta:** uno `StudySchema` completo. Il frontend lo **valida con Zod**: se non è valido o il server non risponde entro **60 s**, crea una bozza offline e lo segnala allo studente.

### Passo 4 — `POST /api/learn-from-diff` (opzionale per l'MVP)
Oggi il diff è calcolato e applicato **in locale** ([`diff-calculator.ts`](frontend/src/services/diff-calculator.ts)). La funzione `learnFromDiff()` del client è pronta ma non viene ancora chiamata: il punto in cui collegarla è segnato con un `TODO` in [`frontend/src/components/editor/EditorPage.tsx`](frontend/src/components/editor/EditorPage.tsx) (riga ~91).
- **Richiesta:** `{ initialAiSchema, currentSchema, diff, styleProfile }`. Il formato di `diff` è il tipo `SchemaDiff` in `style-dna.ts`.
- **Risposta:** lo `StyleProfile` aggiornato, con la stessa forma di quello ricevuto.

### Passo 5 — Collegare frontend e backend
```bash
cd frontend
cp .env.example .env
# in .env:  VITE_API_BASE_URL=http://localhost:8000
npm run dev       # dopo ogni modifica a .env va riavviato
```
Le chiavi API dell'LLM vanno **solo** in `backend/.env`. Il frontend non deve mai contenerle.

### Passo 6 — Provare un JSON del backend senza collegarlo
Salvare l'output in un file `.json`, poi nell'app aprire **Libreria → ⬆ Importa JSON**. Se il file non rispetta il contratto, l'app indica il campo sbagliato, ad esempio `blocks.0.mariaRow.rightTarget.answerVariants: Invalid input: expected object, received undefined`. È il modo più veloce per allineare Pydantic e Zod.

> Ogni modifica al contratto va fatta **in entrambi i file**: `study_schema.py` e `study-schema.ts`. Dopo la modifica, eseguire `npm test` in `frontend/`.

---

# Parte 2 — Come funziona l'app (per tutti)

## Il problema
Ogni studente con DSA studia a modo suo. Maria, il nostro caso studio, non usa le classiche mappe a rettangoli e frecce. Usa un metodo tutto suo:
- **cancella le parole inutili** dal testo (caviardage), tenendo solo i concetti;
- dispone le idee in **3 colonne**: chi/cosa, che cosa fa e con quale conseguenza;
- usa **simboli** come `=`, `≠`, `+`, `//`, `→`;
- al posto della risposta scrive una **domanda-trigger** come *(contro cosa?)*, per costringersi a ricordarla durante la ripetizione.

Prepararsi gli schemi a mano richiede tantissimo tempo. I programmi esistenti generano invece mappe rigide, tutte uguali e già "pronte", che lo studente non sente sue.

## La nostra soluzione
Un'app che si usa dal browser, su PC o tablet, e che:
1. **parte dal libro dello studente** (un PDF);
2. **propone uno schema nello stile dello studente**, con l'aiuto dell'Intelligenza Artificiale;
3. permette di **correggerlo con un clic**, senza dover scrivere richieste all'AI;
4. **impara dalle correzioni**, così lo schema successivo è più vicino al metodo dello studente.

Tutti i dati restano **sul dispositivo**: non servono account né password, e libri e appunti non finiscono su internet.

## Passo per passo

### 1. La libreria
La schermata iniziale raccoglie gli schemi e i PDF dello studente. Da qui si crea un nuovo schema o si apre lo schema di esempio di Maria.

![Libreria](docs/images/00-libreria.png)

### 2. Si carica il libro
Si trascina il PDF nella casella. L'app lo legge direttamente sul dispositivo e conferma il caricamento proprio dentro la casella.

![Caricamento del PDF](docs/images/01-caricamento-pdf.png)

### 3. Si sceglie cosa studiare, direttamente sul PDF
Lo studente vede le pagine vere del suo libro e clicca sui paragrafi che gli interessano. Con **"📑 Seleziona capitolo"** sceglie un intero capitolo in un colpo solo.

![Selezione di un capitolo sul PDF](docs/images/02-selezione-capitolo.png)

In modalità **"Parole chiave"** può evidenziare le parole importanti, come con un evidenziatore. Saranno le parole che restano visibili nello schema.

![Parole chiave evidenziate](docs/images/03-parole-chiave.png)

### 4. Lo schema, in 3 modi diversi
Lo stesso schema si può guardare in tre modi, e si cambia vista con un clic.

**Griglia "Stile Maria"**: tre colonne (chi/cosa | concetto | conseguenza) con i simboli in mezzo. Le risposte sono nascoste dietro domande come *(contro cosa?)*: lo studente prova a rispondere a voce, poi preme 👁️ per controllare. Ogni casella si corregge con un clic.

![Griglia Stile Maria](docs/images/04-griglia-maria.png)

**Caviardage**: il testo originale del libro con le parole inutili barrate. Cliccando su una parola la si barra o la si fa ricomparire. Sotto ogni paragrafo compare la versione ridotta.

![Vista Caviardage](docs/images/05-caviardage.png)

**Mappa concettuale**: la classica mappa a blocchi e frecce. I blocchi si spostano trascinandoli, si possono aggiungere concetti, domande ed etichette sulle frecce, ed eliminare elementi con la ✕.

![Mappa concettuale](docs/images/06-mappa.png)

### 5. Più testo o meno testo, a scelta
Non tutti gli studenti con DSA hanno bisogno della stessa quantità di testo. C'è chi si confonde se le righe sono troppe e vuole solo **parole chiave**, e chi all'orale ha bisogno di **frasi complete** per non bloccarsi. Con lo slider **"Testo"** si sceglie la quantità per tutto lo schema; con i tasti **− / +** si cambia una sola casella. Il cambio è istantaneo e funziona anche senza internet.

### 6. L'app impara dallo studente
Quando lo studente ha corretto lo schema preme **"Salva e aggiorna il mio stile"**. L'app confronta la sua proposta con la versione corretta e spiega, in modo trasparente, che cosa ha imparato.

![Cosa ha imparato l'app](docs/images/07-apprendimento.png)

Nella pagina **"Il mio stile"** si vede il profilo dello studente: densità di testo preferita, simboli usati più spesso, quanto testo tiene, quante domande-trigger usa ed esempi personali.

![Il mio stile](docs/images/08-il-mio-stile.png)

### 7. Lettura su misura
La ricerca dice che non esiste un font "migliore per tutti" per la dislessia. Per questo lo studente sceglie da sé **carattere** (Lexend, Atkinson Hyperlegible, OpenDyslexic...), **dimensione**, **spaziatura** e **colore dello sfondo**. Non ci sono sfondi bianchi abbaglianti né corsivi, e il testo è sempre allineato a sinistra.

![Impostazioni di lettura](docs/images/09-impostazioni-lettura.png)

### 8. Anche su tablet
L'app si adatta allo schermo e si può installare sul tablet come una normale app (ad esempio su un Samsung Galaxy Tab).

<img src="docs/images/10-tablet.png" alt="L'app su tablet in verticale" width="420">

## Stato del progetto (8 novembre 2026)

| Parte | Stato |
| :--- | :--- |
| App web: 3 viste, modifica con un clic, zoom del testo, studio attivo, annulla | ✅ Pronta |
| Salvataggio sul dispositivo, PDF, selezione sul PDF, apprendimento locale dello stile | ✅ Pronta |
| Generazione dello schema con l'AI (spaCy + KeyBERT + LLM) | ⏳ In sviluppo (backend) |
| Apprendimento "intelligente" dello stile lato server, lettura di PDF scansionati (OCR) | ⏳ In sviluppo (backend) |

Finché il backend non è collegato, l'app usa lo schema demo di Maria e crea **bozze** a partire dalle parole chiave scelte dallo studente.
