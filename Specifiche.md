# Specifiche di Progetto: Applicazione di Mappe Mentali AI

## 1. Visione e Obiettivi del Progetto
L'applicazione si ispira a strumenti esistenti come **Algoreducation**, **SuperMappeX** e **Geco (Anastasis)**, puntando a offrire un compromesso ideale tra automazione e controllo dell'utente:
- **Creazione dinamica:** L'IA supporta la generazione dei contenuti e l'espansione della mappa, lasciando all'utente la libertà di organizzare la struttura (ispirato a SuperMappeX).
- **Sostenibilità economica:** Abbattere i costi elevati dei concorrenti (circa 5€/mese) introducendo funzioni gratuite basate su tecnologie locali ed efficienti (es. librerie NLP viste a lezione) anziché affidarsi unicamente a servizi cloud costosi.

---

## 2. Funzionalità Chiave (Features)
- **Elaborazione Testo (OCR e PDF):** Estrazione di testi da immagini o documenti PDF utilizzando librerie di computer vision e parsing dedicate, ottimizzando tempi e costi rispetto all'uso diretto di un LLM.
- **Gestione delle Immagini:**
  - Ricerca web tramite API (es. Unsplash).
  - Libreria di icone stilizzate salvate in locale.
  - Generazione di immagini tramite IA su richiesta.
- **Estrazione Parole Chiave:**
  - Opzione locale tramite librerie NLP leggere.
  - Opzione cloud tramite LLM per analisi più avanzate.
- **Gestione dei Template:**
  - Selezione da una libreria di template preimpostati (punto di partenza comune ad Algoreducation).
  - Creazione da zero e modifica dei template esistenti.
- **Personalizzazione Avanzata:**
  - Possibilità per l'utente di caricare i propri appunti per guidare l'IA nello stile di generazione, sfruttando LLM multimodali.

---

## 3. Infrastruttura e Architettura
- **Frontend:** 
  - Valutazione tra **Web App** (più semplice da generalizzare ma dipendente dalla connessione internet) e **App nativa/cross-platform** (tramite **Flutter** come framework ideale).
- **Divisione Carichi (Locale vs Cloud):**
  - **In locale:** Salvataggio di immagini stilizzate, PDF e file multimediali caricati dall'utente.
  - **Nel Cloud:** Gestione delle task computazionalmente pesanti (LLM, chiamate a tool esterni) e del database RAG (es. **Supabase**).

---

## 4. 3 principali blocchi di sviluppo
- **Sviluppo A (RAG):** Utilizzo di un database nel cloud per memorizzare i dati, consentendo all'IA un accesso rapido ed efficiente (es. tramite Supabase).
- **Sviluppo B:** Definizione tra frontend e backend, per fare si che lo schema creato dall'AI sia interattivo.
- **Sviluppo C:** Salvataggio dello stream dei feedback utente per il successivo fine-tuning del modello (opzione complessa da valutare in base alle tempistiche di sviluppo).