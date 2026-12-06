# Esperimenti sui dati reali di una studentessa con DSA

I dati sono gli schemi veri di una studentessa universitaria con DSA (il "caso studio"), tenuti fuori dal repository.

Domanda: **quanto ci si avvicina alle scelte della studentessa, e con quale metodo?**

Il compito misurato è uno solo: dato un brano dei suoi appunti, decidere quali parole lei terrebbe nello schema. È un compito ben definito perché circa il 92% delle parole dei suoi schemi compare identico nel testo.

## Dati
- 7 fascicoli reali (testo originale + schema), letti da una cartella locale. **I PDF e i file in `out/` non vanno su git.**
- **Fascicoli tenuti da parte:** `Appunti3` (musica) e `Appunti7` (letteratura tedesca), 66 brani da circa 250 parole. Nessun metodo li vede mentre impara.
- **Fascicoli per imparare:** gli altri 5 (375 brani). Qui la studentessa tiene il 9,4% delle parole.

Le etichette ("questa parola è nello schema") si ottengono allineando schema e testo con `app/text/alignment.py`.

## Risultati (12 novembre 2026)

| Metodo | Precisione | Richiamo | F1 | Parole tenute |
| :--- | ---: | ---: | ---: | ---: |
| 1. Casuale, stessa quantità della studentessa | 0,11 | 0,10 | 0,10 | 10% |
| 2. Grammatica: toglie articoli, preposizioni, ausiliari… (spaCy) | 0,17 | 0,92 | 0,28 | 59% |
| 3. Solo nomi, nomi propri, numeri (spaCy) | 0,22 | 0,66 | 0,33 | 32% |
| 4. Classificatore sulle singole parole (regressione logistica) | 0,23 | 0,72 | 0,35 | 33% |
| 5. LLM senza esempi (`gemini-3.7-flash`) | 0,39 | 0,37 | **0,38** | 10% |
| 5. LLM con 3 esempi della studentessa | 0,52 | 0,19 | 0,28 | 4% |
| 5. LLM con 10 esempi della studentessa | 0,47 | 0,26 | 0,34 | 6% |
| 5. LLM con 30 esempi della studentessa | 0,42 | 0,35 | **0,38** | 9% |

Nei brani di prova la studentessa tiene il 10,6% delle parole. Costo delle 12 richieste con esempi: 0,11 €.

*Precisione*: delle parole proposte, quante le avrebbe tenute anche la studentessa. *Richiamo*: delle parole tenute dalla studentessa, quante sono state proposte. *F1*: sintesi delle due (1 = identico alle sue scelte).

### Cosa si può dire
- **Lo "svuotamento sintattico" non descrive lo stile della studentessa.** Tiene il 59% delle parole contro il suo 10%, e meno di una su cinque è tra quelle che lei avrebbe scelto.
- **Guardare la singola parola non basta.** Anche un classificatore addestrato sui suoi fascicoli si ferma a F1 0,35 e tiene il triplo delle parole.
- **Un LLM senza alcun esempio fa già meglio di tutti i metodi precedenti**, e alla quantità giusta: quasi 4 parole proposte su 10 sono quelle scelte dalla studentessa.

### Gli esempi della studentessa non hanno migliorato la scelta delle parole
È il risultato più importante, ed è contrario all'ipotesi di partenza.
- **Con 30 esempi il risultato è uguale a quello senza esempi**: differenza di F1 +0,006, con intervallo al 95% da −0,014 a +0,024 (ricampionamento sui 66 brani).
- **Quello che l'LLM copia dagli esempi è la quantità.** I 3 esempi estratti a caso venivano da fascicoli in cui la studentessa tiene il 3% delle parole, e l'LLM ne ha tenute il 4%. Con 10 e 30 esempi (8,7% e 8,8%) è risalito al 6% e al 9%. La curva che sale da 0,28 a 0,38 è questo effetto, non un apprendimento di *quali* parole scegliere.
- **La quantità cambia molto da un fascicolo all'altro** (dal 4% al 16%), quindi esempi presi da altre materie possono dare l'indicazione sbagliata.
- **Le parole su cui le due versioni concordano sono le più affidabili**: 950 parole proposte sia senza esempi sia con 30, giuste nel 48% dei casi, contro il 22–26% di quelle proposte da una sola delle due.

### Limiti di questa misura
- **Un solo modello, una sola estrazione casuale degli esempi, 66 brani.**
- **Esempi presi a caso da altre materie.** Non abbiamo ancora provato esempi dello stesso fascicolo (cioè le correzioni appena fatte), né esempi scelti per somiglianza.
- **Etichette imperfette.** L'allineamento ritrova dal 67% all'86% delle parole di schema, quindi alcune parole giuste risultano sbagliate e l'F1 è sottostimato per tutti i metodi.
- **Nessun riferimento umano.** Non sappiamo quanto la studentessa sarebbe coerente con se stessa rifacendo lo stesso schema.
- **F1 non è utilità.** Se uno schema più vicino al suo le serva davvero di più lo può dire solo lei, provandolo.

## Prove d'uso dell'app (12 novembre 2026)

Non sono esperimenti misurati come quello sopra: sono prove fatte da Elio usando l'app come farebbe la studentessa, con esempi caricati dall'app e generazione su fascicoli tenuti da parte (1–5 → 7 e 6; poi 1, 2, 5, 6, 7 → 3 e 4; poi di nuovo 1–5 → 7, dopo le correzioni). Due fatti misurati sui PDF:

- **I gruppi di parole stanno sulla griglia dei rientri.** In "Schemi Ariosto", "Vuoto 1" e "Vuoto 2" l'inizio di ogni gruppo cade sulla stessa griglia di 36 punti dei rientri, quasi sempre a 1–3 passi dal gruppo precedente. Ora l'estrazione conta i passi e li scrive come TAB.
- **La quantità tenuta cambia molto tra fascicoli:** dal 6,3% (Tasso) al 21,5% (musica) delle parole del testo. Nel fascicolo di musica il suo schema è di 18 pagine ma di sole 817 parole (circa 45 per pagina); l'app, guidata dalla media degli altri fascicoli (circa 11%), ha proposto uno schema più breve.

## Come ripetere

```bash
cd backend/experiments
pip install -r requirements.txt
python build_dataset.py "/percorso/appunti"           # etichette reali -> out/dataset.json
python run_baselines.py                               # metodi 1-4
EXPERIMENT_MODEL=gemini-3.7-flash python run_llm.py   # metodo 5 (riprende da dove si era fermato)
```

I numeri finiscono in `out/results.json`.

## Nota sull'API
Sul **piano gratuito** la chiave ha circa 20 richieste al giorno per modello (contano anche quelle andate in timeout): per questo `run_llm.py` manda 17 brani per richiesta e salva ogni risposta in `out/llm_cache.json`. Con la fatturazione attiva il limite sparisce e l'esperimento completo costa pochi centesimi.

## Prossimi esperimenti utili
1. **Esempi dallo stesso fascicolo.** Usare i primi brani di un fascicolo di prova come esempi e misurare i successivi. Simula l'uso reale (lo studente corregge l'inizio del capitolo, il resto migliora?) ed è il caso in cui quantità e materia coincidono.
2. **Esempi scelti per somiglianza** con il brano, invece che a caso.
3. **Tenere solo le parole su cui più proposte concordano**, per vedere quanto sale la precisione.
4. **Un modello più capace**, per capire se il limite è il modello o il compito.
5. **Far valutare alla studentessa due proposte alla cieca.**
