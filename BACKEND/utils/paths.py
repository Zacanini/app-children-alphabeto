"""Utilitarios de caminho para desenvolvimento e ambiente empacotado."""

import os
import sys
from pathlib import Path


APP_NAME = "Children Alphabeto"
USER_DATA_DIR_ENV = "APP_CHILDREN_USER_DATA_DIR"


def get_app_path() -> Path:
    """
    Retorna o caminho base da aplicacao.
    - Em desenvolvimento: pasta do projeto
    - Em producao (PyInstaller): pasta onde o .exe esta rodando
    """
    if getattr(sys, 'frozen', False):
        # Rodando como executavel PyInstaller
        # sys.executable eh o caminho do .exe
        return Path(sys.executable).resolve().parent
    else:
        # Rodando em desenvolvimento
        return Path(__file__).resolve().parent.parent


def get_bundle_path() -> Path:
    """Retorna a pasta de recursos extraidos pelo PyInstaller, quando existir."""
    if getattr(sys, 'frozen', False) and hasattr(sys, '_MEIPASS'):
        return Path(sys._MEIPASS)
    return Path(__file__).resolve().parent.parent


def get_resource_path(relative_path: str | Path) -> Path:
    """Resolve um arquivo empacotado pelo PyInstaller ou presente no projeto."""
    return get_bundle_path() / Path(relative_path)


def get_user_data_path() -> Path:
    """Retorna a pasta persistente do usuário para o banco e dados locais."""
    configured_path = os.getenv(USER_DATA_DIR_ENV)
    if configured_path:
        return Path(configured_path)

    if not getattr(sys, 'frozen', False):
        return get_app_path()

    if sys.platform == 'win32':
        base_dir = os.getenv('LOCALAPPDATA') or os.getenv('APPDATA')
        if base_dir:
            return Path(base_dir) / APP_NAME
        return Path.home() / 'AppData' / 'Local' / APP_NAME

    if sys.platform == 'darwin':
        return Path.home() / 'Library' / 'Application Support' / APP_NAME

    return Path(os.getenv('XDG_DATA_HOME', Path.home() / '.local' / 'share')) / APP_NAME


def get_env_file_path() -> Path | None:
    """Procura um .env externo ao lado do executável e, como fallback, o empacotado."""
    candidate_paths = [
        get_app_path() / '.env',
        get_resource_path('.env'),
    ]

    for candidate in candidate_paths:
        if candidate.exists():
            return candidate

    return None


def get_database_path(db_name: str = "database.db") -> str:
    """
    Retorna o caminho completo para o banco de dados.
    
    Args:
        db_name: Nome do arquivo do banco de dados
        
    Returns:
        Caminho absoluto para o banco de dados
    """
    data_dir = get_user_data_path()
    data_dir.mkdir(parents=True, exist_ok=True)
    db_path = data_dir / db_name
    
    # Log para debug
    print(f"[DB] Data dir: {data_dir}")
    print(f"[DB] Database path: {db_path}")
    
    return str(db_path)


# Caminho padrao do banco de dados
DEFAULT_DB_PATH = get_database_path()
