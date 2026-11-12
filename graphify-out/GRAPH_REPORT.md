# Graph Report - Progetto  (2026-11-12)

## Corpus Check
- 1 files · ~35,278 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 656 nodes · 1298 edges · 50 communities (44 shown, 6 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 78 edges (avg confidence: 0.84)
- Token cost: 52,174 input · 0 output

## Community Hubs (Navigation)
- Viste editor e testo modificabile
- Shell app e componenti comuni
- Impostazioni di accessibilità
- Visualizzatore PDF con selezione
- Stato editor e database locale
- Dipendenze runtime
- Dipendenze di sviluppo
- Configurazione TypeScript
- Screenshot Il mio stile
- Diff Learning e Style DNA
- Architettura Local-First
- Screenshot vista Mappa
- Stack e regole di integrazione
- Pipeline generazione schema
- Screenshot layout tablet
- Visione progetto e frontend
- NLP e allineamento dataset Maria
- Screenshot griglia Maria
- Screenshot vista Caviardage
- Metadati package.json
- Caviardage e metriche NLP
- Problema e Paradosso Pedagogico
- Screenshot selezione parole chiave
- Diff Loop ed endpoint stile
- Screenshot libreria
- Build Vite e PWA
- Guide agenti e Stile Maria
- Screenshot caricamento PDF
- Screenshot modale apprendimento
- Screenshot impostazioni lettura
- Client backend ed endpoint
- DSA e strumenti compensativi
- CLAUDE.md, team e graphify
- Screenshot selezione capitolo
- Script npm
- Griglia Maria e domande-trigger
- Scelta React e zero prompt
- Fallback offline e demo
- Svuotamento sintattico spaCy
- Ricerca DSA universitaria
- Configurazione Prettier
- Leggibilità: font e spaziatura
- Entry point HTML/PWA
- Setup test IndexedDB
- Accessibilità visiva e cognitiva
- Persistenza e annulla
- Icona app
- CORS backend
- Mappe mentali
- Outline e flowchart

## God Nodes (most connected - your core abstractions)
1. `StudySchema` - 20 edges
2. `EditorPage()` - 19 edges
3. `react` - 19 edges
4. `PdfImporter()` - 16 edges
5. `findBlock()` - 15 edges
6. `compilerOptions` - 15 edges
7. `ConceptGraphView()` - 14 edges
8. `StudySchema - contratto dati polimorfico multi-granulare` - 14 edges
9. `AppDatabase` - 13 edges
10. `Button()` - 13 edges

## Surprising Connections (you probably didn't know these)
- `Valore pos FUNC (parola vuota senza spaCy)` --semantically_similar_to--> `Pipeline NLP (spaCy + KeyBERT + sentence-transformers)`  [INFERRED] [semantically similar]
  frontend/README.md → AGENTS.md
- `Salva e aggiorna il mio stile` --references--> `DiffCalculator`  [INFERRED]
  frontend/README.md → AGENTS.md
- `Piattaforma BESPECIAL` --semantically_similar_to--> `Style DNA + Few-Shot`  [INFERRED] [semantically similar]
  RicercaDSA.md → AGENTS.md
- `@xyflow/react (React Flow)` --semantically_similar_to--> `Cytoscape.js (scartato)`  [INFERRED] [semantically similar]
  CLAUDE.md → Architettura_App_Mappe_Concettuali_Local_First.md
- `YAKE (scartato)` --semantically_similar_to--> `KeyBERT + sentence-transformers (paraphrase-multilingual-MiniLM-L12-v2)`  [INFERRED] [semantically similar]
  Spiegazione_Modifiche_Architettura.md → Architettura_App_Mappe_Concettuali_Local_First.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Maria hybrid method rules shown in style profile** — docs_images_08_il_mio_stile_svuotamento_sintattico, docs_images_08_il_mio_stile_operatori_simbolici, docs_images_08_il_mio_stile_griglia_3_colonne, docs_images_08_il_mio_stile_domande_trigger [EXTRACTED 1.00]
- **Reading preference controls for DSA readers** — docs_images_09_impostazioni_lettura_font_selector, docs_images_09_impostazioni_lettura_text_size_selector, docs_images_09_impostazioni_lettura_spacing_selector, docs_images_09_impostazioni_lettura_background_selector [EXTRACTED 1.00]
- **Pipeline generazione schema (spaCy + KeyBERT + LLM + Pydantic)** — architettura_app_mappe_concettuali_local_first_api_generate_schema, architettura_app_mappe_concettuali_local_first_spacy, architettura_app_mappe_concettuali_local_first_keybert_sentence_transformers, architettura_app_mappe_concettuali_local_first_orchestratore_ai, architettura_app_mappe_concettuali_local_first_llm_provider, architettura_app_mappe_concettuali_local_first_pydantic_v2 [EXTRACTED 1.00]
- **Metodo ibrido Stile Maria** — agents_caviardage, agents_griglia_3_colonne, agents_domande_trigger, agents_stile_maria [EXTRACTED 1.00]
- **Ciclo di apprendimento dello stile (Diff -> Style DNA -> Few-Shot)** — architettura_app_mappe_concettuali_local_first_diff_loop, architettura_app_mappe_concettuali_local_first_style_diff_service, architettura_app_mappe_concettuali_local_first_initial_ai_schema, architettura_app_mappe_concettuali_local_first_style_dna, architettura_app_mappe_concettuali_local_first_few_shot_rag, architettura_app_mappe_concettuali_local_first_api_learn_from_diff [EXTRACTED 1.00]
- **Editor Multi-Vista sullo stesso StudySchema** — architettura_app_mappe_concettuali_local_first_studyschema, architettura_app_mappe_concettuali_local_first_mariagridview, architettura_app_mappe_concettuali_local_first_caviardageview, architettura_app_mappe_concettuali_local_first_conceptgraphview [EXTRACTED 1.00]
- **Tre viste editor sullo stesso StudySchema** — agents_maria_grid_view, agents_caviardage_view, agents_concept_graph_view, agents_studyschema_contract [EXTRACTED 1.00]
- **Step 2 content selection flow (paragraphs/chapters/keywords -> save and continue)** — docs_images_02_selezione_capitolo_paragraph_selection_mode, docs_images_02_selezione_capitolo_keyword_selection_mode, docs_images_02_selezione_capitolo_select_chapter_button, docs_images_02_selezione_capitolo_selection_summary_bar [INFERRED 0.85]
- **Diff Learning: correzione utente aggiorna Style DNA** — frontend_readme_salva_aggiorna_stile, agents_diffcalculator, readme_learn_from_diff_endpoint, readme_style_profile, agents_style_dna [INFERRED 0.85]
- **New schema input flow (upload/paste -> select -> offline draft)** — docs_images_01_caricamento_pdf_pdf_upload, docs_images_01_caricamento_pdf_paste_text, docs_images_01_caricamento_pdf_selection_step, docs_images_01_caricamento_pdf_offline_mode_banner [INFERRED 0.85]
- **Step 2 source-selection flow (choose mode, highlight keywords, title, save)** — docs_images_03_parole_chiave_modalita_parole_chiave, docs_images_03_parole_chiave_document_preview, docs_images_03_parole_chiave_selection_counter, docs_images_03_parole_chiave_titolo_schema [INFERRED 0.85]
- **Caviardage token reduction flow: POS toggles + symbols drive kept tokens, counter and reduced preview** — docs_images_05_caviardage_pos_category_toggles, docs_images_05_caviardage_symbolic_operators, docs_images_05_caviardage_compression_counter, docs_images_05_caviardage_reduced_text_preview [INFERRED 0.85]
- **Zero-prompt editor controls on the Mappa view** — docs_images_06_mappa_graph_toolbar, docs_images_06_mappa_undo_redo, docs_images_06_mappa_save_update_style, docs_images_06_mappa_granularity_slider, docs_images_06_mappa_node_granularity_controls [INFERRED 0.85]
- **Diff Learning feedback flow: edits counted, symbols and few-shot examples update Style DNA** — docs_images_07_apprendimento_diff_counters, docs_images_07_apprendimento_symbol_preference_learning, docs_images_07_apprendimento_few_shot_examples_saved, docs_images_07_apprendimento_style_profile_stile_maria [INFERRED 0.85]
- **Style DNA metrics cards** — docs_images_08_il_mio_stile_densita_preferita, docs_images_08_il_mio_stile_parole_tenute_caviardage, docs_images_08_il_mio_stile_righe_domanda_trigger, docs_images_08_il_mio_stile_simboli_piu_usati [INFERRED 0.85]
- **Maria 3-column grid row (anchor | concept+operator | trigger question)** — docs_images_10_tablet_anchor_section, docs_images_10_tablet_symbolic_operator_select, docs_images_10_tablet_trigger_question_cell [INFERRED 0.85]
- **Zero-prompt editing controls in MariaGridView** — docs_images_04_griglia_maria_mariagridview, docs_images_04_griglia_maria_granularity_slider, docs_images_04_griglia_maria_symbol_operators, docs_images_04_griglia_maria_trigger_questions, docs_images_04_griglia_maria_sub_rows, docs_images_04_griglia_maria_save_update_style [INFERRED 0.85]
- **Metodo ibrido Stile Maria** — claude_stile_maria, claude_caviardage, claude_griglia_3_colonne, claude_domande_trigger [EXTRACTED 1.00]
- **Tre viste editor sullo stesso StudySchema** — agents_maria_grid_view, agents_caviardage_view, claude_conceptgraphview, agents_studyschema_contract [EXTRACTED 1.00]
- **Ciclo di apprendimento dello stile (diff -> Style DNA -> Few-Shot)** — agents_diffcalculator, claude_diff_learning, architettura_app_mappe_concettuali_local_first_style_dna, claude_few_shot_examples, architettura_app_mappe_concettuali_local_first_keybert_sentence_transformers [INFERRED 0.85]

## Communities (50 total, 6 thin omitted)

### Community 0 - "Viste editor e testo modificabile"
Cohesion: 0.05
Nodes (86): autoResize(), EditableText(), GranularityControl(), Props, CaviardageView(), isPunct(), POS_GROUPS, TokenButton() (+78 more)

### Community 1 - "Shell app e componenti comuni"
Cohesion: 0.07
Nodes (63): generateSchema(), App(), Props, RichText(), stripBold(), Button(), Card(), Modal() (+55 more)

### Community 2 - "Impostazioni di accessibilità"
Cohesion: 0.06
Nodes (28): AppSettings, DEFAULT_SETTINGS, FONT_OPTIONS, FONT_SIZE_OPTIONS, FontChoice, FontSize, SPACING_OPTIONS, SpacingPreset (+20 more)

### Community 3 - "Visualizzatore PDF con selezione"
Cohesion: 0.14
Nodes (21): Paragraph, chipPosition(), PdfPage, PdfPageView(), PdfSelector(), Props, SelectableParagraph, SelectionMode (+13 more)

### Community 4 - "Stato editor e database locale"
Cohesion: 0.14
Nodes (7): StudySchema, EditorState, SaveStatus, SchemaEditor, SchemaRecord, DexieSchemaRepository, SchemaRepository

### Community 5 - "Dipendenze runtime"
Cohesion: 0.12
Nodes (17): dependencies, dexie@^4.4.7, dexie-react-hooks@^4.4.0, @fontsource/opendyslexic@^5.3.0, immer@^11.2.9, pdfjs-dist@^6.5.438, react@^18.3.1, react-dom@^18.3.1 (+9 more)

### Community 6 - "Dipendenze di sviluppo"
Cohesion: 0.12
Nodes (17): devDependencies, jsdom@^29.1.1, prettier@^3.9.10, tailwindcss@^4.3.5, @testing-library/dom@^10.4.2, @types/react@^18.3.31, @types/react-dom@^18.3.7, typescript@^7.0.2 (+9 more)

### Community 7 - "Configurazione TypeScript"
Cohesion: 0.12
Nodes (16): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 8 - "Screenshot Il mio stile"
Cohesion: 0.19
Nodes (11): Schemi DSA Navbar (I miei schemi, Nuovo, Il mio stile, Lettura), Densita preferita: Telegrafico (Granularity Preference), Domande-trigger tra parentesi, Griglia 3 colonne (Ancora | Concetto | Conseguenza), Operatori simbolici (=, ≠, +, //, →), Parole tenute nel caviardage (41%), Righe con domanda-trigger (86%), Il mio stile Page Screenshot (+3 more)

### Community 9 - "Diff Learning e Style DNA"
Cohesion: 0.19
Nodes (7): DiffCalculator, Varianti di granularita (keyword / phrase / full), Style DNA + Few-Shot, Esempi Few-Shot, Salva e aggiorna il mio stile, Zoom semantico (Parole chiave / Sintagmi / Frasi complete), Il nostro progetto - schemi personalizzati che imparano dalle modifiche

### Community 10 - "Architettura Local-First"
Cohesion: 0.18
Nodes (9): ConceptGraphView (Vista 3: grafo), Cytoscape.js (scartato), Architettura App Mappe Concettuali Local-First, Backend Python + FastAPI, graphRepresentation (nodes/edges), IndexedDB + Dexie.js, React Flow (@xyflow/react), vite-plugin-pwa (+1 more)

### Community 11 - "Screenshot vista Mappa"
Cohesion: 0.17
Nodes (13): Anchor node (Hegel), Schemi DSA navbar (I miei schemi, Nuovo, Il mio stile, Lettura), ConceptGraphView (Mappa tab, React Flow graph editor), Demo Maria dataset: Estetica di Hegel Cap. 1, Global text granularity slider (Testo: Parole chiave), Graph toolbar (Aggiungi a, + Concetto, + Domanda, Etichetta freccia, Elimina selezionati), Per-node [-]/[+] granularity controls with 3-dot indicator, Salva e aggiorna il mio stile (diff learning trigger) (+5 more)

### Community 12 - "Stack e regole di integrazione"
Cohesion: 0.18
Nodes (9): ConceptGraphView (@xyflow/react), Client LLM modulare (Gemini / OpenAI), StudySchema - contratto dati polimorfico multi-granulare, Backend Python 3.11 + FastAPI + Pydantic v2, ConceptGraphView, Client LLM modulare (Gemini 2.5 / OpenAI), @xyflow/react (React Flow), Libreria - Importa JSON (validazione contratto) (+1 more)

### Community 13 - "Pipeline generazione schema"
Cohesion: 0.20
Nodes (12): POST /api/generate-schema, caviardageTokens, CaviardageView (Vista 2), Flusso generazione schema da nuovo testo, Provider LLM / Vision (Gemini 2.5 / OpenAI), Orchestratore AI (Prompt Builder + Validazione Pydantic), PDF.js (pdfjs-dist), Pydantic v2 (Structured Outputs) (+4 more)

### Community 14 - "Screenshot layout tablet"
Cohesion: 0.20
Nodes (12): Studio Attivo mode (Svela tutto / Nascondi tutto), Anchor Section Header (Hegel, L'arte) with sub-rows, App Navigation (I miei schemi, Nuovo, Il mio stile, Lettura), Global Text Granularity Slider (Parole chiave), Demo dataset: Estetica di Hegel — Cap. 1 (Demo Maria), Salvato sul dispositivo (local-first save indicator), Responsive Tablet Layout (stacked toolbar, single-column page), Salva e aggiorna il mio stile (save + diff to Style DNA) (+4 more)

### Community 15 - "Visione progetto e frontend"
Cohesion: 0.22
Nodes (7): MariaGridView, Algor Education, Apprendimento inclusivo per studenti con DSA, Dexie.js (IndexedDB) + Repository Pattern, Frontend React 18 + TypeScript + Vite, Tailwind CSS con accessibilita DSA (Lexend / OpenDyslexic), Zod (validazione client)

### Community 16 - "NLP e allineamento dataset Maria"
Cohesion: 0.24
Nodes (10): align_maria_dataset.py (Fase 0 allineamento Libro-Schemi), Few-Shot RAG semantico, KeyBERT + sentence-transformers (paraphrase-multilingual-MiniLM-L12-v2), maria_few_shot_dataset.json / maria_style_dna.json, PyMuPDF (fitz), Blocco 1 - Dataset Maria e Pipeline NLP/Allineamento, Allineamento semantico (Data Alignment), Elio - Pipeline NLP, Allineamento Dati, AI (+2 more)

### Community 17 - "Screenshot griglia Maria"
Cohesion: 0.20
Nodes (11): Schemi DSA app navigation (I miei schemi, Nuovo, Il mio stile, Lettura), Text Granularity Slider (Testo: Parole chiave) and per-row [-]/[+] controls, Demo Maria dataset: Estetica di Hegel Cap. 1, MariaGridView (3-column grid editor), Salva e aggiorna il mio stile (save + Style DNA diff update), Screenshot: Griglia Maria (MariaGridView) - Estetica di Hegel Demo, Studio Attivo mode (Svela tutto / Nascondi tutto), Sub-rows (Aggiungi sotto-riga) and Testo originale expander (+3 more)

### Community 18 - "Screenshot vista Caviardage"
Cohesion: 0.24
Nodes (11): Schemi DSA App Navigation (I miei schemi, Nuovo, Il mio stile, Lettura), CaviardageView, Kept Words / Compression Rate Counter (38/90, -58%), Demo Maria Dataset (Estetica di Hegel Cap. 1), POS Category Bulk Toggles (Articoli, Preposizioni, Ausiliari, Congiunzioni), Reduced Text Preview per Paragraph, Salva e aggiorna il mio stile (Save + Style DNA Update), Caviardage View Screenshot (Estetica di Hegel Demo Maria) (+3 more)

### Community 19 - "Metadati package.json"
Cohesion: 0.18
Nodes (10): @fontsource/atkinson-hyperlegible@^5.3.0, @fontsource/lexend@^5.3.0, @testing-library/react@^16.3.3, name, private, type, version, @fontsource/atkinson-hyperlegible (+2 more)

### Community 20 - "Caviardage e metriche NLP"
Cohesion: 0.20
Nodes (8): CaviardageView, Indice Gulpease, Pipeline NLP (spaCy + KeyBERT + sentence-transformers), Indice Gulpease e tasso di compressione, Pipeline NLP obbligatoria, spaCy (it_core_news_md/sm), LOGICAL_OPERATORS, Stato del progetto (8 novembre 2026)

### Community 21 - "Problema e Paradosso Pedagogico"
Cohesion: 0.29
Nodes (9): Indice Gulpease, Tailwind CSS (accessibilita DSA), Blocco 4 - Apprendimento dal Diff, Validazione Ergonomica DSA e Presentazione, Algor Education / SuperMappeX / Geco, Elevato costo temporale degli schemi manuali, Diff Feedback Loop, Specifiche di Progetto, Documento di Allineamento Gruppo 5: Evoluzione Architettura (+1 more)

### Community 22 - "Screenshot selezione parole chiave"
Cohesion: 0.22
Nodes (7): Screenshot: Step 2 - Parole chiave selection, Document preview with selectable paragraphs (Hegel aesthetics sample), Sample content: L'estetica di Hegel, Paragrafi e capitoli mode (block selection), Step 2: Scegli cosa schematizzare (selection panel), Selection counter (4 paragrafi - 7 parole chiave) + Annulla selezione, Titolo dello schema input + Salva e continua

### Community 23 - "Diff Loop ed endpoint stile"
Cohesion: 0.25
Nodes (7): POST /api/extract-style-from-examples, POST /api/learn-from-diff, initialAiSchema, StyleDiffService / DiffCalculator, Style DNA, Vision multimodale / Tesseract OCR, Generazione Adattiva (Style DNA + Few-Shot)

### Community 24 - "Screenshot libreria"
Cohesion: 0.25
Nodes (9): Demo Schema: Estetica di Hegel Cap. 1 (Demo Maria), JSON Import/Export of Schemas, Library Screen (I miei schemi) UI Screenshot, Nuovo schema da PDF o testo, I miei PDF (Local PDF Library), Lettura (Reading accessibility settings), Schemi DSA App, Il mio stile (Style DNA page) (+1 more)

### Community 25 - "Build Vite e PWA"
Cohesion: 0.22
Nodes (8): @tailwindcss/vite@^4.3.5, vite@^8.3.6, vite-plugin-pwa@^2.0.0, @vitejs/plugin-react@^6.2.1, @tailwindcss/vite, vite, vite-plugin-pwa, @vitejs/plugin-react

### Community 26 - "Guide agenti e Stile Maria"
Cohesion: 0.25
Nodes (6): AGENTS.md - Guida per Agenti AI, Stile Maria (metodo ibrido), Frontend README - PWA Local-First, Studio Attivo (risposte nascoste), README - Schemi DSA Studio Attivo, RicercaDSA - DSA e strumenti compensativi

### Community 27 - "Screenshot caricamento PDF"
Cohesion: 0.32
Nodes (6): Schemi DSA navbar (I miei schemi, Nuovo, Il mio stile, Lettura), Nuovo schema page (creation wizard), Paste text input (1b. Oppure incolla il testo), PDF upload card (1a. Carica un PDF), Screenshot: Nuovo schema - Caricamento PDF, Scegli cosa schematizzare (Paragrafi e capitoli / Parole chiave)

### Community 28 - "Screenshot modale apprendimento"
Cohesion: 0.32
Nodes (6): App Navigation (I miei schemi, Nuovo, Il mio stile, Lettura), Diff Counters Grid (8 edit metrics), Learning Feedback Modal (post-save diff summary), Maria Grid Editor (Ancora / Concetto / Conseguenza, background), Screenshot: Learning Feedback Modal (Ho imparato dal tuo schema), Style Profile 'Stile Maria' with preferred density Telegrafico

### Community 29 - "Screenshot impostazioni lettura"
Cohesion: 0.25
Nodes (8): Screenshot: Impostazioni di lettura (Reading Settings page), Schemi DSA App Navigation Bar (I miei schemi / Nuovo / Il mio stile / Lettura), Background Theme Selector (Crema soft contrast / Chiaro / Azzurro tenue / Scuro), Font Selector (Lexend / Atkinson Hyperlegible / OpenDyslexic / System Arial-Verdana), Reading Settings Page (Lettura), Spacing Selector (letters, words and lines together: Standard / Ampia / Molto ampia), Text Size Selector (Medio / Grande / Molto grande / Enorme), DSA Accessibility (high-legibility fonts, soft contrast, generous spacing)

### Community 30 - "Client backend ed endpoint"
Cohesion: 0.36
Nodes (7): GenerateSchemaRequest, isBackendConfigured(), learnFromDiff(), postJson(), POST /api/generate-schema, POST /api/learn-from-diff, StyleProfile (rules, preferredGranularity, fewShotExamples)

### Community 31 - "DSA e strumenti compensativi"
Cohesion: 0.25
Nodes (7): Associazione Italiana Dislessia - Software compensativi, Discalculia, Disgrafia, Dislessia, Disortografia, Disturbi Specifici dell'Apprendimento (DSA), Strumenti compensativi

### Community 32 - "CLAUDE.md, team e graphify"
Cohesion: 0.29
Nodes (6): Architettura_App_Mappe_Concettuali_Local_First.md, CLAUDE.md - Guida per Agenti AI, Knowledge Graph graphify (graphify-out/), Team Gruppo 5, Samsung Innovation Campus 2026, Specifiche.md

### Community 33 - "Screenshot selezione capitolo"
Cohesion: 0.43
Nodes (6): Screenshot: Step 2 - Scegli cosa schematizzare (selezione capitolo), Testo di esempio: Capitolo 1 L'estetica di Hegel / Capitolo 2 Le forme dell'arte, Modalita Parole chiave (selezione keyword), Modalita Paragrafi e capitoli (selezione paragrafi PDF), Pulsante Seleziona capitolo (selezione intero capitolo dal titolo), Barra riepilogo selezione (conteggio paragrafi/parole chiave, Annulla, Titolo schema, Salva e continua)

### Community 34 - "Script npm"
Cohesion: 0.29
Nodes (7): scripts, build, dev, format, preview, test, typecheck

### Community 35 - "Griglia Maria e domande-trigger"
Cohesion: 0.33
Nodes (6): GET /api/default-styles, mariaRow (leftAnchor | centerConcept | rightTarget), MariaGridView (Vista 1: Griglia 3 colonne), Stile Maria (griglia 2D + caviardage + domande-trigger), Domanda-Trigger (isTriggerQuestion / isRevealed), Modalita Studio Attivo / Schema Semi-Compilato

### Community 36 - "Scelta React e zero prompt"
Cohesion: 0.33
Nodes (3): React 18 + TypeScript, Vite, Visual crowding / difficolta di accesso lessicale

### Community 37 - "Fallback offline e demo"
Cohesion: 0.40
Nodes (4): Valore pos FUNC (parola vuota senza spaCy), Bozza offline (offline-draft.ts), Importazione PDF con PDF.js (on-device), Schema demo estetica-hegel.json

### Community 38 - "Svuotamento sintattico spaCy"
Cohesion: 0.40
Nodes (5): spaCy (it_core_news_md) - svuotamento sintattico, Caviardage didattico, Simboli logici sintetici (= ≠ + // →), Svuotamento sintattico assistito da NLP, Unicita del metodo di studio DSA

### Community 39 - "Ricerca DSA universitaria"
Cohesion: 0.50
Nodes (5): Piattaforma BESPECIAL, Studio di clustering degli studenti dislessici, Contesto universitario e DSA, Progetto Vrailexia, Studio Zigoni et al. (693 studenti dislessici)

### Community 40 - "Configurazione Prettier"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, trailingComma

### Community 41 - "Leggibilità: font e spaziatura"
Cohesion: 0.50
Nodes (4): Lettura su misura (font, dimensione, spaziatura, sfondo), Indicazioni British Dyslexia Association, Font per dislessia (OpenDyslexic, Dyslexie, EasyReading), Spaziatura e visual crowding

### Community 42 - "Entry point HTML/PWA"
Cohesion: 0.67
Nodes (3): frontend/index.html (entry point), #root mount div, PWA installabile su tablet

### Community 44 - "Accessibilità visiva e cognitiva"
Cohesion: 0.67
Nodes (3): Accessibilita cognitiva, Accessibilita visiva, WCAG / WCAG COGA

## Knowledge Gaps
- **85 isolated node(s):** `Griglia 3 colonne (Ancora | Concetto | Conseguenza)`, `Schemi DSA Navbar (I miei schemi, Nuovo, Il mio stile, Lettura)`, `vite-plugin-pwa`, `Anchor node (Hegel)`, `Schemi DSA navbar (I miei schemi, Nuovo, Il mio stile, Lettura)` (+80 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 193 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `POST /api/generate-schema` connect `Client backend ed endpoint` to `Stack e regole di integrazione`, `Fallback offline e demo`?**
  _High betweenness centrality (0.201) - this node is a cross-community bridge._
- **What connects `Griglia 3 colonne (Ancora | Concetto | Conseguenza)`, `Schemi DSA Navbar (I miei schemi, Nuovo, Il mio stile, Lettura)`, `vite-plugin-pwa` to the rest of the system?**
  _85 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Viste editor e testo modificabile` be split into smaller, more focused modules?**
  _Cohesion score 0.05240549828178694 - nodes in this community are weakly interconnected._
- **Why does `StudySchema - contratto dati polimorfico multi-granulare` connect `Stack e regole di integrazione` to `CLAUDE.md, team e graphify`, `Fallback offline e demo`, `Diff Learning e Style DNA`, `Visione progetto e frontend`, `Caviardage e metriche NLP`, `Client backend ed endpoint`?**
  _High betweenness centrality (0.187) - this node is a cross-community bridge._
- **Should `Shell app e componenti comuni` be split into smaller, more focused modules?**
  _Cohesion score 0.0694579681921454 - nodes in this community are weakly interconnected._
- **Why does `Pipeline NLP obbligatoria` connect `Caviardage e metriche NLP` to `NLP e allineamento dataset Maria`, `Stack e regole di integrazione`?**
  _High betweenness centrality (0.087) - this node is a cross-community bridge._
- **Should `Impostazioni di accessibilità` be split into smaller, more focused modules?**
  _Cohesion score 0.05952380952380952 - nodes in this community are weakly interconnected._