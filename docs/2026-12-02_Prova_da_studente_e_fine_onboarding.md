# Una prova "da studente" dell'app, e tre correzioni che ne sono uscite

*2 dicembre 2026. Modifica di Elio (con Claude Code).*

La **Parte A** è per tutto il gruppo; la **Parte B** è il dettaglio tecnico.

---

# Parte A — Cosa è cambiato, spiegato in modo semplice

## La prova
L'app è stata usata dall'inizio alla fine **come la userebbe uno studente nuovo**: benvenuto, caricamento delle coppie, analisi dello stile, scelta del tipo, primo schema, correzione e "Salva e insegna". I casi erano due:

| Caso | Cosa è stato caricato | Testo nuovo (mai visto dall'app) |
| :--- | :--- | :--- |
| **Studentessa degli schemi a mano** | 3 coppie: testo in PDF + **foto** dello schema sul quaderno | un capitolo di storia |
| **Maria** | 3 coppie: testo in PDF + schema in **PDF** | una lezione di letteratura tedesca, incollata come testo (come preferisce lei) |

Nessun appunto o schema è stato copiato nel repository.

## Cosa ha funzionato bene
- **La descrizione dello stile è precisa in entrambi i casi.** Per la studentessa degli schemi a mano: titoli in maiuscolo, frasi intere copiate dal testo, frecce e trattini. Per Maria: 2–3 parole per riga, gruppi separati da TAB, parole prese dal testo. Sono le stesse cose che si vedono negli schemi veri.
- **Gli schemi sui testi nuovi sono credibili.** Quello per la studentessa degli schemi a mano assomiglia al suo quaderno (titolo maiuscolo, paragrafi lunghi con `->`). Quello di Maria è telegrafico, con i TAB, e molte parole coincidono con quelle che lei aveva scelto davvero per lo stesso testo.
- **"Salva e insegna" conta bene le modifiche** (righe cambiate, aggiunte, tolte).
- **Tempi:** circa 45 secondi per uno schema; circa 40 secondi per ogni foto di schema a mano (l'app avvisa che con le foto ci vogliono minuti). I PDF con testo si leggono in pochi secondi, senza AI.
- **Nessun errore** nella console del browser durante tutta la prova.

## I tre problemi corretti oggi
1. **L'onboarding si fermava a metà.** Dopo aver caricato le coppie (*"il passo più importante"*) il pulsante "Inizia a studiare" portava in chat. Lì comparivano l'avviso *"manca l'analisi"* e una guida che chiedeva di caricare 3–5 schemi, cioè quello che lo studente aveva appena fatto. Intanto il tipo di schema era "Elenco puntato", scelto da nessuno.
   **Ora** il pulsante si chiama **"✦ Analizza il mio stile"**: avvia subito l'analisi e porta in «I miei stili», dove compaiono la descrizione e il tipo consigliato. "Salta per ora" porta ancora in chat. Anche il primo passo della guida rapida è stato riscritto: *"Il tuo stile è qui"*.
2. **La frase sulla privacy non era vera.** Diceva *"I file restano nel browser"*, ma per leggerli i file vengono mandati al nostro server, e il loro contenuto arriva all'AI (Google Gemini) quando si analizza lo stile o si genera uno schema. Ora dice:
   > *I file si salvano solo nel tuo browser. Per leggerli passano dal nostro server, che non ne tiene copia, e il loro contenuto arriva all'AI (Google Gemini).*

   Nella "Selezione avanzata" dei PDF la frase ora è *"Il PDF resta sul tuo dispositivo: all'AI arriva solo il testo che scegli"*. Lì è vero: il PDF si legge nel browser.
3. **Singolare e plurale.** Comparivano frasi come *"1 pezzi di schema"* e *"1 tolte"*. Ora l'app scrive "1 pezzo", "1 coppia", "1 aggiunta".

## Cosa resta aperto (non corretto oggi)
- **Il tipo consigliato per la studentessa degli schemi a mano era "Albero gerarchico"**, ma l'anteprima aveva un testo minuscolo e non assomigliava al suo quaderno. "Pagina a rientri" era molto più fedele. È un caso solo: prima di cambiare il modo in cui l'app sceglie il tipo va **misurato** su più studenti, non corretto a occhio.
- **La materia non viene riconosciuta.** Il carosello dice *"marIA riconosce la materia"*, ma nella prova entrambi gli schemi sono rimasti "Senza materia". O si corregge l'app, o si corregge la frase.
- **Lo stato dello stile** resta "Da analizzare" anche ad analisi finita, finché non si sceglie il tipo.
- **Icone della barra del testo** (⇹, ☑, ▯): si capiscono solo passandoci sopra col mouse, cosa che su tablet non si può fare. "☑" (seleziona tutto) sta accanto al cestino ed è facile sbagliare.
- **Nello schema generato per Maria non c'erano domande tra parentesi**, mentre nel suo schema vero dello stesso testo ce ne sono parecchie. È un solo schema, quindi non è una misura.
- **Costi in euro:** il backend conta i token di ogni chiamata, ma in `backend/.env` mancano i prezzi (`PRICE_INPUT_PER_MILLION`, `PRICE_OUTPUT_PER_MILLION`), quindi `/api/usage` non sa dire quanto si è speso. La prova ha usato 10 chiamate (circa 59.000 token in ingresso e 22.000 in uscita).

---

# Parte B — Dettaglio tecnico

## Come è stata fatta la prova
- L'estensione Claude in Chrome non era collegata, quindi è stato usato `google-chrome --headless=new --remote-debugging-port=9333` (già installato in WSL) con `playwright-core` installato in una cartella temporanea fuori dal repository, collegandosi con `chromium.connectOverCDP`. Profilo di Chrome separato e temporaneo: nessun dato nel browser di Elio.
- Frontend su `127.0.0.1:5173`, backend su `:8000` con `gemini-3.7-flash`.
- Fascicoli tenuti da parte: `Appunti4` per la studentessa degli schemi a mano (esempi da `Appunti1–3`) e `Appunti7` per Maria (esempi da `Appunti1`, `Appunti2`, `Appunti5`).

## Fine dell'onboarding (`components/onboarding/OnboardingPage.tsx`)
- `ExamplesStep` riceve `onSkip` e `onAnalyze` al posto del solo `onFinish`.
- `analyzeAndFinish()` legge il profilo attivo **da Dexie** (`styleProfileRepository.getActive()`, così contiene gli `uploadedExamples` appena salvati da `readPair`), chiama `startAnalysis(profile)` di `useStyleAnalysis` senza aspettarlo, imposta `onboardingDone: true` e naviga a `{ page: 'style' }`.
- `StyleAnalysisProvider` è in `main.tsx` e avvolge anche la pagina di benvenuto: `StylePage` trova il lavoro in corso e mostra "Sto analizzando…" e poi il risultato, come quando si clicca "Analizza ora" dalla chat.
- `components/common/FirstTimeTour.tsx`: cambiati titolo e testo del passo 1.

## Testi sulla privacy
- `OnboardingPage.tsx` (riquadro 3), `components/style/ExamplesPage.tsx` (intestazione), `components/pdf/PdfImporter.tsx` (zona di caricamento).
- Verificato nel codice: le coppie passano da `learnFromFiles` (`POST /api/learn-from-files`, `FormData` con i file); la "Selezione avanzata" usa `services/pdf-extractor` (`pdfjs-dist`, nel browser) e manda solo il testo scelto.

## Singolare e plurale
- Nuovo `services/plural.ts`: `plural(n, singolare, plurale)` → `"1 pezzo"`, `"3 pezzi"`.
- Usato in `OnboardingPage.tsx`, `ExamplesPage.tsx`, `StylePage.tsx` e nel messaggio di "Salva e insegna" in `components/editor/EditorPage.tsx`. Due frasi con l'articolo (*"il pezzo era"* / *"i N pezzi erano"*) sono scritte per esteso.

## Test
- `services/__tests__/plural.test.ts` (nuovo).
- `components/onboarding/__tests__/onboarding.test.tsx`: aggiornato il nome del pulsante e aggiunto un test che, con `learnFromFiles` e `analyzeStyle` finti (`vi.mock` di `api/backend-client`), carica una coppia, controlla *"1 pezzo di schema aggiunto"*, clicca "Analizza il mio stile" e verifica che l'analisi parta e che l'indirizzo diventi `#/style`.
- `npm test` in `frontend/`: **145 test passati** (erano 143). `npx tsc -b` senza errori.

## Cosa non è stato verificato
- Il nuovo testo del messaggio di "Salva e insegna" non è stato rivisto nel browser (solo test della funzione e typecheck).
- Nessuna prova su Chrome "vero", tablet o tocco. In Chrome headless quasi ogni parola dell'editor era sottolineata in rosso, probabilmente per il dizionario inglese: da controllare su un Chrome in italiano.
- Non è stato controllato che la generazione successiva a "Salva e insegna" migliori davvero, né l'editor a tela, la modalità offline e i file scaricati.
