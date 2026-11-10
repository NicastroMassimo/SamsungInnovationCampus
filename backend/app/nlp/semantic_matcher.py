"""
SELETTORE SEMANTICO DI ESEMPI FEW-SHOT (`backend/app/nlp/semantic_matcher.py`)
------------------------------------------------------------------------------
Dato un nuovo paragrafo da schematizzare, seleziona i $k$ esempi `(Testo Originale -> Schema di Maria)`
più simili dal profilo dello studente per l'In-Context Few-Shot Learning dell'LLM,
oppure individua il match diretto (`find_matching_aligned_pair`) se il paragrafo appartiene
a un documento già schemizzato da Maria e caricato nell'archivio.
"""
from __future__ import annotations

import math
import re
from collections import Counter
from typing import Optional, Sequence

from ..schemas.style_dna import AlignedCaviardagePair, FewShotExample


class SemanticExampleMatcher:
    """Seleziona gli esempi Few-Shot più affini a un nuovo paragrafo tramite Cosine Similarity."""

    def __init__(self) -> None:
        self._embedder = None

    def find_matching_aligned_pair(
        self,
        query_paragraph: str,
        candidates: Sequence[AlignedCaviardagePair],
        min_similarity: float = 0.72,
    ) -> Optional[AlignedCaviardagePair]:
        """
        Controlla se `query_paragraph` corrisponde (o è quasi identico) a un paragrafo
        già presente negli appunti caricati dall'utente (`candidates`).
        Se la similarità supera `min_similarity` (default 0.72), restituisce la coppia
        allineata reale di Maria per applicare direttamente il suo schema.
        """
        if not candidates:
            return None

        best_pair: Optional[AlignedCaviardagePair] = None
        best_sim = 0.0
        for cand in candidates:
            sim = self._cosine_similarity_ngrams(query_paragraph, cand.sourceParagraph)
            if sim > best_sim:
                best_sim = sim
                best_pair = cand

        if best_pair is not None and best_sim >= min_similarity:
            return best_pair
        return None

    def select_top_k_aligned_pairs(
        self,
        query_paragraph: str,
        candidates: Sequence[AlignedCaviardagePair],
        k: int = 3,
    ) -> list[AlignedCaviardagePair]:
        """Restituisce le `k` coppie allineate più simili al nuovo paragrafo."""
        if not candidates:
            return []
        if len(candidates) <= k:
            return list(candidates)

        scored = [
            (self._cosine_similarity_ngrams(query_paragraph, c.sourceParagraph), idx, c)
            for idx, c in enumerate(candidates)
        ]
        scored.sort(key=lambda item: (item[0], -item[1]), reverse=True)
        return [item[2] for item in scored[:k]]

    def select_top_k_few_shots(
        self,
        query_paragraph: str,
        candidates: Sequence[FewShotExample],
        k: int = 3,
    ) -> list[FewShotExample]:
        """Restituisce i `k` `FewShotExample` più simili al nuovo paragrafo."""
        if not candidates:
            return []
        if len(candidates) <= k:
            return list(candidates)

        scored = [
            (self._cosine_similarity_ngrams(query_paragraph, c.sourceParagraph), idx, c)
            for idx, c in enumerate(candidates)
        ]
        scored.sort(key=lambda item: (item[0], -item[1]), reverse=True)
        return [item[2] for item in scored[:k]]

    @staticmethod
    def _cosine_similarity_ngrams(text_a: str, text_b: str) -> float:
        """
        Calcola la Cosine Similarity tra due testi combinando token lessicali e
        quadrigrammi di caratteri (robusto su morfologia italiana e varianti).
        """
        tokens_a = re.findall(r"[a-zà-öø-ÿ0-9]{3,}", text_a.lower())
        tokens_b = re.findall(r"[a-zà-öø-ÿ0-9]{3,}", text_b.lower())
        if not tokens_a or not tokens_b:
            return 0.0

        def to_features(tokens: list[str]) -> Counter[str]:
            feats: Counter[str] = Counter(tokens)
            joined = " ".join(tokens)
            for i in range(len(joined) - 3):
                feats[joined[i : i + 4]] += 1
            return feats

        vec_a = to_features(tokens_a)
        vec_b = to_features(tokens_b)

        common = set(vec_a.keys()) & set(vec_b.keys())
        dot = sum(vec_a[k] * vec_b[k] for k in common)
        norm_a = math.sqrt(sum(v * v for v in vec_a.values()))
        norm_b = math.sqrt(sum(v * v for v in vec_b.values()))
        if norm_a == 0.0 or norm_b == 0.0:
            return 0.0
        return round(dot / (norm_a * norm_b), 4)
