# Creazione di una UI accessibile per utenti con dislessia o disturbi dell'apprendimento

Il seguente documento vorrà contenere linee guida da tenere a mente durante lo sviluppo di un'interfaccia utente adatta a persone DSA.
Si rimanda al documento "ricercaDSA.md" per capire pienamente le difficoltà affrontate dagli utenti DSA e come il nostro progetto intende compensare.\
Ogni scelta progettuale riguardante il front-end dovrà essere giustificata appellandosi a quanto scritto nelle linee guida.

>i capitoli saranno divisi per argomenti e verranno portati avanti in maneira parallela

## Linee Guida

### A cosa stare attenti?
Le linee guida nella progettazione di interfacce adatte per DSA sono numerose ma sono circoscrivibili da due importanti concetti:
- **Accessibilità Visiva** (livello percettivo):

    Riguarda la facilità con cui l'occhio riesce a **distinguere, isolare e tracciare** i singoli elementi grafici sulla pagina senza affaticamento o confusione ottica. Dipende da aspetti tipografici e spaziali (font, spaziatura, contrasto, allineamento, ecc..).

- **Accessibilità Cognitiva** (livello mentale):

    Riguarda la facilità con cui il cervello riesce a **comprendere, collegare e memorizzare** il significato delle informazioni senza sovraccaricarsi di lavoro. Dipende dalla struttura logica dei contenuti (gerarchia, sintesi, chiarezza dei nessi causali, suddivisione in blocchi).

Per il successo di un interfaccia inclusiva è necessario che vengano rispettati entrambi i criteri



### Standard tecnici
Questi documenti sono fondamentali per la corretta realizzazione dell'interfaccia.

- **W3C – [WCAG 2.1 / 2.2](https://www.w3.org/WAI/standards-guidelines/wcag/) (Web Content Accessibility Guidelines):**
  - Criterio 1.4.12 (Text Spacing): È il riferimento tecnico principale per la spaziatura. Stabilisce che nessun contenuto deve andare perso o sovrapporsialtezza riga almeno 1,5× il font, spazio tra paragrafi almeno 2×, spaziatura lettere almeno 0,12× e spaziatura parole almeno 0,16×.
  - Criterio 1.4.8 (Visual Presentation): Fornisce indicazioni su larghezza massima delle colonne (non oltre 80 caratteri), allineamento non giustificato, colori di sfondo e primo piano selezionabili dall'utente.

- **W3C COGA - [Making Content Usable for People with Cognitive and Learning Disabilities](https://www.w3.org/TR/coga-usable/#objective-5-help-users-focus=) (2021):**\
    Il documento fa da ponte tra accessibilità visiva e cognitiva, si tratta di un riferimento assoluto nel settore. Tra le linee guida in particolare richiamiamo:
  - **Obiettivo 3 (Use clear and understandable content)**: Usare strutture frasali semplici (forma attiva, soggetto-verbo-complemento), evitare doppie negazioni, esplicitare sempre gli acronimi e i termini tecnici con un glossario contestuale
  - **Obiettivo 5 (Help users focus):** Evitare interfacce sovraccariche, consentire la visualizzazione progressiva (progressive disclosure: mostrare un ramo della mappa o un paragrafo alla volta invece di tutto il documento insieme).
 In particolare di questo documento sarà molto importante la "Design Guide", al capitolo 4.


- **[ISO 21801-1](https://www.iso.org/standard/71711.html) - (Cognitive Accessibility – General Guidelines):**\
    Standard internazionale che definisce i requisiti di progettazione per ridurre la complessità cognitiva nei prodotti digitali (prevedibilità dell'interfaccia, supporto alla memoria, chiarezza semantica).

- **[ISO 24495-1](https://www.iso.org/standard/78907.html) - (Linee Guida sul Linguaggio Chiaro / Plain Language):**\
    Fornisce criteri oggettivi per verificare se un testo riassunto dall'AI è davvero comprensibile (es. lunghezza media delle frasi intorno alle 15–20 parole, un solo concetto principale per frase).

### Letteratura scientifica a supporto
Sono di seguito elencate alcune ricerche e teorie ben supportate nel campo, verranno indicate ogni qual volta una scelta progettuale verrà compiuta. Riguarderanno sia il tema dell'Accessibilità Cognitiva che di quella Visiva.

- **Zorzi et al (2012)**: [*Extra-large letter spacing improves reading in dyslexia*]((https://www.pnas.org/doi/10.1073/pnas.1205566109)):
    
    Aumentare la spaziatura tra le lettere migliora significativamente la velocità e l'accuratezza di lettura nei soggetti dislessici senza alcun addestramento preliminare, perché riduce l'interferenza percettiva tra lettere adiacenti (*Visual Crowding*)

- **Pelli & Tillman (2008)** – [*The uncrowded window of object recognition*](https://www.nature.com/articles/nn.2187):

    Conclusione simile allo studio visto sopra. Il principio de *crowding* vale sia per le lettere in un testo sia per i nodi e le frecce troppo ravvicinati in una mappa concettuale.

- **Rello & Baeza-Yates (2013 / 2016)** – [Good Fonts for Dyslexia](https://www.researchgate.net/publication/262320823_Good_fonts_for_dyslexia) e [The Effect of Font Type on Screen Readability by People with Dyslexia](https://dl.acm.org/doi/epdf/10.1145/2897736):

    Questi due studi dimostrano che i font sans-serif, roman (non corsivi) e proporzionali (come Helvetica, Courier, Arial, Verdana) riducono i tempi di fissazione oculare rispetto ai font serif o corsivi, e confermano che i font "dedicati" non offrono vantaggi statisticamente superiori ai migliori sans-serif standard.

- **Rello & Bigham (2017)** – [Good Background Colors for Readers: A Study of People with and without Dyslexia](https://dl.acm.org/doi/abs/10.1145/3132525.3132546):

    Analizza l'impatto dei colori dello sfondo sulla velocità di lettura su schermo, evidenziando come sfondi caldi e a bassa saturazione (es. tonalità pesca, crema o giallo tenue) riducano lo stress visivo rispetto al bianco puro, pur sottolineando l'importanza della personalizzazione individuale.

- **[Teoria del Carico Cognitivo](https://www.sciencedirect.com/science/article/abs/pii/0364021388900237) (John Sweller, 1988)**:
    La memoria di lavoro umana ha una capacità estremamente limitata. Il carico cognitivo (CLT) si divide in *intrinseco* (la difficoltà naturale dell'argomento universitario), *estraneo* (la fatica causata da come il materiale è presentato male: frasi contorte, layout confuso) e *pertinente* (lo sforzo utile per creare schemi mentali).
    Il nostro strumento compensativo non può ridurre la complessità intrinseca di un esame universitario, ma **deve azzerare il carico estraneo** per liberare risorse mentali da dedicare alla comprensione.

- **[Il magico numero sette più o meno due](https://psycnet.apa.org/record/1957-02914-001) e [Limiti della Memoria di Lavoro](https://www.cambridge.org/core/journals/behavioral-and-brain-sciences/article/magical-number-4-in-shortterm-memory-a-reconsideration-of-mental-storage-capacity/44023F1147D4A1D44BDC0AD226838496) (George Miller, 1956; Nelson Cowan, 2001)**:

    Il cervello elabora le informazioni raggruppandole in unità significative (chunk). Mentre Miller indicava $7 \pm 2$ elementi, gli studi più recenti di Cowan dimostrano che la capacità reale della memoria di lavoro attiva è di circa **4 elementi simultanei**. Dunque un riassunto o una mappa non deve mai presentare elenchi piatti troppo lunghi o ramificazioni con più di 4–5 sottonodi per livello

- **Teoria della Doppia Codifica (Allan Paivio & Jim Clark, 1971 – [Dual Coding Theory and education](https://www.researchgate.net/publication/225249172_Dual_Coding_Theory_and_Education))**:

    Il cervello elabora le informazioni attraverso due canali separati: il canale *verbale* (parole, testo) e il canale *visivo/spaziale* (immagini, disposizione spaziale dei nodi). Quando un concetto viene codificato su entrambi i canali, la ritenzione mnemonica raddoppia. Affiancare icone, colori semantici e posizione spaziale alle parole chiave compensa direttamente il deficit della memoria verbale a breve termine.

- **[Multimedia Learning](https://archive.org/details/multimedialearni0000maye/page/n3/mode/2up) (Richard Mayer, 2001)**:

    Suggerimenti pratici utili: Principio di **Coerenza** (eliminare dettagli decorativi o parole superflue), Principio di **Segnalazione** (evidenziare visivamente la struttura gerarchica e le parole chiave), Principio di **Contiguità Spaziale** (etichette e spiegazioni devono stare fisicamente vicine al nodo o all'immagine a cui si riferiscono, non in una legenda separata).


## Sviluppo Front-end

Per facilitare l'applicazione di tutte queste regole e lo sviluppo dell'app, può essere di aiuto dividere concettualmente il front-end in due livelli distinti ma coordinati:

- **Il "Contenitore" (Interfaccia Utente, UI)**\
Qui l'obiettivo è **ridurre al minimo la frizione operativa** e non distrarre lo studente. Le regole si traducono in:
  - **Interfaccia minimale e prevedibile**:\
  Pochissimi pulsanti visibili contemporaneamente, icone sempre accompagnate da un'etichetta testuale chiara (mai solo simboli astratti da decifrare) e posizione fissa degli elementi.
  - **Svelamento progressivo** (Progressive Disclosure):\
   Le impostazioni avanzate (scelta del font, interlinea, colori di sfondo) non devono stare sempre aperte sullo schermo, ma raccolte in un unico pannello pulito ("Aspetto" o "Personalizza") da aprire solo quando serve.
  - **Feedback chiari e reversibilità**:\
   Pulsanti Annulla/Ripristina (Undo/Redo) sempre accessibili e messaggi di conferma semplici, per eliminare l'ansia di "rompere" lo schema mentre lo si modifica.





- **Il "Contenuto" (Area Studio, Rendering degli schemi)**\
Qui l'obiettivo è **massimizzare la comprensione e la memorizzazione**, applicando tutti i parametri tipografici e cognitivi che ci siamo imposti:
  - **Motore di rendering flessibile**:\
  Il front-end deve separare nettamente i dati (il contenuto dello schema) dalla loro rappresentazione visiva. In questo modo, con un clic, lo studente può visualizzare lo stesso identico argomento come mappa concettuale, mappa radiale o outline lineare, applicando in tempo reale i propri preset di font, interlinea, spaziatura e colore di sfondo
  - **Controllo automatico del Visual Crowding**:\
  Il codice del front-end (l'algoritmo di posizionamento dei nodi nella mappa) deve calcolare automaticamente margini e distanze minime tra i riquadri, impedendo che i nodi si sovrappongano o che le linee si incrocino in modo illeggibile, anche quando l'utente aumenta la dimensione del carattere.
  - **Interazione diretta sullo schema**:\
  Possibilità di comprimere/espandere singoli rami della mappa o blocchi del riassunto per studiare un chunk alla volta.