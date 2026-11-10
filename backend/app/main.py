"""
ENTRYPOINT BACKEND E EDITOR WORD INTEGRATO (`backend/app/main.py`)
------------------------------------------------------------------
Avvio diretto (senza bisogno di dipendenze extra):
    python3 backend/app/main.py

Oppure con Uvicorn (se installato):
    cd backend && uvicorn app.main:app --reload --port 8000

Aprendo http://localhost:8000 nel browser, fornisce:
1. Caricamento coppie `Libro/Appunti Originali` (.pdf/.doc/.docx/.txt) + `Schema di Maria` (.pdf/.txt)
   con riparazione automatica delle legature PDF (`filosofia`, `film`, `61`, `caffè`, ecc.);
2. Generazione di uno schema su un `Nuovo Testo` (.pdf/.doc/.txt);
3. **Editor Word nel Browser (Stile Ibrido di Maria)**:
   - Visualizza e permette di modificare liberamente lo schema generato come in un foglio Word/Pages
     (sia in modalità **Affiancata Paragrafo Originale ↔ Blocco Word**, sia in modalità **Foglio Word Unico A4**);
   - Barra degli strumenti rapida per inserire Simboli (`+`, `≠`, `=`, `→`, `no`), Domande-Trigger
     (`(perchè?)`, `(cosa succede?)`, `(da cosa?)`, `(visto come?)`, `(compito..)`), punti elenco `-` e tabulazioni;
   - Pulsante **"💾 Salva Modifiche e Impara Automaticamente"**: calcola subito l'allineamento tra il testo originale
     e le modifiche fatte nell'Editor Word, aggiorna il profilo di Maria (`maria_caviardage_learned.json`)
     e rigenera il JSON sincronizzato;
   - Pulsante **"📄 Scarica come Documento Word (.doc)"** e **"⬇️ Scarica JSON"**.
"""
from __future__ import annotations

import json
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any

# Permette di eseguire `python3 backend/app/main.py` direttamente dalla root del progetto
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.api.routes.schema_routes import (
    backend_service,
    handle_generate_schema_payload,
    handle_learn_from_word_editor_payload,
    handle_learn_style_payload,
    register_routes,
)
from app.core.config import get_settings

settings = get_settings()

UPLOAD_UI_HTML = """<!DOCTYPE html>
<html lang="it">
<head>
  <meta charset="UTF-8" />
  <title>Area Personale Maria — Caricamento, Generazione & Editor Word</title>
  <style>
    :root { --bg: #f4f1ea; --card: #ffffff; --text: #1e293b; --accent: #2563eb; --accent-green: #15803d; --border: #cbd5e1; }
    body { font-family: 'Lexend', system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); max-width: 1220px; margin: 0 auto; padding: 22px; line-height: 1.55; }
    h1 { font-size: 1.55rem; margin-bottom: 4px; }
    h2 { font-size: 1.18rem; margin-top: 0; }
    .sub { color: #475569; margin-top: 0; margin-bottom: 18px; }
    .card { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 20px; margin-bottom: 20px; box-shadow: 0 2px 6px rgba(0,0,0,0.04); }
    .row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 14px; }
    label { font-weight: 600; display: block; margin-bottom: 6px; font-size: 0.9rem; }
    input[type="file"], input[type="text"], input[type="number"], textarea { width: 100%; box-sizing: border-box; padding: 9px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 0.92rem; }
    button { background: var(--accent); color: white; border: none; padding: 9px 16px; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 0.9rem; transition: opacity 0.15s; }
    button.success { background: var(--accent-green); }
    button.secondary { background: #475569; }
    button.danger { background: #dc2626; }
    button.tool-btn { background: #f8fafc; color: #1e293b; border: 1px solid #cbd5e1; padding: 5px 10px; font-size: 0.83rem; border-radius: 6px; font-weight: 600; }
    button.tool-btn:hover { background: #e2e8f0; }
    button:disabled { opacity: 0.6; cursor: wait; }
    pre { background: #0f172a; color: #f8fafc; padding: 12px; border-radius: 8px; overflow-x: auto; font-size: 0.82rem; white-space: pre-wrap; }
    .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; font-size: 0.8rem; font-weight: 600; background: #dbeafe; color: #1e40af; }

    /* Stili per l'Editor Word nel Browser */
    .word-toolbar { position: sticky; top: 8px; z-index: 20; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 10px 12px; margin-bottom: 16px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; box-shadow: 0 4px 12px rgba(0,0,0,0.06); }
    .toolbar-sep { width: 1px; height: 24px; background: #cbd5e1; margin: 0 4px; }
    .editor-grid-row { display: grid; grid-template-columns: 42% 58%; gap: 16px; margin-bottom: 16px; align-items: stretch; }
    .orig-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px; font-size: 0.9rem; color: #334155; }
    .orig-box .kept-word { background: #fef08a; color: #0f172a; font-weight: 600; padding: 1px 4px; border-radius: 4px; }
    .orig-box .hidden-word { text-decoration: line-through; color: #94a3b8; }
    .word-sheet-block { background: #ffffff; border: 1px solid #94a3b8; border-left: 5px solid #2563eb; border-radius: 8px; padding: 14px 18px; font-family: 'Calibri', 'Lexend', sans-serif; font-size: 1.02rem; line-height: 1.65; white-space: pre-wrap; outline: none; min-height: 110px; box-shadow: inset 0 1px 2px rgba(0,0,0,0.03); }
    .word-sheet-block:focus { border-color: #2563eb; box-shadow: 0 0 0 3px rgba(37,99,235,0.15); }
    .word-single-page { background: #ffffff; border: 1px solid #cbd5e1; border-radius: 4px; max-width: 840px; margin: 0 auto; padding: 48px 56px; box-shadow: 0 6px 20px rgba(0,0,0,0.08); font-family: 'Calibri', 'Lexend', sans-serif; font-size: 1.05rem; line-height: 1.7; }
    .block-header-num { font-size: 0.76rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; margin-bottom: 6px; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <h1>Area Personale — Apprendimento Stile Maria & Editor Word</h1>
  <p class="sub">1) Carica i tuoi <b>Libri + Schemi di Maria</b> &nbsp;→&nbsp; 2) Genera lo schema su un <b>Nuovo PDF</b> &nbsp;→&nbsp; 3) <b>Modificalo nell'Editor Word qui sotto</b> e clicca <b>Salva e Impara</b>!</p>
  <div id="statusBox" class="card">Verifica stato backend e chiave Gemini...</div>

  <div class="row">
    <div class="card" style="margin-bottom:0;">
      <h2>1. Inserisci coppia (Libro + Schema di Maria)</h2>
      <div style="margin-bottom: 10px;">
        <label>File Libro / Appunti Originali (.pdf, .doc, .docx, .txt)</label>
        <input type="file" id="origFile" accept=".pdf,.doc,.docx,.txt,.md" />
      </div>
      <div style="margin-bottom: 10px;">
        <label>File Schema di Maria (.pdf, .txt — es. "Vuoto 12.pdf")</label>
        <input type="file" id="schemaFile" accept=".pdf,.txt,.md,.doc,.docx" />
      </div>
      <div style="margin-bottom: 12px;">
        <label>Nome materia / coppia (opzionale)</label>
        <input type="text" id="corpusName" placeholder="es. Letteratura Tedesca (Appunti7)" />
      </div>
      <button id="btnLearn" onclick="uploadAndLearn()">Analizza Coppia e Impara Stile</button>
      <button class="danger" style="margin-left:6px;" onclick="resetStyle()">Azzera archivio</button>
      <div id="learnOut" style="margin-top:12px; font-size:0.88rem;"></div>
    </div>

    <div class="card" style="margin-bottom:0;">
      <h2>2. Genera Schema su un Testo / PDF</h2>
      <div class="row" style="margin-bottom:10px;">
        <div>
          <label>File del Testo da Schematizzare (.pdf, .doc, .docx, .txt)</label>
          <input type="file" id="newTextFile" accept=".pdf,.doc,.docx,.txt,.md" />
        </div>
        <div>
          <label>Primi N paragrafi (vuoto = tutto il PDF)</label>
          <input type="number" id="maxParas" placeholder="Vuoto = tutto il file" value="12" />
        </div>
      </div>
      <div style="margin-bottom: 12px;">
        <label>Oppure incolla direttamente qui i paragrafi:</label>
        <textarea id="newTextRaw" rows="3" placeholder="Incolla qui un testo se non usi il selettore file sopra..."></textarea>
      </div>
      <button id="btnGen" onclick="generateOnNewText()">✨ Genera Schema e Apri nell'Editor Word</button>
      <div id="genOut" style="margin-top:12px; font-size:0.88rem;"></div>
    </div>
  </div>

  <!-- SEZIONE 3: EDITOR WORD NEL BROWSER CON APPRENDIMENTO AUTOMATICO -->
  <div class="card" style="margin-top: 20px;">
    <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:10px;">
      <div>
        <h2 style="margin-bottom:2px;">3. 📝 Editor Word dello Schema (Modifica e Impara Automaticamente)</h2>
        <span style="font-size:0.88rem; color:#475569;">Modifica il testo dello schema esattamente come in Word (aggiungi punti <code>-</code>, spaziature, simboli <code>+ ≠ →</code> o domande <code>(perchè?)</code>), poi clicca <b>Salva Modifiche e Impara</b>.</span>
      </div>
      <div style="display:flex; gap:8px; flex-wrap:wrap;">
        <button class="tool-btn" onclick="setEditorLayout('split')" id="btnViewSplit">📖 Vista Affiancata (Testo ↔ Word)</button>
        <button class="tool-btn" onclick="setEditorLayout('page')" id="btnViewPage">📄 Vista Foglio Word Unico</button>
      </div>
    </div>

    <div class="word-toolbar">
      <b style="font-size:0.82rem; color:#475569;">Inserisci rapido:</b>
      <button class="tool-btn" onclick="insertAtCursor('- ')">• Punto (-)</button>
      <button class="tool-btn" onclick="insertAtCursor('    ')">⇥ Tab / Spazio</button>
      <div class="toolbar-sep"></div>
      <button class="tool-btn" onclick="insertAtCursor(' + ')"><b>+</b> (più)</button>
      <button class="tool-btn" onclick="insertAtCursor(' ≠ ')"><b>≠</b> (diverso)</button>
      <button class="tool-btn" onclick="insertAtCursor(' = ')"><b>=</b> (uguale)</button>
      <button class="tool-btn" onclick="insertAtCursor(' → ')"><b>→</b> (porta a)</button>
      <button class="tool-btn" onclick="insertAtCursor(' no ')"><b>no</b></button>
      <div class="toolbar-sep"></div>
      <button class="tool-btn" onclick="insertAtCursor(' (perchè?)')">❓ (perchè?)</button>
      <button class="tool-btn" onclick="insertAtCursor(' (cosa succede?)')">❓ (cosa succede?)</button>
      <button class="tool-btn" onclick="insertAtCursor(' (da cosa?)')">❓ (da cosa?)</button>
      <button class="tool-btn" onclick="insertAtCursor(' (cosa?)')">❓ (cosa?)</button>
      <button class="tool-btn" onclick="insertAtCursor(' (visto come?)')">❓ (visto come?)</button>
      <button class="tool-btn" onclick="insertAtCursor(' (cioè?)')">❓ (cioè?)</button>
      <button class="tool-btn" onclick="insertAtCursor(' (compito..)')">❓ (compito..)</button>
      <div style="flex:1;"></div>
      <button class="success" id="btnSaveLearn" onclick="saveWordEditsAndLearn()">💾 Salva Modifiche e Impara da questo Schema</button>
      <button class="secondary" onclick="exportAsWordDoc()">📄 Scarica Word (.doc)</button>
      <button onclick="downloadCurrentJson()">⬇️ Scarica JSON</button>
    </div>

    <div id="saveLearnBanner" style="margin-bottom:12px;"></div>
    <div id="wordEditorContainer">
      <p style="color:#64748b; text-align:center; padding:30px;">Genera uno schema al passo 2 (oppure attendi il caricamento dell'ultimo schema generato) per aprirlo nell'Editor Word.</p>
    </div>
  </div>

  <script>
    let currentSchema = null;
    let editorLayoutMode = 'split'; // 'split' | 'page'
    let lastFocusedEditable = null;

    function fileToBase64(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
    }

    function escapeHtml(str) {
      return (str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    // Converte uno StudyBlock nel testo formattato in stile Word di Maria (Titolo/Ancora + punti elenco + domande-trigger)
    function blockToMariaWordText(block) {
      const row = block.mariaRow || {};
      const lines = [];
      const mainLineParts = [];
      if (row.leftAnchor) mainLineParts.push(row.leftAnchor.trim());

      const cPhrase = ((row.centerConcept || {}).variants || {}).phrase || ((row.centerConcept || {}).variants || {}).keyword || '';
      const rTarget = row.rightTarget || {};
      const rAns = (rTarget.answerVariants || {}).keyword || '';

      if (cPhrase && cPhrase.trim() !== (row.leftAnchor || '').trim()) {
        mainLineParts.push(cPhrase.trim());
      }
      if (rTarget.isTriggerQuestion && rTarget.questionText) {
        const qTxt = rTarget.questionText.trim();
        if (!mainLineParts.join(' ').includes(qTxt)) {
          mainLineParts.push(qTxt);
        }
      } else if (rAns && !mainLineParts.join(' ').includes(rAns.trim())) {
        mainLineParts.push((row.logicalOperator || '→') + ' ' + rAns.trim());
      }

      lines.push(mainLineParts.join('    '));

      const subs = row.subRows || [];
      for (const sr of subs) {
        const subPhrase = ((sr.centerConcept || {}).variants || {}).phrase || ((sr.centerConcept || {}).variants || {}).keyword || '';
        const srRight = sr.rightTarget || {};
        let subLine = '- ' + (subPhrase || sr.leftAnchor || '').trim();
        if (srRight.isTriggerQuestion && srRight.questionText && !subLine.includes(srRight.questionText.trim())) {
          subLine += ' ' + srRight.questionText.trim();
        }
        if (subLine.trim() !== '-') lines.push(subLine);
      }

      return lines.join('\\n');
    }

    function renderOriginalParagraphWithHighlights(block) {
      const tokens = block.caviardageTokens || [];
      if (!tokens.length) return escapeHtml(block.sourceParagraph || '');
      return tokens.map(t => {
        const txt = escapeHtml(t.symbolReplacement || t.text);
        if (t.kept) return `<span class="kept-word" title="Parola mantenuta (${t.pos})">${txt}</span>`;
        if (t.isHiddenAnswer) return `<span class="hidden-word" title="Risposta nascosta da Domanda-Trigger">${escapeHtml(t.text)}</span>`;
        return `<span style="color:#64748b;">${escapeHtml(t.text)}</span>`;
      }).join(' ');
    }

    function renderWordEditor() {
      const container = document.getElementById('wordEditorContainer');
      if (!currentSchema || !currentSchema.blocks || !currentSchema.blocks.length) {
        container.innerHTML = '<p style="color:#64748b; text-align:center; padding:24px;">Nessuno schema caricato. Genera uno schema al Passo 2 qui sopra.</p>';
        return;
      }

      // Salva eventuali modifiche già digitate prima di cambiare vista
      syncEditsFromDomToMemory();

      if (editorLayoutMode === 'split') {
        let html = '';
        currentSchema.blocks.forEach((b, idx) => {
          const wordText = b._userEditedWordText !== undefined ? b._userEditedWordText : blockToMariaWordText(b);
          b._userEditedWordText = wordText;
          html += `
            <div class="editor-grid-row">
              <div class="orig-box">
                <div class="block-header-num"><span>Paragrafo Originale #${idx + 1}</span><span>Giallo = Mantenuto</span></div>
                <div>${renderOriginalParagraphWithHighlights(b)}</div>
              </div>
              <div>
                <div class="block-header-num"><span>Blocco Schema Word #${idx + 1} (Modificabile)</span><span>Stile Maria</span></div>
                <div class="word-sheet-block" contenteditable="true" data-block-idx="${idx}" onfocus="lastFocusedEditable=this">${escapeHtml(wordText)}</div>
              </div>
            </div>`;
        });
        container.innerHTML = html;
      } else {
        let pageHtml = `<div class="word-single-page"><h2 style="text-align:center; text-transform:uppercase; border-bottom:2px solid #1e293b; padding-bottom:8px; margin-bottom:24px;">${escapeHtml(currentSchema.title || 'Schema di Studio')}</h2>`;
        currentSchema.blocks.forEach((b, idx) => {
          const wordText = b._userEditedWordText !== undefined ? b._userEditedWordText : blockToMariaWordText(b);
          b._userEditedWordText = wordText;
          pageHtml += `
            <div style="margin-bottom:18px;">
              <div class="block-header-num"><span>Blocco #${idx + 1}</span></div>
              <div class="word-sheet-block" style="border:1px dashed #cbd5e1; border-left:4px solid #2563eb; min-height:60px;" contenteditable="true" data-block-idx="${idx}" onfocus="lastFocusedEditable=this">${escapeHtml(wordText)}</div>
            </div>`;
        });
        pageHtml += `</div>`;
        container.innerHTML = pageHtml;
      }
    }

    function syncEditsFromDomToMemory() {
      if (!currentSchema || !currentSchema.blocks) return;
      const editables = document.querySelectorAll('.word-sheet-block[data-block-idx]');
      editables.forEach(el => {
        const idx = parseInt(el.getAttribute('data-block-idx'), 10);
        if (!isNaN(idx) && currentSchema.blocks[idx]) {
          currentSchema.blocks[idx]._userEditedWordText = el.innerText.trim();
        }
      });
    }

    function setEditorLayout(mode) {
      editorLayoutMode = mode;
      renderWordEditor();
    }

    function insertAtCursor(textToInsert) {
      const target = lastFocusedEditable || document.querySelector('.word-sheet-block[data-block-idx]');
      if (!target) return;
      target.focus();
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0 && target.contains(sel.anchorNode)) {
        const range = sel.getRangeAt(0);
        range.deleteContents();
        const node = document.createTextNode(textToInsert);
        range.insertNode(node);
        range.setStartAfter(node);
        range.setEndAfter(node);
        sel.removeAllRanges();
        sel.addRange(range);
      } else {
        target.innerText += textToInsert;
      }
    }

    async function saveWordEditsAndLearn() {
      if (!currentSchema || !currentSchema.blocks || !currentSchema.blocks.length) {
        alert('Genera prima uno schema da modificare!');
        return;
      }
      syncEditsFromDomToMemory();
      const btn = document.getElementById('btnSaveLearn');
      btn.disabled = true;
      const banner = document.getElementById('saveLearnBanner');
      banner.innerHTML = '<div style="padding:10px 14px; background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px;">⏳ Salvataggio modifiche e ri-addestramento automatico dello stile di Maria in corso...</div>';

      try {
        const blocksPayload = currentSchema.blocks.map((b, idx) => ({
          order: idx + 1,
          sourceParagraph: b.sourceParagraph,
          editedWordText: b._userEditedWordText !== undefined ? b._userEditedWordText : blockToMariaWordText(b)
        }));

        const res = await fetch('/api/learn-from-word-editor', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            schemaId: currentSchema.id,
            title: currentSchema.title,
            blocks: blocksPayload
          })
        });
        const data = await res.json();
        if (data.error) throw new Error(data.error);

        currentSchema = data.schema;
        // Mantieni il testo modificato dall'utente nei blocchi aggiornati
        currentSchema.blocks.forEach((b, i) => {
          if (blocksPayload[i]) b._userEditedWordText = blocksPayload[i].editedWordText;
        });
        renderWordEditor();
        refreshHealth();

        const ana = data.analysis || {};
        banner.innerHTML =
          `<div style="padding:12px 16px; background:#dcfce7; border:1px solid #86efac; color:#14532d; border-radius:8px;">` +
          `✅ <b>${data.message}</b><br>` +
          `• Nuovo tasso parole mantenute (keptTokenRatio): <b>${((ana.averageKeptTokenRatio || 0) * 100).toFixed(1)}%</b> | ` +
          `Totale coppie allineate in memoria: <b>${ana.alignedPairsCount || 0}</b> | ` +
          `Domande-Trigger totali apprese: <b>${(ana.triggerQuestionPatterns || []).length}</b>` +
          `</div>`;
      } catch (e) {
        banner.innerHTML = `<div style="padding:10px; background:#fee2e2; color:#991b1b; border-radius:8px;">Errore: ${e.message}</div>`;
      } finally {
        btn.disabled = false;
      }
    }

    function exportAsWordDoc() {
      if (!currentSchema || !currentSchema.blocks) {
        alert('Nessuno schema da esportare!');
        return;
      }
      syncEditsFromDomToMemory();
      const title = currentSchema.title || 'Schema_Studio_Maria';
      let bodyHtml = `<h1 style="font-family:Calibri,sans-serif; font-size:18pt; text-transform:uppercase; border-bottom:1px solid #000; padding-bottom:6pt;">${escapeHtml(title)}</h1>`;
      currentSchema.blocks.forEach((b, idx) => {
        const txt = b._userEditedWordText !== undefined ? b._userEditedWordText : blockToMariaWordText(b);
        const linesHtml = txt.split('\\n').map((ln, lIdx) => {
          const clean = escapeHtml(ln).replace(/\\t/g, '&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;').replace(/  /g, '&nbsp;&nbsp;');
          if (lIdx === 0 && !ln.trim().startsWith('-')) {
            return `<p style="font-family:Calibri,sans-serif; font-size:12pt; margin:10pt 0 3pt 0;"><b>${clean}</b></p>`;
          }
          return `<p style="font-family:Calibri,sans-serif; font-size:11.5pt; margin:2pt 0 2pt 18pt;">${clean}</p>`;
        }).join('');
        bodyHtml += `<div style="margin-bottom:12pt;">${linesHtml}</div>`;
      });

      const wordDocContent =
        `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">` +
        `<head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head><body>${bodyHtml}</body></html>`;

      const blob = new Blob(['\\ufeff', wordDocContent], { type: 'application/msword' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = title.replace(/[^a-zA-Z0-9_-]+/g, '_') + '.doc';
      a.click();
    }

    function downloadCurrentJson() {
      if (!currentSchema) {
        alert('Genera prima uno schema!');
        return;
      }
      const cleanCopy = JSON.parse(JSON.stringify(currentSchema));
      (cleanCopy.blocks || []).forEach(b => delete b._userEditedWordText);
      const blob = new Blob([JSON.stringify(cleanCopy, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'schema_caviardage_generato.json';
      a.click();
    }

    async function refreshHealth() {
      const r = await fetch('/api/health');
      const d = await r.json();
      document.getElementById('statusBox').innerHTML =
        `<b>Motore AI attivo:</b> <span class="badge">${d.activeGenerationMode}</span> &nbsp;|&nbsp; ` +
        `<b>Chiave Gemini:</b> ${d.geminiConfigured ? '✅ Configurata' : '⚠️ Non configurata'} &nbsp;|&nbsp; ` +
        `<b>Coppie (Libro + Schema) in memoria:</b> <b>${d.uploadedPairsCount}</b> &nbsp;|&nbsp; ` +
        `<span style="color:#15803d; font-weight:600;">✔ Riparazione automatica PDF (legature fi/fl/ff + numeri) attiva</span>`;
    }

    async function loadLatestSchemaOnStart() {
      try {
        const r = await fetch('/api/latest-schema');
        const d = await r.json();
        if (d.hasSchema && d.schema) {
          currentSchema = d.schema;
          renderWordEditor();
        }
      } catch (e) {}
    }

    async function uploadAndLearn() {
      const origInput = document.getElementById('origFile');
      const schemaInput = document.getElementById('schemaFile');
      if (!origInput.files.length || !schemaInput.files.length) {
        alert('Seleziona sia il file del Libro/Appunti sia il file dello Schema di Maria!');
        return;
      }
      const btn = document.getElementById('btnLearn');
      btn.disabled = true;
      document.getElementById('learnOut').innerHTML = 'Estrazione PDF (con riparazione legature fi/fl/ff), allineamento Many-to-One e calcolo Caviardage...';
      try {
        const origB64 = await fileToBase64(origInput.files[0]);
        const schemaB64 = await fileToBase64(schemaInput.files[0]);
        const res = await fetch('/api/learn-style', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            originalFileBase64: origB64,
            originalFileName: origInput.files[0].name,
            schemaFileBase64: schemaB64,
            schemaFileName: schemaInput.files[0].name,
            corpusName: document.getElementById('corpusName').value,
            append: true
          })
        });
        const data = await res.json();
        document.getElementById('learnOut').innerHTML =
          `✅ <b>Stile appreso da:</b> ${data.corpusName}<br>` +
          `• Paragrafi analizzati: <b>${data.totalParagraphsAnalyzed}</b> | Coppie allineate: <b>${data.alignedPairsCount}</b><br>` +
          `• Tasso parole mantenute: <b>${(data.averageKeptTokenRatio * 100).toFixed(1)}%</b> | Domande-Trigger rilevate: <b>${(data.triggerQuestionPatterns || []).length}</b>`;
        refreshHealth();
      } catch (e) {
        document.getElementById('learnOut').innerHTML = `<span style="color:red;">Errore: ${e.message}</span>`;
      } finally {
        btn.disabled = false;
      }
    }

    async function resetStyle() {
      await fetch('/api/reset-style', { method: 'POST', body: '{}' });
      document.getElementById('learnOut').innerHTML = 'Archivio coppie azzerato. Ora puoi caricare da zero i tuoi file.';
      refreshHealth();
    }

    async function generateOnNewText() {
      const fInput = document.getElementById('newTextFile');
      const rawText = document.getElementById('newTextRaw').value.trim();
      const maxP = document.getElementById('maxParas').value;
      if (!fInput.files.length && !rawText) {
        alert('Seleziona un file PDF/DOC/TXT oppure incolla un testo!');
        return;
      }
      const btn = document.getElementById('btnGen');
      btn.disabled = true;
      document.getElementById('genOut').innerHTML = 'Estrazione testo pulito e generazione schema in corso...';
      try {
        let payload = { preferredView: 'caviardage', maxParagraphs: maxP ? parseInt(maxP, 10) : null };
        if (fInput.files.length) {
          payload.newFileBase64 = await fileToBase64(fInput.files[0]);
          payload.newFileName = fInput.files[0].name;
          payload.title = 'Schema Caviardage — ' + fInput.files[0].name;
        } else {
          payload.title = 'Schema Caviardage — Nuovo Testo';
          payload.paragraphs = rawText.split(/\\n\\s*\\n+/).map(s => s.trim()).filter(Boolean);
        }
        const res = await fetch('/api/generate-schema', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const schema = await res.json();
        currentSchema = schema;
        renderWordEditor();
        document.getElementById('genOut').innerHTML =
          `✅ <b>Schema generato (${(schema.blocks || []).length} blocchi)!</b> ` +
          `Ora puoi modificarlo direttamente nell'<b>Editor Word qui sotto</b> oppure scaricarlo in <code>.doc</code> / <code>.json</code>.`;
      } catch (e) {
        document.getElementById('genOut').innerHTML = `<span style="color:red;">Errore: ${e.message}</span>`;
      } finally {
        btn.disabled = false;
      }
    }

    refreshHealth();
    loadLatestSchemaOnStart();
  </script>
</body>
</html>
"""

try:
    from fastapi import FastAPI  # type: ignore
    from fastapi.middleware.cors import CORSMiddleware  # type: ignore
    from fastapi.responses import HTMLResponse  # type: ignore

    app = FastAPI(
        title="DSA Study Schema & Caviardage AI Backend",
        description="Backend NLP + Google Gemini + Editor Word per apprendimento Stile Maria.",
        version="1.2.0",
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins + ["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.get("/", response_class=HTMLResponse)
    def root_ui() -> str:
        return UPLOAD_UI_HTML

    register_routes(app)

except ImportError:
    app = None


class _NativeFallbackHandler(BaseHTTPRequestHandler):
    """Server HTTP standard-library compatibile con gli stessi endpoint di FastAPI + pagina web su `/`."""

    def _send_json(self, status_code: int, data: dict[str, Any]) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status_code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _send_html(self, html: str) -> None:
        body = html.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self) -> None:  # noqa: N802
        self._send_json(200, {"ok": True})

    def do_GET(self) -> None:  # noqa: N802
        if self.path in {"/", "/index.html"}:
            self._send_html(UPLOAD_UI_HTML)
        elif self.path.startswith("/api/health"):
            cfg = get_settings()
            self._send_json(
                200,
                {
                    "status": "ok",
                    "llmProvider": cfg.llm_provider,
                    "geminiConfigured": cfg.is_gemini_configured,
                    "geminiModel": cfg.gemini_model,
                    "activeGenerationMode": backend_service.generator.active_mode,
                    "nlpEngine": backend_service.processor.engine_name,
                    "uploadedPairsCount": len(backend_service.get_uploaded_pairs_registry()),
                },
            )
        elif self.path.startswith("/api/latest-schema"):
            schema = backend_service.get_latest_schema()
            self._send_json(200, {"hasSchema": schema is not None, "schema": schema})
        elif self.path.startswith("/api/learned-style"):
            analysis = backend_service.get_or_learn_default_maria_style()
            self._send_json(
                200,
                {
                    "uploadedPairs": [
                        {"corpusName": p["corpusName"], "addedAt": p["addedAt"]}
                        for p in backend_service.get_uploaded_pairs_registry()
                    ],
                    "analysis": analysis.model_dump(exclude_none=True),
                },
            )
        else:
            self._send_json(404, {"error": "Endpoint non trovato"})

    def do_POST(self) -> None:  # noqa: N802
        length = int(self.headers.get("Content-Length", "0"))
        raw_body = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
        payload = json.loads(raw_body) if raw_body else {}

        from app.schemas.style_dna import LearnFromDiffRequest

        try:
            if self.path.startswith("/api/reset-style"):
                backend_service.reset_uploaded_pairs()
                self._send_json(200, {"ok": True, "message": "Archivio coppie azzerato."})
            elif self.path.startswith("/api/learn-style"):
                res = handle_learn_style_payload(payload)
                self._send_json(200, res)
            elif self.path.startswith("/api/generate-schema"):
                res = handle_generate_schema_payload(payload)
                self._send_json(200, res)
            elif self.path.startswith("/api/learn-from-word-editor"):
                res = handle_learn_from_word_editor_payload(payload)
                self._send_json(200, res)
            elif self.path.startswith("/api/learn-from-diff"):
                req = LearnFromDiffRequest.model_validate(payload)
                updated = backend_service.update_style_from_diff(req)
                self._send_json(200, updated.model_dump(exclude_none=True))
            else:
                self._send_json(404, {"error": f"Endpoint POST non trovato: {self.path}"})
        except Exception as exc:
            self._send_json(500, {"error": str(exc)})


if __name__ == "__main__":
    port = 8000
    print("=" * 76)
    print(f"🚀 Server Backend + Editor Word avviato su: http://localhost:{port}")
    print(f"👉 Apri http://localhost:{port} nel browser!")
    print("=" * 76)
    server = HTTPServer(("0.0.0.0", port), _NativeFallbackHandler)
    server.serve_forever()
