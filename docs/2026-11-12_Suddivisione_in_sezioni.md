# Da un libro intero a tanti schemi: la suddivisione per argomenti

**Data:** 12 novembre 2026 · **Ramo:** `test1-elio` (non ancora committato) · **Segue:** [2026-11-12_Prime_prove_con_i_dati_veri.md](2026-11-12_Prime_prove_con_i_dati_veri.md)

Il documento ha due parti: la **Parte A** per tutti, in particolare per Davide e Valentina, e la **Parte B** tecnica, per Elio e Massimo.

---

# Parte A — Cosa abbiamo fatto, spiegato in modo semplice

## 1. Da dove eravamo partiti

Guardando gli schemi dell'amica di Valentina ci siamo accorti che molti studenti non fanno uno schema solo per un libro intero, ma tanti schemi più piccoli, uno per ogni capitolo o argomento. Per il Novecento, per esempio, lei ha fatto sessantatré mappe.

Fino a ieri l'app sapeva fare una cosa sola: lo studente sceglieva un pezzo di testo e otteneva uno schema. Per fare sessantatré mappe avrebbe dovuto tornare sessantatré volte sul PDF e selezionare a mano le pagine giuste. Per chiunque è faticoso, e per uno studente con DSA lo è ancora di più.

C'era anche un secondo problema, emerso preparando le prove. Quando dividevamo il testo noi, tagliando le pagine dal PDF, dentro ogni pezzo finivano anche alcune righe del capitolo prima e del capitolo dopo, perché i capitoli iniziano e finiscono a metà pagina. L'intelligenza artificiale includeva quelle righe nello schema, anche se appartenevano a un altro argomento.

## 2. Come funziona adesso

Il percorso è in tre passi.

1. **Lo studente seleziona quello che vuole**, anche tutto il PDF, con il pulsante "Seleziona tutto il PDF".
2. **Spunta "Consiglia suddivisione" e preme "Dividi il testo".** L'intelligenza artificiale legge il testo e lo divide in **sezioni di significato**: i capitoli, i paragrafi con un titolo e, dove i titoli mancano, i cambi di argomento. Non taglia mai ogni tot righe o ogni tot parole. Se un capitolo è molto lungo, lo divide nei suoi sotto-argomenti. Le parti che non sono da studiare, come l'indice o la bibliografia, le segnala come "da saltare".
3. **Lo studente sceglie di quali sezioni vuole lo schema.** Vede l'elenco delle sezioni, ognuna con il suo titolo, il numero di parole e le prime parole del testo, e spunta quelle che gli servono. All'inizio non ne è spuntata nessuna, così non si spende niente senza volerlo; il pulsante "Tutte" le spunta tutte tranne quelle da saltare. Se una sezione è stata divisa troppo, si può unire alla successiva, e ogni titolo si può cambiare.

Poi preme "Crea N schemi". L'app prepara gli schemi uno dopo l'altro e mostra a che punto è, per esempio "Sto preparando lo schema 3 di 8: «La marcia su Roma»". Se una sezione non va a buon fine viene segnalata, ma le altre vengono create lo stesso. Alla fine ogni schema si apre con un clic.

**Il problema delle righe di troppo è risolto:** ogni sezione contiene solo i paragrafi del suo argomento, dal titolo fino al paragrafo prima del titolo successivo, senza pezzi dei capitoli vicini.

Nella libreria gli schemi nati dallo stesso testo stanno insieme, sotto il titolo del libro e nell'ordine delle sezioni, invece di essere sparsi tra gli altri.

## 3. Quanto costa

Dividere il testo costa **una sola chiamata** all'intelligenza artificiale, anche per un libro intero: per ogni paragrafo l'app manda solo le prime cinquanta parole, che bastano a capire di cosa parla, insieme al numero di parole e all'indicazione se è un titolo. Ogni schema scelto costa poi come uno schema normale, quindi la spesa dipende da quante sezioni lo studente sceglie, non dalla lunghezza del libro. Il nuovo conteggio dei costi registra la divisione come operazione a sé ("suddivisione").

## 4. Cosa resta da fare e da discutere

- **La prova vera.** Elio può provare con il riassunto del Novecento intero: dividerlo, scegliere qualche sezione che corrisponde alle mappe vere dell'amica di Valentina e confrontare.
- **Dividere una sezione in due a mano.** Per ora si possono solo unire le sezioni; se l'AI ne ha fatta una troppo grande, bisogna rifare la divisione o selezionare il testo a mano.
- **Scaricare tutta la raccolta in un unico file.** Oggi ogni schema si scarica da solo.
- **Le intestazioni ripetute del PDF.** Quelle che compaiono in cima a ogni pagina (per esempio la scritta "Document shared on…" dei riassunti scaricati da internet) restano dentro le sezioni come piccoli paragrafi. L'AI di solito le ignora, ma conviene tenerlo d'occhio.

---

# Parte B — Dettaglio tecnico (Elio e Massimo)

## B.1 Backend

- **Endpoint.** `POST /api/suggest-sections` riceve `{paragraphs: string[], headings?: bool[]}` e restituisce `{sections: [{title, start, end, words, skip}]}`, con indici di paragrafo inclusivi.
- **Prompt.** `prompt_builder.SECTIONS_SYSTEM` e `sections_user()` mandano ogni paragrafo come `[n] [TITOLO]? (parole) prime 50 parole …` (`SECTION_PREVIEW_WORDS = 50`). Le istruzioni chiedono di seguire capitoli, titoli e cambi di argomento, di non tagliare mai a quantità fisse, di non mescolare argomenti e di segnare con `salta` le parti non da studiare. La risposta è `SECTIONS_RESPONSE`, cioè `{sezioni: [{inizio, titolo, salta}]}`.
- **Chiamata.** `llm_client.suggest_sections()` fa una sola chiamata, registrata in `usage.csv` come `suddivisione`.
- **Pulizia della risposta.** `routes.normalize_sections()` scarta gli inizi duplicati o fuori dal testo e li ordina. Se manca l'inizio da 0 aggiunge una sezione "Inizio", così il testo prima della prima sezione non va perso. La fine di ogni sezione è l'inizio della successiva meno 1, quindi le sezioni coprono tutto il testo senza buchi né sovrapposizioni. Calcola anche le parole di ogni sezione.
- **Contratto.** `StudySchema.collection` (`Collection`: `id`, `title`, `index` da 1, `total`), in `study_schema.py` e `study-schema.ts`.

## B.2 Frontend

- `backend-client.suggestSections(paragraphs, headings)`, con un tempo massimo di 5 minuti.
- **`PdfImporter`:**
  - `chosen` riporta anche `isHeading`;
  - la casella "Consiglia suddivisione" cambia il pulsante in "Dividi il testo →";
  - il pannello "3. Di quali sezioni vuoi lo schema?" offre caselle, titoli modificabili, "Unisci con la successiva", "Tutte" (tranne `skip`) e "Nessuna";
  - `generateSections()` genera in sequenza i paragrafi `chosen.slice(start, end + 1)` di ogni sezione, con le parole chiave evidenziate. Ogni schema prende il titolo `«Libro – Sezione»` e una `collection` con lo stesso `id`; un errore resta su quella sezione;
  - se cambia la selezione sul PDF, la suddivisione proposta viene annullata.
- **`LibraryPage`:** `groupCollections()` mostra una scheda per raccolta, con le sezioni in ordine; gli schemi senza raccolta restano nella griglia di sempre.

## B.3 Verifiche

- `pytest`: 31 test, tra cui `test_suddivisione_in_sezioni_senza_buchi_ne_sovrapposizioni`.
- `npm test`: 33 test (lo schema con `collection` è valido); `tsc -b` e `npm run build` senza errori.
- **Non fatto:** prova manuale e chiamata vera all'AI. Nessun commit.

## B.4 Da sapere

- **La precisione dei confini dipende dai paragrafi estratti dal PDF.** I titoli riconosciuti dal carattere più grande sono paragrafi a sé, quindi una sezione può iniziare esattamente su un titolo.
- **Testi non in ordine di lettura.** Un PDF con testo su più colonne o in ordine sbagliato si dividerebbe male: lo vede lo studente nell'elenco, dalle prime parole di ogni sezione.
- **Nessuna misura dello stile entra nella divisione.** Gli schemi di Maria coprono un fascicolo intero, quelli dell'amica di Valentina un capitolo: la divisione segue il testo, e la scelta di quante sezioni generare resta allo studente.
