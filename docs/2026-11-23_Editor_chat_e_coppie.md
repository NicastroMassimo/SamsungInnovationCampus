# Editor, chat salvata e coppie caricate

*23 novembre 2026. Sette problemi trovati da Elio provando l'app dopo il rifacimento dell'interfaccia del 22/11.*

La **Parte A** è per tutto il gruppo; la **Parte B** è il dettaglio tecnico.

---

# Parte A — Cosa è cambiato, spiegato in modo semplice

## 1. La spaziatura si regola davvero con la barra
Nella presentazione iniziale (e nella pagina **Lettura**) la barra "Ritmo di lettura" aveva solo tre posizioni. Ora scorre davvero, da 0 a 100: a ogni posizione lettere, parole e righe si allargano o si stringono **insieme e in proporzione**. Sotto restano i tre nomi di riferimento (*Compatta*, *Bilanciata*, *Ampia*), che si possono anche cliccare, e i valori esatti (interlinea e spazio tra le lettere). Gli estremi sono quelli di prima: chi aveva scelto "Ampia" ritrova la stessa spaziatura (al centro della barra).

## 2. La pagina a rientri non esce più dal foglio
Con rientri molto profondi il testo finiva oltre il bordo del foglio, con le lettere una sotto l'altra. Ora, se le righe più rientrate andrebbero oltre il 60% della larghezza, **il passo di tutta la pagina si restringe in proporzione**: chi sta più a destra di chi resta uguale, cambia solo la scala. In più ogni riga lascia sempre al testo almeno un quarto del foglio, e una parola troppo lunga va a capo invece di uscire.

## 3. Il formato vale per tutto lo schema, se non si seleziona niente
Nella barra "Testo" (carattere, grassetto, dimensione, colore…):
- **senza selezionare niente**, il formato vale per **tutto lo schema**: si sceglie un carattere e cambiano tutte le parole;
- con **alcune righe** selezionate (maniglia ⠿, o il nuovo pulsante **☑ Tutte**) vale per quelle righe; nelle mappe, per i riquadri selezionati;
- con **una parola o alcune lettere** selezionate, solo per quelle.
Sotto la barra una frase dice sempre a cosa si applicherà. A− / A+ su più righe fanno crescere ognuna dalla sua dimensione, così i titoli restano più grandi del resto. Vale per la pagina, le mappe e le tabelle.

## 4 e 7. La chat resta dopo un ricaricamento, e si può cancellare
Le conversazioni ora sono **salvate nel browser**. Ognuna ha il suo indirizzo, quindi ricaricando la pagina si ritrova la stessa conversazione. Nella barra laterale c'è la sezione **Conversazioni**, con le ultime cinque (e "Mostra tutte"): un clic la riapre, **🗑** la cancella dopo una conferma. **Cancellare una conversazione non cancella gli schemi** che ha creato: restano nelle materie. "Nuovo schema" apre una conversazione nuova, e le precedenti restano.

Se la pagina viene ricaricata mentre uno schema è in preparazione, la richiesta non si perde in silenzio: compare il messaggio «La pagina è stata ricaricata prima che lo schema fosse pronto» con **Riprova**. La scheda di ogni schema nella conversazione mostra lo schema **com'è ora**, con le correzioni fatte nell'editor; se lo schema è stato eliminato, lo dice.

## 5. Schermo intero nell'editor
In alto a destra nell'editor c'è **⛶ Schermo intero**: l'editor copre tutta la finestra (spariscono barra laterale e intestazione) e, dove il browser lo permette, anche lo schermo intero vero. Si esce con **✕ Esci da schermo intero**, sempre visibile in alto a destra, oppure con **Esc**. Vale per ogni tipo di schema; nelle mappe la tela prende quasi tutta l'altezza dello schermo.

## 6. La pagina "Appunti e schemi caricati"
In **Impostazioni e stile** c'è una pagina nuova che mostra le **coppie** caricate (appunti + lo schema che lo studente ne ha fatto), per lo stile scelto. Per ogni coppia si vedono i due file, che si possono **aprire**, e quanti pezzi di schema insegnano allo stile.

Per togliere qualcosa c'è **un solo pulsante, «Rimuovi…»**, che chiede: *Solo gli appunti*, *Solo lo schema* o *Entrambi*. La regola è semplice: **una coppia insegna solo quando è completa**. Se si toglie una parte, i pezzi di schema della coppia escono dallo stile e al posto della parte tolta compare la casella per caricarne una nuova; appena la coppia è di nuovo completa viene riletta. Da qui si aggiungono anche le coppie nuove: è **l'unico posto** dove si caricano e si tolgono. In «Il mio stile» il punto 1 mostra solo quante coppie ci sono e il pulsante per andare in questa pagina; da qui «Torna a "Il mio stile" per analizzarli» riporta all'analisi. La presentazione iniziale resta come prima (le coppie caricate lì compaiono comunque in questa pagina).

I file restano solo nel browser, come il resto dei dati degli studenti. Le coppie caricate **prima di oggi** non hanno i file salvati: compaiono come «N pezzi di schema caricati in precedenza», e si possono togliere con un pulsante.

## 8. Il tipo giusto è evidenziato tra le proposte
Dopo «Analizza i miei schemi», tra i tre tipi proposti quello che l'AI riconosce come **il tipo che lo studente usa già** è evidenziato: bordo e sfondo nel colore dell'app, l'etichetta **«✓ È il tuo tipo di schema»**, un alone che pulsa due volte e poi si ferma, e il pulsante **«Scelgo questo (consigliato)»** pieno, mentre gli altri pulsanti diventano chiari. Se nessun tipo è proprio uguale ma il primo gli somiglia, l'etichetta dice **«★ Il più vicino ai tuoi schemi»**. Se l'AI non trova somiglianze chiare, non evidenzia niente. Le altre proposte restano tutte sceglibili. Con "Riduci le animazioni" l'alone non c'è. Molti studenti non sanno come si chiama il loro tipo di schema: così sanno di quale fidarsi.

## Cosa resta da fare
- Far provare a Maria il formato "su tutto lo schema" e lo schermo intero, e chiederle se le serve una scorciatoia per uscire diversa da Esc (sul tablet non c'è).
- Controllare con dati veri se servono davvero rientri così profondi o se il modello li esagera (lo schema della prova aveva righe con più di 16 passi di rientro).
- Esportando lo stile ("Esporta questo stile") i file delle coppie non vengono copiati: sull'altro dispositivo gli esempi ci sono, i file no.

---

# Parte B — Dettaglio tecnico

## Spaziatura (`domain/settings.ts`)
- `AppSettings.spacing` (tre preset) è diventato `spacingLevel: number` (0–100, default 50).
- `spacingFor(level)` interpola linearmente tra `{letter 0, word 0, line 1.5}` e `{letter 0.06em, word 0.24em, line 1.9}`: i vecchi preset sono esattamente 0, 50 e 100. `spacingName(level)` restituisce il punto di riferimento più vicino.
- `DexieSettingsRepository.get` converte le preferenze salvate prima (`spacing: 'standard' | 'ampia' | 'molto_ampia'` → `LEGACY_SPACING`) e toglie il campo vecchio.
- Componente unico `components/common/SpacingSlider.tsx`, usato in `OnboardingPage` e `SettingsPage`.

## Rientri (`components/editors/TextEditor.tsx`)
- `indentStep(elements)`: passo = 6 cqw, oppure `60 / rientro massimo` se il rientro più profondo supererebbe 60 cqw. Lo stesso passo vale per `tab-size`, per le graffe e per Cornell.
- `indentStyle` usa `min(passi × passo cqw, 75cqw − 2rem)` e le righe hanno `overflow-wrap: anywhere`.
- Word (`services/export.ts`) non cambia: lì il programma manda a capo da sé.

## Formato su tutto lo schema
- `TextEditor`: `formatTargets` = righe selezionate con la maniglia, altrimenti tutte le righe (non le immagini); `part` (lettere selezionate) ha la precedenza. Nuovo pulsante "☑ Tutte" che seleziona tutte le righe.
- `CanvasEditor`: la riga "Testo" è sempre visibile; senza selezione vale per tutti gli elementi (`textIds`). Elenco puntato/numerato e la riga "Riquadro" restano solo per la selezione.
- `TableEditor`: senza lettere selezionate vale per tutte le celle.
- `controls.tsx`: `stepFontSizes(ids, delta)` e la prop `onStepSize` di `TextFormatBar` (A− / A+ relativi per ogni elemento). `setLookMany` già toglieva dai pezzi (`marks`) i formati dati all'elemento intero.

## Schermo intero (`components/editor/EditorPage.tsx`)
- `useFullScreen()`: l'editor diventa `fixed inset-0 z-40` con scorrimento proprio (le barre `sticky` continuano a funzionare) e prova `document.documentElement.requestFullscreen()`; se il browser non lo permette resta la copertura della finestra.
- Si esce con il pulsante, con Esc (gestito da noi se non c'è lo schermo intero vero, dal browser altrimenti: `fullscreenchange` riallinea lo stato) e lasciando l'editor.
- La tela riceve `canvasHeight = calc(100vh − 12rem)`.

## Conversazioni (`domain/conversation.ts`, `repositories/conversation-repository.ts`, `hooks/useChat.tsx`)
- Dexie **versione 4**: tabella `conversations` (`id, updatedAt`). Nessun dato esistente viene toccato. Non entra in `StudySchema` e non va al backend.
- `Conversation { id, title, createdAt, updatedAt, messages }`. La risposta dell'app conserva `schemaId` (non lo schema intero): `ChatPage` legge lo schema da `schemaRepository`, quindi l'anteprima è aggiornata e uno schema eliminato si riconosce (`null`).
- IndexedDB è la fonte di verità: `ChatPage` usa `useLiveQuery`, `useChat` scrive con `append` e `patchMessage` (`modify` in transazione: due aggiornamenti vicini non si cancellano). Le richieste restano in coda una alla volta nel provider, quindi continuano anche cambiando pagina o conversazione.
- Il PDF allegato resta nel messaggio solo finché non è letto; poi resta `prepared` (testo e `sourceDocumentId`). Se un PDF non è più disponibile, `prepare` lo dice invece di usare il solo titolo.
- All'avvio `markInterrupted()` trasforma le risposte rimaste `working` in errori (`INTERRUPTED`), con "Riprova" (che riusa `prepared` se c'è).
- "Costruiscilo a mano" ora aggiorna anche la risposta (`status: 'done'`, `schemaId`).
- Rotte: `{ page: 'chat'; conversationId? }` ↔ `#/` e `#/chat/<id>`. Il primo messaggio di una conversazione nuova porta a `#/chat/<id>`. L'intestazione mostra il titolo della conversazione.
- `Sidebar`: sezione "Conversazioni" (ultime 5, "Mostra tutte"), 🗑 con `window.confirm`; se si cancella quella aperta si torna a `#/`. `reset()` non esiste più.

## Coppie appunti + schema (`services/example-pairs.ts`, `components/style/ExamplesPage.tsx`)
- Dexie versione 4: tabella `examplePairs` (`id, profileId, createdAt`), `ExamplePairRecord { id, profileId, createdAt, source?: StoredFile, schema: StoredFile[] }`, con i file come `Blob`.
- `StyleExample.pairId?` aggiunto in `domain/style-dna.ts`, `backend/app/schemas/style_dna.py` (senza, Pydantic lo scarterebbe quando il profilo torna dal backend) e nello Zod di `services/profile-file.ts`. Non entra nei prompt.
- Servizio: `createPair`, `readPair` (chiama `learnFromFiles`, sostituisce gli esempi della coppia con quelli nuovi, `mergeExamples` evita i doppioni), `addPair`, `setPairPart`, `removeFromPair(id, 'source' | 'schema' | 'both')` (toglie sempre gli esempi della coppia; cancella la coppia se non resta nessun file), `examplesByPair` (conteggio dal profilo, quindi sempre coerente anche dopo un'importazione), `removeOlderExamples`, `removeAllPairs`.
- In `StylePage` la vecchia `UploadCard` (caricamento e "Cancella gli schemi caricati") è sostituita da `ExamplesSummary`: conteggio delle coppie e pulsante verso `#/esempi`. La presentazione iniziale usa il servizio, quindi anche le sue coppie compaiono nella pagina nuova. `DropZone` è passato in `components/common/DropZone.tsx`.
- Le misure dello stile (`measure`) si ricalcolano dal backend a ogni generazione: togliere una coppia ha effetto dalla generazione successiva.
- Rotta `{ page: 'examples' }` ↔ `#/esempi`; voce "Appunti e schemi caricati" in "Impostazioni e stile".

## Tipo consigliato nella scelta dello stile
- `ANALYZE_SYSTEM` / `ANALYZE_RESPONSE` (`prompt_builder.py`): ogni voce della classifica ha `somiglianza` = `uguale` | `simile` | `diversa`; il prompt chiede al massimo un `uguale`, solo se gli esempi lo mostrano chiaramente.
- `TypeProposal.match` (`same` | `similar` | `different`, facoltativo) in `style_dna.py` e in `AnalyzeStyleResponse` di `backend-client.ts`. `routes.analyze_style` garantisce un solo `same` (eventuali altri diventano `similar`). Nessuna soglia fissata a mano: il giudizio è dell'analisi.
- `StylePage.Proposals`: evidenzia il tipo `same`, altrimenti il primo della classifica se è `similar`. `PreviewCard` riceve `highlight` e usa la classe `.match-glow` (`index.css`, disattivata da "riduci animazioni" e da `prefers-reduced-motion`).
- Test: `test_analyze_dice_quale_tipo_e_uguale_ai_suoi_schemi`. Controllato nel browser con una risposta finta dell'analisi.

## Test
- `chat.test.tsx`: la conversazione resta dopo un "ricaricamento" (smontaggio e rimontaggio allo stesso indirizzo), una richiesta interrotta diventa errore e "Riprova" funziona, cancellare una conversazione non cancella gli schemi, rotte.
- `services/__tests__/example-pairs.test.ts` (backend finto): coppia nuova, togliere gli appunti e caricarne di nuovi, togliere tutta la coppia o l'ultima parte, esempi vecchi, lettura fallita.
- `services/__tests__/spacing-indent.test.ts`: interpolazione e nomi della spaziatura, passo dei rientri.
- `repositories.test.ts`: conversione delle preferenze con il vecchio preset.
- Totale: 91 test del frontend e 35 del backend passano; `npm run build` passa.

Controllato anche nel browser (Chrome headless, build di produzione, 1440 px, senza backend): barra a 73 → interlinea 1,79 e lettere +4,4%; schema di prova con rientri fino a 20 passi, nessuna riga fuori dal foglio; carattere cambiato su tutte le righe senza selezione; schermo intero aperto e chiuso con il pulsante e con Esc; conversazione ritrovata dopo un ricaricamento, con la richiesta interrotta segnata come errore; cancellazione dalla barra laterale (lo schema resta); coppie mostrate con i file, "Rimuovi… → Solo gli appunti" lascia lo schema e toglie gli esempi. **Non** è stata fatta una generazione vera con Gemini né una lettura vera di una coppia, per non spendere credito; non è stato provato su tablet.
