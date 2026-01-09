"""
Modulo de utilitarios para o backend
"""

from .pdf_processor import PDFProcessor
from .paths import get_database_path, get_app_path

__all__ = ['PDFProcessor', 'get_database_path', 'get_app_path']
