"""Utility to rename the medidas_por_pagina field from largura_arredondada to comprimento_arredondado.

Run: python rename_largura_to_comprimento.py --db path/to/database.db
Defaults to database.db in the backend folder.
"""

from __future__ import annotations

import argparse
import json
import sqlite3
from pathlib import Path


def migrate(db_path: Path) -> None:
    if not db_path.exists():
        raise FileNotFoundError(f"Database not found: {db_path}")

    conn = sqlite3.connect(str(db_path))
    try:
        cursor = conn.execute(
            "SELECT id, medidas_por_pagina FROM riscos_corte"
        )
        rows = cursor.fetchall()

        updated = 0
        for risco_id, medidas_json in rows:
            try:
                medidas = json.loads(medidas_json)
            except Exception as exc:  # noqa: BLE001
                print(f"[WARN] Could not parse medidas for id={risco_id}: {exc}")
                continue

            changed = False
            for medida in medidas:
                if "comprimento_arredondado" not in medida and "largura_arredondada" in medida:
                    medida["comprimento_arredondado"] = medida.pop("largura_arredondada")
                    changed = True

            if changed:
                conn.execute(
                    "UPDATE riscos_corte SET medidas_por_pagina = ? WHERE id = ?",
                    (json.dumps(medidas), risco_id),
                )
                updated += 1

        conn.commit()
        print(f"[OK] Updated {updated} registro(s) in riscos_corte")
    finally:
        conn.close()


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--db",
        type=Path,
        default=Path(__file__).resolve().parent.parent / "database.db",
        help="Path to SQLite database (default: database.db in BACKEND)",
    )
    return parser.parse_args()


if __name__ == "__main__":
    args = parse_args()
    migrate(args.db)
