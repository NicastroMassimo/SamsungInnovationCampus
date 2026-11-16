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

Per generare gli schemi con l'AI serve anche il backend (sezione 1.3). In sviluppo il frontend lo cerca da solo su `http://localhost:8000`. Senza backend l'app funziona lo stesso: si apre lo *schema di esempio* e i nuovi schemi si costruiscono a mano, con il testo originale accanto.

| Comando (da `frontend/`) | Cosa fa |
| :--- | :--- |
| `npm run dev` | Server di sviluppo con aggiornamento automatico |
| `npm test` | Test automatici (contratto dati, modifiche, disposizione sulla tela, editor di testo, salvataggio locale) |
| `npm run build` | Controllo dei tipi TypeScript + build di produzione + service worker PWA |
| `npm run preview` | Prova la build di produzione (anche offline e "Installa app") |
| `npm run format` | Formatta il codice con Prettier |

**Stack frontend:** React 18 + TypeScript + Vite · Tailwind CSS · Dexie.js (IndexedDB) · Zod · `@xyflow/react` · PDF.js · `docx` · `html-to-image` · vite-plugin-pwa.
**Stack backend:** Python 3.11+ · FastAPI · Pydantic v2 · PyMuPDF · LLM (Google Gemini) con esempi reali dello studente.
Le motivazioni delle scelte sono in [`Architettura_App_Mappe_Concettuali_Local_First.md`](Architettura_App_Mappe_Concettuali_Local_First.md); i dettagli del codice frontend in [`frontend/README.md`](frontend/README.md).

## 1.2 Schema della repository

```text
SamsungInnovationCampus/
├── README.md                                   # Questo file
├── CLAUDE.md / AGENTS.md                       # Regole e contesto per gli agenti AI
├── docs/                                       # Un documento per ogni modifica importante (parte tecnica + parte per tutti)
├── Specifiche.md · Architettura_*.md · Spiegazione_Modifiche_Architettura.md · RicercaDSA.md
│
├── frontend/                                   # PWA React (Massimo)
│   └── src/
│       ├── domain/
│       │   ├── study-schema.ts                 # ⚠ CONTRATTO CONDIVISO (Zod) ↔ backend/app/schemas/study_schema.py
│       │   ├── catalog.ts                      # ⚠ tipi di schema ↔ backend/app/schemas/catalog.py
│       │   ├── style-dna.ts                    # Profilo di stile
│       │   └── settings.ts                     # Preferenze di accessibilità
│       ├── data/demo/esempio-generico.json     # Schema di esempio (generico, non è lo stile di nessuno)
│       ├── api/backend-client.ts               # Chiamate a FastAPI
│       ├── repositories/                       # Dexie/IndexedDB dietro interfacce (Repository Pattern)
│       ├── services/
│       │   ├── schema-ops.ts                   # Tutte le modifiche allo schema (con annulla)
│       │   ├── layout.ts                       # Disposizione automatica sulla tela per ogni tipo
│       │   ├── export.ts · text-markers.ts     # Word (.docx), PNG, JSON
│       │   ├── correction-stats.ts             # Quante correzioni ha fatto lo studente
│       │   ├── pdf-extractor.ts · offline-draft.ts · demo-loader.ts
│       ├── hooks/                              # useSchemaEditor (stato, annulla, autosalvataggio), useSettings, ...
│       └── components/
│           ├── editors/                        # TextEditor · CanvasEditor · TableEditor · SourcePanel · SchemaView
│           ├── style/StylePage.tsx             # "Il mio stile": caricamento schemi, 3 proposte, descrizione a parole
│           ├── pdf/ · editor/ · library/ · settings/ · layout/ · common/
│
├── backend/                                    # FastAPI (Elio)
│   ├── app/
│   │   ├── main.py · config.py · api/routes.py
│   │   ├── schemas/                            # study_schema.py · catalog.py · style_dna.py
│   │   ├── text/                               # parole, testo e rientri dai PDF, allineamento testo ↔ schema, Gulpease
│   │   ├── style/                              # examples.py (esempi dello stile) · stats.py (misure dello stile)
│   │   ├── ai/                                 # prompt e chiamate a Gemini (anche lettura di immagini)
│   │   └── generation/schema_builder.py        # risposta dell'LLM → StudySchema controllato
│   ├── scripts/import_pair.py                  # testo + schema di uno studente → file di esempi da importare nell'app
│   ├── tests/                                  # pytest (nessun test chiama l'LLM né usa dati reali)
│   ├── experiments/                            # esperimenti misurati sui dati reali
│   └── local_data/                             # registro dei costi usage.csv (NON su git); nessun dato degli studenti
```

## 1.3 Backend

Il backend riceve il testo, il **tipo di schema** scelto e il **profilo di stile** dello studente, e chiede a un LLM (Gemini) di produrre lo schema imitando i suoi esempi reali. La risposta viene controllata e convertita nello `StudySchema` (id unici, niente genitori o frecce inesistenti, provenienza "copiato/riscritto" calcolata e non dichiarata dall'LLM).

```bash
cd backend
python -m venv .venv && source .venv/bin/activate     # su Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env                                   # poi inserire GEMINI_API_KEY
pytest                                                 # nessun test chiama l'LLM
uvicorn app.main:app --reload --port 8000              # documentazione su http://localhost:8000/docs
```

| Endpoint | Cosa fa |
| :--- | :--- |
| `POST /api/generate-schema` | `{title, paragraphs, userKeywords, styleProfile, schemaType, mode}` → `StudySchema`. `mode: "draft"` = bozza completa; `"assist"` = solo parole suggerite nel testo. Se l'LLM non risponde: **503** con il motivo. |
| `POST /api/learn-from-files` | `originalPdf` + `schemaFiles` (PDF con testo, PDF di immagini o foto) → esempi. **Non li salva**: il frontend li mette nel profilo (`uploadedExamples`, nel browser). |
| `POST /api/style/analyze` | Esempi → descrizione dello stile, indicazioni e **tutti** i tipi del catalogo ordinati dal più vicino. |
| `POST /api/style/preview` | Anteprima di un tipo su un brano; se il brano è un suo esempio, quell'esempio non viene mostrato all'LLM e torna indietro per il confronto. |
| `POST /api/style/from-description` | Descrizione a parole → tipo + indicazioni + 2 alternative. |
| `POST /api/learn-from-correction` | Schema corretto → profilo con nuovi esempi, messi per primi nella generazione successiva. |
| `GET /api/catalog` · `GET /api/health` | Tipi di schema · stato del servizio. |
| `POST /api/correct-text` | Correzione ortografica in locale con `pyspellchecker` (dizionario italiano): nessuna AI, nessun costo. |
| `POST /api/suggest-sections` | Testo lungo (paragrafi + titoli) → sezioni di significato (capitoli, sezioni, argomenti), con una sola chiamata all'AI. Lo studente sceglie poi di quali generare lo schema. |
| `GET /api/usage` | Token e costo medio di ogni tipo di operazione (generazione, anteprima, analisi dello stile, descrizione, lettura di immagini). |

**Da sapere**
- **Modello.** Si sceglie in `backend/.env` (`GEMINI_MODEL`). Gli esperimenti del 12/11 hanno usato `gemini-3.7-flash`.
- **Costi.** Ogni chiamata all'AI viene registrata in `backend/local_data/usage.csv` (tipo di operazione, token in ingresso e in uscita). Con i prezzi del modello in `backend/.env` (`PRICE_INPUT_PER_MILLION`, `PRICE_OUTPUT_PER_MILLION`), `python scripts/usage_report.py` stampa il costo medio di ogni operazione.
- **Tempi.** Un capitolo lungo viene diviso in gruppi da 4.000 parole, una chiamata per gruppo: può richiedere qualche minuto.
- **Contratto.** `study_schema.py` ↔ `study-schema.ts` e `catalog.py` ↔ `catalog.ts` vanno modificati insieme (un test controlla il catalogo).
- **Esperimenti.** Le misure sui dati reali sono in [`backend/experiments/`](backend/experiments/README.md).
- **Dati degli studenti.** Il backend non li conserva: profilo ed esempi stanno nel browser e arrivano con ogni richiesta. Copia di riserva da "Il mio stile" → *Esporta questo stile* / *Importa da file*. *Importa da file* accetta anche i file scritti da `scripts/import_pair.py` e i vecchi archivi `local_data/examples/<id>.json`.

## 1.4 Pubblicazione online

- **Frontend** su Vercel (o qualunque hosting statico): cartella `frontend`, comando `npm run build`, cartella da pubblicare `dist`. Variabile `VITE_API_BASE_URL` = indirizzo del backend (dopo averla cambiata serve una nuova build).
- **Backend** su Render con [`render.yaml`](render.yaml): Render → *New* → *Blueprint* → questo repository. Nella dashboard si inseriscono `GEMINI_API_KEY` e `CORS_ORIGINS` (l'indirizzo esatto del frontend). Controllo: `https://<backend>.onrender.com/api/health`.
- Il backend non ha login: chi conosce l'indirizzo può usare la chiave Gemini. Impostare un limite di spesa nella console di Google.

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
Un'app che si usa dal browser, su PC o tablet, e che:
1. **parte dal libro dello studente** (un PDF);
2. **propone uno schema nello stile dello studente**, con l'aiuto dell'Intelligenza Artificiale;
3. permette di **correggerlo con un clic**, senza dover scrivere richieste all'AI;
4. **impara dalle correzioni**, così lo schema successivo è più vicino al metodo dello studente.

Tutti i dati restano **sul dispositivo**: non servono account né password, e libri e appunti non finiscono su internet.

## Passo per passo

### 1. La libreria
La schermata iniziale raccoglie gli schemi e i PDF dello studente. Da qui si crea un nuovo schema o si apre lo schema di esempio (generico).

![Libreria](docs/images/00-libreria.png)

### 2. Si carica il libro
Si trascina il PDF nella casella. L'app lo legge direttamente sul dispositivo e conferma il caricamento proprio dentro la casella.

![Caricamento del PDF](docs/images/01-caricamento-pdf.png)

### 3. Si sceglie cosa studiare, direttamente sul PDF
Lo studente vede le pagine vere del suo libro e clicca sui paragrafi che gli interessano. Con **"📑 Seleziona capitolo"** sceglie un intero capitolo in un colpo solo.

![Selezione di un capitolo sul PDF](docs/images/02-selezione-capitolo.png)

In modalità **"Parole chiave"** può evidenziare le parole importanti, come con un evidenziatore. Saranno le parole che restano visibili nello schema.

![Parole chiave evidenziate](docs/images/03-parole-chiave.png)

> Le schermate dei passi 4–6 vanno rifatte: l'interfaccia è cambiata il 12 novembre 2026.

### 4. Lo studente insegna all'app il suo stile
Nella pagina **"Il mio stile"** carica alcuni suoi schemi già fatti, ciascuno con il testo da cui l'ha ricavato (PDF, oppure foto o immagini se lo schema è fatto a mano o con un programma di mappe). L'app gli dice con parole semplici cosa ha capito del suo modo di fare schemi e gli propone **tre tipi di schema**, ciascuno già provato su un pezzo del suo testo, con accanto il suo schema vero dello stesso pezzo per confrontarli. Se nessuno va bene può chiederne altri, oppure **descrivere a parole** come lo vorrebbe, anche dettando a voce o con pulsanti come «più corto» o «con domande tra parentesi».

### 5. Lo schema arriva nel suo stile, e si corregge come un foglio Word
I tipi disponibili sono molti: pagina a rientri, elenchi puntati e numerati, schemi a graffe, appunti Cornell, mappe mentali e concettuali, alberi, diagrammi di flusso, lisca di pesce, cicli, processi a passi, linee del tempo, tabelle, tela libera e insiemi. Chi usa la pagina a rientri scrive direttamente sul foglio (Invio per andare a capo, Tab per rientrare); chi usa una mappa sposta, collega, colora e ingrandisce i riquadri con le dita o il mouse; si possono aggiungere immagini dal dispositivo. Le righe si spostano trascinandole (anche più righe insieme) e il foglio si ingrandisce o rimpicciolisce con A−/A+. Il testo originale resta accanto, e una parte selezionata si aggiunge allo schema con un clic. Lo schema si scarica in **Word**, come **immagine** o in **PDF**.

È prevista anche una seconda modalità, pensata per chi impara costruendo lo schema: l'AI non scrive lo schema ma **evidenzia nel testo le parole che le sembrano importanti**, e lo studente sceglie quali tenere e dove metterle. Per ora è visibile ma disattivata: ne vogliamo discutere prima di farla provare a Maria.

### 6. L'app impara dalle correzioni
Quando ha finito di correggere, lo studente preme **"Salva e insegna al mio stile"**: lo schema corretto diventa un nuovo esempio del suo stile, e dalla generazione successiva l'AI lo guarda per primo. L'app conta anche quante cose sono state aggiunte, tolte, cambiate o spostate: è il dato che useremo per misurare le prove con gli studenti.

### 7. Lettura su misura
La ricerca dice che non esiste un font "migliore per tutti" per la dislessia. Per questo lo studente sceglie da sé **carattere** (Lexend, Atkinson Hyperlegible, OpenDyslexic...), **dimensione**, **spaziatura** e **colore dello sfondo**. Non ci sono sfondi bianchi abbaglianti né corsivi, e il testo è sempre allineato a sinistra.

![Impostazioni di lettura](docs/images/09-impostazioni-lettura.png)

### 8. Anche su tablet
L'app si adatta allo schermo e si può installare sul tablet come una normale app (ad esempio su un Samsung Galaxy Tab).

<img src="docs/images/10-tablet.png" alt="L'app su tablet in verticale" width="420">

## Stato del progetto (12 novembre 2026, sera)

| Parte | Stato |
| :--- | :--- |
| Modello dati unico per 17 tipi di schema, editor di testo / tela / tabella, immagini, download Word/PNG/PDF | ✅ Fatto e usato da Elio con i dati veri |
| Scelta dello stile: caricamento schemi, 3 proposte con anteprima, descrizione a parole | ✅ Fatto e provato con gli schemi di Maria (lettura di schemi fatti di immagini non ancora provata su dati veri) |
| Generazione nel tipo scelto ("bozza completa") e apprendimento dalle correzioni | ✅ Provato su fascicoli mai visti (6; poi 3 e 4) |
| Modalità "Suggerimenti, costruisco io" | ⏸ Visibile ma disattivata: da discutere prima di provarla |
| Conteggio dei costi per operazione | ✅ Attivo; una giornata di prove intensa è costata 1,09 € |
| Giudizio di Maria e prova con lei | ⏳ Schema inviato, in attesa di risposta; sessione da organizzare |
| Immagini generate dall'AI | Sviluppo futuro |

Cosa abbiamo fatto e scoperto, giorno per giorno, è in [`docs/`](docs/): ogni documento ha una parte per tutti e una tecnica.



now running on vercel: https://samsunginnovationcampus.vercel.app/