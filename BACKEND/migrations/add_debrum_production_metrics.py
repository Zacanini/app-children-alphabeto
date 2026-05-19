"""Adiciona metricas de producao ao historico de Debrum.

Run:
    python add_debrum_production_metrics.py --db path/to/database.db

Por padrao usa o banco principal do BACKEND.
"""

from __future__ import annotations

import argparse
import math
import sqlite3
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path


def arredondar_decimal(valor: float, casas: int = 2) -> float:
    quantizador = Decimal("1").scaleb(-casas)
    return float(Decimal(str(valor)).quantize(quantizador, rounding=ROUND_HALF_UP))


def migrate(db_path: Path) -> None:
    if not db_path.exists():
        raise FileNotFoundError(f"Database not found: {db_path}")

    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    try:
        existing_columns = {
            row[1] for row in conn.execute("PRAGMA table_info(debrum_run)").fetchall()
        }

        if "pecas_produzidas_exatas" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN pecas_produzidas_exatas REAL NOT NULL DEFAULT 0"
            )
        if "pecas_produzidas_sugeridas" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN pecas_produzidas_sugeridas INTEGER NOT NULL DEFAULT 0"
            )

        rows = conn.execute(
            """
            SELECT id, placas_necessarias, pecas_por_placa
            FROM debrum_run
            WHERE pecas_por_placa > 0
            """
        ).fetchall()

        for row in rows:
            placas_exatas_exibidas = arredondar_decimal(row["placas_necessarias"], 2)
            pecas_produzidas_exatas = arredondar_decimal(
                placas_exatas_exibidas * row["pecas_por_placa"],
                2,
            )
            pecas_produzidas_sugeridas = (
                math.ceil(row["placas_necessarias"]) * row["pecas_por_placa"]
            )

            conn.execute(
                """
                UPDATE debrum_run
                SET pecas_produzidas_exatas = ?,
                    pecas_produzidas_sugeridas = ?
                WHERE id = ?
                """,
                (
                    pecas_produzidas_exatas,
                    pecas_produzidas_sugeridas,
                    row["id"],
                ),
            )

        conn.commit()
        print("[OK] Metricas de producao do Debrum aplicadas com sucesso")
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