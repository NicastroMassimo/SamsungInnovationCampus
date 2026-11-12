# Specifiche di Progetto: Piattaforma Adattiva di Schemi e Studio Attivo per DSA

> **Correzione dell'11 novembre 2026.** In questo documento lo "Stile Maria" è descritto come *griglia a 3 colonne, svuotamento sintattico, domande-trigger sistematiche con risposta nascosta, niente frecce*. Quella descrizione era stata generata da un assistente AI e **non corrisponde agli schemi reali di Maria**. Lo stile misurato sui suoi PDF è in `AGENTS.md`, sezione 2: fa fede quella. Inoltre spaCy, KeyBERT e sentence-transformers **non sono obbligatori**. Il resto del documento (obiettivi, scelte del frontend, contratto dati) resta valido.

> **Aggiornamento del 12 novembre 2026.** Anche il contratto dati descritto qui (blocchi con `mariaRow`, tre viste fisse, livelli keyword/phrase/full, risposte nascoste) è **superato**. Ora lo schema è un insieme di elementi che può essere disposto in 17 tipi diversi (pagina a rientri, elenchi, mappe, linee del tempo, tabelle, tela libera...), e lo stile di ogni studente si impara dai suoi schemi. Fanno fede `CLAUDE.md` (sezione 3) e `docs/2026-11-12_Schemi_per_tutti_gli_stili.md`. Questo documento resta valido per il problema, gli obiettivi e le scelte di accessibilità.

## Problema affrontato
Il progetto risponde alle criticità reali legate alla creazione di materiale compensativo per studenti con DSA (bambini, adolescenti e studenti universitari):

- **Unicità del metodo di studio:** Ogni persona con DSA elabora le informazioni in modo differente. Alcuni usano mappe concettuali classiche (nodi e frecce), mentre molti altri sviluppano metodi ibridi personali: **caviardage didattico** (cancellazione/oscuramento delle parole superflue sul testo originale), **griglie spaziali logiche senza frecce** (ancora a sinistra, concetto centrale, conseguenza a destra), **simboli logici sintetici** (`=`, `≠`, `+`, `//`, `→`) e **domande-trigger tra parentesi** (`(da chi?)`, `(a cosa?)`) per stimolare il recupero attivo della memoria durante la ripetizione.
- **Elevato costo temporale:** Realizzare manualmente questi schemi richiede un'enorme quantità di tempo. Per molti studenti liceali e universitari, questa fase preparatoria può richiedere mesi per un singolo esame, rallentando l'intero percorso accademico.
- **Rigidità dei software attuali e "Paradosso Pedagogico":** Gli strumenti oggi sul mercato (es. *Algor Education*, *SuperMappeX*, *Geco*) impongono template rigidi top-down (alberi di rettangoli e frecce) che molti studenti DSA rifiutano. Inoltre, generare una mappa passiva pronta al 100% riduce l'elaborazione cognitiva dello studente, che si ritrova davanti uno schema che non sente suo.

**La soluzione proposta:** Sfruttare tecniche di **NLP** (`spaCy`, `KeyBERT`, `sentence-transformers`) e **LLM multimodali** per abbattere la rigidità dei software tradizionali, creando una Web App (PWA Local-First) che:
1. **Impara dallo stile reale e dalla densità testuale dell'utente** (disponendo sia degli schemi PDF sia dei libri originali, e adattandosi sia a chi usa solo parole chiave sia a chi necessita di sintagmi o frasi discorsive intere per l'esposizione orale) e dalle modifiche che l'utente effettua nell'editor.
2. **Rappresenta lo schema in modo polimorfico e Multi-Granulare (Lossless)** a partire da un unico modello JSON astratto: ogni concetto conserva 3 livelli di zoom testuale (`keyword`, `phrase`, `full`) e può essere visualizzato in **Vista Stile Griglia Spaziale + Domande-Trigger**, **Vista Caviardage (Riduzione del testo)** e **Vista Mappa a Nodi classica**.
3. **Risolve il Paradosso Pedagogico** tramite la modalità **Studio Attivo / Schema Semi-Compilato**, dove i complementi chiave diventano domande-gancio interattive che lo studente può svelare o completare.

---

## 1. Visione e Obiettivi del Progetto
L'applicazione supera i limiti di **Algor Education**, **SuperMappeX** e **Geco (Anastasis)** puntando su tre pilastri:
- **Personalizzazione sullo stile cognitivo (Focus "Stile Maria" + Generalizzazione):** Capacità di imitare pattern idiosincratici (svuotamento sintattico, layout a colonne spaziali, domande-trigger) per chi ha già un metodo consolidato, offrendo al contempo stili pre-addestrati ("stile Canva") per i più piccoli che devono ancora scoprire il proprio metodo.
- **Modificabilità immediata (Zero Prompt-Loop):** Ogni elemento generato (parola cancellata nel caviardage, blocco nella griglia, nodo nel grafo) è un componente HTML interattivo modificabile con un clic o drag-and-drop offline, senza dover riscrivere prompt come su ChatGPT.
- **Sostenibilità economica e Privacy (Local-First + NLP Ibrido):** Archiviazione locale sul dispositivo (`IndexedDB`) e utilizzo di una pipeline NLP leggera (`spaCy` per analisi morfosintattica/svuotamento + `KeyBERT`/`sentence-transformers` per keyword e allineamento semantico) combinata con chiamate mirate a LLM cloud.

---

## 2. Funzionalità Chiave (Features)
- **Elaborazione Documenti (PDF e OCR):**
  - Estrazione rapida del testo nel browser tramite `PDF.js` per PDF digitali.
  - Fallback per pagine scansionate o schemi scritti a mano tramite OCR/Vision sul backend.
- **Pipeline NLP + AI di Estrazione e Allineamento:**
  - **Allineamento semantico (Data Alignment):** Uso di embeddings (`sentence-transformers` / `KeyBERT`) per accoppiare automaticamente i paragrafi del libro originale con le porzioni corrispondenti degli schemi storici(creazione automatica del dataset `(testo_originale, schema_target)`).
  - **Svuotamento sintattico assistito da NLP (`spaCy`):** Analisi POS (Part-of-Speech) e Dependency Parsing in italiano per identificare articoli, preposizioni e verbi ausiliari da oscurare nel caviardage, isolando Soggetto/Ancora, Concetto/Verbo e Complemento/Target.
  - **Generazione Adattiva (Style DNA + Few-Shot):** Un LLM riceve il profilo stile dell'utente (`Style DNA`), i 3-4 esempi passati più simili recuperati tramite similarità semantica e l'analisi NLP per generare il JSON strutturato dello schema.
- **Editor Multi-Vista e Multi-Granularità (basato su un unico JSON astratto *lossless*):**
  - **Zoom Semantico / Granularità Variabile (`keyword` | `phrase` | `full`):** Non tutti gli studenti DSA usano solo parole chiave; chi ha difficoltà di accesso lessicale o ansia da esposizione orale ha bisogno di frasi strutturate o definizioni intere. Ogni blocco del JSON conserva 3 livelli di densità testuale: l'utente può cambiare la densità dell'intero schema con uno slider o espandere/comprimere un singolo blocco cliccando `[+]` / `[-]` offline senza richiamare l'AI.
  1. **Vista Stile Maria (Griglia Spaziale 2D + Domande-Trigger):** Layout a colonne logiche (`Ancora` | `Concetto + Simboli` | `(Domanda-Trigger?)`) senza grovigli di frecce, con click per rivelare o modificare la risposta nascosta e regolare la granularità della cella.
  2. **Vista Caviardage Didattico:** Visualizzazione del paragrafo originale con le parole superflue barrate/attenuate; l'utente può cliccare su qualsiasi parola per includerla o escluderla dallo schema.
  3. **Vista Mappa Concettuale (Grafo):** Visualizzazione a nodi e frecce orientate (tramite `@xyflow/react`) con supporto agli stessi 3 livelli di densità testuale dentro ogni nodo.
- **Apprendimento dalle Modifiche (Diff Feedback Loop):**
  - Quando l'utente modifica lo schema proposto nell'editor (aggiunge una domanda, espande un blocco da parola chiave a frase intera con `[+]`, riattiva parole nel caviardage) e salva, il sistema calcola il *diff* tra la proposta AI e la versione finale dell'utente, aggiornando il suo `Style Profile` (inclusa la sua densità testuale preferita) e la memoria locale degli esempi (*Few-Shot*).

---

## 3. Infrastruttura e Architettura
- **Frontend (PWA Local-First per PC e Tablet):**
  - **React + TypeScript + Vite + Tailwind CSS**: Componenti dichiarativi modulari per gestire agevolmente l'editor multi-vista, il caviardage interattivo e i nodi HTML personalizzati (`@xyflow/react`).
  - **Storage Locale (`Dexie.js` su `IndexedDB`)**: Salvataggio sul dispositivo di PDF, schemi JSON, profili di stile (`styleProfiles`), esempi dell'utente e cronologia dei diff.
- **Backend (Python + FastAPI):**
  - **Modulo NLP (`spaCy` + `KeyBERT` / `sentence-transformers`)**: Preprocessing linguistico italiano, estrazione keyword concettuali, svuotamento sintattico e calcolo di similarità semantica per l'allineamento Libro ↔ Schema di Maria.
  - **Modulo AI / LLM**: Gestione dei prompt, iniezione del `Style DNA` + esempi *Few-Shot*, chiamata al modello LLM/Vision e validazione rigorosa dell'output JSON tramite `Pydantic`.

---

## 4. I 4 Blocchi Principali di Sviluppo e Ricerca
- **Blocco 1 — Dataset "Maria" e Pipeline NLP/Allineamento:** Estrazione testo dai libri e dagli schemi di Maria, allineamento semantico paragrafo-schema, test di `spaCy` + `KeyBERT` e formalizzazione del `Style DNA` di Maria.
- **Blocco 2 — Modello JSON Astratto e Backend FastAPI:** Definizione dello schema dati condiviso (`Pydantic` / `Zod`) capace di rappresentare contemporaneamente Caviardage, Griglia di Maria e Grafo a Nodi (e anche la possibilità di aggiungere nuovi stili modificando il meno possibile il JSON); endpoint di generazione AI.
- **Blocco 3 — Frontend PWA ed Editor Multi-Vista:** Implementazione in React dell'editor interattivo (Vista Griglia Maria con domande-trigger, Vista Caviardage cliccabile, Vista Mappa React Flow) con persistenza locale su `IndexedDB`.
- **Blocco 4 — Apprendimento dal Diff, Validazione Ergonomica DSA e Presentazione:** Meccanismo che impara dalle correzioni dell'utente, metriche di leggibilità/carico cognitivo (es. indice Gulpease, ergonomia visiva DSA) e test reale con Maria per la presentazione finale.
