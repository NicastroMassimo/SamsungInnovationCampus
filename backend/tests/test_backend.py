"""
TEST DEL BACKEND
----------------
    cd backend
    pytest

Nessun test chiama davvero l'LLM: le funzioni di `llm_client` vengono sostituite
con versioni finte, così i test sono veloci, gratuiti e ripetibili.
Nessun test usa dati reali degli studenti: i PDF di prova sono creati al volo.
"""
from __future__ import annotations

import re
from pathlib import Path

import pymupdf
import pytest
from fastapi.testclient import TestClient

from app.ai import llm_client
from app.ai.llm_client import LLMError
from app.config import Settings
from app.generation.schema_builder import raw_to_elements
from app.main import app
from app.schemas.catalog import CATALOG
from app.schemas.style_dna import StyleExample
from app.style import examples as examples_module
from app.style.examples import elements_from_lines, examples_from_files
from app.style.stats import measure
from app.text.alignment import align
from app.text.pdf_text import schema_layout
from app.text.words import kept_groups, mark_kept, tokenize

client = TestClient(app)

PARAGRAPH = "Hegel critica il sentimentalismo romantico. L'arte rivela la verità dello spirito."
PROFILE = {"id": "stile_test", "name": "Test", "schemaType": "indented_page"}


# --------------------------------------------------------------------------- parole

def test_tokenize_separa_apostrofi_e_punteggiatura():
    assert tokenize("L'arte, per Hegel.") == ["L'", "arte", ",", "per", "Hegel", "."]


def test_mark_kept_ritrova_le_parole_e_ignora_quelle_inventate():
    tokens = tokenize(PARAGRAPH)
    kept = mark_kept(tokens, ["Hegel", "sentimentalismo romantico", "parola inventata"])
    assert [t for t, k in zip(tokens, kept) if k] == ["Hegel", "sentimentalismo", "romantico"]


def test_kept_groups_unisce_le_parole_consecutive():
    tokens = tokenize(PARAGRAPH)
    kept = mark_kept(tokens, ["Hegel", "sentimentalismo", "romantico", "verità"])
    assert kept_groups(tokens, kept) == ["Hegel", "sentimentalismo romantico", "verità"]


# --------------------------------------------------------------------------- allineamento

def test_align_segna_le_parole_del_testo_finite_nello_schema():
    source = ("Ludovico Ariosto scrive opere serie con tono ironico . "
              "Ariosto trascorse la vita a Ferrara presso la corte degli Estensi .").split()
    schema = "Ludovico Ariosto tono ironico Ferrara corte Estensi".split()
    result = align(source, schema)
    assert [w for w, k in zip(source, result.kept) if k] == ["Ludovico", "Ariosto", "tono", "ironico", "Ferrara", "corte", "Estensi"]
    assert len(result.matches) == len(schema)


def test_align_senza_parole_in_comune_non_segna_nulla():
    result = align("uno due tre quattro".split(), "alfa beta gamma".split())
    assert not any(result.kept) and result.schema_words_found == 0


# --------------------------------------------------------------------------- lettura degli schemi

def _pdf(lines: list[tuple[float, str]]) -> bytes:
    """PDF di prova: ogni riga è (posizione x, testo); '|' separa gruppi con uno spazio largo."""
    doc = pymupdf.open()
    page = doc.new_page()
    for n, (x, text) in enumerate(lines):
        cursor = x
        for group in text.split("|"):
            page.insert_text((cursor, 60 + n * 20), group.strip(), fontsize=12)
            cursor += pymupdf.get_text_length(group.strip(), fontsize=12) + 40
    return doc.tobytes()


def test_schema_layout_legge_rientri_e_gruppi():
    lines = schema_layout(_pdf([(50, "Ariosto | ironia"), (86, "Ferrara"), (122, "corte"), (50, "Orlando")]))
    assert [(line.indent, line.groups) for line in lines] == [
        (0, ["Ariosto", "ironia"]), (1, ["Ferrara"]), (2, ["corte"]), (0, ["Orlando"])]
    assert "\t" in lines[0].text and lines[0].text.replace("\t", "") == "Ariostoironia"


def test_elements_from_lines_ricava_la_gerarchia_dal_rientro():
    elements = elements_from_lines([("A", 0, "text"), ("B", 2, "text"), ("C", 1, "text"), ("D", 0, "text")])
    assert [(e.text, e.parentId) for e in elements] == [("A", None), ("B", "e1"), ("C", "e1"), ("D", None)]


def test_examples_from_files_collega_le_righe_al_testo():
    source = _pdf([(50, "Ludovico Ariosto scrive opere serie con tono ironico. Ariosto trascorse la vita a Ferrara.")])
    schema = _pdf([(50, "Ludovico Ariosto | ironico"), (86, "Ferrara")])
    examples, summary = examples_from_files(source, [("schema.pdf", schema)], transcribe=lambda images: [])
    assert summary["letturaSchema"] == "testo" and len(examples) == 1
    assert [(e.text, e.indent) for e in examples[0].elements] == [("Ludovico Ariosto\tironico", 0), ("Ferrara", 1)]


def test_examples_from_files_usa_il_modello_visivo_per_le_immagini():
    source = _pdf([(50, "La fotosintesi trasforma la luce in energia chimica nelle piante verdi.")])
    seen = []

    def fake_transcribe(images):
        seen.append(len(images))
        return [StyleExample(elements=elements_from_lines([("fotosintesi", 0, "text"), ("energia chimica", 1, "text")]))]

    examples, summary = examples_from_files(source, [("mappa.png", b"\x89PNG...")], transcribe=fake_transcribe)
    assert seen == [1] and summary["letturaSchema"] == "immagini"
    assert "fotosintesi" in examples[0].text          # abbinato al pezzo di testo giusto


def test_measure_conta_righe_parole_e_rientri():
    example = StyleExample(text="uno due tre quattro cinque sei sette otto nove dieci",
                           elements=elements_from_lines([("uno\tdue", 0, "text"), ("(perché?)", 1, "question")]))
    stats = measure([example])
    assert stats.elementsPer100Words == 20 and stats.questionShare == 0.5
    assert stats.indentedShare == 0.5 and stats.multiGroupShare == 0.5 and stats.copiedShare == 0.667


# --------------------------------------------------------------------------- risposta dell'LLM -> contratto

def test_raw_to_elements_ripulisce_la_risposta_dell_llm():
    raw = [
        {"id": "e1", "padre": "", "testo": "Hegel", "tipo": "titolo", "brano": 0},
        {"id": "e1", "padre": "e1", "testo": "arte", "tipo": "testo", "brano": 0},          # id duplicato
        {"id": "e3", "padre": "inesistente", "testo": "concetto nuovo", "tipo": "testo", "brano": 0},
        {"id": "e4", "padre": "e4", "testo": "", "tipo": "testo"},                          # vuoto: va tolto
    ]
    links = [{"da": "e1", "a": "e3", "etichetta": "critica"}, {"da": "e1", "a": "fantasma"}]
    elements, out_links = raw_to_elements(raw, links, "canvas", [PARAGRAPH])
    assert [e.text for e in elements] == ["Hegel", "arte", "concetto nuovo"]
    assert len({e.id for e in elements}) == 3 and elements[2].parentId is None
    assert [e.origin for e in elements] == ["copied", "copied", "rewritten"]
    assert len(out_links) == 1 and out_links[0].label == "critica"


def test_raw_to_elements_nei_tipi_testuali_il_genitore_segue_il_rientro():
    raw = [{"id": "a", "padre": "", "testo": "A", "tipo": "testo", "rientro": 0},
           {"id": "b", "padre": "", "testo": "B", "tipo": "testo", "rientro": 1}]
    elements, _ = raw_to_elements(raw, [], "text")
    assert elements[1].parentId == "a"


# --------------------------------------------------------------------------- endpoint

@pytest.fixture
def fake_llm(monkeypatch):
    """Sostituisce l'LLM e registra con quali esempi è stato chiamato."""
    calls = []

    def fake_generate(paragraphs, schema_type, examples, notes, stats, user_keywords, settings, thinking_budget=None):
        calls.append({"type": schema_type.id, "examples": examples, "notes": notes, "thinking_budget": thinking_budget, "paragraphs": paragraphs})
        return ([{"id": "e1", "padre": "", "testo": "Hegel", "tipo": "testo", "brano": 0, "rientro": 0},
                 {"id": "e2", "padre": "e1", "testo": "sentimentalismo", "tipo": "testo", "brano": 0, "rientro": 1}], [])

    def fake_words(paragraphs, examples, user_keywords, stats, settings):
        return [["Hegel", "parola inventata"] for _ in paragraphs]

    monkeypatch.setattr(llm_client, "generate_elements", fake_generate)
    monkeypatch.setattr(llm_client, "select_words", fake_words)
    return calls


def _with_uploaded(examples: list[StyleExample]) -> dict:
    """Il profilo di prova con i suoi schemi già fatti: arrivano dal browser, come nell'app."""
    return {**PROFILE, "uploadedExamples": [e.model_dump(mode="json", exclude_none=True) for e in examples]}


def _generate(profile=PROFILE, **extra):
    body = {"title": "Estetica", "paragraphs": [PARAGRAPH], "styleProfile": profile, **extra}
    return client.post("/api/generate-schema", json=body)


def test_generate_schema_restituisce_uno_schema_valido(fake_llm):
    response = _generate()
    assert response.status_code == 200
    schema = response.json()
    assert schema["schemaType"] == "indented_page" and schema["mode"] == "draft"
    assert [e["text"] for e in schema["elements"]] == ["Hegel", "sentimentalismo"]
    assert schema["elements"][1]["parentId"] == "e1" and schema["sources"][0]["text"] == PARAGRAPH
    assert "sourceDocumentId" not in schema          # niente null: Zod li rifiuterebbe


def test_generate_schema_usa_il_tipo_richiesto_e_rifiuta_quelli_sconosciuti(fake_llm):
    assert _generate(schemaType="mind_map").json()["schemaType"] == "mind_map"
    assert fake_llm[-1]["type"] == "mind_map"
    assert _generate(schemaType="inventato").status_code == 422


def test_modalita_assistenza_suggerisce_solo_parole_del_testo(fake_llm):
    schema = _generate(mode="assist").json()
    assert schema["elements"] == [] and schema["sources"][0]["candidates"] == ["Hegel"]


def test_generate_schema_se_l_llm_fallisce_risponde_503_e_lo_dice(monkeypatch):
    def broken(*args, **kwargs):
        raise LLMError("Quota o credito dell'API Gemini esauriti per questo modello.")

    monkeypatch.setattr(llm_client, "generate_elements", broken)
    response = _generate()
    assert response.status_code == 503 and "Quota" in response.json()["detail"]


def test_senza_chiave_l_llm_solleva_un_errore_chiaro():
    with pytest.raises(LLMError, match="non configurato"):
        llm_client.select_words(["testo"], [], [[]], None, Settings(gemini_api_key=""))


def test_il_ciclo_di_apprendimento_e_chiuso(fake_llm):
    """Una correzione salvata deve arrivare come esempio, per primo, alla generazione successiva."""
    corrected = _generate().json()
    corrected["elements"].append({"id": "s1", "parentId": "e1", "text": "romantico", "kind": "text", "indent": 1,
                                  "origin": "student", "sourceIndex": 0})
    learned = client.post("/api/learn-from-correction",
                          json={"styleProfile": PROFILE, "schema": corrected, "correction": {"schemaId": corrected["id"], "added": 1}})
    assert learned.status_code == 200
    profile = learned.json()
    assert len(profile["examples"]) == 1 and profile["corrections"][0]["added"] == 1

    _generate(profile=profile)
    first = fake_llm[-1]["examples"][0]
    assert first.text == PARAGRAPH and "romantico" in [e.text for e in first.elements]


def test_le_indicazioni_di_stile_arrivano_all_llm(fake_llm):
    _generate(profile={**PROFILE, "styleNotes": ["una o due parole per riga"]})
    assert fake_llm[-1]["notes"] == ["una o due parole per riga"]


def test_anteprima_non_mostra_all_llm_il_brano_di_prova(fake_llm):
    profile = _with_uploaded([
        StyleExample(text=f"Testo numero {n} con parole.", elements=elements_from_lines([(f"parola {n}", 0, "text")]))
        for n in range(3)
    ])
    response = client.post("/api/style/preview", json={"styleProfile": profile, "schemaType": "bullet_list"})
    assert response.status_code == 200
    body = response.json()
    sample = body["studentExample"]["text"]
    assert body["schema"]["schemaType"] == "bullet_list"
    assert sample not in [e.text for e in fake_llm[-1]["examples"]]
    assert fake_llm[-1]["thinking_budget"] == 0


def test_anteprima_e_veloce_sceglie_brano_medio_e_limita_esempi(fake_llm):
    huge = " ".join(f"parola{i}" for i in range(600))
    medium = " ".join(f"concetto{i}" for i in range(120))
    profile = _with_uploaded([
        StyleExample(text=huge, elements=elements_from_lines([("parola0", 0, "text")])),
        StyleExample(text=medium, elements=elements_from_lines([("concetto0", 0, "text")])),
        *[StyleExample(text=f"Extra esempio {n} breve.", elements=elements_from_lines([(f"e{n}", 0, "text")])) for n in range(8)],
    ])
    response = client.post("/api/style/preview", json={"styleProfile": profile, "schemaType": "indented_page"})
    assert response.status_code == 200
    assert response.json()["studentExample"]["text"] == medium
    assert len(fake_llm[-1]["examples"]) <= 3
    assert fake_llm[-1]["thinking_budget"] == 0


def test_learn_from_files_rifiuta_svg_e_troppi_file():
    source_pdf = _pdf([(50, "Testo di prova valido.")])
    svg = b"<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>"
    res = client.post(
        "/api/learn-from-files",
        files=[("source", ("appunti.pdf", source_pdf, "application/pdf")), ("schemas", ("xss.svg", svg, "image/svg+xml"))],
    )
    assert res.status_code == 422

    too_many = [("source", ("appunti.pdf", source_pdf, "application/pdf"))] + [
        ("schemas", (f"s{i}.pdf", source_pdf, "application/pdf")) for i in range(13)
    ]
    res_many = client.post("/api/learn-from-files", files=too_many)
    assert res_many.status_code == 422


def test_correct_text_rifiuta_testi_enormi():
    res = client.post("/api/correct-text", json={"text": "a" * 50_005})
    assert res.status_code == 422


def test_analyze_senza_esempi_chiede_di_caricarli(fake_llm):
    response = client.post("/api/style/analyze", json={"styleProfile": PROFILE})
    assert response.status_code == 422 and "descrivi" in response.json()["detail"]


def test_analyze_ordina_tutti_i_tipi_del_catalogo(fake_llm, monkeypatch):
    profile = _with_uploaded([StyleExample(text="a b c", elements=elements_from_lines([("a", 0, "text")]))])
    monkeypatch.setattr(llm_client, "analyze_style", lambda *a: {
        "descrizione": "Scrivi poche parole.", "indicazioni": ["poche parole"],
        "classifica": [{"tipo": "mind_map", "motivo": "rami"}, {"tipo": "inventato", "motivo": "?"}]})
    body = client.post("/api/style/analyze", json={"styleProfile": profile}).json()
    ids = [r["schemaType"] for r in body["ranking"]]
    assert ids[0] == "mind_map" and "inventato" not in ids and sorted(ids) == sorted(t.id for t in CATALOG)


def test_analyze_dice_quale_tipo_e_uguale_ai_suoi_schemi(fake_llm, monkeypatch):
    """La somiglianza arriva al frontend; un solo tipo può essere "uguale" (il primo così segnato)."""
    profile = _with_uploaded([StyleExample(text="a b c", elements=elements_from_lines([("a", 0, "text")]))])
    monkeypatch.setattr(llm_client, "analyze_style", lambda *a: {
        "descrizione": "x", "indicazioni": [],
        "classifica": [{"tipo": "indented_page", "motivo": "rientri", "somiglianza": "uguale"},
                       {"tipo": "bullet_list", "motivo": "punti", "somiglianza": "uguale"},
                       {"tipo": "mind_map", "motivo": "rami", "somiglianza": "diversa"}]})
    ranking = client.post("/api/style/analyze", json={"styleProfile": profile}).json()["ranking"]
    assert [r.get("match") for r in ranking[:3]] == ["same", "similar", "different"]
    assert ranking[3].get("match") is None


def test_learn_from_files_restituisce_gli_esempi_senza_salvare_niente():
    """Il backend non conserva dati degli studenti: gli esempi tornano al browser, che li tiene nel profilo."""
    from app import config

    before = sorted(p.name for p in config.LOCAL_DATA_DIR.rglob("*")) if config.LOCAL_DATA_DIR.exists() else []
    original = _pdf([(50, "Hegel critica il sentimentalismo romantico."), (50, "L'arte rivela la verità dello spirito.")])
    schema = _pdf([(50, "Hegel"), (86, "sentimentalismo romantico"), (50, "arte"), (86, "verità")])
    response = client.post("/api/learn-from-files", files=[
        ("originalPdf", ("testo.pdf", original, "application/pdf")),
        ("schemaFiles", ("schema.pdf", schema, "application/pdf")),
    ])
    assert response.status_code == 200
    body = response.json()
    assert body["esempi"] == len(body["examples"]) >= 1
    assert "Hegel" in [e["text"] for e in body["examples"][0]["elements"]]
    after = sorted(p.name for p in config.LOCAL_DATA_DIR.rglob("*")) if config.LOCAL_DATA_DIR.exists() else []
    assert after == before                              # niente di nuovo su disco


def test_gli_esempi_caricati_arrivano_all_llm(fake_llm):
    caricato = StyleExample(text="Il ciclo dell'acqua.", elements=elements_from_lines([("acqua", 0, "text")]))
    _generate(profile=_with_uploaded([caricato]))
    assert [e.text for e in fake_llm[-1]["examples"]] == ["Il ciclo dell'acqua."]


def test_merge_examples_non_duplica():
    a = StyleExample(text="x", elements=elements_from_lines([("x", 0, "text")]))
    b = StyleExample(text="y", elements=elements_from_lines([("y", 0, "text")]))
    assert [e.text for e in examples_module.merge_examples([a], [a, b])] == ["x", "y"]


def test_health():
    assert client.get("/api/health").json()["status"] == "ok"


def test_il_catalogo_coincide_con_quello_del_frontend():
    """Backend e frontend devono conoscere gli stessi tipi di schema."""
    ts = (Path(__file__).resolve().parents[2] / "frontend/src/domain/catalog.ts").read_text(encoding="utf-8")
    frontend_ids = re.findall(r"^\s*\{\s*id:\s*'([a-z_]+)'", ts, flags=re.M)
    assert frontend_ids == [t.id for t in CATALOG]


def test_negli_elenchi_il_pallino_scritto_nel_testo_non_si_raddoppia():
    raw = [{"id": "a", "padre": "", "testo": "• Tema", "tipo": "testo", "rientro": 0}]
    assert raw_to_elements(raw, [], "text", schema_type="bullet_list")[0][0].text == "Tema"
    assert raw_to_elements(raw, [], "text", schema_type="indented_page")[0][0].text == "• Tema"


def test_ogni_chiamata_all_ai_viene_contata_per_operazione(monkeypatch, tmp_path):
    """Le chiamate di una stessa operazione (es. un capitolo diviso in parti) contano come una richiesta."""
    from types import SimpleNamespace

    from app import usage

    monkeypatch.setattr(usage, "LOCAL_DATA_DIR", tmp_path)
    tokens = SimpleNamespace(prompt_token_count=1000, candidates_token_count=200, thoughts_token_count=50)
    usage.start("genera_schema")
    usage.record("modello", tokens)
    usage.record("modello", tokens)
    usage.start("analisi_stile")
    usage.record("modello", tokens)

    priced = Settings(gemini_api_key="", price_input_per_million=0.5, price_output_per_million=2.0)
    report = usage.summary(priced)
    gen = report["operazioni"]["genera_schema"]
    assert (gen["richieste"], gen["chiamate"], gen["tokenIngressoMedi"], gen["tokenUscitaMedi"]) == (1, 2, 2000, 500)
    assert gen["costoMedioEuro"] == round((2000 * 0.5 + 500 * 2.0) / 1e6, 4)
    assert usage.summary(Settings(gemini_api_key="", price_input_per_million=None))["totale"]["costoEuro"] is None   # senza prezzi niente cifre inventate


def test_una_mappa_resta_una_mappa_per_l_analisi_e_per_le_misure():
    """I rami di una mappa non sono rientri, e il tipo riconosciuto arriva all'LLM."""
    from app.ai import prompt_builder as pb
    from app.schemas.study_schema import SchemaElement

    mappa = StyleExample(text="testo", schemaType="mind_map", elements=[
        SchemaElement(id="c", text="centro"), SchemaElement(id="r", parentId="c", text="ramo")])
    assert measure([mappa]).indentedShare is None
    prompt = pb.analyze_user([mappa], measure([mappa]))
    assert "Mappa mentale" in prompt and "tipo: Mappa mentale" in prompt


def test_una_mappa_fatta_su_un_capitolo_breve_si_abbina_a_tutto_il_testo():
    capitolo = " ".join(f"parola{i}" for i in range(900)) + " fotosintesi."
    source = _pdf([(50, capitolo[i:i + 90]) for i in range(0, len(capitolo), 90)][:40])
    mappa = StyleExample(elements=elements_from_lines([("fotosintesi", 0, "text")]))
    examples, _ = examples_from_files(source, [("mappa.png", b"\x89PNG")], transcribe=lambda images: [mappa])
    assert len(examples[0].text.split()) > 300


def test_la_disposizione_imparata_arriva_nello_schema_generato(fake_llm):
    """Mappe lette dalle immagini: bilanciate, un colore per ramo, titolo senza riquadro."""
    from app.schemas.style_dna import ExampleLayout

    layout = ExampleLayout(arrangement="balanced", colorRule="per_branch", rootFramed=False)
    mappe = [
        StyleExample(text=f"testo {n}", schemaType="mind_map", layout=layout,
                     elements=elements_from_lines([("centro", 0, "text"), ("ramo", 1, "text")]))
        for n in range(2)
    ]
    stats = measure(mappe)
    assert stats.layout.arrangement == "balanced" and stats.layout.observed == 2

    profile = _with_uploaded(mappe)
    schema = _generate(profile=profile, schemaType="mind_map").json()
    assert schema["arrangement"] == "balanced"
    root, branch = schema["elements"]
    assert root["look"]["shape"] == "none" and branch["look"]["color"]
    # Un tipo che lo studente non usa non riceve la disposizione delle sue mappe
    assert "arrangement" not in _generate(profile=profile, schemaType="timeline").json()


def test_suddivisione_in_sezioni_senza_buchi_ne_sovrapposizioni(monkeypatch):
    """Le sezioni proposte dall'LLM diventano intervalli di paragrafi consecutivi che coprono tutto il testo."""
    paragraphs = ["Indice", "Capitolo 1", "testo uno " * 30, "Capitolo 2", "testo due " * 40, "testo tre " * 10]
    proposte = [
        {"inizio": 3, "titolo": "Secondo capitolo"},
        {"inizio": 1, "titolo": "Primo capitolo"},
        {"inizio": 1, "titolo": "doppione"},          # ignorato
        {"inizio": 99, "titolo": "fuori dal testo"},  # ignorato
    ]
    monkeypatch.setattr(llm_client, "suggest_sections", lambda *a: proposte)
    body = client.post("/api/suggest-sections", json={"paragraphs": paragraphs, "headings": [True, True, False, True, False, False]}).json()
    assert [(s["title"], s["start"], s["end"]) for s in body["sections"]] == [
        ("Inizio", 0, 0), ("Primo capitolo", 1, 2), ("Secondo capitolo", 3, 5)]
    assert body["sections"][2]["words"] == 2 + 80 + 20



def test_correzione_ortografica_in_locale():
    """Corregge gli errori di battitura, lascia stare nomi propri e sigle, mantiene a capo e apostrofi."""
    text = "La rivoluzone francse.\n\nPoi Napoleone e la NATO, perchè l'imperatore era stao sconfitto."
    body = client.post("/api/correct-text", json={"text": text}).json()
    assert body["text"] == "La rivoluzione francese.\n\nPoi Napoleone e la NATO, perché l'imperatore era stato sconfitto."
    assert {"before": "francse", "after": "francese"} in body["changes"]
    assert client.post("/api/correct-text", json={"text": "  "}).status_code == 422


def test_trascrizione_foto_libro_in_testo(monkeypatch):
    """Una foto valida di un libro viene trascritta in titolo e paragrafi; file non immagine o testo vuoto danno 422."""
    png_bytes = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    monkeypatch.setattr(
        llm_client,
        "extract_text_from_images",
        lambda imgs, settings: ("La rivoluzione scientifica", ["Copernico propone il sistema eliocentrico.", "Galileo usa il cannocchiale."]),
    )
    ok = client.post("/api/extract-text-from-images", files=[("images", ("pagina1.png", png_bytes, "image/png"))])
    assert ok.status_code == 200
    body = ok.json()
    assert body["title"] == "La rivoluzione scientifica"
    assert body["pages"] == 1
    assert body["paragraphs"] == ["Copernico propone il sistema eliocentrico.", "Galileo usa il cannocchiale."]
    assert body["text"] == "Copernico propone il sistema eliocentrico.\n\nGalileo usa il cannocchiale."

    # File non immagine bloccato con 422
    bad = client.post("/api/extract-text-from-images", files=[("images", ("finto.svg", b"<svg></svg>", "image/svg+xml"))])
    assert bad.status_code == 422

    # Se Gemini non legge testo leggibile restituisce 422 chiaro
    monkeypatch.setattr(llm_client, "extract_text_from_images", lambda imgs, settings: ("", []))
    empty = client.post("/api/extract-text-from-images", files=[("images", ("sfocata.png", png_bytes, "image/png"))])
    assert empty.status_code == 422
