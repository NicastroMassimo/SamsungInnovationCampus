<div align="center">

<img src="frontend/public/mascot/maria-base.png" alt="La mascotte di marIA" width="120">

# marIA

**I tuoi appunti, organizzati a modo tuo.**

Una web app che impara come uno studente con DSA costruisce i propri schemi<br>
e gli propone schemi nuovi **nel suo stile**, da correggere con un clic.

**Samsung Innovation Campus 2026 · Gruppo 5** · Tema: *Tecnologia per l'inclusione*<br>
Elio Torraj · Massimo Nicastro · Valentina Mandolfo · Davide Malloggi — Università di Pisa

### [▶ Prova l'app online](https://samsunginnovationcampus.vercel.app/)

</div>

<img src="immagini/01-benvenuto.png" alt="La pagina di benvenuto di marIA, con il carosello che presenta il problema e l'app">

> **Nota per la prova online.** Il server dell'AI è su un piano gratuito che si "addormenta" dopo 15 minuti senza richieste: la prima generazione può richiedere circa un minuto, le successive pochi secondi. Tutto il resto dell'app (editor, archivio, impostazioni) funziona subito, anche offline.

---

## In 30 secondi

- **Il problema.** Ogni studente con DSA si costruisce gli schemi a modo suo: a rientri, a elenco, a mappa, con frasi intere o con poche parole. Gli strumenti più diffusi propongono invece a tutti la stessa mappa a riquadri e frecce, già pronta.
- **La nostra idea.** marIA **impara lo stile dello studente dai suoi schemi già fatti**, gli propone uno schema nuovo in quello stile, glielo fa **correggere a mano, con un clic**, e **impara dalle correzioni**.
- **Come l'abbiamo costruita.** Partendo dai dati veri: abbiamo misurato centinaia di righe di schemi reali di una studentessa universitaria con DSA prima di scrivere il codice, abbiamo confrontato diversi metodi su fascicoli tenuti da parte, e abbiamo fatto provare l'app. Le misure, anche quelle che hanno smentito le nostre ipotesi, sono in [Fatti ed esperimenti](#fatti-ed-esperimenti).

---

## Indice

1. [Il problema](#il-problema)
2. [La soluzione: marIA](#la-soluzione-maria)
3. [Il percorso dello studente](#il-percorso-dello-studente)
4. [Fatti ed esperimenti](#fatti-ed-esperimenti)
5. [Accessibilità](#accessibilità)
6. [Privacy: dove stanno i dati](#privacy-dove-stanno-i-dati)
7. [Architettura tecnica](#architettura-tecnica)
8. [Avviare il progetto](#avviare-il-progetto)
9. [Limiti e prossimi passi](#limiti-e-prossimi-passi)

---

## Il problema

Gli studenti con **Disturbi Specifici dell'Apprendimento** (dislessia, disortografia, discalculia…) usano spesso schemi e mappe come strumento compensativo. Ma lo schema "giusto" non è uguale per tutti.

Siamo partiti da **due casi reali**, due studentesse universitarie con DSA che ci hanno dato i loro schemi:

| | Caso studio 1 | Caso studio 2 |
| :--- | :--- | :--- |
| **Forma** | Pagina di testo con **rientri liberi**, 2–3 parole per riga | **Mappe mentali radiali** disegnate a mano |
| **Quanto scrive** | Pochissimo: circa l'**11%** delle parole del testo | Frasi quasi complete |
| **Da dove prende le parole** | Circa **9 su 10** sono copiate identiche dal testo | Titoli in maiuscolo, frasi riprese dal testo, frecce |
| **Altro** | Domande tra parentesi come gancio per la memoria, pochi simboli (`+`, `=`, `→`) | Un colore per ramo |

Due stili **opposti**. Un'app che impone uno dei due (o la classica mappa a riquadri) va bene al massimo per uno studente su due.

Dal confronto con la prima studentessa sono emerse anche due cose che hanno guidato tutto il progetto:
- **costruire lo schema è il suo modo di studiare**: uno schema consegnato già fatto rischia di toglierle proprio la parte in cui impara;
- **all'esame guarda il foglio di sfuggita**: una parola o una domanda tra parentesi basta a farle ripartire la frase. Lo schema deve essere *suo*, non generico.

Prepararsi gli schemi a mano, però, richiede moltissimo tempo. È qui che vogliamo aiutare.

---

## La soluzione: marIA

marIA è una **web app per PC e tablet**, installabile come una normale app (PWA), che:

1. **impara lo stile dello studente** da qualche suo schema già fatto, abbinato al testo da cui l'ha ricavato (PDF, foto di schemi a mano o mappe esportate);
2. **propone uno schema nuovo nel suo stile** su un testo mai visto: appunti incollati, un PDF o la foto di una pagina del libro;
3. lo fa **correggere a mano, con un clic o un trascinamento**, senza dover scrivere richieste all'AI: lo schema resta dello studente;
4. **impara dalle correzioni**: con «Salva e insegna» lo schema corretto diventa un esempio, e la proposta successiva ne tiene conto.

Non impone nessuno stile: offre **17 tipi di schema** (pagina a rientri, elenchi, schemi a graffe, appunti Cornell, mappe mentali e concettuali, alberi, diagrammi di flusso, lisca di pesce, cicli, processi a passi, linee del tempo, tabelle, tela libera, insiemi di Venn) che condividono un **unico modello di dati**: si passa da un tipo all'altro senza perdere niente.

---

## Il percorso dello studente

### 1. Benvenuto e lettura su misura
Alla prima apertura un **carosello** racconta il problema e l'app (si sfoglia solo a mano: un testo che cambia da solo è difficile da seguire per chi ha DSA). Poi lo studente sceglie **carattere, sfondo e spaziatura**, provandoli subito su un testo di prova.

<img src="immagini/10-lettura.png" alt="La pagina Lettura e aspetto: caratteri, sfondi e spaziatura">

### 2. Insegna a marIA il tuo stile
Lo studente carica qualche coppia **testo di partenza + schema che ha già fatto**. marIA legge lo schema (da un PDF con testo in pochi secondi, senza AI; da una foto o un disegno con il modello visivo dell'AI), descrive lo stile a parole, ne misura le caratteristiche e **propone il tipo di schema più vicino**, con un'anteprima sul testo dello studente messa accanto al suo schema vero. Se nessuna proposta va bene, lo studente può descrivere a parole lo schema che vorrebbe.

<table>
<tr>
<td width="50%"><img src="frontend/public/benvenuto/insegna-lo-stile.webp" alt="Il caricamento delle coppie testo di partenza e schema associato"></td>
<td width="50%"><img src="immagini/09-stili.png" alt="La pagina I miei stili, con il tipo di schema e le richieste di modifica allo stile"></td>
</tr>
</table>

Su uno stesso dispositivo possono lavorare più studenti, ognuno con il proprio stile.

### 3. Dal testo allo schema, in una chat
Lo studente incolla gli appunti, allega un PDF o la **foto di una pagina del libro**, sceglie la materia e invia. In pochi secondi arriva una **proposta di schema nel suo stile**, già salvata nella cartella della materia. Per i libri interi c'è la «Selezione avanzata»: si scelgono pagine e paragrafi sul PDF, e marIA può dividere il testo per capitoli (uno schema per capitolo).

<table>
<tr>
<td width="50%"><img src="frontend/public/benvenuto/chat-allo-schema.webp" alt="Animazione: un testo sulla fotosintesi incollato nella chat diventa una mappa mentale"></td>
<td width="50%"><img src="immagini/03-chat-risultato.png" alt="La risposta della chat: la mappa mentale sulla fotosintesi generata dall'AI, con il pulsante Apri e modifica"></td>
</tr>
</table>

*Lo schema della fotosintesi in queste immagini è stato generato davvero dall'AI, con il testo di prova incluso nell'app.*

### 4. Si corregge con un clic
La proposta è una **bozza**: lo studente la sistema come vuole. Sulle mappe i comandi compaiono **solo sul riquadro toccato**, con due «+» ai lati per aggiungere un ramo e scrivere subito; colori, carattere e forma si scelgono da una tendina. Nelle pagine di testo si scrive come in Word: Invio per andare a capo, Tab per rientrare, formato anche di una sola parola. C'è sempre **Annulla**, e lo schema si salva da solo sul dispositivo.

<table>
<tr>
<td width="50%"><img src="frontend/public/benvenuto/nuovo-ramo.webp" alt="Animazione: si tocca il riquadro centrale di una mappa, si preme più e si scrive Pianeti nani nel nuovo ramo"></td>
<td width="50%"><img src="immagini/08-pagina-a-rientri.png" alt="L'editor della pagina a rientri, con la barra compatta dei comandi"></td>
</tr>
</table>

<img src="immagini/05-riquadro-selezionato.png" alt="La mappa generata nell'editor, con la barra dei comandi sopra il riquadro selezionato e i più ai lati">

### 5. Più la usi, più ti somiglia
Finito di correggere, «**Salva e insegna**»: marIA conta cosa è stato aggiunto, tolto, cambiato o spostato, e lo schema corretto diventa un esempio dello stile. Dalla generazione successiva l'AI lo vede **per primo**. Il ciclo *proposta → correzione → proposta migliore* è chiuso davvero, ed è verificato da un test automatico.

<img src="frontend/public/benvenuto/impara-dalle-correzioni.webp" alt="Dopo Salva e insegna, marIA conferma quante modifiche ha imparato">

### 6. Studiare con calma: archivio, materie, schermo intero, tablet
Gli schemi stanno in un archivio diviso per **materie** (marIA propone da sola la materia tra quelle già create), con preferiti, ricerca e cestino. Ogni schema si scarica in **Word, immagine o PDF**. A **schermo intero** resta solo lo schema. L'app si adatta al tablet e si installa dal browser.

<table>
<tr>
<td width="50%"><img src="immagini/07-archivio.png" alt="L'archivio I miei schemi, con le materie e la mappa generata"></td>
<td width="50%"><img src="frontend/public/benvenuto/schermo-intero.webp" alt="Una mappa a schermo intero, con i comandi piccoli ai bordi"></td>
</tr>
</table>

<p align="center"><img src="immagini/11-tablet.png" alt="marIA su un tablet in verticale, con la mascotte" width="420"></p>

---

## Fatti ed esperimenti

Samsung chiede che la direzione sia **sostenuta da fatti**. Queste sono le misure che hanno guidato le nostre scelte, comprese quelle che ci hanno dato torto.

### Prima di scrivere il codice: misurare lo stile vero
Abbiamo letto **7 fascicoli reali** della prima studentessa (circa 100.000 parole di appunti, 4.300 righe di schema), ricavando dai PDF le posizioni di ogni parola. Risultati principali:
- tiene **dal 6% al 22%** delle parole del testo a seconda della materia (in media circa l'11%);
- circa il **92%** delle parole dello schema compare identico nel testo: lo schema è una *selezione*, non una riscrittura;
- rientri e spazi tra gruppi di parole seguono la **stessa griglia di 36 punti** (come i TAB di Word). L'app usa la stessa griglia, e lo schema scaricato in Word ha i rientri giusti.

Una prima ipotesi, scritta prima di guardare i dati, descriveva il suo stile come "togliere le parole grammaticali". **Le misure l'hanno smentita**, e l'abbiamo abbandonata.

### Esperimento: quali parole terrebbe la studentessa?
Compito: dato un brano mai visto, scegliere le parole che lei terrebbe nello schema. **Due fascicoli (66 brani) tenuti da parte**: nessun metodo li ha visti prima della prova.

| Metodo | Precisione | Richiamo | F1 | Parole tenute |
| :--- | ---: | ---: | ---: | ---: |
| Casuale, stessa quantità | 0,11 | 0,10 | 0,10 | 10% |
| Togliere articoli, preposizioni, ausiliari (spaCy) | 0,17 | 0,92 | 0,28 | 59% |
| Tenere solo nomi, nomi propri, numeri (spaCy) | 0,22 | 0,66 | 0,33 | 32% |
| Classificatore sulle singole parole | 0,23 | 0,72 | 0,35 | 33% |
| **LLM senza esempi** (Gemini) | 0,39 | 0,37 | **0,38** | 10% |
| LLM con 30 esempi della studentessa | 0,42 | 0,35 | **0,38** | 9% |

*(Nei brani di prova la studentessa tiene il 10,6% delle parole. Costo dell'intero esperimento con l'LLM: 0,11 €.)*

**Cosa abbiamo imparato**
- **Le regole grammaticali non descrivono lo stile**: tengono il 59% delle parole contro il suo 10%. Per questo marIA non usa liste di parole o regole fisse: tutto si impara dagli esempi.
- **Un LLM fa meglio di tutti gli altri metodi**, e tiene la quantità giusta di parole.
- **Risultato contrario alla nostra ipotesi:** dare all'LLM *molti* esempi presi da altre materie **non migliora la scelta delle parole** (differenza di F1 +0,006, intervallo al 95% da −0,014 a +0,024). L'LLM copia dagli esempi soprattutto *quanto* scrivere. Per questo nell'app **le correzioni recenti dello studente vengono mostrate per prime**, e quantità e stile vengono **misurati** e passati all'AI come numeri, invece di sperare che li deduca.

Limiti dichiarati: un solo modello, 66 brani, etichette ricavate automaticamente (sottostimano tutti i metodi). Dettagli e codice per ripetere l'esperimento: [`backend/experiments/`](backend/experiments/).

### Prove d'uso
- **La prima studentessa ha provato l'app e le ha dato 9 su 10.** Ha preferito incollare il testo invece di caricare un PDF, e ha chiesto due cose che abbiamo poi realizzato: la **correzione ortografica mentre scrive** (in locale, gratuita, senza AI) e il **formato del testo anche su singole parole**.
- **Prova completa con gli schemi di entrambe le studentesse** (2 dicembre): la descrizione dello stile è risultata precisa in tutti e due i casi, e gli schemi generati su testi nuovi somigliano ai loro (telegrafico con i TAB per la prima, titoli maiuscoli e frasi con frecce per la seconda). Tempi: circa 45 secondi per uno schema, circa 40 secondi per ogni foto di schema a mano da leggere.
- **Costi misurati:** ogni chiamata all'AI viene registrata. Una giornata intensa di prove è costata **1,09 €**.

---

## Accessibilità

Scelte basate sulla letteratura sui DSA e sulle linee guida WCAG:
- **Nessun carattere "giusto per tutti"**: lo studente sceglie tra Lexend, DM Sans, Atkinson Hyperlegible, OpenDyslexic e un carattere di sistema, e regola dimensione e spaziatura (lettere, parole e righe crescono insieme, in proporzione).
- **Otto sfondi a contrasto morbido**, compreso uno scuro, e il colore principale a scelta: niente bianco abbagliante obbligatorio.
- **Niente che si muove da solo**: il carosello si sfoglia a mano e rispetta «Riduci le animazioni».
- **Comandi solo quando servono**, raccolti in tendine: meno distrazioni sullo schermo.
- **Pulsanti grandi**, pensati anche per il dito su tablet, con nomi leggibili dai lettori di schermo.
- **Correzione ortografica** mentre si scrive, gratuita e senza AI.

---

## Privacy: dove stanno i dati

marIA è **local-first**: schemi, PDF, preferenze e stile dello studente stanno **solo nel suo browser** (IndexedDB). Non servono account né password.

Quando lo studente chiede uno schema o carica i suoi esempi, il testo passa dal nostro server all'AI (Google Gemini) e torna indietro. **Il server non conserva niente**: riceve, risponde e dimentica. Su disco scrive solo il conteggio anonimo dei costi.

Per non perdere nulla cambiando dispositivo, lo stile si può **esportare in un file e reimportare** altrove. Gli appunti e gli schemi reali delle studentesse **non sono in questo repository**.

---

## Architettura tecnica

```mermaid
flowchart LR
  subgraph B["Browser dello studente — PWA React"]
    UI["Chat, editor, archivio"] --> DB[("IndexedDB<br/>schemi · PDF · stile")]
  end
  subgraph S["Backend FastAPI — senza stato"]
    API["/api/..."] --> CHK["Controllo e conversione<br/>della risposta"]
  end
  UI -- "testo + stile" --> API
  API -- "schema validato" --> UI
  API -- "prompt con esempi e misure dello stile" --> G["Google Gemini"]
```

| Parte | Tecnologie |
| :--- | :--- |
| **Frontend** (`frontend/`) | React 18, TypeScript, Vite, Tailwind CSS, Dexie (IndexedDB), Zod, React Flow (`@xyflow/react`), PDF.js, `docx`, PWA. Pubblicato su **Vercel**. |
| **Backend** (`backend/`) | Python 3.11+, FastAPI, Pydantic v2, PyMuPDF, Google Gemini (`google-genai`), `pyspellchecker`. Pubblicato su **Render** (`render.yaml`). |

**Scelte chiave**
- **Un solo contratto dati** (`StudySchema`): lo schema è un insieme di *elementi* (testo, domanda, titolo, immagine) con proprietà facoltative (genitore, rientro, frecce, cella, posizione, aspetto). I 17 tipi sono solo modi diversi di disporli, coperti da **tre editor**: testo, tela e tabella. Lo stesso contratto è definito in Zod (frontend) e in Pydantic (backend), e un test controlla che frontend e backend conoscano gli stessi tipi.
- **L'AI propone, il codice controlla**: la risposta dell'LLM viene convertita in uno schema valido (id unici, niente collegamenti a elementi inesistenti). La provenienza di ogni parola, *copiata dal testo* o *riscritta*, è **calcolata dal codice**, non dichiarata dall'AI.
- **Niente ripieghi nascosti**: se l'AI non risponde, lo studente lo vede e può riprovare o costruire lo schema a mano.
- **Lettura degli schemi già fatti**: dai PDF con testo si ricavano righe, rientri e gruppi di parole dalle posizioni sulla pagina, e si allineano al testo originale. Foto e disegni li trascrive il modello visivo.
- **Test automatici**: 153 test sul frontend (Vitest) e 39 sul backend (pytest); nessun test chiama l'AI né usa dati reali.

```text
├── frontend/          App React (PWA)
│   └── src/
│       ├── domain/        contratto dati, catalogo dei 17 tipi, stile, impostazioni
│       ├── components/    chat, editor (testo · tela · tabella), archivio, stili, presentazione
│       ├── services/      modifiche allo schema, disposizione delle mappe, esportazione Word/PNG/PDF
│       └── repositories/  salvataggio locale (IndexedDB)
├── backend/           API FastAPI
│   ├── app/               rotte, lettura dei PDF, misure dello stile, prompt, controllo della risposta
│   ├── tests/             test automatici
│   └── experiments/       esperimenti sui dati reali (i dati non sono nel repository)
└── render.yaml        configurazione del backend su Render
```

---

## Avviare il progetto

**Il modo più semplice:** [aprire l'app online](https://samsunginnovationcampus.vercel.app/).

**In locale** servono Node.js 22+ e Python 3.11+.

```bash
# Backend (porta 8000)
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env          # inserire GEMINI_API_KEY
uvicorn app.main:app --port 8000

# Frontend (porta 5173), in un secondo terminale
cd frontend
npm install
npm run dev                   # aprire http://localhost:5173
```

Test: `npm test` in `frontend/`, `pytest` in `backend/`. Senza backend l'app si apre lo stesso: editor, archivio ed esempi funzionano; manca solo la generazione con l'AI, e l'app lo dice chiaramente.

---

## Limiti e prossimi passi

Lo diciamo apertamente:
- **Due studentesse non bastano** per dire che marIA funziona per tutti: il prossimo passo è provarla con più studenti e misurare quanto tempo fanno risparmiare le proposte e quante correzioni servono.
- **Quanto deve fare l'AI?** Per chi impara costruendo lo schema, ricevere una bozza completa può essere troppo. Abbiamo già realizzato una seconda modalità (l'AI evidenzia nel testo solo le parole candidate e lo studente costruisce lo schema), ma è **spenta** finché non la proviamo con gli studenti.
- **Il tipo di schema consigliato** non sempre è il migliore: in un caso l'anteprima più fedele era la seconda proposta. Prima di cambiare il criterio vogliamo misurarlo su più studenti.
- **La disposizione delle mappe** si impara dalle immagini degli schemi (raggiera, albero, un colore per ramo), ma non ancora dalle correzioni.
- La versione online non ha login: è una demo pensata per la prova, non ancora un servizio per molti utenti.

---

<div align="center">

**Gruppo 5 · Samsung Innovation Campus 2026 · Università di Pisa**

Elio Torraj (backend ed esperimenti) · Massimo Nicastro (frontend) · Valentina Mandolfo e Davide Malloggi (design e presentazione)

</div>
