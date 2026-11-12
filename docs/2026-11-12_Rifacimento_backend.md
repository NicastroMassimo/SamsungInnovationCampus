# Rifacimento del backend e primi esperimenti sui dati di Maria

**Data:** 12 novembre 2026 · **Ramo:** `test1-elio` (non ancora committato) · **Autore delle modifiche:** Elio, con l'aiuto di Claude Code

Questo documento ha due parti.

- **Parte A (per tutti, soprattutto Davide e Valentina):** racconta, senza dare niente per scontato, da dove siamo partiti, cosa abbiamo scoperto, cosa abbiamo cambiato e perché, e quali decisioni restano aperte. Non serve aver mai visto il codice per leggerla.
- **Parte B (per Elio e Massimo):** gli stessi passaggi in forma tecnica, con file, endpoint, contratto dati e lavoro rimasto sul frontend.

---

# Parte A — Cosa è successo, spiegato in modo semplice

## 1. Da dove eravamo partiti

Fino a qualche giorno fa il progetto si reggeva su una descrizione dello "stile di Maria" che tutti abbiamo letto nei documenti della cartella: secondo quella descrizione, Maria organizzava i suoi schemi in una griglia a tre colonne (a sinistra un'idea di partenza, al centro il concetto, a destra la conseguenza), toglieva dal testo tutte le parole grammaticali come articoli e preposizioni, usava molto spesso simboli come `=`, `+` e `→`, e quasi a ogni riga scriveva una domanda tra parentesi la cui risposta andava nascosta, così da potersi interrogare da sola. Su questa descrizione era stato costruito un backend piuttosto grande, circa cinquemila righe di codice, e anche alcune scelte del frontend, come il pulsante con l'occhio che svela la risposta nascosta.

Il problema è che quella descrizione non mi sembrava veramente rappresentativa di come Maria crea gli schemi.  
Ho quindi voluto cambiare la rappresentazione

## 2. Cosa abbiamo scoperto guardando i veri schemi di Maria

La prima cosa che abbiamo fatto è stata smettere di fidarci dei documenti e andare a misurare direttamente i sette fascicoli che Maria ci ha mandato, ciascuno composto dal testo originale degli appunti e dallo schema che lei ne ha ricavato. In tutto sono circa centomila parole di appunti e undicimila parole di schemi, quindi abbastanza materiale per dire cose sensate.

Quello che è emerso è piuttosto diverso dal quadro che avevamo in mente:

- **Maria non usa una griglia a tre colonne.** Scrive le righe con rientri liberi, un po' come quando si prendono appunti a mano e si sposta la penna più a destra per indicare che una cosa dipende dalla precedente. Quasi metà delle righe contiene un solo gruppo di parole, e in media ogni riga ha due o tre parole.
- **Maria tiene pochissimo del testo, circa una parola su dieci**, e soprattutto non lo fa togliendo le parole grammaticali. Se si togliessero dal testo solo articoli, preposizioni e verbi ausiliari, resterebbe circa metà delle parole, cioè cinque volte quello che tiene lei. Questo significa che Maria non "pulisce" le frasi, ma sceglie quali fatti le servono, e lascia fuori anche moltissimi nomi e verbi importanti che non le sembrano utili da ricordare.
- **Quasi tutto quello che scrive è copiato dal testo.** Circa nove parole su dieci dei suoi schemi compaiono identiche negli appunti originali. Lo schema, quindi, è una selezione di parole del testo, non una riscrittura con parole sue. Questa è una scoperta molto utile, come vedremo, perché rende il problema molto più semplice da affrontare per un computer.
- **Le domande tra parentesi sono rare**, circa due ogni cento righe, e i simboli lo sono ancora di più. Le frecce invece ci sono, disegnate a mano, in almeno due fascicoli.

Parlando con Elio è emerso anche un punto sul modo in cui Maria usa davvero i suoi schemi, ed è forse la cosa più importante di tutte. Per lei costruire lo schema è già studiare: mentre decide cosa tenere sta capendo e memorizzando la materia. All'esame si porta il foglio, ma non lo legge: gli dà un'occhiata veloce quando non riesce a ricostruire una frase, e basta una parola o una domanda come `(come?)` per farla ripartire. Questo cambia il senso delle domande tra parentesi: non sono un esercizio di autointerrogazione con la risposta da nascondere, ma sono già l'appunto, il gancio che le fa tornare in mente il resto. Il pulsante con l'occhio per svelare la risposta, quindi, risponde a un bisogno che Maria non ha.

## 3. Le scelte che abbiamo fatto e perché

### Abbiamo corretto i documenti

Abbiamo riscritto le parti dei documenti (`CLAUDE.md`, `AGENTS.md`, `Specifiche.md` e gli altri) che descrivevano lo stile inventato, e abbiamo messo in cima un avviso che dice chiaramente quale descrizione è quella misurata. Lo abbiamo fatto per un motivo pratico: questi file vengono letti anche dagli assistenti AI che usiamo per programmare, e finché dicevano cose sbagliate gli assistenti avrebbero continuato a scrivere codice sbagliato in modo molto convinto, esattamente come era successo finora.

### Abbiamo messo alla prova le idee con un esperimento, invece di sceglierle a tavolino

Samsung, come sappiamo, non ci valuta sul prodotto finito ma sul fatto che le nostre scelte siano ragionate e sostenute da prove. Per questo, prima di riscrivere il backend, abbiamo voluto capire quale metodo si avvicina davvero di più alle scelte di Maria.

L'esperimento funziona così. Abbiamo diviso gli appunti originali in pezzi di circa 250 parole, che chiamiamo **brani** (più o meno mezza pagina di testo), e per ogni brano sappiamo con precisione quali parole Maria ha tenuto nel suo schema. Poi abbiamo messo da parte due fascicoli interi, quello di musica e quello di letteratura tedesca, che nessun metodo ha potuto vedere mentre "imparava": è un po' come quando a scuola si studia su certi esercizi e poi il compito in classe ne contiene di nuovi, perché altrimenti non si capirebbe se lo studente ha capito o ha solo memorizzato le risposte. Su questi brani mai visti abbiamo chiesto a diversi metodi di indovinare quali parole Maria avrebbe tenuto, e abbiamo confrontato le loro risposte con le sue.

Per misurare quanto ogni metodo si avvicina a lei abbiamo usato tre numeri, che spieghiamo con un esempio. Immaginate un brano in cui Maria ha tenuto 10 parole, e un metodo che ne propone 8, di cui 4 sono tra quelle di Maria.

- La **precisione** risponde alla domanda "di quello che il metodo ha proposto, quanto era giusto?". Qui sono 4 parole giuste su 8 proposte, cioè 0,50: metà della proposta è utile e metà è da cancellare.
- Il **richiamo** risponde alla domanda opposta, "di quello che Maria aveva tenuto, quanto è stato ritrovato?". Qui sono 4 parole su 10, cioè 0,40: mancano sei parole che Maria avrebbe voluto.
- L'**F1** è un unico voto che mette insieme i due precedenti ed è alto solo quando sono alti entrambi. Vale 1 se il metodo sceglie esattamente le parole di Maria e 0 se non ne indovina nessuna. Serve perché ciascuno degli altri due numeri, da solo, si può imbrogliare facilmente: proponendo tutte le parole del testo si ritrova tutto quello che Maria aveva tenuto, ma la proposta è inutile; proponendo una sola parola sicura si è precisi al cento per cento, ma non si è aiutato nessuno.

I metodi provati e i risultati sono questi:

| Metodo | F1 | Quante parole tiene |
| :--- | ---: | ---: |
| Parole scelte a caso, nella stessa quantità di Maria | 0,10 | 10% |
| Togliere le parole grammaticali (l'idea dei vecchi documenti) | 0,28 | 59% |
| Tenere solo i nomi, i nomi propri e i numeri | 0,33 | 32% |
| Un piccolo modello statistico addestrato sui fascicoli di Maria | 0,35 | 33% |
| **Un'intelligenza artificiale (LLM) senza nessun esempio di Maria** | **0,38** | **10%** |
| La stessa AI con 3 esempi di Maria | 0,28 | 4% |
| La stessa AI con 10 esempi di Maria | 0,34 | 6% |
| La stessa AI con 30 esempi di Maria | 0,38 | 9% |

Per confronto, nei brani di prova Maria tiene circa l'11% delle parole. L'intero esperimento con l'AI è costato 11 centesimi.

### Cosa ci dicono questi numeri

La prima conclusione è che **l'idea di "togliere le parole grammaticali" va abbandonata**: tiene sei parole su dieci, mentre Maria ne tiene una, e di quelle che tiene meno di una su cinque è tra le sue. Anche un modello statistico che guarda le parole una per una, pur addestrato proprio sui fascicoli di Maria, non riesce ad andare oltre, perché per capire quale parola conta bisogna capire il senso del brano, e guardando una parola alla volta questo non si vede.

La seconda conclusione è che **un'AI moderna, anche senza vedere nessun esempio di Maria, fa meglio di tutti i metodi a regole**, e tiene già la quantità giusta di parole. Circa quattro parole proposte su dieci sono proprio quelle che avrebbe scelto Maria.

La terza conclusione è la più importante, ed è contraria a quello che ci aspettavamo: **mostrare all'AI gli esempi di Maria non l'ha aiutata a scegliere meglio *quali* parole tenere.** Con trenta esempi il risultato è identico a quello senza esempi. Guardando meglio, abbiamo capito che cosa l'AI impara dagli esempi: impara *quanto* essere sintetica. I tre esempi presi a caso venivano da fascicoli in cui Maria era stata particolarmente stringata (teneva il 3% delle parole), e l'AI, imitandola, ha tenuto solo il 4%, perdendo molte parole buone; con più esempi la media è tornata vicina al 9% e il risultato è risalito. Quindi la curva che sembra "migliorare con gli esempi" in realtà segue solo la quantità.

Questo non significa che l'idea del progetto sia sbagliata, ma ci obbliga a essere onesti su cosa possiamo dire. Non possiamo affermare, oggi, che "il sistema impara lo stile di Maria dai suoi esempi". Possiamo invece affermare, con i numeri in mano, che un'AI si avvicina a Maria molto più delle regole grammaticali che avevamo pensato all'inizio, e che dagli esempi impara almeno quanto essere sintetica. Un'ipotesi messa alla prova su dati mai visti e smentita è proprio il tipo di ragionamento che Samsung dice di voler vedere, quindi è un risultato che possiamo e dobbiamo raccontare nella presentazione.

C'è anche un'osservazione pratica che potrebbe tornare utile: le parole che l'AI propone sia senza esempi sia con trenta esempi sono giuste quasi una volta su due, molto più spesso delle altre. In altre parole, quando due proposte diverse sono d'accordo su una parola, è probabile che quella parola sia davvero importante.

Va detto anche quali sono i limiti di questa misura, perché qualcuno potrebbe chiedercelo. Abbiamo provato un solo modello di AI, su 66 brani, con un'unica estrazione casuale degli esempi, e gli esempi venivano sempre da materie diverse da quella del brano di prova. Inoltre il confronto automatico tra testo e schema non è perfetto (ritrova tra i due terzi e i sette ottavi delle parole dello schema), quindi tutti i voti sono un po' più bassi del vero, anche se il confronto tra i metodi resta valido. Infine, e questo è il limite più importante, il voto F1 dice quanto l'AI somiglia a Maria, non quanto le sia utile: questo lo può dire solo lei provando il programma.

### Abbiamo riscritto il backend da zero, molto più piccolo

Alla luce di tutto questo, il vecchio backend andava rifatto: era costruito intorno allo stile inventato, conteneva lunghe liste di regole e di nomi scritti a mano, imponeva dei valori fissi (per esempio non tenere mai meno del 20% delle parole, mentre Maria ne tiene l'11%), e in certi casi, se il testo somigliava a uno già visto, restituiva direttamente lo schema di Maria, facendo sembrare il sistema molto più bravo di quanto fosse. In più le correzioni fatte dallo studente venivano salvate ma poi nessuno le leggeva, quindi il famoso "imparare dalle correzioni" in realtà non avveniva.

Il nuovo backend fa una cosa sola e la fa in modo semplice. Quando arriva un testo nuovo, chiede all'AI di scegliere, brano per brano, quali parole lo studente terrebbe, con il vincolo di copiarle esattamente dal testo senza inventarne di nuove. Tutto il resto dello schema, cioè le diverse viste che il frontend mostra, viene costruito a partire da quella scelta con regole semplici e senza chiedere altro all'AI, così le viste sono sempre coerenti tra loro. Per esempio, se l'AI decide di tenere tre parole di una frase, la vista "testo con parole barrate" mostrerà quelle tre parole evidenziate e le altre barrate, e la vista a righe mostrerà le stesse tre parole disposte su una riga.

Ci sono poi tre comportamenti che abbiamo voluto rendere espliciti.

- **Le parole che lo studente ha già evidenziato restano sempre**, qualunque cosa decida l'AI, perché sono una sua scelta consapevole.
- **Le correzioni entrano davvero nella generazione successiva.** Quando lo studente corregge un pezzo di schema, quel pezzo diventa un esempio del suo stile e alla richiesta successiva viene mostrato all'AI per primo. Abbiamo scritto un test automatico che controlla proprio questo passaggio, così se un giorno si rompe ce ne accorgiamo subito.
- **Se qualcosa non funziona, il sistema lo dice.** Se manca la chiave dell'AI, se il credito è finito o se il servizio non risponde, il backend restituisce un messaggio chiaro invece di produrre di nascosto uno schema peggiore facendo finta di niente. A quel punto il frontend può mostrare una bozza offline e avvisare lo studente che si tratta di una bozza.

Il risultato è un backend di circa milletrecento righe al posto di cinquemila, più facile da leggere per tutti e quattro, con quindici test automatici che passano tutti. Abbiamo anche tolto dal repository i testi di Maria e le versioni "idealizzate" dei suoi schemi che erano state scritte a mano: gli appunti veri ora restano solo sul computer di Elio, in una cartella che non va su GitHub.

### Abbiamo attivato il pagamento a consumo dell'AI

Il piano gratuito dell'API di Gemini concede circa venti richieste al giorno, e questo aveva bloccato l'esperimento a metà per due giorni. Elio ha attivato il pagamento a consumo sulla stessa chiave: l'esperimento completo è costato 11 centesimi, quindi per tutto il progetto si parla al massimo di qualche euro. C'è anche un vantaggio di privacy: con il piano a pagamento Google dichiara di non usare i testi inviati per migliorare i propri modelli, che è un argomento importante visto che stiamo mandando gli appunti di Maria.

## 4. Cosa resta da fare e su cosa dobbiamo discutere insieme

### La domanda più importante: quanto deve fare l'AI?

Siccome per Maria costruire lo schema è il modo in cui studia, uno strumento che le consegna lo schema già fatto rischia di toglierle proprio la parte in cui impara. Abbiamo quindi due possibili versioni del prodotto, e non vogliamo sceglierne una a tavolino ma farle provare entrambe a Maria.

- Nella **bozza completa** l'AI propone lo schema intero e Maria lo corregge: si risparmia più tempo, ma lo studio diventa una revisione.
- Nell'**assistenza alla costruzione** l'AI si limita a evidenziare sul testo le parole che le sembrano importanti, e Maria sceglie e dispone lei: si risparmia meno tempo, ma lo schema resta davvero suo.

I risultati dell'esperimento spingono un po' verso la seconda versione: se circa sei parole proposte su dieci non sono quelle che Maria avrebbe scelto, è più naturale presentarle come suggerimenti da accettare o scartare che come uno schema finito. Ma è proprio questo che la prova con Maria deve dirci, misurando quanto tempo impiega e quante correzioni fa con ciascuna versione, e chiedendole con quale si trova meglio. Questa prova è la cosa che Samsung guarderà di più, e Maria non ha ancora mai visto il programma.

### Il lavoro sul frontend

Ci sono alcune modifiche al frontend che derivano direttamente da quello che abbiamo scoperto, e alcune riguardano anche l'aspetto grafico, quindi sono un buon punto di incontro tra chi programma e chi cura il design:

- la vista "a griglia" va trasformata in una vista **a righe con rientri liberi**, perché è così che Maria scrive davvero;
- il pulsante con l'occhio per **nascondere e svelare le risposte va tolto** dalla versione per Maria;
- lo **schema di esempio** che si vede quando il programma è offline oggi è inventato, e va sostituito con uno ricavato da un vero schema di Maria, chiedendole il permesso;
- serve una **schermata per caricare i propri schemi già fatti** (il backend lo permette già, ma non c'è ancora un modo comodo per farlo dall'app);
- le **correzioni fatte nell'editor non vengono ancora spedite al backend**, quindi dal lato dell'app il ciclo di apprendimento va ancora collegato.

### Altre cose da tenere a mente

- **Il backend non è mai stato provato dal vivo** collegato al frontend con un capitolo vero: i test usano un'AI finta. È il prossimo passo pratico, e serve anche a capire quanto tempo ci mette a rispondere.
- **Un esperimento che vale la pena fare**: invece di mostrare all'AI esempi da altre materie, mostrarle i primi brani dello *stesso* capitolo con le scelte di Maria e vedere se i brani successivi vengono meglio. È il caso più vicino all'uso reale (Maria corregge l'inizio del capitolo e si aspetta che il resto migliori) ed è quello in cui l'ipotesi degli esempi ha più possibilità di reggere. Costerebbe pochi centesimi.
- **Il secondo studente**: l'unico materiale che abbiamo è di un'amica di Valentina, che usa mappe mentali con frasi quasi complete, uno stile opposto a quello di Maria. Sono sei pagine di immagini, troppo poche per imparare uno stile, e il programma oggi non sa leggere immagini. Possiamo usarlo come confronto ("due studenti, due modi opposti di fare schemi") oppure cercare altri suoi schemi.
- **Privacy**: gli appunti di Maria sono stati tolti dai file, ma restano nella cronologia del repository su GitHub, quindi va verificato che il repository non sia pubblico. Va anche chiesto a Maria un consenso esplicito all'uso dei suoi appunti, compreso l'invio all'AI di Google.

---

# Parte B — Dettaglio tecnico (Elio e Massimo)

## B.1 Stato di partenza

Un unico commit (`ca3c5ab`) di ~5.000 righe, calibrato sulla specifica inventata:

- `nlp/spacy_processor.py` (1.219 righe): motore a regole con dizionari, suffissi e lista fissa di nomi propri. Su questa macchina spaCy non era nemmeno installato, quindi girava sui ripieghi scritti a mano. `semantic_matcher.py` usava n-grammi di caratteri, non `sentence-transformers`; KeyBERT era in `requirements.txt` ma non usato.
- `_compat.py`: un finto Pydantic di ripiego; `main.py` (659 righe) con un server HTTP nativo di ripiego e una pagina HTML incorporata.
- Valori di stile imposti: rapporto parole tenute forzato fra 18% e 58% in apprendimento e ≥20% in generazione; frequenza domande con minimo fisso 0,45 (`caviardage_aligner.py:236`).
- "Memoria episodica": se il paragrafo somigliava a uno già visto, restituiva lo schema di Maria (viola la regola 4 di `CLAUDE.md`).
- Ciclo non chiuso: `fewShotExamples` veniva salvato ma `select_top_k_few_shots` non era chiamata da nessuno.
- Corpus in `backend/data/maria_corpus/` scritto a mano e non corrispondente ai PDF reali; profilo appreso da 115.000 righe versionato su git.

## B.2 Documentazione

Corretti `CLAUDE.md`, `AGENTS.md`, `README.md`, `Specifiche.md`, `Architettura_App_Mappe_Concettuali_Local_First.md`, `Spiegazione_Modifiche_Architettura.md`. La sezione 2 di `CLAUDE.md` è ora l'unica fonte sullo stile di Maria (valori misurati); spaCy/KeyBERT/sentence-transformers non sono più obbligatori e vanno aggiunti solo se un esperimento su dati tenuti da parte lo giustifica.

## B.3 Esperimento (`backend/experiments/`)

Compito: classificazione binaria per token, "la parola del testo è nello schema?".

- `build_dataset.py`: estrae testo e schema dai PDF (cartella locale fuori da git), allinea con `app/text/alignment.py`, taglia in brani da ~250 parole a fine frase → `out/dataset.json`.
- Split: test = `Appunti3` (musica) + `Appunti7` (letteratura tedesca), 66 brani; train = altri 5 fascicoli, 375 brani (9,4% di parole tenute).
- `run_baselines.py`: casuale, filtro POS (spaCy), solo NOUN/PROPN/NUM, regressione logistica su feature per token.
- `run_llm.py`: `gemini-3.7-flash`, temperatura 0, output strutturato, 17 brani per richiesta, cache delle risposte in `out/llm_cache.json` (ripresa dopo quota esaurita). Esempi few-shot estratti a caso dal train (3, 10, 30).
- Metriche micro su token (P/R/F1) + quota tenuta; intervallo al 95% con bootstrap sui 66 brani.

| Metodo | P | R | F1 | Tenute |
| :--- | ---: | ---: | ---: | ---: |
| Casuale (stessa quota) | 0,11 | 0,10 | 0,10 | 10% |
| Filtro grammaticale (spaCy) | 0,17 | 0,92 | 0,28 | 59% |
| NOUN/PROPN/NUM | 0,22 | 0,66 | 0,33 | 32% |
| Regressione logistica | 0,23 | 0,72 | 0,35 | 33% |
| LLM 0-shot | 0,39 | 0,37 | **0,38** | 10% |
| LLM 3-shot | 0,52 | 0,19 | 0,28 | 4% |
| LLM 10-shot | 0,47 | 0,26 | 0,34 | 6% |
| LLM 30-shot | 0,42 | 0,35 | **0,38** | 9% |

- ΔF1 (30-shot − 0-shot) = +0,006, IC95% [−0,014; +0,024]: nessun effetto misurabile.
- Il few-shot trasferisce la quota (i 3 esempi estratti avevano quota 3% → output 4%), non la selezione.
- Intersezione 0-shot ∩ 30-shot: 950 token, precisione 0,48, contro 0,22–0,26 dei token proposti da una sola condizione.
- Limiti: un modello, un seed, n=66; esempi cross-materia; etichette rumorose (recall dell'allineamento 67–86%, quindi F1 sottostimato per tutti); nessun riferimento inter-annotatore; F1 ≠ utilità.

Procedura completa e prossimi esperimenti in `backend/experiments/README.md`.

## B.4 Nuovo backend

```
backend/app/
  main.py                    FastAPI + CORS, include il router
  config.py                  Settings da .env (modello, MAX_EXAMPLES, timeout, CORS); LOCAL_DATA_DIR
  api/routes.py              endpoint
  ai/prompt_builder.py       system/user prompt + RESPONSE_SCHEMA (output strutturato)
  ai/llm_client.py           select_words(): batching, retry solo su errori temporanei, LLMError
  generation/schema_builder.py  parole tenute -> StudySchema (3 viste, 3 livelli)
  style/examples.py          esempi da correzioni (profilo) e da coppie di PDF (local_data/)
  text/words.py              tokenize, mark_kept, kept_groups, join_tokens
  text/alignment.py          allineamento testo <-> schema
  text/pdf_text.py           estrazione con PyMuPDF
  text/readability.py        Gulpease (spostato da nlp/)
scripts/import_pair.py       importa una coppia di PDF come esempi di uno stile
tests/test_backend.py        15 test, LLM finto
```

Dipendenze ridotte a `fastapi`, `uvicorn`, `pydantic`, `python-dotenv`, `python-multipart`, `google-genai`, `pymupdf` (+ `pytest`, `httpx`). spaCy/scikit-learn servono solo in `experiments/requirements.txt`.

### Endpoint

| Metodo | Percorso | Cosa fa |
| :--- | :--- | :--- |
| `GET` | `/api/health` | stato, modello configurato, presenza della chiave |
| `POST` | `/api/generate-schema` | `GenerateSchemaRequest` → `StudySchema`; `503` con messaggio se l'LLM fallisce |
| `POST` | `/api/learn-from-diff` | blocchi modificati → `fewShotExamples` (in testa, max 20), più statistiche descrittive del profilo |
| `POST` | `/api/learn-from-files` | multipart: `styleProfileId`, `originalPdf`, `schemaPdf` → esempi in `local_data/examples/<id>.json`; `422` se non c'è sovrapposizione |
| `GET` | `/api/styles/{id}` | numero di esempi locali per lo stile |

### Flusso di generazione

1. `choose_examples(profile, MAX_EXAMPLES)`: prima le correzioni del profilo (ordine dal più recente), poi esempi locali campionati a passo costante sull'archivio per coprire più materie.
2. `select_words()`: brani raggruppati fino a 4.000 parole per chiamata; l'LLM restituisce `{"brani":[{"numero", "tenute":[...]}]}`. Errori `RESOURCE_EXHAUSTED`, `NOT_FOUND`, `PERMISSION_DENIED` → `LLMError` immediato; altri → 2 retry con backoff.
3. `build_block()`: `mark_kept` ritrova sul testo le parole proposte (più le `userKeywords`, sempre tenute) e ignora quelle inventate. Da qui:
   - `caviardageTokens`: ogni token con `kept`;
   - `mariaRow` + `subRows`: una riga per frase con parole tenute; primo gruppo in `leftAnchor`, secondo in `centerConcept`, il resto in `rightTarget` (adattamento provvisorio al contratto a 3 colonne, isolato in `_row_cells`);
   - `graphRepresentation`: un nodo per cella non vuota, archi sinistra→destra nella riga;
   - `TextVariants`: `keyword` = parole tenute, `phrase` = tratto che le contiene, `full` = frase intera.

### Apprendimento

`learn-from-diff` confronta `initialAiSchema` e `currentSchema` blocco per blocco; i blocchi cambiati (non ancora presenti) diventano `FewShotExample` in testa alla lista. `keptTokenRatio` e `triggerQuestionRatio` sono ricalcolati sullo schema corretto, senza minimi né massimi. Il test `test_il_ciclo_di_apprendimento_e_chiuso` verifica che la correzione arrivi nel prompt della generazione successiva.

### Dati

Rimossi da git `backend/data/` (corpus idealizzato, profilo appreso, output, registro upload) e `scripts/test_caviardage_pipeline.py`. I 7 fascicoli di Maria sono importati in `backend/local_data/examples/style_maria_v1.json` (441 esempi), escluso da git.

## B.5 Lavoro rimasto

**Backend / esperimenti**
- Prova end-to-end reale (`generate-schema` con un capitolo vero, collegato al frontend): mai fatta; misurare latenza e qualità.
- Esperimento "esempi dallo stesso fascicolo" (primi brani di un fascicolo di test come esempi, misura sui successivi); poi esempi per similarità, intersezione di più proposte, modello più capace.
- Allineare il modello: default `gemini-3.5-flash` in `config.py`/`.env.example`, esperimento su `gemini-3.7-flash`.
- Valutare se rendere `llm_client.py` indipendente dal fornitore.

**Contratto dati (insieme, `study_schema.py` + `study-schema.ts`, poi `npm test`)**
- Sostituire la riga a 3 colonne con righe a rientro libero (gruppi + livello di rientro); poi cambiare solo `_row_cells` nel backend.

**Frontend (Massimo)**
- Collegare `learnFromDiff` (TODO in `EditorPage.tsx`).
- Alzare il timeout della chiamata (oggi 60 s; il backend ne concede 120).
- Profilo predefinito: rimuovere i valori inventati (0,4 / 0,8) e la descrizione dello stile superata.
- `MariaGridView` → vista a righe con rientro libero; rimuovere "risposta nascosta + 👁️" per Maria.
- Schema demo offline: sostituire `estetica-hegel.json` con uno ricavato da uno schema vero (con consenso).
- Schermata di importazione PDF che usi `/api/learn-from-files`.
- Variante "assistenza alla costruzione" su `CaviardageView` (parole candidate evidenziate, scelta dello studente).

**Progetto**
- Sessione con Maria sulle due varianti, misurando tempo e numero di correzioni.
- Verificare la visibilità del repository (gli appunti restano nella cronologia) e raccogliere il consenso di Maria, incluso l'invio a Gemini.
- Commit del lavoro su `test1-elio`.
