# La galleria dei tipi di schema e il tipo scelto una volta sola

*13 novembre 2026 — modifica chiesta da Elio dopo aver usato l'editor.*

La **Parte A** è per tutto il gruppo, in particolare per Davide e Valentina; la **Parte B** è il dettaglio tecnico per Elio e Massimo.

---

# Parte A — Cosa è cambiato, spiegato in modo semplice

## 1. Perché non mostrare più tutti i tipi nell'editor

Fino a ieri, in alto nella pagina dello schema c'era un menu a tendina con tutti i diciassette tipi di schema che l'app conosce: la pagina a rientri, gli elenchi, la mappa mentale, la linea del tempo, le tabelle e così via. Usando l'app, Elio si è accorto che quel menu era quasi sempre inutile. Quando uno studente ha configurato il suo stile, cioè quando ha caricato i suoi schemi e ha scelto il tipo che usa di solito, in pratica non cambia più tipo: Maria fa le sue pagine a rientri, l'amica di Valentina fa le sue mappe mentali, e ogni volta vedere un elenco di diciassette voci è solo una distrazione in più su uno schermo già pieno di comandi.

Adesso, sia nella pagina dello schema sia in "Nuovo schema", si vede soltanto il tipo che si sta usando, per esempio "⇥ Pagina a rientri", con accanto una piccola scritta **"Cambia"**. Solo se si preme "Cambia" compare il menu con tutti i tipi, per i casi particolari, per esempio quando per un capitolo di storia si vuole provare una linea del tempo. Cambiare tipo continua a non far perdere niente dello schema, come prima. L'elenco completo resta invece dove ha davvero senso, nella pagina "Il mio stile", dove lo studente sceglie il suo tipo una volta per tutte.

## 2. La galleria nella pagina iniziale

Per scegliere bene il proprio tipo bisogna però sapere come sono fatti, e un nome come "Lisca di pesce" o "Appunti Cornell" non dice molto a chi non li ha mai visti. Per questo nella pagina iniziale, sotto gli schemi salvati, c'è una nuova sezione chiamata **"I tipi di schema"**. Per ognuno dei diciassette tipi c'è una scheda con il nome, una frase che lo spiega e soprattutto un **esempio disegnato**, così lo studente vede subito, per esempio, che una mappa concettuale ha i concetti collegati da frecce con una parola sopra, mentre un albero gerarchico va dall'alto verso il basso.

Gli esempi parlano di argomenti di scuola qualunque, come il ciclo dell'acqua, la cellula, il Sistema solare o l'Unità d'Italia. Li abbiamo scritti noi e **non imitano lo stile di nessuno studente**: servono solo a far vedere la forma di ciascun tipo. Le immagini non sono fotografie preparate a parte: sono disegnate dagli stessi editor che lo studente usa per i suoi schemi, quindi mostrano esattamente quello che otterrà.

Ogni scheda ha anche il pulsante **"Prova a modificarlo"**, che mette una copia dell'esempio nella libreria e la apre, così lo studente può toccare con mano il tipo, spostare i riquadri o scrivere qualcosa, senza rovinare niente. Se lo studente ha già scelto il suo tipo nello stile, quella scheda è evidenziata con la scritta "il tuo tipo". Chi conosce già tutto può chiudere la sezione con "Nascondi", e l'app se lo ricorda la volta dopo.

## 3. Cosa resta da fare

- Far vedere la galleria a Maria e all'amica di Valentina e chiedere se gli esempi le aiutano a capire i tipi, o se qualche esempio va reso più chiaro.
- Decidere insieme se la galleria va anche nella pagina "Il mio stile", accanto alle tre proposte dell'AI.

---

# Parte B — Dettaglio tecnico (Elio e Massimo)

## B.1 Tipo dello schema senza elenco completo

- `components/editors/TypePicker.tsx`: nuovo `TypeChooser({value, onChange, id?, label?})`, che mostra icona e nome del tipo attuale e un pulsante "Cambia"/"Chiudi". Il menu `TypePicker` compare solo quando è aperto e si richiude dopo la scelta.
- Usato in `EditorPage` (al posto di `<label>Tipo <TypePicker/></label>`) e in `PdfImporter` (con `label="Tipo di schema"`). `StylePage` continua a usare `TypePicker`.

## B.2 Galleria

- **Esempi:** `data/demo/type-examples.ts` esporta `TYPE_EXAMPLES: Record<id, StudySchema>`, uno per ogni tipo del catalogo.
  - Gli helper sono `outline(prefix, nodes)` (elenco annidato → elementi con `parentId` e `indent`; "?" iniziale = domanda, "#" = titolo), `chain(ids, closed)` (frecce tra elementi consecutivi) e `table(rows)` (celle).
  - Mappa concettuale, diagramma di flusso (a serpentina su due righe), tela libera e Venn hanno posizioni date, così l'anteprima non è una fila lunghissima. Il Venn usa due cerchi semitrasparenti (`#rrggbb99`) con `width`/`height`.
- **Test:** `services/__tests__/type-examples.test.ts` controlla, per ogni tipo del catalogo, che ci sia un esempio di quel tipo, che rispetti il contratto Zod e che abbia id unici e genitori e frecce validi (17 casi).
- **`components/library/TypeGallery.tsx`**, inserita in `LibraryPage` prima de "I miei PDF":
  - le schede sono raggruppate con `catalogByFamily()`; il tipo del profilo attivo (`styleProfileRepository.getActive()`) viene evidenziato;
  - `LazyPreview` disegna l'anteprima solo quando entra nello schermo (`IntersectionObserver`, margine 200 px; senza observer la disegna subito). È `pointer-events: none` (solo da guardare) e ha `role="img"` con un'etichetta;
  - le tabelle si disegnano al 160% di larghezza e si rimpiccioliscono con `scale(0.625)`, altrimenti le colonne (`min-w-40`) escono dalla scheda;
  - "Prova a modificarlo" crea una copia con un nuovo id e origine `demo`;
  - aperta/chiusa è ricordato in `localStorage` (`type-gallery-open`), con try/catch.
- **`CanvasEditor`, vista di sola lettura:** `minZoom={0.05}` e `fitViewOptions={{padding: 0.08}}`. Prima React Flow non rimpiccioliva sotto 0,5, quindi le mappe larghe uscivano dal riquadro; il problema c'era anche nelle anteprime della pagina "Il mio stile".

## B.3 Verifiche

- `npm test`: 62 test (17 nuovi). `tsc -b` e `npm run build` senza errori.
- Controllo visivo con Chrome senza finestra sulla pagina iniziale: tutte le 17 anteprime sono visibili e stanno nella loro scheda.
- **Non fatto:** prova a mano di "Cambia" nell'editor e in "Nuovo schema". Nessun commit.
