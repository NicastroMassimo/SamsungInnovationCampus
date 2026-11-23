# La chat per creare gli schemi e le materie

*22 novembre 2026. Modifica di Massimo, dal progetto grafico [`Progetto_UI_DSA-1.pdf`](Progetto_UI_DSA-1.pdf).*

La **Parte A** è per tutto il gruppo; la **Parte B** è il dettaglio tecnico.

---

# Parte A — Cosa è cambiato, spiegato in modo semplice

## La pagina principale è una chat
Aprendo l'app si arriva a una pagina simile a una chat, con la domanda **«Quale documento schematizziamo?»**. In basso c'è una casella in cui lo studente:
- **incolla un testo** (appunti, una sbobina) oppure **allega un PDF** con "Allega file" o trascinandolo sulla casella;
- sceglie **la materia** in cui salvare lo schema;
- sceglie **il suo modello**, cioè il suo stile (utile se sullo stesso dispositivo lavorano più studenti);
- preme la freccia, oppure **Ctrl+Invio**. Invio da solo va a capo, perché si scrivono testi lunghi.

Ogni richiesta diventa **uno schema**. Nella conversazione compare una scheda con il titolo, il tipo, la materia, un'anteprima e il pulsante **«Apri e modifica»**. Lo schema si corregge poi nell'editor esattamente come prima. Abbiamo scelto apposta di non farlo modificare con altri messaggi alla chat ("più corto", "aggiungi le date"): lo studente lo corregge a mano, ed è così che l'app impara il suo stile.

I pulsanti **«Prova con: Fotosintesi clorofilliana»** e **«Prova con: Memoria di lavoro»** riempiono la casella con un testo di prova. Sono testi scolastici scritti da noi, non appunti di uno studente.

**Il PDF si usa sempre per intero.** Chi vuole scegliere pagine, paragrafi o parole chiave usa **«Selezione avanzata»**: è la vecchia pagina "Nuovo schema", che è rimasta (con la correzione ortografica mentre si scrive e la suddivisione in sezioni).

**Se qualcosa non va, l'app lo dice.** Se il server è spento o l'AI non risponde, la scheda spiega il motivo e offre **«Riprova»** o **«Costruiscilo a mano»**: uno schema vuoto con il testo originale accanto, da costruire cliccando sulle parole.

## Le materie
A sinistra c'è una **barra laterale**, uguale in tutte le pagine:
- **Nuovo schema:** torna alla chat e ricomincia la conversazione (gli schemi già creati restano);
- **Materie:** le cartelle dello studente. Con **«+ Nuova»** se ne crea una; il pallino colorato accanto al nome si clicca per cambiare colore (5 colori del disegno). **Tutte le materie** mostra tutti gli schemi; **Senza materia** compare se ci sono schemi non ancora messi in una cartella;
- **Mappe recenti:** gli ultimi cinque schemi aperti o modificati;
- **Impostazioni e stile:** si apre e porta a **Il mio stile** e **Lettura**.

Aprendo una materia si vedono i suoi schemi, con **«Nuovo schema in questa materia»** (apre la chat con la materia già scelta), **Rinomina** ed **Elimina**. Eliminare una materia **non cancella i suoi schemi**: passano in "Senza materia". Ogni schema si può spostare in un'altra materia dal menu "Materia", sia nell'elenco sia nella barra dell'editor.

In alto, **☰** nasconde o mostra la barra laterale (sul computer lascia più spazio allo schema; sul telefono la apre sopra la pagina, con un pulsante ✕ per chiuderla) e **«Rivedi setup»** fa ripartire la presentazione iniziale.

**Gli schemi già salvati non cambiano:** si trovano in "Senza materia" e si possono spostare quando si vuole.

## Differenze rispetto al disegno
- La casella non accetta **"descrivi l'argomento"**: l'app fa schemi a partire da un testo, non inventa il contenuto. Il testo d'aiuto è stato cambiato.
- Il nome dell'app resta *Schemi DSA* finché il gruppo non sceglie quello definitivo.

## Cosa resta da fare
- Far provare la chat a Maria, che preferisce incollare il testo, e chiederle se le manca la correzione mentre scrive (c'è solo nella "Selezione avanzata").
- Decidere se la conversazione deve restare anche dopo aver chiuso la pagina (ora gli schemi restano, la conversazione no).

---

# Parte B — Dettaglio tecnico

## Dati (solo nel browser, nessuna modifica al contratto `StudySchema`)
- `domain/subject.ts`: `Subject { id, name, color, createdAt }`, `SUBJECT_COLORS`, `NO_SUBJECT`, `nextSubjectColor`.
- `repositories/db.ts`: **versione 3** di Dexie, che aggiunge la tabella `subjects` e l'indice `subjectId` su `schemas`. Nessun dato viene modificato.
- `SchemaRecord.subjectId?`: la materia sta nel record salvato, non nello schema; il backend non la vede. `schemaRepository.create(schema, origin, subjectId?)` e `setSubject(id, subjectId)`. `saveCurrent` usa `update`, quindi l'autosalvataggio non perde la materia.
- `repositories/subject-repository.ts`: `delete` toglie `subjectId` dagli schemi e cancella la materia nella stessa transazione.
- `AppSettings.lastSubjectId`: la materia proposta per i nuovi schemi (chat, selezione avanzata, "Nuovo schema in questa materia").

## Rotte (`useHashRoute.ts`)
| Rotta | Hash |
| :--- | :--- |
| `chat` (pagina principale) | `#/` |
| `library` | `#/materie`, `#/materie/<id>`, `#/materie/senza-materia` |
| `import` (selezione avanzata) | `#/import` |

Le altre rotte non cambiano. La presentazione iniziale ora finisce nella chat.

## Chat
- `services/chat-request.ts`:
  - `paragraphsFromText` divide il testo in paragrafi dove c'è una riga vuota;
  - `titleFor` sceglie il titolo: il testo scritto accanto al PDF, il nome del file, la prima riga breve o le prime 6 parole;
  - `SAMPLE_TEXTS` contiene i testi di prova.
- `hooks/useChat.tsx` (`ChatProvider` in `main.tsx`, sopra le pagine):
  - i messaggi stanno in memoria;
  - le richieste si eseguono una alla volta;
  - un PDF viene letto con `extractPdfText`, salvato tra i documenti (quindi il testo originale compare accanto nell'editor) e usato per intero;
  - poi `generateSchema` con il profilo scelto e il suo `schemaType`, e `schemaRepository.create(schema, 'ai', subjectId)`;
  - `buildByHand` usa `createManualSchema` ed è disponibile solo se il testo è già stato letto.
- `components/chat/ChatPage.tsx`: stato vuoto, conversazione e casella. Sul telefono la casella sta in fondo alla conversazione; da `sm` in su è ancorata in basso. Dopo ogni messaggio la pagina scorre fino in fondo, sotto la casella.

## Struttura
- `components/layout/Sidebar.tsx` e `AppLayout.tsx` sostituiscono la vecchia barra in alto. ☰ nasconde la colonna su `lg`; sotto `lg` apre un pannello sopra la pagina, che si chiude con ✕ o con Esc.
- `components/common/SubjectPicker.tsx` è usato in chat, libreria, editor e selezione avanzata.
- `LibraryPage` riceve `subjectId`. La galleria dei tipi e "I miei PDF" compaiono solo in "Tutte le materie"; un JSON importato dentro una materia ci resta.

## Test
`components/chat/__tests__/chat.test.tsx` (backend finto):
- il testo diventa uno schema nella materia scelta, con il profilo attivo;
- senza server compare l'errore, l'AI non viene chiamata, e "Costruiscilo a mano" funziona;
- cancellare una materia non cancella i suoi schemi;
- materie nuove hanno colori diversi;
- rotte, paragrafi e titoli.

Percorso controllato anche nel browser con la build di produzione, a 1440 px e a 390 px: nuova materia, chat con la materia già scelta, errore senza server, "Costruiscilo a mano", editor nella materia giusta. Non è stata fatta una generazione vera con Gemini, per non spendere credito.
