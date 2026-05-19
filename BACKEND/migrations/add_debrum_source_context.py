"""Migration: adiciona source_context em debrum_run.

Run: python migrations/add_debrum_source_context.py
"""

import sqlite3

from utils.paths import get_database_path


def main() -> None:
    db_path = get_database_path()
    conn = sqlite3.connect(db_path)
    try:
        existing_columns = {
            row[1] for row in conn.execute("PRAGMA table_info(debrum_run)").fetchall()
        }
        if "source_context" not in existing_columns:
            conn.execute("ALTER TABLE debrum_run ADD COLUMN source_context TEXT")
            print("Coluna source_context adicionada em debrum_run.")
        else:
            print("Coluna source_context já existe em debrum_run.")

        conn.execute(
            """
            UPDATE debrum_run
            SET source_context = 'standalone'
            WHERE source_context IS NULL OR TRIM(source_context) = ''
            """
        )
        conn.commit()
        print("Registros antigos sem origem foram normalizados para standalone.")
    finally:
        conn.close()


if __name__ == "__main__":
    main()