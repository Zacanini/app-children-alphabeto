"""Bootstrap do banco SQLite usado pelo backend empacotado."""

from pathlib import Path
import sqlite3

from utils.paths import get_database_path, get_resource_path


SCHEMA_RELATIVE_PATH = Path("database") / "schema.sql"


def get_schema_path() -> Path:
    """Resolve o caminho do schema tanto em desenvolvimento quanto no PyInstaller."""
    schema_path = get_resource_path(SCHEMA_RELATIVE_PATH)
    if not schema_path.exists():
        raise FileNotFoundError(f"Schema SQL não encontrado em: {schema_path}")
    return schema_path


def initialize_database(db_path: str | None = None) -> str:
    """Garante que o arquivo do banco exista e que o schema esteja aplicado."""
    database_path = Path(db_path or get_database_path())
    database_path.parent.mkdir(parents=True, exist_ok=True)

    schema_path = get_schema_path()
    schema_sql = schema_path.read_text(encoding="utf-8")

    with sqlite3.connect(str(database_path)) as connection:
        connection.execute("PRAGMA foreign_keys = ON")
        connection.executescript(schema_sql)
        connection.commit()

    print(f"[DB] Schema garantido em: {database_path}")
    return str(database_path)