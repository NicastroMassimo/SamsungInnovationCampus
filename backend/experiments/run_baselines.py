"""
PASSO 2 — METODI SENZA LLM
--------------------------
Servono da termine di paragone: quanto ci si avvicina a Maria senza un LLM?

1. casuale:        tiene parole a caso, nella stessa quantità di Maria;
2. grammatica:     "svuotamento sintattico" con spaCy, cioè toglie articoli,
                   preposizioni, ausiliari, pronomi e congiunzioni e tiene il resto
                   (è il metodo descritto nei primi documenti del progetto);
3. nomi:           tiene solo nomi, nomi propri e numeri;
4. classificatore: regressione logistica addestrata sui fascicoli di Maria non di prova,
                   con categoria grammaticale, frequenza, posizione, maiuscole.
                   È il meglio che si ottiene guardando la singola parola senza capire il testo.

Uso (dopo build_dataset.py):
    python run_baselines.py
"""
from __future__ import annotations

import math
import random
from collections import Counter

import numpy as np
import spacy
from sklearn.linear_model import LogisticRegression

from common import key, load_dataset, norm, save_result, score, split_train_test

FUNCTION_POS = {"DET", "ADP", "AUX", "PRON", "CCONJ", "SCONJ", "PUNCT", "SPACE", "PART", "INTJ", "SYM", "X"}
NOUN_POS = {"NOUN", "PROPN", "NUM"}
POS_LIST = ["NOUN", "PROPN", "NUM", "ADJ", "VERB", "ADV", "AUX", "DET", "ADP", "PRON", "CCONJ", "SCONJ", "OTHER"]

nlp = spacy.load("it_core_news_sm", disable=["ner", "lemmatizer"])


def tag_chunk(words: list[str]) -> list[dict]:
    """Per ogni parola del pezzo: categoria grammaticale e se apre una frase."""
    text = " ".join(words)
    doc = nlp(text)
    # ogni parola occupa un intervallo di caratteri: le associamo i token spaCy che ci cadono dentro
    starts, pos = [], 0
    for w in words:
        starts.append(pos)
        pos += len(w) + 1
    info = [{"pos": "OTHER", "sent_start": False} for _ in words]
    wi = 0
    for tok in doc:
        while wi + 1 < len(words) and tok.idx >= starts[wi + 1]:
            wi += 1
        if tok.is_punct or tok.is_space:
            continue
        info[wi]["pos"] = tok.pos_          # vince l'ultimo token "vero": dell'arte -> arte (NOUN)
        if tok.is_sent_start:
            info[wi]["sent_start"] = True
    return info


def add_features(chunks: list[dict]) -> None:
    """Calcola per ogni parola le caratteristiche usate dal classificatore."""
    by_doc: dict[str, list[dict]] = {}
    for c in chunks:
        by_doc.setdefault(c["doc"], []).append(c)
    for doc_chunks in by_doc.values():
        freq = Counter(key(norm(w)) for c in doc_chunks for w in c["words"])
        seen: set[str] = set()
        for c in doc_chunks:
            c["tags"] = tag_chunk(c["words"])
            feats = []
            for w, tag in zip(c["words"], c["tags"]):
                n = norm(w)
                k = key(n)
                p = tag["pos"] if tag["pos"] in POS_LIST else "OTHER"
                row = [1.0 if p == name else 0.0 for name in POS_LIST]
                row += [
                    min(len(n), 15) / 15,                              # lunghezza
                    math.log1p(freq[k]) / 5,                           # quanto è frequente nel fascicolo
                    1.0 if k not in seen else 0.0,                     # prima volta che compare
                    1.0 if w[:1].isupper() and not tag["sent_start"] else 0.0,   # maiuscola dentro la frase
                    1.0 if w.isupper() and len(n) > 1 else 0.0,        # TUTTO MAIUSCOLO
                    1.0 if any(ch.isdigit() for ch in w) else 0.0,     # contiene cifre (date)
                    1.0 if w[:1] in "\"“«'" else 0.0,                  # tra virgolette (titoli)
                ]
                seen.add(k)
                feats.append(row)
            c["features"] = feats


def main() -> None:
    train, test = split_train_test(load_dataset())
    add_features(train)
    add_features(test)
    rate = sum(sum(c["kept"]) for c in train) / sum(len(c["kept"]) for c in train)
    print(f"Maria tiene il {rate:.1%} delle parole nei fascicoli usati per imparare; pezzi di prova: {len(test)}\n")

    rng = random.Random(0)
    save_result("1. casuale (stessa quantità di Maria)",
                score(test, [[int(rng.random() < rate) for _ in c["kept"]] for c in test]))

    save_result("2. grammatica (toglie parole funzionali)",
                score(test, [[int(t["pos"] not in FUNCTION_POS) for t in c["tags"]] for c in test]))

    save_result("3. solo nomi, nomi propri, numeri",
                score(test, [[int(t["pos"] in NOUN_POS) for t in c["tags"]] for c in test]))

    # Classificatore: impara dai fascicoli non di prova, soglia scelta sugli stessi
    x_train = np.array([f for c in train for f in c["features"]])
    y_train = np.array([k for c in train for k in c["kept"]])
    model = LogisticRegression(max_iter=2000).fit(x_train, y_train)
    p_train = model.predict_proba(x_train)[:, 1]
    best_t, best_f1 = 0.5, 0.0
    for t in np.arange(0.05, 0.6, 0.01):
        pred = p_train >= t
        tp = int((pred & (y_train == 1)).sum())
        if tp == 0:
            continue
        prec, rec = tp / pred.sum(), tp / y_train.sum()
        f1 = 2 * prec * rec / (prec + rec)
        if f1 > best_f1:
            best_t, best_f1 = float(t), f1
    preds = [[int(p >= best_t) for p in model.predict_proba(np.array(c["features"]))[:, 1]] for c in test]
    save_result("4. classificatore sulle singole parole", score(test, preds))


if __name__ == "__main__":
    main()
