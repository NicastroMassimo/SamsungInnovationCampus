# Comandi che compaiono quando servono, barre compatte e schermo intero

*28 novembre 2026. Modifica di Massimo, dalle immagini di riferimento in `ImagesInspiration/`.*

La **Parte A** è per tutto il gruppo; la **Parte B** è il dettaglio tecnico.

---

# Parte A — Cosa è cambiato, spiegato in modo semplice

## Le mappe: i comandi compaiono solo sul riquadro toccato
Prima, sopra ogni mappa c'era una barra di due o tre righe con tutti i comandi, anche quelli che in quel momento non servivano. Ora la tela è libera:
- **Toccando un riquadro**, sopra di lui compare una **barra piccola** con:
  - ✎ per scrivere;
  - il testo: carattere, grassetto, corsivo, sottolineato, dimensione ▾, allineamento ▾, colore ▾;
  - il colore del riquadro ▾ e la forma ▾;
  - la domanda (?);
  - **⋯** per i comandi più rari: elenco puntato e numerato, nuovo elemento accanto, attacca a un altro elemento, stacca dal ramo, collega a un altro elemento;
  - 🗑 per eliminare.
  
  Se si selezionano più riquadri, la barra vale per tutti.
- **Ai due lati del riquadro** compaiono due **"+"**: ognuno crea un nuovo ramo da quella parte, già pronto per scrivere, sotto i rami che ci sono già.
- **In basso sulla tela** c'è una barra piccola con:
  - zoom − e +, e ⤢ per vedere tutta la mappa;
  - annulla e ripristina;
  - **＋ Aggiungi** (riquadro, testo libero, immagine);
  - **Aa** per il testo di tutta la mappa, quando non è selezionato niente;
  - **⋯** (collega due elementi, selezione multipla, seleziona tutti, sistema la mappa, colori per ramo).
- Quando la tela aspetta un tocco (per esempio dopo "Collega"), in alto compare un'indicazione, con ✕ per annullare.
- Toccando una **freccia o un ramo**, i suoi comandi (etichetta, linea e spessore, punta, colore) compaiono in alto, anche loro compatti.

**I colori si scelgono da una tendina:** sul pulsante si vede il colore attuale; aprendolo ci sono i colori pronti, "Altro colore" (🎨) e "Normale".

## Pagina a rientri, elenchi e tabelle: la barra resta, ma più piccola
Per chi scrive testo la barra serve sempre, quindi resta visibile, ma occupa molto meno spazio:
- i comandi della riga sono icone (＋ ⇤ ⇥ ⇹ (?) T • 1. ↑ ↓ 🖼 ☑ 🗑); passando sopra con il mouse se ne legge il nome;
- il formato del testo sta nella stessa barra, con dimensione, allineamento e colore in tendina.

Lo stesso vale per la barra dello schema (tipo, materia, sfondo, ...): lo sfondo ora si sceglie da una tendina.

## Schermo intero
C'era già e prende davvero tutto lo schermo del dispositivo. Ora, sulle mappe, a schermo intero si vede **solo la tela**, con:
- in alto a sinistra **←** e il titolo;
- in alto a destra lo stato del salvataggio, il testo originale (◧), **Scarica** ed **Esci**;
- la barra piccola in basso e quella sopra il riquadro toccato.

Sulle pagine e sulle tabelle le stesse due "pillole" stanno in una riga in alto, con annulla e ripristina. Si esce con **Esci**, con **←** o con **Esc**.

## Da provare
- Far provare a Maria (pagina a rientri) e all'amica di Valentina (mappe) le nuove barre: sono più chiare o mancano comandi che usavano?
- Su tablet: i "+" e le tendine si prendono bene con il dito?

---

# Parte B — Dettaglio tecnico

## `components/editors/controls.tsx`
Le tendine sono implementate qui:
- **`Dropdown`**:
  - il pannello si apre sotto il pulsante, oppure sopra con `up`;
  - si chiude con un clic fuori o con Esc;
  - `children` può essere una funzione `(close) => …`;
  - il pulsante non ruba il fuoco (`onMouseDown` preventDefault), così il formato può valere per le lettere selezionate.
- **`MenuItem`**: una voce della tendina.
- **`ColorMenu`**: colori pronti, `ColorPicker` e "Normale" (`onPick(undefined)`).
- **`SizeMenu`**: A− / A+ più le misure 12–48 px.
- **`AlignMenu`**: i tre allineamenti.

`TextFormatBar` ora è compatta. `FormatTool` è esportato. Nel menu del carattere, l'opzione vuota si chiama "Normale".

## `CanvasEditor.tsx`
- La vecchia barra sopra la tela è sostituita da `NodeToolbar` di `@xyflow/react`, con `nodeId={selectedIds}`, visibile solo con una selezione e fuori dalle modalità "collega" e "attacca".
  - Il suo allineamento (`toolbarAlign`) si calcola dalla posizione sullo schermo dell'elemento (`useViewport`): `start` vicino al bordo sinistro, `end` vicino al destro, così la barra non esce dalla tela.
  - Il `role="toolbar"` fa sì che usare la barra non chiuda la scrittura nel riquadro (`RichLine` onBlur).
- **I "+":**
  - stanno in `ElementNodeView`, solo per l'unico elemento selezionato e non mentre si scrive;
  - chiamano `CanvasActions.addBeside` → `addNew(id, false, side)`, attraverso `addNewRef`, perché `addNew` è definita dopo il caso "solo lettura";
  - hanno la classe `canvas-plus`, nascosta nelle esportazioni da `.exporting` in `index.css`.
- `addNew` mette il nuovo elemento a destra o a sinistra del genitore, sotto i rami già presenti da quella parte.
- Un riquadro appena creato si apre per scrivere: il riferimento `justCreated` evita che la scrittura si chiuda prima che il riquadro risulti selezionato. Prima la scrittura si chiudeva subito anche con "＋ Ramo".
- La barra in basso, il suggerimento della modalità e `EdgeTools` (ora compatto) sono posizionati in `absolute` dentro il contenitore della tela (`relative`). I `Controls` di React Flow sono stati tolti.
- Nuova prop `history` (annulla/ripristina), passata da `EditorPage` attraverso `SchemaView`.

## `EditorPage.tsx`
- Fuori dallo schermo intero, l'altezza della tela è `max(26rem, calc(100vh - 19rem))`, così la barra in basso si vede senza scorrere la pagina.
- Sulle mappe annulla e ripristina stanno solo sulla tela.
- A schermo intero il contenitore è `fixed inset-0`. Le "pillole" stanno sopra la tela (mappe) o in una riga in alto (pagine e tabelle), e la tela usa `height: 100%`. Il testo originale si può mostrare in una colonna.
- `useFullScreen` non cambia: chiede lo schermo intero vero del browser, e se il browser non lo permette copre la finestra.

## `TextEditor.tsx` e `TableEditor.tsx`
Pulsanti a icona (le etichette `aria-label` e `title` restano quelle di prima, quindi i test e i lettori di schermo non cambiano) e `TextFormatBar` nella stessa barra.

## Test
- `components/editors/__tests__/compact-controls.test.tsx`: tendina dei colori (apre, sceglie, "Normale", Esc chiude), tendina della dimensione.
- La tela è stata controllata in Chrome con la build di produzione:
  - riquadro selezionato, con barra e "+";
  - tendina dei colori;
  - nuovo ramo con "+", che si apre per scrivere;
  - barra vicino al bordo destro;
  - schermo intero;
  - pagina a rientri.
- `rich-line.test.tsx › il testo in ritardo non riporta indietro il cursore` falliva già prima di questa modifica e non è stato toccato.
