# CLAUDE.md — Guida per Agenti AI (Samsung Innovation Campus 2026 - Gruppo 5)

Questo file fornisce il contesto del progetto, i fatti verificati sui dati reali e le convenzioni di sviluppo per qualsiasi agente AI (Antigravity, Claude Code, ecc.) che lavora su questo repository.

> **Attenzione (revisione dell'11 novembre 2026).** Le versioni precedenti di questo file e dei documenti di progetto descrivevano lo "Stile Maria" come *griglia a 3 colonne + svuotamento sintattico + domande-trigger sistematiche con risposta nascosta, senza frecce*. Quella descrizione era stata generata da un assistente AI e **non corrisponde agli schemi reali di Maria**. Fa fede solo la sezione 2 di questo file, misurata sui suoi PDF. Se un altro documento la contraddice, il documento è superato.

---

## 1. Contesto e Obiettivo del Progetto
- **Programma:** Samsung Innovation Campus 2026 (Samsung + Università di Pisa).
- **Tema:** Tecnologia per l'inclusione — **Apprendimento inclusivo per studenti con DSA**.
- **Nome dell'app:** **marIA** (scelto il 28/11/2026; si scrive così, con "IA" maiuscolo). Nel codice sta in `frontend/src/domain/app-info.ts`; titolo della pagina in `index.html` e nome dell'app installata in `vite.config.ts`.
- **Scadenza Consegna Project Work:** **7 Dicembre 2026** (Closing Event: **16 Dicembre 2026**).
- **Team (Gruppo 5):**
  - **Elio Torraj** (Magistrale AI, UniPi) — backend, esperimenti
  - **Massimo Nicastro** (Triennale Informatica, UniPi) — frontend
  - **Valentina Mandolfo** (Ing. Biomedica, UniPi) — design, presentazione
  - **Davide Malloggi** (Ing. Elettronica, UniPi) — design, presentazione

### Cosa valuta Samsung
Non un prodotto finito né un piano di mercato. Valuta che **la direzione sia ragionata e sostenuta da fatti ed esperimenti**, e che ci sia una buona *customer journey*. Un esperimento misurato su dati reali vale più di una funzionalità in più.

### L'idea
Ogni studente con DSA costruisce i propri schemi in un modo personale, e gli strumenti esistenti (es. *Algor Education*) impongono a tutti la stessa mappa a rettangoli e frecce. Il progetto vuole:
1. **Adattarsi allo stile reale dello studente**, imparandolo dai suoi schemi già fatti (coppie *testo originale → schema*).
2. **Rendere lo schema modificabile all'istante**, con un clic o un trascinamento, offline e senza riscrivere prompt.
3. **Imparare dalle correzioni**: la differenza tra proposta dell'AI e versione corretta dallo studente deve migliorare le proposte successive.

### Scenario della demo
Maria carica un capitolo mai visto, ottiene uno schema nel suo stile, lo corregge in pochi minuti. Poi la stessa prova con un secondo studente che ha uno stile diverso.

---

## 2. Lo stile reale di Maria (misurato, non ipotizzato)

Misure su 7 fascicoli reali: circa 100.000 parole di appunti originali, 11.400 parole di schemi, 4.300 righe di schema.

| Aspetto | Cosa si osserva |
| :--- | :--- |
| **Quanto tiene** | Circa l'**11%** delle parole del testo (dal 7% al 22% secondo il fascicolo). Tenere solo nomi, aggettivi e verbi ne lascerebbe circa metà: Maria **sceglie quali fatti tenere**, non "toglie le parole grammaticali". |
| **Da dove prende le parole** | Circa il **92%** delle parole dello schema compare identico nel testo originale. Lo schema è una *selezione* di parole del testo, quasi mai una riscrittura. |
| **Disposizione sulla pagina** | **Rientri liberi**, non colonne. Il 43% delle righe ha un solo gruppo di parole, il 41% due, il 14% tre. Metà delle righe parte dal margine sinistro, le altre da rientri variabili. In media 2–3 parole per riga. |
| **Domande tra parentesi** | Rare: circa **1,7 ogni 100 righe** (74 in tutto), es. `(come?)`, `(di cosa?)`, `(perché va via?)`. |
| **Simboli** | Rari: `+` 57 volte, `=` 20, `→` 9, `//` 9, `≠` 6 su 4.300 righe. Usa anche `x` per "per" e `no` per "non". |
| **Frecce** | **Ci sono**: disegnate a mano in almeno due fascicoli, anche ramificate. |
| **Griglia** | Rientri **e** spazi tra gruppi sulla stessa riga seguono la stessa griglia di 36 pt (come i TAB di Word): i gruppi stanno quasi sempre 1–3 passi dopo il precedente. |
| **Pallini** | Presenti in 4 fascicoli su 7 (219 in Vuoto 1, 114 in Vuoto 2, 57 in Vuoto 12, 33 in Vuoto 13), assenti negli altri. Lo stile cambia anche tra materie. |
| **Quantità per fascicolo** | Dal 6,3% (Tasso) al 21,5% (musica) delle parole del testo. |

### Come Maria usa gli schemi
- **Costruire lo schema è il suo modo di studiare.** Uno strumento che glielo consegna già fatto rischia di toglierle la parte in cui impara.
- **All'esame porta il foglio** e lo guarda di sfuggita: una parola o una domanda le fa ripartire la frase.
- **La domanda tra parentesi è già l'appunto**: è il gancio che le ricorda il resto. Non è una risposta da nascondere e poi svelare.

### Domanda aperta (da decidere con una prova, non a tavolino)
Quanto deve fare l'AI? Due varianti da far provare a Maria:
- **Bozza completa:** l'AI propone lo schema intero, Maria corregge.
- **Assistenza alla costruzione:** l'AI evidenzia le parole candidate sul testo, Maria sceglie e dispone.

### Altri studenti
Un secondo caso disponibile usa **mappe mentali radiali con frasi quasi complete** (stile opposto). Il sistema non deve assumere lo stile di Maria come predefinito universale.

---

## 3. Stack Tecnologico e architettura (aggiornata il 12 novembre 2026)

### Direzione decisa
- **Generale, non solo Maria.** Il sistema deve imparare lo stile di qualunque studente (pagina a rientri, elenchi, mappe mentali e concettuali, linee del tempo, tabelle, tela libera con immagini) **senza scrivere codice per ogni stile**.
- **Un solo modello dati per tutti i tipi.** Lo schema è un insieme di *elementi* (testo, domanda, titolo, immagine) con proprietà facoltative: genitore, rientro, frecce con etichetta, data, cella, posizione, aspetto, provenienza. Un **tipo di schema** è solo un modo di disporli: si cambia tipo senza perdere dati.
- **Catalogo dei tipi** in `backend/app/schemas/catalog.py` e `frontend/src/domain/catalog.ts` (stessi `id`, un test lo controlla). Aggiungere un tipo = una voce per parte.
- **Tre editor coprono tutto il catalogo:** testo "tipo Word" (`TextEditor`), tela (`CanvasEditor`, `@xyflow/react`), tabella (`TableEditor`). Lo schema si **corregge a mano, non si rigenera**. Download in Word (.docx), PNG, stampa/PDF.
- **Il tipo si sceglie una volta, nello stile.** Nell'editor e in "Nuovo schema" si vede solo il tipo attuale con "Cambia" (`TypeChooser`); l'elenco completo resta in `StylePage`. La pagina iniziale ha la **galleria dei 17 tipi** (`components/library/TypeGallery.tsx`), con anteprime disegnate dagli editor veri su esempi generici di scuola (`data/demo/type-examples.ts`, non nello stile di nessuno studente) e "Prova a modificarlo".
- **Scelta dello stile** (`StylePage`): lo studente carica testo + schema già fatti → l'AI descrive lo stile e propone 3 tipi con anteprima sul suo testo (accanto al suo schema vero dello stesso brano) → può chiederne altri → se nessuno va bene descrive a parole il suo schema ideale (anche a voce o con pulsanti rapidi).
- **Tipo scelto + indicazioni + misure + esempi entrano in OGNI generazione.**
- **Due varianti da far provare a Maria:** *bozza completa* (`mode: "draft"`, attiva) e *assistenza alla costruzione* (`mode: "assist"`: l'AI evidenzia le parole nel testo, lo studente le clicca e dispone). La seconda è implementata nel backend ma **disattivata nell'interfaccia** finché il gruppo non la discute (nella prova del 12/11 si bloccava prima di chiamare l'AI).
- **Disposizione imparata (tela):** dalle immagini degli schemi l'app legge le *regole* della disposizione (bilanciata/raggiera/albero/libera, un colore per ramo, titolo con o senza riquadro, forma dei riquadri), non le coordinate; le applica agli schemi generati dello stesso tipo. "✦ Sistema la mappa" ridispone con le misure vere dei riquadri. Imparare la disposizione dalle correzioni è il passo successivo.
- **Testi lunghi:** "Consiglia suddivisione" divide il testo per capitoli/argomenti (mai a quantità fisse, una chiamata all'AI, `POST /api/suggest-sections`); lo studente sceglie le sezioni e ottiene uno schema per sezione, con solo i paragrafi di quell'argomento. Gli schemi stanno insieme in libreria (`collection`).
- **Immagini:** solo importate dal dispositivo. Generarle con l'AI è uno sviluppo futuro.

### Frontend (`/frontend`)
- `React 18` + `TypeScript` + `Vite`, `Tailwind CSS`, `Dexie.js` dietro il Repository Pattern, `Zod`, `@xyflow/react`, `docx`, `html-to-image`.
- Contratto: `src/domain/study-schema.ts`. Operazioni di modifica: `src/services/schema-ops.ts`. Disposizione automatica sulla tela: `src/services/layout.ts`.
- Più profili di stile sullo stesso dispositivo (uno per studente), quello attivo in `settings.activeStyleProfileId`.
- **Dati degli studenti solo nel browser (dal 15/11).** Il profilo contiene anche gli esempi dai suoi schemi già fatti (`uploadedExamples`) e viaggia con ogni richiesta; `/api/learn-from-files` restituisce gli esempi senza salvarli. Il backend non conserva dati degli studenti (su disco solo `local_data/usage.csv`), quindi può girare su un server senza disco permanente (Render, `render.yaml`). Copia di riserva: "Esporta questo stile" / "Importa da file" in `StylePage` (`services/profile-file.ts`).
- **Presentazione iniziale** (`components/onboarding/OnboardingPage.tsx`, `#/benvenuto`, dal 22/11): lettura → tutti i 17 tipi → coppie testo + schema o "Salta per ora". Solo per chi non ha schemi né uno stile allenato (`services/onboarding.ts`); `settings.onboardingDone`. Disegno in `docs/Progetto_UI_DSA.pdf`.
- **Chat e materie** (dal 22/11, disegno in `docs/Progetto_UI_DSA-1.pdf`): la pagina principale (`#/`) è `components/chat/ChatPage.tsx`, dove ogni richiesta (testo incollato o PDF intero) diventa **uno** schema, da correggere a mano nell'editor (niente rigenerazione con altri messaggi). Le materie sono solo nel browser: tabella Dexie `subjects` (versione 3) e `SchemaRecord.subjectId`, **non** in `StudySchema`. Barra laterale in `components/layout/Sidebar.tsx`; la vecchia pagina "Nuovo schema" è la "Selezione avanzata" (`#/import`).
- **Migliorie del 23/11** (`docs/2026-11-23_Editor_chat_e_coppie.md`): conversazioni della chat salvate nel browser (tabella Dexie `conversations`, versione 4; `#/chat/<id>`) e cancellabili dalla barra laterale; editor a schermo intero (`useFullScreen` in `EditorPage`); barra "Testo" che senza selezione vale per tutto lo schema; spaziatura continua `settings.spacingLevel` (0–100); pagina "Appunti e schemi caricati" (`#/esempi`, `components/style/ExamplesPage.tsx`, `services/example-pairs.ts`): le coppie con i loro file stanno nella tabella `examplePairs`, gli esempi nel profilo con `StyleExample.pairId`, e una coppia insegna solo se è completa. Nella pagina a rientri il passo si restringe se i rientri uscirebbero dal foglio (`indentStep`).
- **Comandi compatti** (dal 28/11, `docs/2026-11-28_Comandi_compatti_e_schermo_intero.md`): sulle mappe i comandi compaiono solo sull'elemento selezionato (`NodeToolbar`) con due "+" ai lati per un nuovo ramo; in basso sulla tela una barra piccola (zoom, annulla, aggiungi, "⋯"). Pagina e tabella hanno la barra sempre visibile ma compatta. Colori, dimensione e allineamento si scelgono in tendina (`Dropdown`, `ColorMenu`, `SizeMenu`, `AlignMenu` in `controls.tsx`). A schermo intero le mappe mostrano solo la tela con controlli sopra.
- **Carosello di benvenuto** (dal 28/11, `docs/2026-11-28_Carosello_di_benvenuto_e_scrittura_sulla_tela.md`): `components/onboarding/WelcomeCarousel.tsx` con testi in `data/welcome-slides.ts` e immagini in `public/benvenuto/` (schermate con contenuti generici, nessun dato di studenti). Si muove solo a mano; animazioni con pausa e ferme con "Riduci le animazioni". I numeri sullo stile vengono da UNA studentessa: presentarli come "uno dei casi studiati", mai come regola generale.
- **Rimossi:** griglia a 3 colonne, "risposta nascosta + 👁️", livelli keyword/phrase/full, bozza offline basata su liste di parole grammaticali.

### Backend (`/backend`)
- `Python 3.11+`, `FastAPI`, `Pydantic v2`, `PyMuPDF`, `google-genai` (Gemini), `pyspellchecker` (solo per la correzione ortografica, in locale e gratuita).
- Lettura degli schemi già fatti: con testo → righe, **rientri** e **gruppi** dalle posizioni nel PDF (`text/pdf_text.py`) e allineamento al testo (`text/alignment.py`); fatti di immagini → trascrizione con il modello visivo (`ai/llm_client.transcribe_images`).
- Misure dello stile (`style/stats.py`): righe ogni 100 parole, parole per riga, quota copiata dal testo, domande, rientri, simboli. Tutte misurate, nessuna fissata a mano; vanno nel prompt per dire all'LLM *quanto* scrivere.
- **spaCy, KeyBERT, sentence-transformers non sono usati.** spaCy compare solo negli esperimenti come termine di confronto. Si aggiungono solo se un esperimento su dati tenuti da parte mostra che migliorano il risultato.
- **TAB = passi della griglia:** `pdf_text.schema_layout` scrive tra due gruppi tanti `\t` quanti passi li separano; editor e Word usano lo stesso passo per rientri e TAB.
- **Costi:** ogni chiamata all'AI è registrata in `local_data/usage.csv` per tipo di operazione (`app/usage.py`); riepilogo con `GET /api/usage` o `scripts/usage_report.py`, prezzi in `.env`.
- **Metriche:** Indice Gulpease e tasso di compressione restano utili come misure descrittive.

### Stato al 12 novembre 2026
- App usata da Elio con i dati veri, mettendosi nei panni di Maria: esempi caricati dall'app, prove esplorative su fascicoli tenuti da parte (1–5 → 7 e 6; poi 1, 2, 5, 6, 7 → 3 e 4; poi di nuovo 1–5 → 7, dopo le correzioni). Uno schema generato è stato inviato a Maria, in attesa di giudizio.
- **13/11: Maria ha provato l'app e le dà 9 su 10.** Preferisce scrivere/incollare il testo ("1b") invece di caricare PDF. Ha chiesto correzione ortografica mentre scrive (fatta in locale con `pyspellchecker`, senza AI) e formattazione del testo in ogni schema (carattere, G/C/S, dimensione, allineamento, colore: `TextFormatBar`), anche di singole parole o lettere (`SchemaElement.marks`, `services/rich-text.ts`, caselle `RichLine`). Vedi `docs/2026-11-13_Prova_di_Maria_e_migliorie.md`.
- Costo di una giornata di prove intensa: 1,09 €. Il costo per operazione si misura dal conteggio appena aggiunto.
- Prossimi passi: giudizio e sessione con Maria, prova con gli schemi a immagini dell'amica di Valentina, decidere la modalità "assist". Dettagli in `docs/`.

---

## 4. Regole per gli Agenti AI

1. **I dati reali vincono sui documenti.** Prima di affermare qualcosa sullo stile di uno studente, verificarlo sui suoi schemi. Non scrivere esempi "nello stile di Maria" inventati e non salvarli nel repository come se fossero suoi.
2. **Niente valori di stile fissati a mano.** Nessun minimo o massimo imposto a ciò che si impara dai dati (parole tenute, frequenza delle domande), nessun elenco di nomi propri o di parole ricavato dai fascicoli di prova, nessuna regola scritta per un documento specifico.
3. **Niente ripieghi silenziosi.** Se manca una dipendenza o la chiamata all'LLM fallisce, il sistema lo dice chiaramente. Non sostituire di nascosto un componente con una versione più povera.
4. **Ogni affermazione sulla qualità va misurata su dati mai visti.** Tenere sempre da parte almeno un fascicolo. Non valutare su testi presenti negli esempi, e non restituire lo schema originale dello studente quando il testo coincide con uno già in archivio.
5. **Il ciclo di apprendimento deve essere chiuso.** Le correzioni salvate devono davvero entrare nella generazione successiva; in caso contrario non chiamarlo apprendimento.
6. **Un solo contratto dati (`StudySchema`).** Ogni modifica va fatta insieme in `backend/app/schemas/study_schema.py` (Pydantic) e `frontend/src/domain/study-schema.ts` (Zod), poi `npm test` in `frontend/`.
7. **Nessuna chiave API nel frontend.** Le chiavi stanno solo in `backend/.env` (mai su git; tenere aggiornato `backend/.env.example`).
8. **Privacy.** Appunti e schemi reali degli studenti non vanno nel repository. Si leggono da una cartella locale fuori da git.
9. **Modalità offline per la demo.** L'interfaccia deve funzionare anche senza connessione, con uno schema di esempio. L'esempio va ricavato da uno schema vero, con il consenso dello studente.
10. **Codice semplice, leggibile da 4 studenti.** Niente astrazioni superflue; commentare i passaggi chiave.

---

## 5. Documenti di Riferimento
- `backend/experiments/README.md` — esperimenti sui dati reali e risultati misurati.
- `docs/` — un documento per ogni modifica importante, con una parte tecnica e una per tutto il gruppo.
- `RicercaDSA.md` — ricerca su DSA, accessibilità e strumenti compensativi.
- `Specifiche.md`, `Architettura_App_Mappe_Concettuali_Local_First.md`, `Spiegazione_Modifiche_Architettura.md` — validi per obiettivi generali, scelte del frontend e contratto dati; **superati** dove descrivono lo stile di Maria o indicano spaCy/KeyBERT come obbligatori.

## graphify

This project has a knowledge graph at graphify-out/ with god nodes, community structure, and cross-file relationships.

Rules:
- For codebase questions, first run `graphify query "<question>"` when graphify-out/graph.json exists. Use `graphify path "<A>" "<B>"` for relationships and `graphify explain "<concept>"` for focused concepts. These return a scoped subgraph, usually much smaller than GRAPH_REPORT.md or raw grep output.
- If graphify-out/wiki/index.md exists, use it for broad navigation instead of raw source browsing.
- Read graphify-out/GRAPH_REPORT.md only for broad architecture review or when query/path/explain do not surface enough context.
- After modifying code, run `graphify update .` to keep the graph current (AST-only, no API cost).
