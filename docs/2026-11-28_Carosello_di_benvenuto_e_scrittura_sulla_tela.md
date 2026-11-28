# Il carosello di benvenuto, e la scrittura sulla tela che finalmente funziona

*28 novembre 2026. Modifica di Massimo.*

La **Parte A** è per tutto il gruppo; la **Parte B** è il dettaglio tecnico.

---

# Parte A — Cosa è cambiato, spiegato in modo semplice

## La pagina di benvenuto racconta il problema e l'app
La prima schermata della presentazione aveva solo il nome dell'app, una frase e "Inizia ora". Ora tra la frase e il pulsante c'è un **carosello di 9 slide**: due sul problema e sette su cosa fa l'app.

| # | Slide | Cosa si vede |
| :--- | :--- | :--- |
| 1 | *Il problema* — Ogni studente studia a modo suo | La galleria dei tipi di schema |
| 2 | *Il problema* — Fare lo schema è già studiare | Solo testo (i due riquadri con i numeri sono stati tolti su richiesta del gruppo) |
| 3 | Dal testo allo schema, in una chat | **Animazione**: si incolla un testo sulla fotosintesi, arriva la mappa |
| 4 | Impara dai tuoi schemi | Il caricamento delle coppie testo + schema |
| 5 | Si corregge con un clic | **Animazione**: si tocca un riquadro, "+", si scrive "Pianeti nani" |
| 6 | Più la usi, più ti somiglia | "Salva e insegna al mio stile" |
| 7 | 17 modi di fare uno schema | La scelta del tipo |
| 8 | Leggi come ti è più comodo | Sfondo, carattere, spaziatura |
| 9 | Tutto lo schermo per studiare | Una mappa a schermo intero |

Scelte fatte insieme:
- **Le immagini sono schermate vere dell'app**, con contenuti scolastici generici: fotosintesi, Sistema solare, ciclo dell'acqua. Lo schema della fotosintesi è stato **generato davvero** dall'AI (costo: pochi millesimi di euro). Non c'è nessun appunto né schema di studenti.
- **Si parla di "studenti universitari con DSA"**, senza nomi. I numeri della slide 2 vengono dagli schemi di una sola studentessa, quindi sono presentati come *"uno dei casi che abbiamo studiato"* e non come una regola valida per tutti.
- **Si muove solo a mano:** frecce, pallini, tasti ← → e scorrimento col dito. Non va avanti da solo, perché un testo che cambia mentre lo si legge è difficile da seguire per chi ha DSA.
- **Le animazioni** hanno "Pausa". Se è attivo "Riduci le animazioni", nell'app o nel sistema, partono ferme e mostrano l'ultimo fotogramma.
- **I video** non ci sono ancora, perché su questo computer non c'è un programma per registrarli, ma il carosello li sa già mostrare: partono solo con un clic e senza audio. Se Valentina o Davide registrano un video (.mp4 o .webm), basta metterlo in `frontend/public/benvenuto/` e aggiungere una riga in `frontend/src/data/welcome-slides.ts`.
- **I testi delle slide** stanno tutti in quel file e si possono cambiare senza toccare il resto.

## Il nome: marIA
Il gruppo ha scelto il nome **marIA**. Compare in alto a sinistra nella barra laterale, nella pagina di benvenuto, nel titolo della scheda del browser e come nome dell'app quando la si installa. Le schermate del carosello sono state rifatte, così mostrano il nome nuovo (slide 1, 3 e 6). Nel codice il nome sta in un solo punto: `frontend/src/domain/app-info.ts`.

## Tre difetti trovati preparando le immagini, e corretti
Preparando l'animazione del "+" si è visto che **scrivere nei riquadri della tela non funzionava bene**:
1. **Dopo il doppio clic** il riquadro si apriva, ma non si poteva scrivere finché non ci si cliccava di nuovo dentro.
2. **Mentre si scriveva**, a volte il riquadro si chiudeva da solo dopo una lettera.
3. **Scrivendo veloce, le lettere uscivano al contrario:** "Clorofilla" diventava "alliforolC".

Ora si scrive subito e normalmente, sia dopo il doppio clic sia nel riquadro nuovo creato con "+". Un test automatico che falliva da prima del 28/11 descriveva proprio il punto 3, e adesso passa.

Infine, nella **chat**: quando arrivava lo schema, la scheda con "Apri e modifica" restava nascosta sotto la casella di testo. Ora la pagina scorre fino a mostrarla.

---

# Parte B — Dettaglio tecnico

## Carosello
- `src/data/welcome-slides.ts` contiene `WELCOME_SLIDES`. Per ogni slide: `section` (`problema` o `app`), `title`, `text` e `media`, che può essere:
  - `image`;
  - `animation`: WebP animato più `still`, l'immagine ferma;
  - `video`;
  - `figures`: numeri grandi in HTML.
- `src/components/onboarding/WelcomeCarousel.tsx`:
  - accessibilità: `aria-roledescription="carosello"`, slide con `role="group"` e `aria-label="n di N: titolo"` (`aria-live="polite"`), pallini con nome;
  - movimento: tasti ← →, scorrimento col dito oltre 50 px (`touch-action: pan-y`);
  - `useReducedMotion` combina `settings.reduceMotion` e `prefers-reduced-motion`;
  - percorsi delle immagini: `import.meta.env.BASE_URL` + il percorso.
- `OnboardingPage.Welcome`: titolo e frase più compatti, poi carosello e "Inizia ora". A 1280×800 tutto sta nello schermo senza scorrere.
- Immagini in `frontend/public/benvenuto/` (circa 500 KB in tutto, WebP larghe 1100 px). `vite.config.ts` aggiunge `webp` a `globPatterns`, così si vedono anche offline.
- **Come sono state fatte** (strumenti fuori dal progetto, non dipendenze dell'app):
  - schermate con Chrome headless (puppeteer-core) sulla build di sviluppo con il backend locale;
  - conversione a WebP e WebP animato con Pillow.
  
  Per rifarle quando l'interfaccia cambia, conviene ripetere lo stesso percorso: presentazione → materia "Biologia" → chat con "Prova con: Fotosintesi" → editor → "+" → "Salva e insegna" → schermo intero.

## Scrittura sulla tela
1. **`CanvasEditor` / sincronizzazione dei riquadri.** A ogni modifica `toNodes` ricrea i riquadri senza `measured`. React Flow mette `visibility: hidden` sui riquadri senza misure finché non li rimisura, e il riquadro in cui si scrive perdeva il fuoco: `onBlur` chiudeva la scrittura. Ora l'effetto di sincronizzazione **conserva `measured`** dai riquadri precedenti. In più non c'è più lo sfarfallio a ogni modifica.
2. **`CanvasEditor` / `ElementNodeView`.** La casella di scrittura ha `key="scrittura"`. Senza `key`, React riusava il `RichLine` del testo normale e l'`autoFocus` (che parte solo al montaggio) non partiva mai dopo il doppio clic.
3. **`RichLine` / fuoco.** `autoFocus` riprova al tick successivo se il fuoco è finito altrove. Il "+" non prende il fuoco (`onMouseDown` preventDefault).
4. **`RichLine` / testi in ritardo.** La casella ricorda i testi che ha mandato con `onChange` mentre ha il fuoco (`typed`). Se arriva come prop un testo già superato, non ridisegna, perché il cursore tornerebbe indietro. Se entro 300 ms non arriva il testo nuovo, era un cambio vero (Annulla) e si mostra.
   - Test: `rich-line.test.tsx` (quello che falliva) più un test nuovo per Annulla.

## Chat
`ChatPage`: dopo un cambio di stato dei messaggi si scorre in fondo subito, poi di nuovo a 400 e 1200 ms, perché l'anteprima dello schema si disegna un attimo dopo e allunga la scheda.

## Test
`components/onboarding/__tests__/welcome-carousel.test.tsx`:
- navigazione con frecce, pallini e tastiera, e ritorno alla prima slide;
- nessun avanzamento automatico;
- pausa dell'animazione;
- con "Riduci le animazioni" l'animazione parte ferma;
- ogni immagine ha un testo alternativo.

In tutto 111 test, tutti verdi. Pagina di benvenuto controllata in Chrome a 1280 px e 390 px: nessuna immagine rotta, niente scorrimento orizzontale.
