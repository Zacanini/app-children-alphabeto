"""
Utilitario para obter caminhos corretos em ambiente de producao (PyInstaller)
"""

import sys
import os
from pathlib import Path


def get_app_path() -> Path:
    """
    Retorna o caminho base da aplicacao.
    - Em desenvolvimento: pasta do projeto
    - Em producao (PyInstaller): pasta onde o .exe esta rodando
    """
    if getattr(sys, 'frozen', False):
        # Rodando como executavel PyInstaller
        # sys.executable eh o caminho do .exe
        return Path(sys.executable).parent
    else:
        # Rodando em desenvolvimento
        return Path(__file__).parent.parent


def get_database_path(db_name: str = "database.db") -> str:
    """
    Retorna o caminho completo para o banco de dados.
    
    Args:
        db_name: Nome do arquivo do banco de dados
        
    Returns:
        Caminho absoluto para o banco de dados
    """
    app_path = get_app_path()
    db_path = app_path / db_name
    
    # Log para debug
    print(f"[DB] App path: {app_path}")
    print(f"[DB] Database path: {db_path}")
    
    return str(db_path)


# Caminho padrao do banco de dados
DEFAULT_DB_PATH = get_database_path()
