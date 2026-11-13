# Le prime prove con i dati veri: cosa abbiamo corretto e cosa abbiamo imparato

**Data:** 12 novembre 2026 · **Ramo:** `test1-elio` (non ancora committato) · **Segue:** [2026-11-12_Schemi_per_tutti_gli_stili.md](2026-11-12_Schemi_per_tutti_gli_stili.md)

Il documento ha due parti:

- **Parte A**, per tutti e in particolare per Davide e Valentina. Racconta com'è andata la prima prova vera dell'app, cosa abbiamo corretto, cosa abbiamo scoperto sugli schemi di Maria e cosa resta da fare.
- **Parte B**, per Elio e Massimo. Gli stessi punti in forma tecnica.

---

# Parte A — Com'è andata, spiegato in modo semplice

## 1. Da dove eravamo partiti

Con il documento precedente l'app aveva preso la forma che avevamo deciso insieme. Poteva rappresentare diciassette tipi di schema diversi, e aveva una pagina, "Il mio stile", in cui lo studente carica i suoi schemi e sceglie tra alcune proposte. Lo schema generato si correggeva a mano come un foglio Word o come una mappa. Tutto però era stato controllato soltanto con test automatici, cioè programmi che verificano il codice senza usare né l'intelligenza artificiale né i dati veri degli studenti. Nessuno l'aveva ancora usata davvero.

Elio ha quindi fatto quello che farà uno studente la prima volta che apre l'app. Si è messo nei panni di Maria e ha caricato dall'app alcuni dei suoi fascicoli, cioè le coppie formate dagli appunti e dallo schema che lei ne ha ricavato. Ha lasciato scegliere all'app lo stile e ha generato lo schema di fascicoli che l'app non aveva mai visto. Sono state prove esplorative, non registrate in modo scrupoloso come un esperimento, in tre serie:
- **prima serie:** caricati i fascicoli da 1 a 5, generati gli schemi di letteratura tedesca (fascicolo 7) e di Tasso (fascicolo 6). Da qui sono emersi i problemi sugli spazi nella pagina e le altre piccolezze raccontate sotto;
- **seconda serie:** cancellato tutto e caricati i fascicoli 1, 2, 5, 6 e 7, generati gli schemi di musica (fascicolo 3) e di narrazione televisiva (fascicolo 4);
- **terza serie:** cancellato di nuovo tutto, ricaricati i fascicoli da 1 a 5 e generato una seconda volta lo schema di letteratura tedesca, dopo le correzioni.

Uno degli schemi generati è stato mandato a Maria, per sapere da lei quanto ci stiamo avvicinando al suo modo di lavorare.

## 2. Cosa non andava, e come l'abbiamo corretto

Usare l'app sul serio ha fatto emergere alcuni problemi che i test automatici non potevano vedere. Li raccontiamo uno per uno.

**L'app diceva "backend non raggiungibile" anche quando il backend funzionava.** Il backend è la parte dell'app che parla con l'intelligenza artificiale e gira sul computer. Per sicurezza accettava richieste solo da un indirizzo preciso, e quella volta l'app si era aperta su un indirizzo leggermente diverso perché il primo era occupato. Ora il backend accetta richieste da qualunque indirizzo dello stesso computer, quindi il problema non si ripresenta.

**Lo schema era schiacciato a sinistra e metà del foglio restava vuota.** Guardando i numeri abbiamo scoperto il motivo, ed è una delle scoperte più interessanti di questa giornata (la raccontiamo meglio nel paragrafo 3). Ora la pagina si comporta come un foglio di Word: è centrata e tutto è proporzionato alla sua larghezza, dalla grandezza delle lettere ai rientri, nelle stesse proporzioni di un foglio A4 di Maria. Due pulsanti, "A−" e "A+", permettono di ingrandire o rimpicciolire il foglio. Anche le anteprime nella scelta dello stile ora restano dentro i loro riquadri, mentre prima il testo usciva fuori.

**Le righe non si potevano spostare trascinandole.** Ora a sinistra di ogni riga c'è una piccola maniglia: tenendola premuta con il mouse o con il dito, la riga si trascina dove si vuole. Si possono anche spostare più righe insieme. Un clic sulla maniglia seleziona una riga, tenendo premuto Maiuscolo se ne seleziona un intervallo, tenendo premuto Ctrl se ne aggiungono altre una per una. Poi si trascina tutto il gruppo in un colpo solo.

**Nel PDF alcune parole non si riuscivano a selezionare.** Quando lo studente carica un PDF, l'app deve capire dove finisce un paragrafo e dove comincia il successivo. Prima lo faceva con una regola fissa sullo spazio tra le righe, che non funzionava con i documenti scritti con un'interlinea ampia: ogni riga diventava un paragrafo a sé. In più le righe molto corte, come l'ultima parola di un paragrafo che finisce a capo, venivano scartate perché sembravano numeri di pagina. Ora l'app misura l'interlinea di ogni pagina e divide i paragrafi solo dove lo spazio è davvero più grande del solito. Scarta solo i frammenti senza lettere, come i numeri di pagina, e vale per qualunque PDF.

**La barra in alto copriva il PDF.** Mentre lo studente scorreva le pagine per scegliere cosa schematizzare, la barra con i pulsanti restava sempre in alto e nascondeva una parte del documento. Ora sparisce quando si scorre verso il basso e ricompare appena si torna un po' su. Abbiamo anche aggiunto il pulsante **"Seleziona tutto il PDF"** e tolto il vecchio limite di 40 paragrafi. Se il testo scelto è molto lungo, l'app avvisa che l'intelligenza artificiale lo leggerà in più parti e che servirà qualche minuto.

**La modalità "Suggerimenti, costruisco io" si bloccava.** È la modalità in cui l'intelligenza artificiale non scrive lo schema ma evidenzia nel testo le parole importanti, e lo studente costruisce lo schema da sé. Durante la prova è rimasta ferma per minuti senza fare nessuna chiamata. Abbiamo deciso di lasciarla visibile ma disattivata, con la scritta "presto", perché prima di provarla con Maria va discussa meglio nel gruppo.

## 3. Cosa abbiamo scoperto sugli schemi veri di Maria

### Gli spazi tra le parole non sono casuali: seguono una griglia

Guardando le posizioni delle parole negli schemi di Maria abbiamo trovato una regolarità che a occhio non si vede. Facciamo un esempio. Su una riga Maria scrive "Tema", poi lascia un bello spazio e scrive "unità musicale". Quello spazio non è casuale: il secondo gruppo di parole parte esattamente nello stesso punto in cui partono le righe rientrate. Maria, cioè, usa sempre la stessa griglia di "fermi", come quelli che si creano premendo il tasto TAB in Word, sia per spostare a destra una riga sia per distanziare le parole sulla stessa riga. Di solito tra due gruppi ci sono due o tre fermi di distanza.

L'app invece metteva un solo spazio largo tra due gruppi, ed è per questo che i suoi schemi risultavano tutti ammassati a sinistra. Ora, quando legge gli schemi di uno studente, conta quanti fermi separano i gruppi e lo insegna così all'intelligenza artificiale. Nell'editor e nel documento Word ogni TAB porta al fermo successivo della stessa griglia dei rientri. Il risultato è che lo schema generato ora si distende sulla pagina come quelli veri.

Per vedere questo miglioramento bisogna ricaricare gli schemi già caricati, perché quelli letti prima avevano ancora un solo spazio tra i gruppi.

### Maria usa anche i pallini degli elenchi, in alcuni fascicoli

Elio aveva notato che negli schemi generati comparivano i pallini degli elenchi puntati, e all'inizio sembrava un errore, perché non li ricordava negli schemi di Maria. Prima di toglierli abbiamo controllato i suoi PDF, e i pallini ci sono:
- 219 in "Vuoto 1" (estetica);
- 114 in "Vuoto 2" (Digital Humanities);
- 57 in "Vuoto 12" (letteratura tedesca);
- 33 in "Vuoto 13" (narrazione televisiva);
- nessuno negli schemi di Ariosto, di Tasso e di musica.

L'intelligenza artificiale li usava perché li aveva visti negli esempi. Abbiamo deciso di lasciarli: lo stile di uno studente cambia anche da una materia all'altra, l'app deve essere flessibile, e un pallino in più è una piccolezza che lo studente toglie in un attimo. Abbiamo corretto soltanto il caso del pallino doppio, quando si sceglie il tipo "elenco puntato", che disegna già i suoi.

### Il fascicolo di musica: quando lo studente cambia abitudine

La seconda serie di prove ha dato un risultato interessante. Il fascicolo 3, quello di musica, ha un testo originale di 10 pagine, mentre lo schema di Maria è lungo 18 pagine. Lo schema generato dall'app era invece di sole 3 pagine. Sembrava un errore grosso, e abbiamo guardato meglio i numeri.

Le 18 pagine di Maria non contengono molto testo: sono 817 parole in tutto, distribuite su 373 righe, cioè circa 45 parole per pagina e poco più di due parole per riga. Sono pagine molto ariose. In proporzione, però, il fascicolo di musica è davvero quello in cui Maria tiene di più del testo originale: il 21,5%. Negli altri fascicoli usati come esempi la media è circa l'11% (si va dal 6% al 18%).

L'app aveva quindi fatto quello che le avevamo chiesto. Dagli esempi ricava quante righe Maria scrive di solito ogni cento parole di testo, e lo dice all'intelligenza artificiale per farle scrivere la quantità giusta. Per questo fascicolo, in cui Maria si è comportata in modo diverso dal solito, quella media ha portato a uno schema più corto del suo.

Elio ha osservato che non è un problema: l'app deve proporre uno stile, non indovinare ogni eccezione. Quando lo studente decide di lavorare diversamente per una volta, corregge la proposta a mano, il che è comunque molto meglio che partire da un foglio bianco. Se capiterà spesso, si potrà aggiungere al momento della generazione una scelta semplice come "più breve / come al solito / più lungo".

## 4. Quanto costa

Durante la giornata di prove sono stati spesi **1,09 euro** di chiamate all'intelligenza artificiale. In quella cifra ci sono circa cinque schemi generati, l'analisi di cinque fascicoli fatta due volte, le anteprime che partono dopo ogni analisi e altre prove. È una buona notizia: anche una giornata di prove intensa costa circa un euro. Quella cifra però non dice quanto costa ogni singola operazione, ed è proprio quello che serve per la presentazione.

Per questo ora l'app registra ogni chiamata all'intelligenza artificiale: che tipo di operazione era (generare uno schema, mostrare un'anteprima, analizzare lo stile, leggere una descrizione, leggere uno schema fatto di immagini) e quanto testo ha letto e scritto. Con i prezzi del modello, presi dalla pagina ufficiale di Google, un piccolo programma stampa il costo medio di ogni operazione. Dopo le prossime prove potremo dire frasi del tipo "generare lo schema di un capitolo costa in media pochi centesimi", e moltiplicarle per un uso realistico, per esempio uno studente che schematizza dieci capitoli.

## 5. Cosa abbiamo ottenuto finora

- **L'app funziona dall'inizio alla fine con i dati veri.** Si caricano gli schemi di uno studente, si sceglie lo stile, si genera lo schema di un capitolo mai visto, lo si corregge a mano e lo si scarica.
- **Secondo Elio il risultato "non è male" e assomiglia allo stile di Maria.** Il giudizio che conta, quello di Maria, è in arrivo.
- **Abbiamo due fatti nuovi e misurati sul suo modo di lavorare:**
  - usa una griglia di fermi sia per i rientri sia per distanziare le parole;
  - la quantità di testo che tiene cambia molto da materia a materia.

  Sono cose che possiamo raccontare a Samsung, perché vengono dai dati e non da un'ipotesi.
- **Abbiamo il modo di misurare i costi** per ogni operazione.

## 6. Prossimi passi e punti da discutere

- **Il giudizio di Maria** sullo schema che le è stato mandato: quanto lo sente suo, cosa cambierebbe.
- **Una prova con Maria che usa l'app di persona.** Misuriamo quanto tempo impiega a correggere lo schema e quante correzioni fa, e soprattutto se e quanto la aiuta a studiare. È la parte più importante e ancora da organizzare.
- **La modalità "Suggerimenti, costruisco io"**: decidere insieme come deve funzionare prima di riattivarla.
- **Il secondo studente.** Quando arriveranno altri schemi dell'amica di Valentina, Elio proverà la lettura degli schemi fatti di immagini, mettendosi nei suoi panni come ha fatto con Maria.
- **La stima dei costi** da mettere nella presentazione, dopo qualche prova con il nuovo conteggio.
- **Per Davide e Valentina:** le schermate del README sono da rifare con la nuova interfaccia. È anche il momento di rivedere l'aspetto della pagina "Il mio stile" e la comodità dei pulsanti sul tablet, in particolare le maniglie per trascinare le righe.

## 7. Aggiornamento: le mappe dell'amica di Valentina e una tela più comoda

Elio ha preparato otto coppie piccole con gli schemi dell'amica di Valentina, ciascuna con un capitolo del riassunto sul Novecento e la sua mappa. Ne ha caricate sei e ha chiesto all'app di analizzare lo stile. La risposta era sbagliata: l'app sosteneva che lei usasse elenchi puntati con rientri profondi, mentre lei fa mappe mentali.

Siamo andati a vedere dove nasceva l'errore. La parte che legge le immagini delle mappe aveva lavorato bene: tutte e sei erano state riconosciute come mappe mentali, con il centro e i rami. L'errore nasceva dopo, per tre motivi:
- **non dicevamo all'intelligenza artificiale che quegli esempi erano mappe**, e scritti come elenco di elementi con il loro "genitore" sembravano una lista;
- **le nostre misure contavano ogni ramo come una riga rientrata**;
- **ogni mappa veniva confrontata con un pezzo di sole duecento parole**, invece che con tutto il capitolo.

Abbiamo corretto tutti e tre i punti. Ora ogni esempio dice di che tipo è, i rami non vengono più contati come rientri, e una mappa fatta su un capitolo breve è confrontata con il capitolo intero. È un buon esempio di quello che queste prove ci servono a scoprire: il sistema deve funzionare anche per uno studente molto diverso da Maria, e la prima volta non era così.

Provando a modificare una mappa generata sono emersi anche alcuni fastidi:
- spostando i riquadri le linee si attorcigliavano;
- staccando un ramo si spostavano anche elementi che non c'entravano;
- alcune cose utili mancavano del tutto.

Ora la tela funziona così:
- **le linee non si attorcigliano più:** ogni linea parte dal lato del riquadro rivolto verso l'altro, sopra, sotto, a destra o a sinistra, e si aggiorna anche mentre si trascina;
- **nulla si sposta da solo:** alla prima modifica le posizioni che si vedono vengono fissate, quindi staccare un ramo o aggiungere un elemento non muove gli altri;
- **i riquadri si ingrandiscono:** si tirano dagli angoli, il testo ha quattro grandezze e si può mettere in grassetto, corsivo o sottolineato;
- **colori:** sei colori pronti, per scegliere in fretta, più 🎨 per qualunque altro colore e ✕ per toglierlo;
- **testo senza riquadro:** con "＋ Testo libero" si scrive direttamente sulla tela, senza rettangolo intorno; un riquadro già esistente diventa solo testo con la forma "Solo testo";
- **elenchi puntati e numerati** dentro i riquadri e nella pagina: un pulsante trasforma ogni riga in una voce (e la ritrasforma in testo normale), Invio aggiunge la voce successiva e Invio su una voce vuota chiude l'elenco. Gli elenchi restano testo normale, quindi si vedono uguali anche in Word e in stampa;
- **il testo dentro i riquadri** si può allineare a sinistra, al centro o a destra, ingrandire o rimpicciolire due pixel alla volta (la misura si vede accanto ai pulsanti) e colorare, indipendentemente dal colore del riquadro;
- **sfondo a scelta:** il colore di sfondo del foglio o della tela si sceglie dalla barra in alto e resta anche quando si stampa o si scarica in Word o come immagine;
- **selezione multipla anche sul tablet:** con il pulsante "Seleziona più elementi" ogni tocco aggiunge o toglie un elemento, e trascinando sul vuoto si disegna un rettangolo che li prende tutti. Su PC funziona anche Ctrl+clic. Colori, stili, dimensioni ed eliminazione valgono per tutti gli elementi selezionati;
- **la barra dei comandi è sopra la tela**, così non copre più lo schema;
- **frecce nei file scaricati:** nelle immagini e nei PDF le linee e le frecce sparivano, perché la libreria che crea l'immagine non leggeva i colori che React Flow dà alle linee tramite il foglio di stile. Ora ogni linea ha il suo colore scritto addosso, e nei file compaiono anche le etichette delle frecce e le punte. L'abbiamo verificato esportando davvero una mappa di prova con Chrome;
- **stampa e PDF delle mappe:** prima si stampava solo la parte di tela inquadrata sullo schermo, spostata di lato. Ora "Stampa o salva come PDF" crea un'immagine di tutta la mappa con le proporzioni di un foglio A4 orizzontale, la centra, e chiede al browser un foglio orizzontale. Il foglio esce sempre in una sola pagina, senza dover scegliere "1 pagina" nelle impostazioni di stampa. Le pagine di testo si stampano come prima, in verticale;
- **collegare due elementi col dito:** si tocca un elemento, compaiono i pallini sui suoi lati, si parte da un pallino e si trascina il dito fino all'altro elemento (non serve centrare il pallino di arrivo, basta lasciare vicino). C'è anche il pulsante "↗ Collega": si tocca il primo elemento e poi il secondo;
- **frecce e rami personalizzabili:** toccando una freccia o un ramo compaiono i comandi per la linea (piena, tratteggiata, a puntini), lo spessore, il colore, la punta (nessuna, alla fine, ai due capi) e, per le frecce, l'etichetta. "Normale" riporta tutto com'era.

## 8. Aggiornamento: mappe ordinate come quelle dello studente

Confrontando la mappa generata con quella vera dell'amica di Valentina si vedeva una differenza netta. La sua è ordinata con precisione:
- il titolo al centro;
- i rami divisi in parti quasi uguali tra destra e sinistra;
- le voci di ogni ramo incolonnate accanto al ramo;
- un colore per ramo, con le voci dello stesso colore più chiaro.

Quella dell'app aveva i rami sparsi a raggiera e colori a caso.

Abbiamo lavorato su due livelli.

Il primo è un **nuovo modo di disporre le mappe**, la "mappa bilanciata", che fa proprio quello che fa lei, e due pulsanti sulla tela:
- **"✦ Sistema la mappa"** ridispone tutto in modo ordinato e centrato, misurando la grandezza vera di ogni riquadro, così niente si sovrappone. Si può usare in qualunque momento, anche dopo aver spostato le cose a mano;
- **"🎨 Colori per ramo"** dà a ogni ramo un colore deciso e alle sue voci lo stesso colore più chiaro.

Il secondo è che **l'app impara la disposizione dai suoi schemi**. Quando legge le immagini delle mappe caricate, oltre ai testi si fa descrivere anche come sono disposti gli elementi:
- la forma della disposizione (due lati bilanciati, raggiera, albero, linea del tempo, libera);
- se c'è un colore per ramo;
- se il titolo ha un riquadro;
- la forma dei riquadri.

Non si tratta di coordinate esatte, che non si possono copiare da una mappa all'altra perché i contenuti cambiano: sono le regole con cui lo studente organizza lo spazio. L'app conta quante volte compare ciascuna regola e usa la più frequente. Quando genera uno schema di quel tipo lo dispone, lo colora e imposta il titolo come fa lui. Uno studente che dispone gli elementi in modo libero avrà invece la disposizione "libera".

Alla prima prova "✦ Sistema la mappa" ha messo in colonna, sotto il titolo, tutti gli elementi che erano stati staccati dai loro rami: li trattava come tanti centri diversi. Ora la mappa ha sempre un solo centro, cioè l'elemento con più voci sotto di sé. Un pezzo staccato va vicino all'elemento a cui è collegato da una freccia; se non ha frecce, diventa un ramo del centro. I dati non cambiano: è solo il modo di disporli.

Una seconda prova ha mostrato un altro caso. Elio ha tolto il riquadro del titolo centrale, l'ha riscritto come testo libero e l'ha ricollegato ai rami con delle frecce. Per l'app, però, le frecce non sono rami: "Sistema la mappa" vedeva quattro pezzi separati più un testo, e sceglieva come centro il pezzo più grande. Ora il centro è l'elemento collegato con frecce al maggior numero di pezzi staccati, quindi il titolo torna in mezzo. In più:
- toccando una freccia si può **trasformarla in ramo**, e toccando un ramo **trasformarlo in freccia**;
- un riquadro si trasforma in **testo libero** con un pulsante, e il testo libero torna riquadro allo stesso modo.

Per ora l'app impara la disposizione solo dagli schemi caricati come immagini. Impararla anche dalle correzioni (lo studente sposta i riquadri e preme "Salva e insegna") è il passo successivo, insieme a misure più fini per chi dispone in modo libero: per provarle serve uno studente che lavori così.

---

# Parte B — Dettaglio tecnico (Elio e Massimo)

## B.1 Correzioni

| Problema | Causa | Correzione |
| :--- | :--- | :--- |
| "Backend non raggiungibile" con il backend acceso | Vite era partito sulla porta 5174 (la 5173 era occupata) e il CORS accettava solo 5173/4173: la richiesta veniva eseguita, ma il browser scartava la risposta | `allow_origin_regex=r"http://(localhost\|127\.0\.0\.1):\d+"` in `app/main.py` |
| Testo fuori dalle schede di anteprima, Cornell che usciva dalla colonna | Rientri e TAB in `em`, colonne della griglia senza `minmax(0, …)` | Pagina con `container-type: inline-size`; carattere `clamp(0.8rem, 2.1·zoom cqw, 2.6rem)`, rientro `6cqw` per passo, `tab-size: 6cqw`; Cornell `grid-cols-[minmax(0,3fr)_minmax(0,7fr)]` |
| Foglio poco usato | Un solo `\t` tra i gruppi (vedi B.2) | Foglio `max-w-[64rem]` centrato, proporzioni da A4, zoom A−/A+ salvato in `localStorage` (con try/catch) |
| Righe non trascinabili | — | Maniglia ⠿ con pointer events (`touch-action: none`), selezione con clic/Maiusc/Ctrl, indicatore di destinazione, ricetta `moveLines(ids, before)`; ↑ ↓ e 🗑 agiscono sulla selezione |
| Parole del PDF non selezionabili | Soglia fissa `gap > 1,8 × altezza` e scarto dei paragrafi sotto i 25 caratteri | `pdf-extractor.ts`: interlinea tipica della pagina (`mostFrequent` dei salti) × 1,4; si scartano solo i frammenti senza lettere (`/\p{L}/u`) |
| Barra di selezione sempre sopra il PDF | `sticky` senza condizioni | Nascosta scorrendo verso il basso, mostrata tornando su; "Seleziona tutto il PDF"; tolto `MAX_PARAGRAPHS`; avviso se le parole superano 4.000 (`WORDS_PER_AI_CALL`) |
| "Suggerimenti, costruisco io" bloccata | Non indagata: nessuna chiamata è arrivata a Gemini | Pulsante disattivato ("presto"); il codice di `mode: "assist"` resta nel backend e nei test |
| Pallino doppio negli elenchi | Testo con "•" + marcatore del tipo | `TYPES_WITH_MARKERS` in `schema_builder.py` e `setSchemaType` nel frontend tolgono il pallino iniziale solo per `bullet_list` e `numbered_list` |

## B.2 Griglia dei TAB

Su "Schemi Ariosto", "Vuoto 2" e "Vuoto 1" l'inizio di ogni gruppo cade sulla griglia dei rientri (passo di 36 pt). La distanza in passi tra la fine di un gruppo e l'inizio del successivo è:

| Distanza in passi | 0 | 1 | 2 | 3 | 4 | 5+ |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Ariosto | 5 | 163 | 191 | 50 | 11 | 7 |
| Vuoto 2 | 16 | 258 | 345 | 93 | 26 | 32 |
| Vuoto 1 | 53 | 264 | 314 | 115 | 17 | 12 |

- `pdf_text.schema_layout` salva gli `spans` dei gruppi e calcola `tabs = max(1, ⌊(inizio−sinistra)/passo⌋ − ⌊(fine_precedente−sinistra)/passo⌋)`; `SchemaLine.text` scrive tanti `\t` quanti passi.
- Prompt: ogni TAB è un passo della stessa griglia del rientro.
- Frontend `tab-size` = passo del rientro; Word: rientro e TAB a 720 twip (36 pt), 16 fermi assoluti.
- **Gli archivi caricati prima di questa modifica hanno un solo `\t` tra i gruppi:** vanno cancellati e ricaricati.

## B.3 Fascicolo 3

| Fascicolo | Parole testo | Parole schema | Quota |
| :--- | ---: | ---: | ---: |
| Appunti1 | 13.410 | 2.358 | 17,6% |
| Appunti2 | 18.513 | 2.949 | 15,9% |
| Appunti3 | 3.681 | 790 | 21,5% |
| Appunti4 | 16.995 | 1.446 | 8,5% |
| Appunti5 | 22.553 | 1.505 | 6,7% |
| Appunti6 | 13.143 | 832 | 6,3% |
| Appunti7 | 11.408 | 1.167 | 10,2% |

(Parole di schema dopo l'allineamento, da `experiments/out/dataset.json`.)

- "Vuoto 9" (lo schema del fascicolo 3): 18 pagine, 817 parole, 373 righe, circa 45 parole per pagina.
- Il PDF generato dall'app è fatto di immagini, quindi non se ne possono contare le parole: il confronto tra 18 e 3 pagine non va fatto in pagine.
- La quantità arriva anche da `StyleStats.elementsPer100Words`, che il prompt passa esplicitamente. Un'eventuale scelta "più breve / più lungo" agirebbe moltiplicando questa misura.

## B.4 Conteggio dei costi

- `app/usage.py`: dopo ogni risposta, `_call_json` chiama `usage.record(model, response.usage_metadata)`. In uscita conta anche `thoughts_token_count`, perché i token di ragionamento si pagano come uscita.
- Il conteggio va in `backend/local_data/usage.csv` (fuori da git), con le colonne `time, request_id, operation, model, input_tokens, output_tokens`.
- Le route chiamano `usage.start(operazione)`. I nomi delle operazioni sono `genera_schema`, `anteprima`, `suggerimenti`, `analisi_stile`, `descrizione_stile` e `lettura_immagini`. Le chiamate di una stessa richiesta condividono il `request_id`.
- Il riepilogo si legge da `GET /api/usage` e da `scripts/usage_report.py`, che mostrano per ogni operazione richieste, chiamate, token medi e costo medio e totale.
- Prezzi: `PRICE_INPUT_PER_MILLION` e `PRICE_OUTPUT_PER_MILLION` in `.env`, in euro per milione di token. Se non sono impostati, il costo vale `None`: nessuna cifra inventata.
- Le prove fatte prima di questa modifica non sono registrate.

## B.5 Stato dei test

- `pytest`: 27 test. In più rispetto al documento precedente: pallino doppio, `\t` multipli da PDF, conteggio dei costi per operazione con e senza prezzi.
- `npm test`: 22 test, compreso `moveLines` con righe non vicine. `tsc -b` e `npm run build` senza errori.
- La prova manuale l'ha fatta Elio; in questa sessione il browser non era collegato.

## B.6 Da fare

1. Raccogliere il feedback di Maria e organizzare la sessione con lei (tempo, numero di correzioni con `CorrectionEntry`, utilità per lo studio).
2. Capire perché `mode: "assist"` si blocca prima di riattivarla: la richiesta non arriva a Gemini, quindi il problema è prima della chiamata o nel frontend.
3. Prova con gli schemi fatti di immagini (amica di Valentina) e verifica dei costi di `lettura_immagini`.
4. Eventuale scelta "più breve / più lungo" al momento della generazione.
5. Misura automatica della forma dello schema (parole per riga, quota rientrata, domande ogni 100 righe, passi tra i gruppi) da affiancare all'F1 in `experiments/`.

## B.7 Mappe e tela (aggiornamento)

- **Analisi delle mappe.**
  - `prompt_builder._examples_block` scrive "(tipo: Mappa mentale)" per ogni esempio; `recognized_types()` passa all'analisi il riepilogo "Mappa mentale [mind_map] in 6 schemi su 6", e il system prompt chiede di metterlo in cima e di leggere `padre` come ramo.
  - `stats.measure`: `indentedShare` e `maxIndent` contano solo il rientro esplicito (tipi testuali), non la profondità dei rami.
  - `examples.WHOLE_TEXT_MAX_WORDS = 4000`: con un testo caricato fino a questa lunghezza, ogni schema trascritto da immagine è abbinato al testo intero.
  - **Gli archivi caricati prima di questa modifica vanno ricaricati.**
- **Contratto.** `Look` acquista `size: "xl"`, `fontSize` (px, vince su `size`), `textColor`, `align`, `italic`, `underline`, `width`, `height`; `StudySchema` acquista `background`. Modificati `study_schema.py` e `study-schema.ts`.
- **Tela** (`CanvasEditor.tsx`, riscritto):
  - quattro `Handle` per nodo, `ConnectionMode.Loose`; `toEdges(schema, nodes)` sceglie `sourceHandle`/`targetHandle` con `facingSides`, calcolato sulle posizioni correnti;
  - tutte le modifiche passano da `edit()`, che applica prima `freezePositions(posizioni visibili)`;
  - `NodeResizer` salva `look.width/height`;
  - nuove ricette `setLookMany` (con `undefined` toglie la proprietà), `setBackground` e `removeElements`;
  - selezione multipla: `multiSelectionKeyCode` (Ctrl/Cmd/Maiusc); in modalità "Seleziona più elementi" `selectionOnDrag` e `panOnDrag=false`, e il tocco commuta la selezione partendo da quella precedente.
- **Frecce e rami.** `LinkLook` (`line`, `width`, `color`, `arrow`) in entrambi i contratti: su `SchemaLink.look` per le frecce, su `SchemaElement.branchLook` per il ramo che arriva all'elemento. Ricette `setLinkLook`/`setBranchLook` (`undefined` = valore normale); `edgeLook()` traduce in `strokeDasharray`, `strokeWidth`, `stroke`, `markerEnd`/`markerStart` (punta proporzionata allo spessore). I comandi stanno nella barra (`EdgeTools`). Collegamento col dito: pallini da 20 px visibili sull'elemento selezionato o in modalità "Collega", `connectionRadius={60}`.
- **Frecce nell'esportazione.** `html-to-image` non riporta i colori che React Flow assegna a linee ed etichette con le variabili CSS (`--xy-edge-stroke`): le linee risultavano invisibili e lo sfondo delle etichette nero. Ora `edgeLook()` scrive sempre `stroke` (grigio `#6b7280` se non scelto), `fill: none` e il colore della punta, e le etichette hanno `labelStyle`/`labelBgStyle` espliciti. Durante l'esportazione la classe `.exporting` nasconde pallini e maniglie. Verificato con Chrome senza finestra su una pagina di prova temporanea, poi rimossa.
- **Stampa delle mappe.** `CanvasExporter({ aspect })`: l'area dell'immagine si allarga o si alza fino a 297:200, la mappa viene centrata con `getViewportForBounds`, risoluzione fino a 3000 px. `EditorPage.printSchema` inserisce `@page { size: A4 landscape; margin: 8mm }`, mostra solo in stampa `<img>` con `object-contain` e nasconde la tela; tutto viene tolto su `afterprint`. Per evitare la seconda pagina bianca, durante la stampa viene aggiunto al `body` un foglio a parte (`#print-map`: titolo + immagine, alto 190 mm in flex con `object-fit: contain`) e la classe `printing-map` nasconde tutto il resto; il foglio viene tolto su `afterprint`. Verificato con `--print-to-pdf` di Chrome: 1 pagina A4 orizzontale anche con una pagina lunga sotto. Intestazioni e piè di pagina del browser (data, indirizzo) si tolgono dalle opzioni della finestra di stampa.
- **Sfondo.** Si sceglie nella barra di `EditorPage` (`Swatches`, `BACKGROUNDS`); vale per la pagina, la tela, il PNG (`backgroundColor`), il Word (`Document.background`) e la stampa (`print-color-adjust: exact`).
- **Test.** `pytest` 29 test (mappa nell'analisi e nelle misure; abbinamento al capitolo intero), `npm test` 26 test (aspetto multiplo, sfondo, posizioni fissate, aspetto di frecce e rami).

## B.8 Disposizione imparata

- **Contratto.**
  - `StudySchema.arrangement` (`balanced | radial | tree | right | timeline | cycle | free`), in Pydantic e Zod;
  - `StyleExample.layout` (`ExampleLayout`: `arrangement`, `colorRule` `per_branch | mixed | none`, `rootFramed`, `shape`);
  - `StyleStats.layout` (`LayoutStats` = valore più frequente di ogni regola + `observed`).
- **Lettura.** `TRANSCRIBE_RESPONSE` chiede per ogni immagine `disposizione` (`forma`, `colori`, `titolo_con_riquadro`, `riquadri`), con nomi italiani convertiti da `LAYOUT_FROM_PROMPT`, `COLORS_FROM_PROMPT` e `SHAPE_FROM_PROMPT`. È la stessa chiamata di prima, quindi nessun costo in più.
- **Generazione.** `schema_builder.apply_layout_style` agisce solo sui tipi a tela e solo se lo studente usa davvero quel tipo nei suoi esempi. Imposta `arrangement`, `color_by_branch` (`BRANCH_COLORS`, uguali nel frontend) e il titolo (senza riquadro: `shape none`, `xl`, grassetto); se la forma imparata non è il rettangolo, la applica anche agli altri elementi.
- **Frontend.**
  - `layout.ts`: `balanced()` divide i rami principali a destra finché quel lato arriva a metà dell'altezza totale, poi a sinistra; ogni ramo occupa una colonna alta quanto il suo sottoalbero. Le misure dei riquadri sono stimate dal testo, oppure misurate (`tidyLayout(…, sizes)`).
  - `mind_map` ora usa `balanced`; `canvasLayout(schema)` = `schema.arrangement ?? type.layout`.
  - "✦ Sistema la mappa" (`setPositions` + `fitView`) sostituisce "⟲ Riordina"; c'è anche "🎨 Colori per ramo" (`colorByBranch`).
- **Più radici.** `singleCenter()` sceglie come centro la radice collegata da frecce al maggior numero di altre radici e, a parità, quella con il sottoalbero più grande. Nuove ricette `linkToBranch` (rifiuta i giri, porta l'aspetto della freccia sul ramo) e `branchToLink`; nei comandi della linea "⑂ Trasforma in ramo" / "⇢ Trasforma in freccia"; nei comandi del riquadro "T Trasforma in testo" / "▭ Trasforma in riquadro" (`shape: none`). Prima versione di `singleCenter()`: (solo per `balanced` e `radial`, solo per disporre): il centro è la radice con il sottoalbero più grande; le altre radici vengono agganciate all'elemento della mappa principale collegato da una freccia (in entrambi i versi, anche a catena, senza creare cicli), altrimenti al centro. `computeLayout` e `tidyLayout` ricevono `schema.links`. Test dedicato in `schema.test.ts`.
- **Da sapere.** Gli esempi caricati prima di questa modifica non hanno `layout`: per imparare la disposizione vanno ricaricati.
- **Test.** `pytest` 30 (disposizione imparata → schema generato; nessun effetto su un tipo non usato); `npm test` 31 (rami divisi tra i due lati, voci incolonnate, colori per ramo).
