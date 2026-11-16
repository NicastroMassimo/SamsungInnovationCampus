# I dati degli studenti restano nel browser (e il backend va su Render)

*15 novembre 2026 — modifica di Massimo, per poter pubblicare il backend online.*

La **Parte A** è per tutto il gruppo; la **Parte B** è il dettaglio tecnico.

---

# Parte A — Cosa è cambiato, spiegato in modo semplice

## Il problema
Il frontend è online su Vercel; per avere anche l'AI bisogna mettere online il backend, su Render. Il piano gratuito di Render però **cancella il disco del server a ogni riavvio**, e si riavvia spesso: a ogni aggiornamento del codice e ogni volta che "si sveglia" dopo 15 minuti di pausa.

Fino a ieri il backend teneva proprio lì, sul suo disco, gli schemi già fatti che lo studente carica in "Il mio stile" (per Maria, tutti i suoi fascicoli). Online sarebbero spariti di continuo, **senza che nessuno se ne accorgesse**: lo stile sarebbe sembrato lo stesso, ma le proposte dell'AI sarebbero peggiorate.

## La soluzione
Ora **tutto lo stile dello studente sta nel suo browser**, come già succedeva per gli schemi, i PDF e le correzioni:
- quando lo studente carica un testo e il suo schema, il server li legge, ricava i "pezzi di schema" e **li rimanda indietro senza tenerne copia**;
- il browser li aggiunge al profilo dello studente e li rimanda al server a ogni richiesta.

Il server non conserva più niente degli studenti. Questo è anche più coerente con l'idea dell'app: i dati sono dello studente e stanno sul suo dispositivo.

## Cosa cambia per chi usa l'app
Nella pagina **"Il mio stile"** ci sono due pulsanti nuovi:
- **Esporta questo stile**: scarica un file con tutto lo stile (tipo scelto, indicazioni, correzioni, schemi caricati);
- **Importa da file**: lo ricarica, per esempio su un altro computer o su un tablet.

Conviene esportare lo stile ogni tanto: se si cancellano i dati del sito o si cambia dispositivo, è l'unica copia.

**Per Elio:** gli schemi di Maria caricati finora sono ancora sul tuo computer, in `backend/local_data/examples/`. Il file si importa direttamente con "Importa da file", mentre è attivo lo stile di Maria.

---

# Parte B — Dettaglio tecnico

## Contratto dati
- `StyleProfile.uploadedExamples: list[StyleExample]` in `backend/app/schemas/style_dna.py` (default `[]`) e `uploadedExamples?: StyleExample[]` in `frontend/src/domain/style-dna.ts`. È facoltativo nel frontend: i profili già salvati in IndexedDB non lo hanno, e il codice usa `?? []`.
- `examples` resta quello delle correzioni, che hanno la precedenza in `choose_examples`.

## Backend
- `POST /api/learn-from-files`: niente più `styleProfileId`; la risposta contiene `examples` e non ha più `esempiTotaliDelloStile` né `misure`.
- Rimossi `GET /api/styles/{id}`, `DELETE /api/styles/{id}/examples` e l'archivio su disco (`load_local_examples`, `add_local_examples`, `clear_local_examples`).
- `all_examples` e `choose_examples` leggono `profile.uploadedExamples`. Nuovo `merge_examples` (salta i doppioni: stesso brano, stesso numero di elementi).
- Su disco resta solo `local_data/usage.csv`, che su Render gratuito si perde a ogni riavvio.
- `scripts/import_pair.py <file.json> testo.pdf schema...` scrive gli esempi in un file JSON (aggiungendoli se esiste già) da importare nell'app.
- Test: `test_learn_from_files_restituisce_gli_esempi_senza_salvare_niente`, `test_gli_esempi_caricati_arrivano_all_llm`, `test_merge_examples_non_duplica`; i test su anteprima, analisi e disposizione ora passano gli esempi nel profilo.

## Frontend
- `learnFromFiles(originalPdf, schemaFiles)` restituisce gli esempi; `StylePage` li unisce al profilo con `mergeExamples` e lo salva. "Cancella gli schemi caricati" svuota `uploadedExamples`.
- `services/profile-file.ts`: `exportProfile` e `parseProfileFile`, con controllo Zod. Un file con un **oggetto** è un profilo intero: se l'id c'è già, chiede conferma prima di sostituirlo. Un file con un **array** è un elenco di esempi, che si aggiungono allo stile attivo. Test in `services/__tests__/profile-file.test.ts`.

## Costi di questa scelta
- **Richieste più grandi:** ogni generazione, anteprima e analisi porta con sé tutti gli esempi. Si tratta di testo, al massimo qualche centinaio di KB. Anche la risposta di `/learn-from-correction` contiene il profilo intero.
- **Una sola copia dei dati:** sta in quel browser. Per questo c'è l'esportazione.

## Pubblicazione
`render.yaml` nella radice descrive il servizio (cartella `backend`, avvio con `uvicorn ... --port $PORT`, controllo su `/api/health`). `GEMINI_API_KEY` e `CORS_ORIGINS` si inseriscono nella dashboard (`sync: false`). Istruzioni nel README, sezione 1.4.
