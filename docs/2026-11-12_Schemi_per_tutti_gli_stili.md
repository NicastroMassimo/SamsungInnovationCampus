# Uno schema per ogni studente: tipi di schema, scelta dello stile, correzione a mano

**Data:** 12 novembre 2026 · **Ramo:** `test1-elio` (non ancora committato) · **Segue:** [2026-11-12_Rifacimento_backend.md](2026-11-12_Rifacimento_backend.md)

> **Aggiornamento.** Dopo le prime prove con i dati veri alcune cose sono cambiate: la modalità "Suggerimenti, costruisco io" è stata disattivata in attesa di discuterla, i gruppi di parole ora seguono la griglia dei TAB, ed è stato aggiunto il conteggio dei costi. Vedi [2026-11-12_Prime_prove_con_i_dati_veri.md](2026-11-12_Prime_prove_con_i_dati_veri.md).

Il documento ha due parti:

- **Parte A**, per tutti e in particolare per Davide e Valentina. Racconta da dove siamo partiti, cosa abbiamo deciso e perché, cosa c'è adesso nell'app e su cosa dobbiamo ancora discutere. Non serve conoscere il codice.
- **Parte B**, per Elio e Massimo. Le stesse cose in forma tecnica: contratto dati, file, endpoint, limiti noti e lavoro rimasto.

---

# Parte A — Cosa è cambiato, spiegato in modo semplice

## 1. Da dove eravamo partiti

Nel documento precedente abbiamo raccontato come abbiamo rifatto il backend dopo aver scoperto che lo "stile di Maria" descritto nei nostri file era stato inventato da un assistente AI. In quella versione l'intelligenza artificiale aveva un solo compito: leggere un brano e scegliere quali parole Maria avrebbe tenuto. Il resto lo costruiva il nostro codice, disponendo le parole in una griglia a tre colonne, cioè proprio la forma che avevamo appena scoperto non essere quella di Maria. Era un passo avanti, ma restava un difetto di fondo: tutto il sistema era cucito addosso a una sola studentessa.

Parlandone, Elio ha messo a fuoco il punto vero: il progetto non deve funzionare solo per Maria, ma per la maggior parte degli studenti con DSA. Maria è il primo caso su cui provarlo, non il modello su cui costruirlo. E deve funzionare senza che, ogni volta che arriva uno studente con un modo diverso di fare gli schemi, qualcuno di noi debba mettersi a programmare una versione apposta per lui. È lo stesso difetto che rimproveriamo agli strumenti già esistenti, che danno a tutti la stessa mappa a rettangoli e frecce: non volevamo rifarlo in un'altra forma.

Abbiamo poi chiarito cosa deve succedere quando lo studente preme "Genera". Se lo studente è Maria, deve vedere comparire una pagina simile a un foglio Word, con le parole disposte come le dispone lei: una parola, uno spazio largo, un'altra parola o una frase, poi a capo, a volte una domanda tra parentesi. Quella pagina deve poterla correggere direttamente, cancellando, scrivendo e spostando le righe come in Word, senza dover rigenerare finché non viene fuori qualcosa di decente. Se invece lo studente è l'amica di Valentina, che fa mappe mentali, deve vedere una mappa con nodi e frecce da spostare, eliminare, ingrandire e colorare con un clic, sia sul computer sia sul tablet. Chi studia con le immagini deve poterle aggiungere dal proprio dispositivo.

## 2. Le scelte che abbiamo fatto e perché

### Un solo modo di descrivere tutti gli schemi

La prima scelta, quella su cui si regge tutto il resto, riguarda il modo in cui l'app tiene in memoria uno schema. Un modo diverso per ogni tipo di schema ci avrebbe costretti a scrivere nuovo codice per ogni stile, cioè proprio quello che volevamo evitare. Abbiamo quindi cercato cosa hanno in comune schemi che sembrano molto diversi.

Si parte da una pagina come quella di Maria e da una mappa mentale come quella dell'amica di Valentina. In entrambe ci sono dei pezzi di testo (una parola, una frase, a volte un'immagine), e in entrambe alcuni pezzi dipendono da altri. Nella pagina di Maria la dipendenza si vede dal rientro: una riga spostata a destra spiega o completa quella sopra. Nella mappa mentale la stessa dipendenza è un ramo che parte dal nodo centrale. Un elenco puntato con i sottopunti ha la stessa struttura, una tabella dispone gli stessi pezzi in righe e colonne, una linea del tempo li mette in fila secondo la data.

Abbiamo quindi deciso che, per l'app, ogni schema è un insieme di **elementi**. A ciascun elemento si possono attaccare, solo quando servono, alcune informazioni in più:
- da quale altro elemento dipende;
- quanto è rientrato;
- con quali frecce è collegato ad altri elementi, ed eventualmente cosa c'è scritto sulla freccia;
- una data;
- la cella di una tabella in cui si trova;
- la posizione sulla pagina, se lo studente l'ha spostato a mano;
- colore, dimensione e forma.

Il **tipo di schema** diventa allora solo un modo di disegnare gli stessi elementi. Un esempio aiuta: se Maria genera uno schema come pagina a rientri e poi vuole vederlo come mappa mentale, l'app non deve rifarlo, perché i dati sono gli stessi. Le righe a sinistra diventano i nodi principali e quelle rientrate diventano i rami. Se poi torna alla pagina, ritrova le sue righe con i suoi rientri.

### Un catalogo di diciassette tipi di schema

Elio ci ha chiesto di non fermarci a tre forme ("pagina, elenco, mappa"), ma di includerne il più possibile. Grazie alla scelta precedente aggiungere un tipo costa poco: basta una riga nel catalogo, nel backend e nel frontend. Oggi l'app conosce diciassette tipi, raggruppati in cinque famiglie:
- **testi su più livelli:** pagina a rientri, elenco puntato, elenco numerato, schema a graffe, appunti Cornell (parole chiave a sinistra, spiegazioni a destra);
- **mappe:** mappa mentale, mappa concettuale con le frecce etichettate, albero gerarchico, diagramma di flusso, lisca di pesce (un effetto e le sue cause);
- **sequenze:** ciclo, processo a passi, linea del tempo;
- **tabelle:** tabella di confronto, griglia per categorie;
- **spazio libero:** una tela su cui mettere parole e immagini dove si vuole, e gli insiemi alla Venn.

La tela libera fa da rete di sicurezza: se uno studente ha un modo di fare gli schemi che non somiglia a nessun tipo, i suoi elementi si possono sempre disporre lì, esattamente dove li vuole lui.

### Tre editor per modificare qualunque schema

Per modificare a mano diciassette tipi non servono diciassette programmi diversi: ne bastano tre, perché i tipi si somigliano a gruppi.

1. **Un editor di testo "tipo Word"** per i testi su più livelli. Si scrive direttamente sulla pagina:
   - Invio va a capo;
   - Tab all'inizio della riga la sposta a destra, mentre a metà riga crea lo spazio largo tra due gruppi di parole che Maria usa così spesso;
   - Maiuscolo più Tab riporta la riga a sinistra.

   Gli stessi comandi ci sono anche come pulsanti grandi, perché sul tablet spesso non c'è una tastiera.
2. **Un editor a tela** per mappe, alberi, diagrammi, linee del tempo e tela libera. Si trascinano i riquadri, si fa doppio clic per scrivere, si tira una freccia da un riquadro all'altro, si sceglie colore, dimensione e forma.
3. **Un editor di tabella** in cui si scrive nelle celle e si aggiungono o tolgono righe e colonne.

In tutti e tre il testo originale resta accanto allo schema. Se lo studente seleziona un pezzo di testo con il mouse o con il dito, un pulsante lo aggiunge allo schema. Alla fine lo schema si scarica come **documento Word**, come **immagine**, oppure si stampa o si salva in **PDF**. Questo risponde direttamente alla richiesta di Elio di avere qualcosa che si modifica nel browser e poi si scarica.

### Lo studente insegna all'app il suo stile: tre proposte, poi a parole

Il modo in cui l'app capisce lo stile di uno studente l'abbiamo discusso con Elio e approvato insieme. Funziona come una conversazione in tre passi.

Nel **primo passo** lo studente carica alcuni dei suoi schemi già fatti, ciascuno insieme al testo da cui l'ha ricavato. Se lo schema è un PDF con il testo selezionabile, come quelli che Maria fa con Pages, l'app legge non solo le parole ma anche **dove sono sulla pagina**: quanto è rientrata ogni riga e dove ci sono gli spazi larghi tra un gruppo di parole e l'altro. Se invece lo schema è fatto di immagini, come le mappe dell'amica di Valentina esportate da un programma, oppure è una foto di un foglio scritto a mano, lo legge un'intelligenza artificiale capace di guardare le immagini e lo trascrive nello stesso formato.

Nel **secondo passo** l'app descrive con parole semplici cosa ha capito ("nei tuoi schemi scrivi poche parole per riga, spesso copiate dal testo, e usi i rientri per dire cosa dipende da cosa") e propone **tre tipi di schema**, ciascuno già provato su un pezzo del testo dello studente. Accanto a ogni proposta c'è un pulsante per vedere lo schema vero che lo studente aveva fatto su quello stesso pezzo, così il confronto è immediato. Se nessuna delle tre convince, si possono chiedere altre proposte.

Se nemmeno così va bene, nel **terzo passo** lo studente può **descrivere a parole** il suo schema ideale. Abbiamo pensato che per uno studente con DSA scrivere una descrizione lunga può essere faticoso, quindi ci sono due aiuti:
- la **dettatura a voce**;
- dei **pulsanti rapidi** come «più corto, solo parole chiave», «con domande tra parentesi» o «più a mappa, con frecce», che si aggiungono alla descrizione con un tocco.

L'app trasforma la descrizione in un tipo di schema e in alcune indicazioni, e mostra subito le anteprime. Funziona anche per uno studente che non ha ancora nessuno schema da caricare: è il modo più semplice per cominciare.

### La scelta conta davvero, in ogni generazione

Anche questo l'abbiamo approvato insieme: la scelta non è una schermata di benvenuto che poi viene dimenticata. Ogni volta che lo studente genera uno schema, all'intelligenza artificiale arrivano insieme quattro cose:
- il tipo scelto;
- le indicazioni sul suo stile;
- alcune **misure** ricavate dai suoi schemi veri;
- i suoi esempi.

Le misure meritano due parole. L'esperimento dei giorni scorsi ci aveva insegnato che, guardando gli esempi, l'AI copia soprattutto *quanto* scrivere, e che esempi presi da materie diverse possono darle un'indicazione sbagliata. Per questo ora glielo diciamo esplicitamente, con numeri misurati e non inventati: quante righe lo studente scrive ogni cento parole di testo, quante parole mette in una riga, quanta parte copia dal testo, quanto spesso scrive una domanda o rientra una riga.

### Due modi di usare l'AI, da far provare a Maria

Resta aperta la domanda più importante del progetto. Per Maria costruire lo schema è già studiare: uno strumento che glielo consegna già fatto rischia di toglierle proprio la parte in cui impara. Per questo abbiamo realizzato entrambe le possibilità, e quando crea uno schema lo studente sceglie tra le due:
- **bozza completa:** l'AI scrive tutto lo schema e lo studente lo corregge;
- **suggerimenti, costruisco io:** l'AI si limita a evidenziare nel testo le parole che le sembrano importanti, e lo studente le clicca una alla volta per metterle nello schema, decidendo lui dove.

Non vogliamo scegliere noi a tavolino quale delle due sia migliore: lo deve dire Maria provandole.

### Le correzioni diventano esempi, e contiamo quante sono

Quando lo studente ha finito di correggere, preme **"Salva e insegna al mio stile"**. Lo schema corretto diventa un nuovo esempio del suo modo di lavorare, e alla generazione successiva l'AI lo vede prima di tutti gli altri. Nello stesso momento l'app conta quante cose sono state aggiunte, tolte, cambiate o spostate rispetto alla proposta. Questo numero ci servirà nelle prove con gli studenti: «con la modalità A Maria ha fatto 12 correzioni in 4 minuti, con la B 30 in 6» è esattamente il tipo di fatto misurato che Samsung vuole vedere.

### Cosa abbiamo tolto, e perché

Abbiamo tolto alcune cose che erano nate dalla descrizione inventata di Maria:
- la griglia a tre colonne;
- le risposte nascoste dietro l'occhio 👁️;
- i tre livelli di testo (parole chiave, sintagmi, frasi complete);
- la bozza senza AI che barrava le "parole vuote" con una lista fissa.

Quest'ultima applicava proprio l'idea che l'esperimento ha smentito. Ora, se lo studente sceglie di lavorare senza AI, parte da una pagina vuota con il testo accanto e costruisce lui.

Anche lo schema di esempio che si apre senza connessione è stato sostituito. Ora è un esempio generico sul ciclo dell'acqua, dichiarato come tale, perché non volevamo far passare per "stile di Maria" qualcosa che non è suo. Uno schema di esempio nello stile di Maria lo faremo a partire da un suo schema vero, quando ci avrà dato il permesso.

Le immagini, infine, per ora si possono solo importare dal dispositivo. Farle generare dall'AI lo presenteremo come sviluppo futuro, perché costerebbe tempo e non serve a dimostrare l'idea centrale.

## 3. Cosa c'è adesso

- **Le funzioni sono complete.** Nell'app ci sono i diciassette tipi, i tre editor, la pagina "Il mio stile" con caricamento, proposte e descrizione a parole, le due modalità, il download in Word, immagine e PDF, e l'apprendimento dalle correzioni.
- **I test automatici passano tutti:** 25 sul backend e 21 sul frontend. Nessuno usa dati veri degli studenti né chiama l'AI, quindi sono gratuiti e si possono ripetere quante volte si vuole.
- **Elio l'ha già provata con i dati veri.** Si è messo nei panni di Maria che usa l'app per la prima volta. Sono state prove esplorative, non registrate in modo scrupoloso come un esperimento, ma hanno usato i fascicoli veri e l'intelligenza artificiale vera:
  1. ha caricato dall'app i fascicoli da 1 a 5 e ha generato gli schemi di letteratura tedesca (fascicolo 7) e di Tasso (fascicolo 6);
  2. guardando quei risultati sono emersi problemi sugli spazi nella pagina e alcune piccolezze, che abbiamo corretto;
  3. ha cancellato i fascicoli caricati, ha caricato l'1, il 2, il 5, il 6 e il 7, e ha generato gli schemi di musica (fascicolo 3) e di narrazione televisiva (fascicolo 4);
  4. infine ha cancellato di nuovo tutto, ha ricaricato i fascicoli da 1 a 5 e ha generato una seconda volta lo schema di letteratura tedesca, questa volta con le correzioni.

  In ogni prova il fascicolo generato non era tra quelli caricati, quindi l'app non aveva mai visto né il testo né lo schema di Maria. Uno degli schemi è stato mandato a Maria per avere il suo parere. Le correzioni e le scoperte sono raccontate in [2026-11-12_Prime_prove_con_i_dati_veri.md](2026-11-12_Prime_prove_con_i_dati_veri.md).
- **Ancora da fare:** una prova misurata in modo rigoroso e, soprattutto, la prova con Maria.

## 4. Prossimi passi e punti da discutere

- **Il parere di Maria** sugli schemi generati nelle prove di Elio, e una prova misurata: confronto con i suoi schemi veri prima a occhio, poi con le misure.
- **La sessione con Maria** sulle due modalità, misurando tempo e numero di correzioni. È la prova che Samsung guarderà di più ed è ancora da organizzare.
- **Per Davide e Valentina: le schermate del README** sono da rifare, perché l'interfaccia è cambiata. È anche un buon momento per rivedere colori, dimensioni dei pulsanti sul tablet e leggibilità della pagina "Il mio stile", che è la parte più nuova e più importante per la customer journey.
- **Il secondo studente.** Con il nuovo sistema le mappe dell'amica di Valentina si possono caricare come immagini. Non sappiamo ancora quanto bene l'AI le legga, e sei pagine sono poche per dire di aver "imparato" uno stile. Vale la pena chiederle altri schemi.
- **Privacy e consenso.** Prima di caricare appunti veri bisogna avere il consenso esplicito degli studenti, anche per l'invio all'AI di Google, e verificare che il repository GitHub non sia pubblico.

---

# Parte B — Dettaglio tecnico (Elio e Massimo)

## B.1 Contratto `StudySchema` v2

`backend/app/schemas/study_schema.py` ↔ `frontend/src/domain/study-schema.ts`.

```text
StudySchema { formatVersion: 2, id, title, createdAt, updatedAt, sourceDocumentId?, styleProfileId?,
              schemaType (id del catalogo), mode: "draft" | "assist",
              sources: [{ text, candidates[] }], elements: [SchemaElement], links: [SchemaLink] }
SchemaElement { id, parentId?, text, kind: text|question|title|image, indent?, imageData?,
                origin?: copied|rewritten|student, sourceIndex?, date?, cell?{row,col}, position?{x,y},
                look?{color,size,bold,shape} }
SchemaLink { id, source, target, label? }
```

- L'ordine di `elements` è l'ordine di lettura. `\t` dentro `text` separa i gruppi sulla stessa riga.
- Nei tipi testuali il **rientro è la fonte di verità** e `parentId` si ricalcola (`parentsFromIndent`); nei tipi a tela vale `parentId`.
- `setSchemaType` prepara i dati per il nuovo tipo:
  - verso un tipo testuale: ordina gli elementi ad albero e imposta il rientro uguale alla profondità;
  - verso una tabella: le radici diventano le intestazioni, i discendenti scendono sotto la loro colonna.
- Zod rifiuta i `schemaType` che non sono nel catalogo.
- Dexie `version(2)` cancella schemi e profili del formato vecchio; PDF e impostazioni restano.

## B.2 Catalogo

`backend/app/schemas/catalog.py` (id, nome, famiglia, editor, `uses`, descrizione per l'LLM) e `frontend/src/domain/catalog.ts` (id, nome, editor, `layout` o `marker`, icona). Il test `test_il_catalogo_coincide_con_quello_del_frontend` confronta gli id. Il tipo predefinito è `bullet_list`, per non assumere lo stile di Maria come universale.

## B.3 Backend

| File | Cosa fa |
| :--- | :--- |
| `text/pdf_text.py` | `schema_layout`: righe, gruppi (spazio orizzontale maggiore dell'altezza delle lettere) e rientro in passi. Il passo è ricavato dal documento: la distanza più frequente tra le posizioni di inizio riga. Sugli schemi di Ariosto viene 36 pt. Poi `has_text_layer` e `page_images`. |
| `text/alignment.py` | `align` restituisce anche `matches` (parola dello schema → parola del testo). `chunk_spans` dà gli intervalli dei brani; `split_into_chunks` mantiene il comportamento usato dagli esperimenti. |
| `style/examples.py` | Dalle coppie: ogni riga viene assegnata al brano che contiene la mediana delle sue parole ritrovate (o a quello della riga precedente); il genitore si ricava dal rientro. Schemi fatti di immagini: trascrizione con l'LLM, poi abbinamento al brano con più parole in comune. Correzioni → esempi raggruppati per `sourceIndex` (~320 parole). `choose_examples`: prima le correzioni, poi l'archivio campionato a passo costante; `exclude_text` per le anteprime. |
| `style/stats.py` | `StyleStats` misurate, nessuna soglia fissata a mano; `describe_for_prompt`. |
| `ai/prompt_builder.py` | Cinque compiti con output JSON: generazione nel tipo scelto, parole da suggerire, analisi dello stile, descrizione a parole, trascrizione di immagini. Gli esempi sono nello stesso formato dell'output. |
| `ai/llm_client.py` | `_call_json` (nuovi tentativi solo per errori temporanei; quota esaurita, modello o chiave non validi → `LLMError` subito), gruppi da 4.000 parole con id prefissati per gruppo, immagini a gruppi di 6. |
| `generation/schema_builder.py` | `raw_to_elements`: id duplicati rinominati, genitori inesistenti risolti risalendo, cicli spezzati, elementi vuoti tolti (i figli salgono), frecce orfane scartate, `origin` calcolato confrontando il testo con il brano. |
| `api/routes.py` | Endpoint descritti nel README (1.3). |

## B.4 Frontend

- `services/schema-ops.ts`: tutte le ricette (righe, rientri, divisione e unione di righe, rami, genitori senza cicli, posizioni, frecce, celle). `updateText` imposta `origin: 'student'`.
- `services/layout.ts`: disposizioni `radial`, `tree`, `right`, `timeline`, `cycle`, `free` (griglia); la `position` salvata vince sempre.
- `components/editors/*`: `TextEditor` (marcatori per elenchi; graffe e Cornell semplificati), `CanvasEditor` (rami = linee continue, frecce trasversali tratteggiate con punta; esportazione PNG con `html-to-image`), `TableEditor`, `SourcePanel`, `SchemaView`.
- `components/style/StylePage.tsx`: profili multipli, caricamento, proposte 3 alla volta, `PreviewCard` (una chiamata `style/preview` per scheda, confronto con `studentExample`), descrizione a parole con dettatura (Web Speech API, se presente) e pulsanti rapidi, indicazioni modificabili.
- `PdfImporter`: tipo e modalità prima di generare; se l'AI fallisce lo mostra e offre "Faccio da solo, senza AI".
- `export.ts`: `.docx` con rientri e tabulazioni vere per i gruppi, tabella Word, immagine della tela per le mappe; stampa con le classi `print:`.
- Nuove dipendenze: `docx@9.5.1`, `html-to-image@1.11.13`.

## B.5 Verifiche fatte

- `pytest`: 25 test (lettura dei rientri e dei gruppi da PDF generati al volo, gerarchia dal rientro, abbinamento righe↔brani, percorso con le immagini con un trascrittore finto, misure, pulizia della risposta dell'LLM, tipi, modalità assistenza, 503, ciclo di apprendimento chiuso, le indicazioni arrivano all'LLM, l'anteprima esclude il brano di prova, analisi, cancellazione degli esempi, catalogo uguale tra le due parti).
- `npm test`: 21 test (contratto, operazioni, cambio di tipo, disposizione per ogni tipo a tela, tabelle, conteggio delle correzioni, schema senza AI, editor di testo usato con Invio e Tab). `tsc -b` e `npm run build` senza errori.
- Prova sulle righe reali di `Schemi Ariosto .pdf` (solo lettura, niente salvato): 75 esempi, rientri e gruppi coerenti con la pagina.
- **Prove manuali di Elio (esplorative, non registrate in modo scrupoloso):** fascicoli 1–5 → 7 e 6; correzioni; 1, 2, 5, 6, 7 → 3 e 4; di nuovo 1–5 → 7. Archivio cancellato e ricaricato tra una serie e l'altra. Nessun fascicolo generato era tra gli esempi.

## B.6 Da sapere e da fare

- **Archivio locale.** Il vecchio `backend/local_data/examples/style_maria_v1.json` (formato superato, conteneva anche Appunti7) è stato spostato in `backend/local_data/_formato_vecchio/`. Il nuovo archivio parte vuoto e si riempie dall'app.
- **Modello.** Nel tuo `backend/.env` c'è `GEMINI_MODEL=gemini-2.5-flash`, che `.env.example` segnala come non disponibile per le chiavi nuove; l'esperimento ha usato `gemini-3.7-flash`. Conviene controllarlo prima della prova.
- **Costi.** Ogni scheda di anteprima è una chiamata; l'analisi è una chiamata; la lettura di immagini è una chiamata ogni 6 pagine.
- **Limiti noti:**
  - abbinare uno schema fatto di immagini al testo è un'approssimazione (il brano con più parole in comune);
  - le disposizioni automatiche sono semplici;
  - graffe e Cornell sono resi in modo semplificato;
  - una riga o colonna di tabella vuota esiste grazie a una cella segnaposto che contiene uno spazio.
- **Prossimi passi tecnici:**
  1. prova manuale completa nel browser;
  2. aggiungere in `experiments/` una misura sulla forma dello schema (parole per riga, quota rientrata, domande ogni 100 righe) da affiancare all'F1, per rendere misurabili prove come quelle di Elio;
  3. registrare il tempo di correzione, per la sessione con Maria;
  4. eventuale fornitore LLM alternativo in `llm_client.py`.
