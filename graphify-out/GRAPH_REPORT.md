# Graph Report - SamsungInnovationCampus  (2026-11-09)

## Corpus Check
- Corpus is ~35,100 words - fits in a single context window. You may not need a graph.

## Summary
- 428 nodes · 999 edges · 20 communities (17 shown, 3 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 18 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Repositories & Backend Client
- App Shell, Navigation & Settings
- Maria Grid & Concept Graph Views
- Editor, Caviardage & Diff Trainer
- PDF Extraction & Paragraph Selector
- StudySchema Domain & Offline Draft
- Core Runtime Dependencies
- Multi-View & Backend Architecture Docs
- TypeScript Compiler Configuration
- UI Flow Screenshots (Library to Caviardage)
- Testing & Linting DevDependencies
- UI Screenshots (Graph, Style DNA & Tablet)
- Frontend Package Metadata & Hooks
- Vite & PWA Build Tooling
- Package NPM Scripts
- Style DNA & Active Recall Pedagogy
- Prettier Code Formatting
- IndexedDB Test Setup
- Local-First PWA & Dexie Rationale
- DSA Research & Zigoni Study

## God Nodes (most connected - your core abstractions)
1. `StudySchema` - 20 edges
2. `react` - 19 edges
3. `EditorPage()` - 19 edges
4. `PdfImporter()` - 16 edges
5. `findBlock()` - 15 edges
6. `compilerOptions` - 15 edges
7. `ConceptGraphView()` - 14 edges
8. `Button()` - 13 edges
9. `AppDatabase` - 13 edges
10. `AppSettings` - 12 edges

## Surprising Connections (you probably didn't know these)
- `Schemi DSA 3-Column Grid App Icon SVG (icon.svg)` --semantically_similar_to--> `Stile Maria Rules & Telemetry (41% Caviardage Retention, 86% Trigger Questions, Telegraphic Density)`  [INFERRED] [semantically similar]
  frontend/public/icon.svg → docs/images/08-il-mio-stile.png
- `StudySchema` --semantically_similar_to--> `StudySchema`  [INFERRED] [semantically similar]
  CLAUDE.md → AGENTS.md
- `Concept Graph View Screenshot (06-mappa.png)` --references--> `Schemi DSA 3-Column Grid App Icon SVG (icon.svg)`  [EXTRACTED]
  docs/images/06-mappa.png → frontend/public/icon.svg
- `SettingsContextValue` --references--> `AppSettings`  [EXTRACTED]
  frontend/src/hooks/useSettings.tsx → frontend/src/domain/settings.ts
- `FewShotExample` --references--> `MariaRow`  [EXTRACTED]
  frontend/src/domain/style-dna.ts → frontend/src/domain/study-schema.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Polymorphic Multi-View & Multi-Granularity StudySchema Architecture** — agents_studyschema, agents_mariagridview, agents_caviardageview, agents_conceptgraphview, specifiche_zoom_semantico [EXTRACTED 1.00]
- **Adaptive Style DNA & Diff Feedback Loop** — agents_stile_maria, agents_style_dna, architettura_app_mappe_concettuali_local_first_diff_loop, architettura_app_mappe_concettuali_local_first_align_maria_dataset, readme_learn_from_diff_endpoint [EXTRACTED 1.00]
- **DSA Cognitive & Visual Accessibility Foundation** — ricercadsa_dsa, ricercadsa_zigoni_study, ricercadsa_visual_crowding, specifiche_studio_attivo, agents_paradosso_pedagogico [EXTRACTED 1.00]

## Communities (20 total, 3 thin omitted)

### Community 0 - "Repositories & Backend Client"
Cohesion: 0.06
Nodes (25): generateSchema(), GenerateSchemaRequest, isBackendConfigured(), learnFromDiff(), postJson(), AppSettings, DEFAULT_SETTINGS, parseStudySchema() (+17 more)

### Community 1 - "App Shell, Navigation & Settings"
Cohesion: 0.09
Nodes (42): App(), Button(), Card(), Toast(), Variant, VARIANTS, AppLayout(), NAV (+34 more)

### Community 2 - "Maria Grid & Concept Graph Views"
Cohesion: 0.11
Nodes (47): GranularityControl(), ConceptGraphView(), EdgeLabelEditor(), flowId(), groupByBlock(), LABEL_SUGGESTIONS, nodeTypes, splitId() (+39 more)

### Community 3 - "Editor, Caviardage & Diff Trainer"
Cohesion: 0.09
Nodes (36): autoResize(), EditableText(), Props, RichText(), stripBold(), Modal(), EditorPage(), SAVE_LABEL (+28 more)

### Community 4 - "PDF Extraction & Paragraph Selector"
Cohesion: 0.08
Nodes (25): Paragraph, chipPosition(), PdfPage, PdfPageView(), PdfSelector(), Props, SelectableParagraph, SelectionMode (+17 more)

### Community 5 - "StudySchema Domain & Offline Draft"
Cohesion: 0.08
Nodes (33): Props, CaviardageToken, CaviardageTokenSchema, ConceptCell, ConceptCellSchema, Granularity, GRANULARITY_LABELS, GRANULARITY_LEVELS (+25 more)

### Community 6 - "Core Runtime Dependencies"
Cohesion: 0.10
Nodes (20): dependencies, dexie@^4.4.7, @fontsource/atkinson-hyperlegible@^5.3.0, @fontsource/lexend@^5.3.0, @fontsource/opendyslexic@^5.3.0, immer@^11.2.9, pdfjs-dist@^6.5.438, react@^18.3.1 (+12 more)

### Community 7 - "Multi-View & Backend Architecture Docs"
Cohesion: 0.12
Nodes (12): CaviardageView, ConceptGraphView, MariaGridView, NLP Pipeline (spaCy + KeyBERT + Gulpease), StudySchema, FastAPI AI/NLP Backend, StudySchema Polymorphic Model, StudySchema (+4 more)

### Community 8 - "TypeScript Compiler Configuration"
Cohesion: 0.12
Nodes (16): compilerOptions, isolatedModules, jsx, lib, module, moduleResolution, noEmit, noFallthroughCasesInSwitch (+8 more)

### Community 9 - "UI Flow Screenshots (Library to Caviardage)"
Cohesion: 0.15
Nodes (14): Demo Schema Card (Estetica di Hegel - Cap. 1 Demo Maria), Library Screen UI (I miei schemi & I miei PDF), Top Navigation Bar (I miei schemi, Nuovo, Il mio stile, Lettura), Saved PDFs List (I miei PDF - libro.pdf), New Schema Ingestion UI (Carica PDF / Incolla testo), Interactive PDF Paragraph & Chapter Selection UI, One-Click Chapter Selection Button (Seleziona capitolo), Pre-Schema Keyword Highlighting UI (Parole chiave) (+6 more)

### Community 10 - "Testing & Linting DevDependencies"
Cohesion: 0.13
Nodes (15): devDependencies, jsdom@^29.1.1, prettier@^3.9.10, @testing-library/react@^16.3.3, @types/react@^18.3.31, @types/react-dom@^18.3.7, typescript@^7.0.2, vitest@^4.1.12 (+7 more)

### Community 11 - "UI Screenshots (Graph, Style DNA & Tablet)"
Cohesion: 0.18
Nodes (12): Concept Graph View Screenshot (06-mappa.png), React Flow Custom HTML Nodes (Anchor, Concept, Trigger Question with Granularity Controls), Interactive Graph Toolbar (Add Concept, Add Question, Edge Label, Delete), Diff Learning Feedback Modal Screenshot (07-apprendimento.png), User Edit Diff Counters (Struck Words, Rewritten Texts, Trigger Questions, Symbols, Graph Edits), Stile Maria Rules & Telemetry (41% Caviardage Retention, 86% Trigger Questions, Telegraphic Density), Style DNA Profile Screen Screenshot (08-il-mio-stile.png), DSA Reading & Accessibility Settings Screenshot (09-impostazioni-lettura.png) (+4 more)

### Community 12 - "Frontend Package Metadata & Hooks"
Cohesion: 0.18
Nodes (10): dexie-react-hooks@^4.4.0, tailwindcss@^4.3.5, @testing-library/dom@^10.4.2, name, private, type, version, dexie-react-hooks (+2 more)

### Community 13 - "Vite & PWA Build Tooling"
Cohesion: 0.22
Nodes (8): @tailwindcss/vite@^4.3.5, vite@^8.3.6, vite-plugin-pwa@^2.0.0, @vitejs/plugin-react@^6.2.1, @tailwindcss/vite, vite, vite-plugin-pwa, @vitejs/plugin-react

### Community 14 - "Package NPM Scripts"
Cohesion: 0.29
Nodes (7): scripts, build, dev, format, preview, test, typecheck

### Community 15 - "Style DNA & Active Recall Pedagogy"
Cohesion: 0.33
Nodes (3): Style DNA, align_maria_dataset.py, POST /api/learn-from-diff

### Community 16 - "Prettier Code Formatting"
Cohesion: 0.50
Nodes (3): printWidth, singleQuote, trailingComma

## Knowledge Gaps
- **20 isolated node(s):** `Dexie.js IndexedDB Storage`, `FastAPI AI/NLP Backend`, `align_maria_dataset.py`, `StudySchema`, `POST /api/generate-schema` (+15 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 120 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **3 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `App Shell, Navigation & Settings` to `Maria Grid & Concept Graph Views`, `Editor, Caviardage & Diff Trainer`, `PDF Extraction & Paragraph Selector`, `Core Runtime Dependencies`, `Frontend Package Metadata & Hooks`?**
  _High betweenness centrality (0.117) - this node is a cross-community bridge._
- **What connects `Dexie.js IndexedDB Storage`, `FastAPI AI/NLP Backend`, `align_maria_dataset.py` to the rest of the system?**
  _20 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Repositories & Backend Client` be split into smaller, more focused modules?**
  _Cohesion score 0.0633879781420765 - nodes in this community are weakly interconnected._
- **Why does `devDependencies` connect `Testing & Linting DevDependencies` to `IndexedDB Test Setup`, `Frontend Package Metadata & Hooks`, `Vite & PWA Build Tooling`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Should `App Shell, Navigation & Settings` be split into smaller, more focused modules?**
  _Cohesion score 0.08874912648497554 - nodes in this community are weakly interconnected._
- **Why does `StudySchema` connect `Repositories & Backend Client` to `Maria Grid & Concept Graph Views`, `Editor, Caviardage & Diff Trainer`, `StudySchema Domain & Offline Draft`?**
  _High betweenness centrality (0.025) - this node is a cross-community bridge._
- **Should `Maria Grid & Concept Graph Views` be split into smaller, more focused modules?**
  _Cohesion score 0.10761705101327743 - nodes in this community are weakly interconnected._