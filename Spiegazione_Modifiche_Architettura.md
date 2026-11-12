# Documento di Allineamento Gruppo 5: Evoluzione dell'Architettura e Piano di Lavoro

> **Correzione dell'11 novembre 2026.** In questo documento lo "Stile Maria" è descritto come *griglia a 3 colonne, svuotamento sintattico, domande-trigger sistematiche con risposta nascosta, niente frecce*. Quella descrizione era stata generata da un assistente AI e **non corrisponde agli schemi reali di Maria**. Lo stile misurato sui suoi PDF è in `AGENTS.md`, sezione 2: fa fede quella. Inoltre spaCy, KeyBERT e sentence-transformers **non sono obbligatori**. Il resto del documento (obiettivi, scelte del frontend, contratto dati) resta valido.

> **Aggiornamento del 12 novembre 2026.** Anche il contratto dati descritto qui (blocchi con `mariaRow`, tre viste fisse, livelli keyword/phrase/full, risposte nascoste) è **superato**. Ora lo schema è un insieme di elementi che può essere disposto in 17 tipi diversi (pagina a rientri, elenchi, mappe, linee del tempo, tabelle, tela libera...), e lo stile di ogni studente si impara dai suoi schemi. Fanno fede `CLAUDE.md` (sezione 3) e `docs/2026-11-12_Schemi_per_tutti_gli_stili.md`. Questo documento resta valido per il problema, gli obiettivi e le scelte di accessibilità.

**Destinatari:** Elio, Massimo, Valentina, Davide  
**Obiettivo di questo documento:** Spiegare in modo chiaro e accessibile a tutti (anche a chi non fa Informatica pura) come abbiamo perfezionato l'architettura del nostro progetto per arrivare alla consegna del **7 dicembre 2026** con un prototipo funzionante, unico e facile da sviluppare.

---

## 1. Il Punto di Partenza: Cosa rischiavamo di perdere?

Nelle nostre prime idee (*IdeeProjectSamsung.pdf* e *Specifiche.md*) avevamo individuato un problema reale che nessun software sul mercato (nemmeno *Algor Education* o *SuperMappeX*) risolve:
1. **Ogni ragazzo DSA ha un suo modo unico di fare gli schemi:** Il nostro caso studio reale (**Maria**) non usa i classici alberi pieni di rettangoli e frecce. Lei usa un **metodo ibrido**:
   - **Caviardage (Svuotamento del testo):** cancella/elimina articoli, preposizioni e verbi inutili.
   - **Griglia spaziale a 3 colonne:** mette l'Autore/Tema a sinistra, l'azione/concetto al centro con simboli rapidi (`=`, `≠`, `+`, `//`, `→`), e la conseguenza a destra.
   - **Domande-Trigger tra parentesi:** invece di scrivere subito il dettaglio finale, scrive una domanda come `(da chi?)` o `(contro cosa?)` per costringersi a ricordare a voce durante la ripetizione (**risolvendo il "Paradosso Pedagogico"**, cioè il rischio che uno schema già pronto renda passivo lo studente).
2. **Diversa quantità di testo necessaria:** Alcuni studenti DSA vogliono **solo parole chiave** perché troppe righe li confondono visivamente; altri invece (es. chi si blocca nel recupero delle parole all'esame orale) hanno bisogno di **frasi intere semplificate** dentro lo schema.

**Cosa non andava nella prima bozza tecnica?**
Nella prima bozza di architettura (*Local-First*), per semplificare il lavoro avevamo ridotto l'app a un semplice visualizzatore di "pallini e frecce" (`Cytoscape.js`). Così facendo, però, **non potevamo più rappresentare né lo stile a colonne/domande di Maria, né la cancellazione delle parole sul testo (Caviardage)**! Saremmo diventati una copia più piccola di *Algor Education*.

---

## 2. Cosa abbiamo mantenuto (Le scelte ottime della prima bozza)

L'impianto generale della prima architettura era ottimo e **lo manteniamo al 100%**:
- **Web App (PWA) per PC e Tablet:** Un'unica applicazione che funziona subito dal browser sia sul computer sia sui tablet (es. Samsung Galaxy Tab), senza dover sviluppare due app separate.
- **Approccio "Local-First" (Dati salvati sul dispositivo):** I PDF dei libri, gli schemi creati e il profilo dello studente vengono salvati direttamente nella memoria del browser (`IndexedDB` tramite `Dexie.js`). Questo ci evita di dover programmare login, password, database in cloud a pagamento e problemi di privacy.
- **Backend in Python (`FastAPI`):** Un server leggero in Python che si occupa solo della parte "intelligente" (analisi del testo con NLP e chiamata all'Intelligenza Artificiale).

---

## 3. Cosa abbiamo cambiato e perché (Spiegato semplice)

Abbiamo fatto **4 modifiche mirate** che ci risparmiano settimane di fatica e ci permettono di fare davvero lo stile di Maria e la personalizzazione:

### Modifica 1: Da `Cytoscape.js` a Componenti Web Interattivi + `React Flow`
- **Il problema di prima (`Cytoscape.js`):** È una libreria nata per disegnare reti matematiche o biologiche su una "tela di pixel" (come un disegno su Paint). Dentro quei pallini **non si può fare doppio clic per correggere una parola**, non si possono mettere parole metà in grassetto e metà normali, non si possono mettere bottoni (come l'icona `👁️` per svelare la risposta a `(contro cosa?)`) e se allunghi una frase le scritte si sovrappongono alle altre. Inoltre su `Cytoscape` è impossibile fare il *Caviardage* (barrare le parole sul testo del libro).
- **La soluzione scelta:** Usiamo veri blocchi web HTML/React (e `React Flow` per la vista a mappa).
  - **Vantaggio pratico:** Ogni blocco dello schema è una vera casella di testo web! Lo studente può cliccare su qualsiasi parola per cancellarla o modificarla in mezzo secondo, cliccare su `(contro cosa?)` per far apparire la risposta nascosta, e la pagina va a capo da sola senza mai sovrapporre le scritte.

### Modifica 2: Da `Vanilla TypeScript` a `React`
- **Il problema di prima:** Scrivere un editor interattivo "a mano" senza un framework moderno (`Vanilla TS`) costringe a scrivere centinaia di righe di codice per dire alla pagina *"quando clicchi qui, aggiorna quel riquadro là"*.
- **La soluzione scelta (`React` + `Tailwind CSS`):** È lo standard mondiale per le interfacce web. Anche se non tutti nel gruppo lo conoscono a memoria, ha un vantaggio enorme per noi: **gli assistenti AI che usiamo per programmare (Antigravity / Claude Code) scrivono codice React + Tailwind perfetto al primo colpo**, perché il 70% degli esempi su cui sono addestrati usa React! Inoltre per Valentina e Davide sarà facilissimo modificare colori, spaziature e font.

### Modifica 3: Da `YAKE` a `spaCy` + `KeyBERT` (per l'NLP)
- **Il problema di prima (`YAKE`):** `YAKE` sceglie le parole chiave solo contando quante volte compaiono nel testo. Non capisce l'italiano né la grammatica: su una pagina di filosofia o storia tira fuori parole a caso.
- **La soluzione scelta (`spaCy` + `KeyBERT`):**
  1. **`spaCy` (Analisi grammaticale italiana):** Riconosce istantaneamente quali parole sono articoli, preposizioni o verbi ausiliari (così può barrarle in automatico per fare lo *svuotamento sintattico / caviardage* di Maria!) e quali sono il Soggetto, il Verbo e il Complemento.
  2. **`KeyBERT` + `sentence-transformers` (Comprensione del significato):** Capisce il significato delle frasi. Ci serve anche per una cosa fondamentale: **accoppiare da solo i paragrafi del libro di Maria con le 40 pagine dei suoi schemi PDF**, senza che dobbiamo ritagliarli a mano noi!

### Modifica 4: Un formato dati "Multi-Vista" e "Multi-Granularità" (Lo Zoom del Testo!)
Questa è l'innovazione più importante che abbiamo progettato per la **personalizzazione DSA**:

Quando il nostro sistema legge un paragrafo del libro (es. *"Hegel muove gli attacchi più duri contro il romanticismo estetico"*), non produce uno schema rigido con una sola lunghezza di testo, ma crea un pacchetto dati intelligente che contiene:

1. **Tre Viste intercambiabili con un clic (a costo zero):**
   - **Vista 1 — Griglia Stile Maria:** 3 colonne pulite (`Hegel` | `attacchi + duri` | `(contro cosa?)` con risposta nascosta).
   - **Vista 2 — Caviardage:** Il testo originale del libro dove le parole superflue sono barrate/sbiadite, e cliccandoci sopra lo studente può decidere se riattivarle o nasconderle.
   - **Vista 3 — Mappa Concettuale Classica:** I blocchi con le frecce, per i bambini o gli studenti che preferiscono il formato tradizionale.

2. **Tre livelli di quantità di testo ("Zoom Semantico" con tasti `[+]` e `[-]`):**
   Per non tagliare fuori nessuno (né chi vuole solo 2 parole, né chi vuole la frase intera per non bloccarsi all'orale), ogni blocco contiene **3 varianti già pronte**:
   - **Livello 1 (Parola chiave / Stile Maria):** `"attacchi + duri"`
   - **Livello 2 (Sintagma breve):** `"muove gli attacchi più duri"`
   - **Livello 3 (Frase discorsiva completa):** `"Hegel muove gli **attacchi più duri** contro la corrente romantica"`
   
   *Cosa significa per lo studente?* Con uno slider in alto (o cliccando `[+]` su un singolo punto difficile dello schema) lo studente può allargare o accorciare il testo **in tempo reale e offline**, senza dover aspettare o rifare domande all'Intelligenza Artificiale!

3. **Imparare dalle modifiche dello studente (Diff Learning):**
   Quando Maria (o un altro utente) corregge lo schema nell'editor — ad esempio accorcia una frase, aggiunge un `(perché?)` o espande i blocchi con `[+]` perché preferisce frasi intere — e clicca **"Salva"**, il programma confronta la bozza iniziale dell'AI con le modifiche fatte dallo studente e **aggiorna il suo profilo personale (`Style DNA`)**. La volta successiva genererà direttamente lo schema come piace a lui/lei!

---

## 4. Divisione dei Ruoli e Prossimi Step (Fino al 7 Dicembre)

Abbiamo organizzato il lavoro in modo che tutti e 4 possiamo lavorare in parallelo valorizzando il nostro percorso di studi:

### Cosa può fare ciascuno già da questa settimana (5–12 Novembre):

1. **Valentina (Ing. Biomedica) & Davide (Ing. Elettronica) — Ricerca DSA, Ergonomia Visiva & Design dell'Interfaccia:**
   - **Studio sulla densità del testo nei DSA:** Approfondire quando uno studente DSA ha bisogno di sole parole chiave (es. per evitare il sovraccarico visivo / *visual crowding*) e quando invece ha bisogno di frasi più complete (es. difficoltà di accesso lessicale durante l'esposizione orale). Questi dati saranno la base scientifica della nostra funzione di "Zoom del testo" (`[+]`/`[-]`) e andranno dritti nelle slide per la giuria!
   - **Linee guida visive ed ergonomia (UI/UX):** Scegliere i colori a contrasto morbido (non bianco accecante), il font ad alta leggibilità (*Lexend* o *OpenDyslexic*), la spaziatura tra le 3 colonne dello schema di Maria e disegnare (anche su carta, Canva o Figma) una bozza semplice e intuitiva di come dovrà apparire la schermata con i bottoni delle 3 viste e dello zoom `[+]/[-]`.
   - **Metriche di leggibilità:** Definire insieme a Elio un paio di indicatori oggettivi da mostrare nell'app (es. l'*Indice Gulpease* di leggibilità della lingua italiana prima e dopo la riduzione del testo).

2. **Elio (Magistrale AI) — Pipeline NLP, Allineamento Dati di Maria e Intelligenza Artificiale:**
   - **Esperimento 1 (Subito):** Prendere un paragrafo del libro di Maria e la pagina corrispondente dei suoi schemi e creare il primo script Python con `spaCy` + `KeyBERT` + LLM che genera il pacchetto JSON con le 3 viste e i 3 livelli di testo.
   - **Allineamento automatico Libro ↔ Schemi di Maria:** Scrivere lo script che accoppia da solo i paragrafi del libro di Maria con le pagine del suo PDF, così da creare il "catalogo di esempi" da cui l'AI impara lo stile di Maria.
   - **Server FastAPI e "Diff Learner":** Mettere online per il frontend i comandi che generano lo schema e imparano dalle modifiche dell'utente.

3. **Massimo (Informatica) — Applicazione Web (Frontend) e Salvataggio Locale:**
   - **Setup del progetto Web (`React` + `Vite` + `Tailwind`):** Creare la struttura base dell'app usando già il primo file JSON di esempio prodotto da Elio.
   - **Costruzione delle Viste Interattive:** Realizzare la *Vista Griglia di Maria* (con le domande cliccabili e i tasti `[+]/[-]`), la *Vista Caviardage* (dove clicchi sulle parole per barrarle/riattivarle) e la *Vista Mappa*.
   - **Salvataggio sul dispositivo (`Dexie.js`) e lettura PDF (`PDF.js`).**

---

## 5. Tabella di Marcia in 4 Settimane

| Settimana | Obiettivo Pratico |
| :--- | :--- |
| **Settimana 1 (5–11 Nov)** | **Prototipo Dati & Design:** Elio genera i primi schemi JSON reali dai testi di Maria con `spaCy` + AI; Massimo avvia la pagina web; Valentina e Davide definiscono lo studio sulla quantità di testo nei DSA e il design semplice della schermata. |
| **Settimana 2 (12–18 Nov)** | **Editor Funzionante:** Nella web app si possono vedere e modificare lo *Stile Maria* (3 colonne + domande nascoste), il *Caviardage* (clic sulle parole) e usare lo zoom `[+]/[-]` per cambiare la quantità di testo. |
| **Settimana 3 (19–25 Nov)** | **Apprendimento dalle Modifiche & Mappa a Nodi:** Collegamento completo con il caricamento PDF, aggiunta della terza vista (*Mappa Concettuale classica*) e attivazione del sistema che impara quando l'utente modifica e salva lo schema. |
| **Settimana 4 (26 Nov–6 Dic)** | **Test Reale con Maria & Presentazione Finale:** Facciamo usare l'app a Maria su un capitolo nuovo, misuriamo quanto tempo risparmia e prepariamo le slide e la demo live per la consegna del **7 dicembre**. |
