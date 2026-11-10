"""Esportazione dei moduli della pipeline NLP."""
from .caviardage_aligner import CaviardageAligner
from .pdf_parser import extract_text_from_file, split_into_paragraphs, split_schema_into_blocks
from .readability import calculate_gulpease, compute_caviardage_metrics
from .semantic_matcher import SemanticExampleMatcher
from .spacy_processor import SpacyItalianProcessor

__all__ = [
    "CaviardageAligner",
    "SemanticExampleMatcher",
    "SpacyItalianProcessor",
    "calculate_gulpease",
    "compute_caviardage_metrics",
    "extract_text_from_file",
    "split_into_paragraphs",
    "split_schema_into_blocks",
]
