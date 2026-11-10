"""
ESTRATTORE TESTO E LAYOUT SPAZIALE DA PDF / DOC / DOCX / TXT (`backend/app/nlp/pdf_parser.py`)
----------------------------------------------------------------------------------------------
Permette all'utente di caricare direttamente i propri file:
- `.pdf` (es. `estetica.pdf`, `Vuoto 1.pdf`, `Letteratura tedesca .pdf`, `Vuoto 12.pdf`)
- `.doc` / `.docx` (es. `appuntiAriosto.doc`, `appuntiTasso.doc`)
- `.txt` / `.md`

Include il modulo di **Riparazione Automatica Ligature PDF (`repair_extracted_pdf_text`)**:
I PDF generati da macOS Quartz / Apple Pages (come `Letteratura tedesca .pdf`, `Vuoto 5.pdf`, `Vuoto 12.pdf`)
separano i glifi di legatura (`fi`, `fl`, `ff`, `ffi`, `ffl`) dal corpo della parola e li scaricano a fine pagina,
trasformando ad esempio `"filosofia"` in `"loso a"`, `"film"` in `"lm"`, `"autobiografia"` in `"autobiogra a"`,
`"caffè"` in `"ca è"`, `"Goffredo"` in `"Go redo"`, `"sconfitta"` in `"Scon tta"`.
Questo modulo ricostruisce automaticamente tutte le parole italiane spezzate dalle legature PDF
ed elimina i residui `fi / ff / fl / ffi` a fondo pagina.
"""
from __future__ import annotations

import io
import re
import shutil
import subprocess
import tempfile
import zipfile
import zlib
from pathlib import Path

# ---------------------------------------------------------------------------
# Riparazione automatica delle legature PDF (fi, fl, ff, ffi, ffl) in Italiano
# ---------------------------------------------------------------------------

UNICODE_LIGATURES = {
    "\ufb00": "ff",
    "\ufb01": "fi",
    "\ufb02": "fl",
    "\ufb03": "ffi",
    "\ufb04": "ffl",
    "\ufb05": "st",
    "\ufb06": "st",
}

# Regole morfologiche/lessicali per ricomporre le parole italiane spezzate da macOS Quartz PDF
ITALIAN_LIGATURE_REPAIRS: list[tuple[re.Pattern[str], str]] = [
    # 1. Parole con doppia legatura o radice "filosof-"
    (re.compile(r"\bloso\s+([aei])\b", re.IGNORECASE), r"filosofi\1"),
    (re.compile(r"\bloso\s+(co|ca|ci|che)\b", re.IGNORECASE), r"filosofi\1"),
    (re.compile(r"\blosofia\b", re.IGNORECASE), "filosofia"),
    (re.compile(r"\blosofo\b", re.IGNORECASE), "filosofo"),
    # 2. Suffissi "-grafia / -grafico / -grafiche" (autobiografia, biografia, cinematografiche, ecc.)
    (re.compile(r"\b([A-Za-zÀ-ÖØ-öø-ÿ]*gra)\s+(a|e|o|ca|co|ci|che)\b"), r"\1fi\2"),
    # 3. Suffissi "-fica / -ficato / -ficazione / -ficandosi" (significato, unificazione, scientifica, giustificandosi, identificata)
    (re.compile(r"\b([A-Za-zÀ-ÖØ-öø-ÿ]{3,}i)\s+(ca[A-Za-zÀ-ÖØ-öø-ÿ]*|co\b|ci\b|che\b|cazion[ei]\b|candosi\b)"), r"\1fi\2"),
    # 4. Suffissi "-ficio / -fici / -ficiale" (edifici, superficiale, ufficiale, artificio)
    (re.compile(r"\b(edi|super|art[ie]|u|sacri|bene)\s+(ci[A-Za-zÀ-ÖØ-öø-ÿ]*|cio\b|ci\b)", re.IGNORECASE), r"\1fi\2"),
    # 5. Parole con "fi" interno spezzato da spazio
    (re.compile(r"\bde\s+(nit[oaie]|nir[A-Za-z]*|nisce|nendo|nizion[ei])\b", re.IGNORECASE), r"defi\1"),
    (re.compile(r"\bpaci\s+(st[aieo]|smo|co|ca)\b", re.IGNORECASE), r"pacifi\1"),
    (re.compile(r"\b([Ss]con)\s+(tt[aoe])\b"), r"\1fi\2"),
    (re.compile(r"\bin\s+(nit[oaie]|nito)\b", re.IGNORECASE), r"infi\1"),
    (re.compile(r"\bs\s+(dar[A-Za-z]*|da\b|de\b|dante\b)", re.IGNORECASE), r"sfi\1"),
    (re.compile(r"\bri\s+(ut[A-Za-z]*)\b", re.IGNORECASE), r"rifi\1"),
    # 6. Parole con "ffi" / "ff" interno spezzato da spazio
    (re.compile(r"\b(di)\s+(colt[àa]|cil[ei]|cilmente|da[A-Za-z]*)\b", re.IGNORECASE), r"\1ffi\2"),
    (re.compile(r"\b(anna)\s+(atoio|are)\b", re.IGNORECASE), r"\1ffi\2"),
    (re.compile(r"\b(a)\s+(anc[A-Za-z]*|tt[A-Za-z]*|nch[eé])\b", re.IGNORECASE), r"\1ffi\2"),
    (re.compile(r"\b(u)\s+(ci[A-Za-z]*)\b", re.IGNORECASE), r"\1ffi\2"),
    (re.compile(r"\b(su)\s+(cien[A-Za-z]*)\b", re.IGNORECASE), r"\1ffi\2"),
    (re.compile(r"\b(ca)\s+(è|e')\b", re.IGNORECASE), r"\1ffè"),
    (re.compile(r"\b(o)\s+(es[oaie]|ender[A-Za-z]*|ensiv[oaie]|rir[A-Za-z]*|ert[oaie])\b", re.IGNORECASE), r"\1ff\2"),
    (re.compile(r"\b(a)\s+(erm[A-Za-z]*|ront[A-Za-z]*|ascina[A-Za-z]*|ett[oaie]|id[A-Za-z]*|resch[A-Za-z]*)\b", re.IGNORECASE), r"\1ff\2"),
    (re.compile(r"\b(so)\s+(rir[A-Za-z]*|er[A-Za-z]*|erenza|oc[A-Za-z]*)\b", re.IGNORECASE), r"\1ff\2"),
    (re.compile(r"\b(di)\s+(eren[A-Za-z]*|us[oaie]|onder[A-Za-z]*)\b", re.IGNORECASE), r"\1ff\2"),
    (re.compile(r"\b(e)\s+(ett[A-Za-z]*|icac[A-Za-z]*|icien[A-Za-z]*)\b", re.IGNORECASE), r"\1ff\2"),
    (re.compile(r"\b(ra)\s+(orz[A-Za-z]*|igura[A-Za-z]*|inat[oaie])\b", re.IGNORECASE), r"\1ff\2"),
    (re.compile(r"\b(Go)\s+(redo)\b"), r"\1ff\2"),
    (re.compile(r"\b(Ho)\s+(man[A-Za-z]*)\b"), r"\1ff\2"),
    (re.compile(r"\b(Beer-Ho)\s+(mann)\b"), r"\1ff\2"),
    # 7. Parole con "fl" interno spezzato da spazio
    (re.compile(r"\b(ri)\s+(ession[ei]|etter[A-Za-z]*|ess[oaie]|esso)\b", re.IGNORECASE), r"\1fl\2"),
    (re.compile(r"\b(in)\s+(uen[A-Za-z]*|uss[oi]|igg[A-Za-z]*)\b", re.IGNORECASE), r"\1fl\2"),
    (re.compile(r"\b(con)\s+(itt[A-Za-z]*)\b", re.IGNORECASE), r"\1fl\2"),
    (re.compile(r"\b(a)\s+(itt[oaie]|igger[A-Za-z]*)\b", re.IGNORECASE), r"\1fl\2"),
    # 8. Parole dove "fi" iniziale è caduto senza lasciare spazio interno ("lm" -> "film", "gura" -> "figura", ecc.)
    (re.compile(r"\blm\b"), "film"),
    (re.compile(r"\bLm\b"), "Film"),
    (re.compile(r"\b(gur[aeo]|gurazion[ei])\b"), r"fi\1"),
    (re.compile(r"\b(Gur[aeo])\b"), lambda m: "Fi" + m.group(1).lower()),
    (re.compile(r"\b(Due|due|tre|una|la|della|sua)\s+guri\b"), r"\1 figure"),
    (re.compile(r"\b(il|un|del|al|dal|col|suo)\s+glio\b", re.IGNORECASE), r"\1 figlio"),
    (re.compile(r"\bglio\s+di\b", re.IGNORECASE), "figlio di"),
    (re.compile(r"\b(la|una|della|alla|dalla|sua)\s+glia\b", re.IGNORECASE), r"\1 figlia"),
    (re.compile(r"\bglia\s+di\b", re.IGNORECASE), "figlia di"),
    (re.compile(r"\bnch[eé]\b", re.IGNORECASE), "finché"),
    (re.compile(r"\bnzion([ei])\b", re.IGNORECASE), r"finzion\1"),
    (re.compile(r"\b(nirl[oaie]|nirlo|nire|nisce|niscono|nit[oaie])\b"), r"fi\1"),
    (re.compile(r"\b(nal[ei]|nalmente)\b"), r"fi\1"),
    (re.compile(r"\b(la|alla|dalla|nella|sulla|una|di)\s+ne\b"), r"\1 fine"),
    (re.compile(r"\bno\s+(a\b|ad\b|al\b|allo\b|alla\b|ai\b|agli\b|alle\b|all')", re.IGNORECASE), r"fino \1"),
    (re.compile(r"\bper\s+ni\b", re.IGNORECASE), "per fini"),
    (re.compile(r"\b(la|una)\s+accola\b", re.IGNORECASE), r"\1 fiaccola"),
    (re.compile(r"\blone\b"), "filone"),
]


def repair_extracted_pdf_text(text: str, preserve_layout: bool = False) -> str:
    """
    Ripara il testo estratto dai PDF (in particolare quelli generati da macOS Quartz / Apple Pages):
    1. Converte le legature Unicode (`ﬁ`, `ﬂ`, `ﬀ`, `ﬃ`, `ﬄ`) nei caratteri ASCII standard;
    2. Elimina le righe orfane contenenti solo `fi`, `fl`, `ff`, `ffi`, `ffl` scaricate a fondo pagina;
    3. Ricostruisce le parole italiane spezzate dalla perdita della legatura (`filosofia`, `film`,
       `autobiografia`, `caffè`, `Goffredo`, `sconfitta`, `riflessioni`, `difficoltà`, `fino`, `fine`, ecc.).
    """
    if not text:
        return text

    for uni_lig, ascii_lig in UNICODE_LIGATURES.items():
        text = text.replace(uni_lig, ascii_lig)

    # Rimuovi le righe orfane composte esclusivamente da legature ("fi", "ff", "fl", "ffi", "ffl")
    cleaned_lines: list[str] = []
    for raw_line in text.splitlines():
        if re.fullmatch(r"\s*(?:fi|fl|ff|ffi|ffl)(?:\s+(?:fi|fl|ff|ffi|ffl))*\s*", raw_line):
            continue
        cleaned_lines.append(raw_line)

    repaired = "\n".join(cleaned_lines)

    # Applica le regole di ricostruzione lessicale e morfologica italiana
    for pattern, replacement in ITALIAN_LIGATURE_REPAIRS:
        repaired = pattern.sub(replacement, repaired)

    return repaired


def resolve_user_path(raw_path: str) -> Path:
    """
    Converte automaticamente percorsi Windows (es. `C:\\Users\\User\\Desktop\\Appunti Maria\\...`)
    in percorsi WSL (`/mnt/c/Users/User/Desktop/Appunti Maria/...`) quando eseguito su Linux/WSL,
    e rimuove eventuali virgolette attorno al percorso.
    """
    cleaned = raw_path.strip().strip('"').strip("'")
    m = re.match(r"^([A-Za-z]):[\\/](.*)$", cleaned)
    if m and Path("/mnt").exists():
        drive = m.group(1).lower()
        rest = m.group(2).replace("\\", "/")
        wsl_path = Path(f"/mnt/{drive}/{rest}")
        if wsl_path.exists():
            return wsl_path
    return Path(cleaned).expanduser()


def extract_text_from_file(file_path: str | Path, preserve_layout: bool = False) -> str:
    """
    Legge un file `.pdf`, `.doc`, `.docx`, `.txt` o `.md` dal disco.
    Se `preserve_layout=True`, mantiene la spaziatura orizzontale tipica degli schemi Caviardage.
    """
    path = resolve_user_path(str(file_path)) if isinstance(file_path, str) else file_path
    if not path.exists():
        raise FileNotFoundError(f"File non trovato: {path}")

    data = path.read_bytes()
    return extract_text_from_bytes(data, filename=path.name, preserve_layout=preserve_layout)


def extract_text_from_bytes(
    data: bytes,
    filename: str = "documento.txt",
    preserve_layout: bool = False,
) -> str:
    """
    Estrae il testo a partire dai byte grezzi di un file caricato (via web o da disco).
    Supporta `.pdf`, `.docx`, `.doc`, `.txt`, `.md` e applica automaticamente `repair_extracted_pdf_text`.
    """
    suffix = Path(filename).suffix.lower()

    if suffix in {".txt", ".md"}:
        return repair_extracted_pdf_text(_decode_bytes(data), preserve_layout=preserve_layout)

    if suffix == ".docx":
        return repair_extracted_pdf_text(_extract_from_docx_bytes(data), preserve_layout=preserve_layout)

    if suffix == ".doc":
        return repair_extracted_pdf_text(_extract_from_doc_bytes(data), preserve_layout=preserve_layout)

    if suffix == ".pdf" or data.startswith(b"%PDF"):
        raw_pdf_text = _extract_from_pdf_bytes(data, preserve_layout=preserve_layout)
        return repair_extracted_pdf_text(raw_pdf_text, preserve_layout=preserve_layout)

    return repair_extracted_pdf_text(_decode_bytes(data), preserve_layout=preserve_layout)


def _decode_bytes(data: bytes) -> str:
    for enc in ("utf-8", "utf-8-sig", "cp1252", "latin-1"):
        try:
            return data.decode(enc)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


def _extract_from_pdf_bytes(data: bytes, preserve_layout: bool = False) -> str:
    """Estrae il testo da un PDF provando PyMuPDF -> pdftotext (Ubuntu WSL) -> pypdf -> parser nativo."""
    # 1. Prova PyMuPDF (`fitz`)
    try:
        import fitz  # type: ignore

        doc = fitz.open(stream=data, filetype="pdf")
        pages_text: list[str] = []
        for page in doc:
            if preserve_layout:
                words = page.get_text("words")
                pages_text.append(_reconstruct_spatial_lines_from_words(words))
            else:
                pages_text.append(page.get_text("text"))
        doc.close()
        text = "\n\n".join(pages_text).strip()
        if text:
            return text
    except ImportError:
        pass
    except Exception:
        pass

    # 2. Prova `pdftotext` (Poppler, standard su Ubuntu WSL)
    pdftotext_bin = shutil.which("pdftotext")
    if pdftotext_bin:
        try:
            with tempfile.NamedTemporaryFile(suffix=".pdf", delete=True) as tmp:
                tmp.write(data)
                tmp.flush()
                cmd = [pdftotext_bin]
                if preserve_layout:
                    cmd.append("-layout")
                cmd.extend([tmp.name, "-"])
                res = subprocess.run(cmd, capture_output=True, timeout=30, check=False)
                if res.returncode == 0 and res.stdout:
                    text = _decode_bytes(res.stdout).strip()
                    if text:
                        return text
        except Exception:
            pass

    # 3. Prova `pypdf` / `PyPDF2`
    for mod_name in ("pypdf", "PyPDF2"):
        try:
            mod = __import__(mod_name)
            reader = mod.PdfReader(io.BytesIO(data))
            pages = [page.extract_text() or "" for page in reader.pages]
            text = "\n\n".join(pages).strip()
            if text:
                return text
        except ImportError:
            continue
        except Exception:
            continue

    # 4. Fallback puro Python per stream PDF compressi con FlateDecode
    fallback_text = _extract_pdf_streams_fallback(data)
    if fallback_text.strip():
        return fallback_text

    raise RuntimeError(
        "Impossibile estrarre testo dal PDF. Su Ubuntu WSL assicurati che `pdftotext` "
        "(`sudo apt install poppler-utils`) o `pymupdf` (`pip install pymupdf`) sia installato."
    )


def _extract_from_docx_bytes(data: bytes) -> str:
    """Estrae i paragrafi da un file Word `.docx` (archivio ZIP con `word/document.xml`)."""
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as zf:
            xml_bytes = zf.read("word/document.xml")
        xml_str = xml_bytes.decode("utf-8", errors="replace")
        xml_str = xml_str.replace("</w:p>", "\n").replace("<w:tab/>", "\t")
        clean = re.sub(r"<[^>]+>", "", xml_str)
        return clean.strip()
    except Exception:
        return _decode_bytes(data)


def _extract_from_doc_bytes(data: bytes) -> str:
    """Estrae il testo da un file Word `.doc` binario (come `appuntiAriosto.doc`)."""
    for tool in ("antiword", "catdoc"):
        bin_path = shutil.which(tool)
        if bin_path:
            try:
                with tempfile.NamedTemporaryFile(suffix=".doc", delete=True) as tmp:
                    tmp.write(data)
                    tmp.flush()
                    res = subprocess.run([bin_path, tmp.name], capture_output=True, timeout=20, check=False)
                    if res.returncode == 0 and res.stdout:
                        return _decode_bytes(res.stdout).strip()
            except Exception:
                pass

    chunks: list[str] = []
    for match in re.finditer(rb"[\x20-\x7e\xc0-\xff\n\r\t]{25,}", data):
        s = match.group(0).decode("cp1252", errors="ignore")
        if not any(noise in s for noise in ("MSWordDoc", "Word.Document", "Normal.dot", "Times New Roman")):
            chunks.append(s)
    return "\n".join(chunks).strip()


def _extract_pdf_streams_fallback(data: bytes) -> str:
    """Parser puro Python di emergenza per estrarre stringhe testuali da stream PDF `/FlateDecode`."""
    extracted_chunks: list[str] = []
    for match in re.finditer(rb"stream[\r\n]+(.*?)[\r\n]+endstream", data, flags=re.DOTALL):
        raw_stream = match.group(1)
        try:
            decompressed = zlib.decompress(raw_stream)
        except Exception:
            continue
        decoded = decompressed.decode("latin-1", errors="ignore")
        parts: list[str] = []
        for s_match in re.finditer(r"\(([^()\\]*(?:\\.[^()\\]*)*)\)", decoded):
            token = s_match.group(1)
            token = token.replace(r"\(", "(").replace(r"\)", ")").replace(r"\n", "\n").replace(r"\t", "\t")
            parts.append(token)
        if parts:
            extracted_chunks.append(" ".join(parts))
    return "\n\n".join(extracted_chunks)


def _reconstruct_spatial_lines_from_words(words: list[tuple]) -> str:
    """
    Ricostruisce le righe di uno schema spaziale (come `Vuoto 1.pdf`) a partire dalle
    coordinate `(x0, y0, x1, y1, word, ...)` di PyMuPDF, inserendo `\t` quando c'è
    uno spazio vuoto orizzontale (svuotamento/caviardage) tra due gruppi di parole.
    """
    if not words:
        return ""
    sorted_words = sorted(words, key=lambda w: (round(w[1] / 4.0), w[0]))
    lines: list[str] = []
    current_line: list[tuple] = []
    current_y: float | None = None

    for w in sorted_words:
        y0 = float(w[1])
        if current_y is None or abs(y0 - current_y) <= 5.0:
            current_line.append(w)
            if current_y is None:
                current_y = y0
        else:
            lines.append(_format_spatial_line(current_line))
            current_line = [w]
            current_y = y0

    if current_line:
        lines.append(_format_spatial_line(current_line))
    return "\n".join(lines)


def _format_spatial_line(line_words: list[tuple]) -> str:
    """Formatta una riga di parole inserendo tabulazioni dove Maria ha lasciato spazi bianchi."""
    line_words = sorted(line_words, key=lambda w: w[0])
    parts: list[str] = []
    prev_x1: float | None = None

    for w in line_words:
        x0, x1, text = float(w[0]), float(w[2]), str(w[4])
        if prev_x1 is None:
            if x0 > 120:
                parts.append("\t\t" + text)
            elif x0 > 75:
                parts.append("\t" + text)
            else:
                parts.append(text)
        else:
            gap = x0 - prev_x1
            if gap > 35:
                parts.append("\t\t" + text)
            elif gap > 14:
                parts.append("\t" + text)
            elif gap <= 2.5:
                # Se due frammenti sono adiacenti (es. legatura "fi" + "losofia"), uniscili senza spazio!
                parts.append(text)
            else:
                parts.append(" " + text)
        prev_x1 = x1
    return "".join(parts)


def split_into_paragraphs(text: str, min_chars: int = 45) -> list[str]:
    """
    Suddivide il testo originale in paragrafi significativi per lo studio,
    riparando prima eventuali parole spezzate dalle legature PDF.
    """
    repaired = repair_extracted_pdf_text(text, preserve_layout=False)
    normalized = repaired.replace("\r\n", "\n").replace("\r", "\n").replace("\f", "\n\n")
    lines = normalized.splitlines()
    paragraphs: list[str] = []
    buffer: list[str] = []

    for raw_line in lines:
        line = raw_line.strip()
        if not line:
            if buffer:
                merged = " ".join(buffer).strip()
                if len(merged) >= min_chars:
                    paragraphs.append(merged)
                buffer = []
            continue

        # Salta numeri di pagina isolati o intestazioni di lezione brevi
        if re.fullmatch(r"(\(\d{1,2}/\d{1,2}/\d{2,4}\)|Lez(?:ione)?\s*\d+.*|\d{1,3})", line, flags=re.IGNORECASE):
            if buffer:
                merged = " ".join(buffer).strip()
                if len(merged) >= min_chars:
                    paragraphs.append(merged)
                buffer = []
            continue

        buffer.append(line)
        current_len = sum(len(x) for x in buffer)
        if line.endswith(".") and current_len >= 180:
            paragraphs.append(" ".join(buffer).strip())
            buffer = []

    if buffer:
        merged = " ".join(buffer).strip()
        if len(merged) >= min_chars:
            paragraphs.append(merged)

    return paragraphs


def split_schema_into_blocks(schema_text: str) -> list[str]:
    """
    Suddivide uno schema Caviardage/Spaziale di Maria (es. `Vuoto 1.pdf` o `Vuoto 12.pdf`)
    in blocchi concettuali corrispondenti ai paragrafi del testo originale,
    riparando prima le legature PDF.
    """
    repaired = repair_extracted_pdf_text(schema_text, preserve_layout=True)
    normalized = repaired.replace("\r\n", "\n").replace("\r", "\n").replace("\f", "\n\n")
    raw_blocks = re.split(r"\n\s*\n+", normalized)
    blocks: list[str] = []

    for b in raw_blocks:
        cleaned_lines = [
            line.rstrip()
            for line in b.splitlines()
            if line.strip() and not re.fullmatch(r"\d{1,3}", line.strip())
        ]
        if not cleaned_lines:
            continue
        block_str = "\n".join(cleaned_lines)
        if len(re.sub(r"\s+", "", block_str)) >= 12:
            blocks.append(block_str)

    if len(blocks) <= 4 and len(normalized.splitlines()) > 12:
        blocks = []
        current: list[str] = []
        for raw_line in normalized.splitlines():
            stripped = raw_line.strip()
            if not stripped or re.fullmatch(r"\d{1,3}", stripped):
                continue
            leading_spaces = len(raw_line) - len(raw_line.lstrip(" \t"))
            is_new_anchor = stripped.startswith("•") or (leading_spaces <= 2 and len(current) >= 3)
            if is_new_anchor and current:
                blocks.append("\n".join(current))
                current = [raw_line.rstrip()]
            else:
                current.append(raw_line.rstrip())
        if current:
            blocks.append("\n".join(current))

    return blocks
