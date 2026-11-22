# La presentazione iniziale (onboarding)

*22 novembre 2026. Modifica di Massimo, dal progetto grafico di Valentina e Davide ([`Progetto_UI_DSA.pdf`](Progetto_UI_DSA.pdf)).*

La **Parte A** è per tutto il gruppo; la **Parte B** è il dettaglio tecnico.

---

# Parte A — Cosa è cambiato, spiegato in modo semplice

## Cosa vede chi apre l'app per la prima volta
Prima l'app si apriva direttamente sulla libreria, vuota, e lo studente doveva capire da solo dove regolare la lettura e dove insegnare il suo stile. Ora c'è una **presentazione in quattro schermate**, come nel progetto grafico:

1. **Benvenuto:** il nome dell'app, la frase «I tuoi appunti, organizzati a modo tuo» e il pulsante **Inizia ora**.
2. **Comfort di lettura (1 di 3):** lo studente sceglie sfondo, carattere e spaziatura, e vede subito il cambiamento su un testo di prova sulla fotosintesi.
3. **Il tuo modo di imparare (2 di 3):** compaiono **tutti i 17 tipi di schema**, ciascuno con il suo esempio disegnato, e lo studente sceglie quello più vicino al suo modo di studiare.
4. **Insegna all'app il tuo stile (3 di 3):** si caricano una o più coppie *testo di partenza + schema già fatto*. Ogni coppia viene letta appena ha entrambi i file. Chi non ha ancora schemi pronti, o non vuole caricarli adesso, preme **Salta per ora**.

Ogni scelta si salva subito e si può cambiare dopo: la lettura nella pagina **Lettura**, il tipo e gli schemi in **Il mio stile**. Dalla pagina **Lettura**, il pulsante **Rivedi la presentazione iniziale** la fa ripartire.

**Chi usava già l'app non la vede.** Se sul dispositivo ci sono già schemi o uno stile allenato (per esempio Maria o Elio), l'app considera la presentazione già fatta.

## Le differenze rispetto al disegno, e perché
- **Tutti i 17 tipi invece di 3.** L'app non deve spingere nessuno verso un unico stile; lo studente vede tutte le possibilità.
- **Quattro sfondi invece di tre.** I tre colori del disegno hanno preso il posto dei tre colori dell'app più vicini: *Crema* al posto di crema, *Bianco morbido* al posto di chiaro, *Notte* al posto di scuro. **Azzurro tenue** è rimasto com'era. I nuovi colori valgono in tutta l'app.
- **Quattro caratteri.** Sono quelli che l'app aveva già (Lexend, Atkinson Hyperlegible, OpenDyslexic, Verdana/Arial), descritti con parole semplici: *Scorrevole*, *Alta leggibilità*, *Pensato per la dislessia*, *Lineare classico*. Open Sans non è stato aggiunto; OpenDyslexic è stato tenuto perché nessun carattere va bene per tutti.
- **Il pulsante "Salta per ora"** nell'ultima schermata non era nel disegno. Serve a chi non ha schemi pronti e a quando il server è spento o "addormentato".
- **"nome app"** è diventato *Schemi DSA*, il nome che l'app aveva già. Va deciso insieme se tenerlo.
- **La dimensione del testo** non è nel disegno: resta nella pagina *Lettura*.

## Cosa resta da fare
- Decidere il nome definitivo dell'app.
- Far provare la presentazione a uno studente che non conosce l'app e annotare dove si blocca.
- Decidere se portare in tutta l'app anche lo stile grafico del disegno (palette verde scuro, caratteri dei titoli).

---

# Parte B — Dettaglio tecnico

## File
- `frontend/src/components/onboarding/OnboardingPage.tsx`: le quattro schermate (`Welcome`, `ReadingStep`, `TypeStep`, `ExamplesStep` con `PairCard` e `DropZone`). Usa i token del tema, quindi la schermata 1 mostra subito lo sfondo scelto.
- `frontend/src/services/onboarding.ts`: `isExistingUser(schemaCount, profile)`, vero se ci sono schemi, esempi, schemi caricati, indicazioni o correzioni.
- `App.tsx`: all'avvio, dopo il caricamento delle preferenze, se `onboardingDone` è falso o segna la presentazione come fatta (utente esistente) o porta a `#/benvenuto`. La presentazione è mostrata a tutto schermo, senza `AppLayout`.
- `AppSettings.onboardingDone` (default `false`). Nessuna modifica allo schema di Dexie.
- Rotta `{ page: 'onboarding' }` ↔ `#/benvenuto`.
- `SettingsPage`: pulsante "Rivedi la presentazione iniziale". "Ripristina impostazioni iniziali" non azzera `onboardingDone`.
- `TypeGallery.LazyPreview` è esportato e riusato per le anteprime dei 17 tipi.

## Comportamento
- Schermata 2: la scelta salva subito `schemaType` nel profilo attivo.
- Schermata 3: ogni coppia completa chiama `learnFromFiles`; le coppie si leggono **una alla volta** (coda di promesse) e gli esempi si uniscono a `profile.uploadedExamples` con `mergeExamples`. Gli errori restano sulla coppia, con "Riprova". Mentre una coppia è in lettura i pulsanti per uscire sono spenti, così un errore non va perso. Senza backend configurato le caselle sono spente e resta solo "Salta per ora".

## Colori (`index.css`, `settings.ts`, `index.html`, `vite.config.ts`)
Abbinamento 1 a 1 che rende minima la distanza RGB complessiva:

| Tema (`value`) | Prima | Dopo | Nome |
| :--- | :--- | :--- | :--- |
| `crema` | `#f7f2e7` | `#f3efe5` | Crema |
| `chiaro` | `#f3f4f6` | `#fafafa` | Bianco morbido |
| `scuro` | `#1d1f22` | `#1e1e24` | Notte |
| `azzurro` | `#e6f0f5` | invariato | Azzurro tenue |

Cambia solo `--paper` (lo sfondo); gli altri token di ogni tema sono invariati. I `value` non cambiano, quindi le preferenze salvate restano valide. Anche `theme-color` della PWA è ora `#f3efe5`.

## Correzione in `useSettings`
`updateSettings` salvava la copia in memoria delle preferenze, che non conosce `activeStyleProfileId` scritto da `styleProfileRepository`: cambiare una preferenza poteva cancellare il profilo attivo. Il problema c'era già prima (nuovo studente in *Il mio stile*, poi cambio del carattere in *Lettura*); la presentazione lo rendeva sistematico. Ora ogni modifica si salva da sola sopra quello che c'è in IndexedDB, in ordine. Le modifiche fatte prima che le preferenze siano lette vengono riapplicate sopra quelle caricate. `SettingsContext` espone anche `loaded`.

## Test
`components/onboarding/__tests__/onboarding.test.tsx`: chi deve vedere la presentazione, la rotta, e il percorso completo (sfondo applicato, 17 tipi, tipo salvato nel profilo, "Salta per ora", profilo attivo conservato). Percorso controllato anche nel browser con la build di produzione, a 1440 px e a 390 px, senza scorrimento orizzontale.
