"""Adiciona campos de auditoria do consumo real no historico de Debrum.

Run:
    python add_debrum_consumo_real.py --db path/to/database.db

Por padrão usa o banco principal do BACKEND.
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


def normalizar_gramatura_linear_g_m(valor: float | None) -> float | None:
    if valor is None:
        return None
    if valor < 10:
        return arredondar_decimal(valor * 1000, 2)
    return valor


def add_column(conn: sqlite3.Connection, existing_columns: set[str], ddl: str, name: str) -> None:
    if name not in existing_columns:
        conn.execute(ddl)


def migrate(db_path: Path) -> None:
    if not db_path.exists():
        raise FileNotFoundError(f"Database not found: {db_path}")

    conn = sqlite3.connect(str(db_path))
    conn.row_factory = sqlite3.Row
    try:
        existing_columns = {
            row["name"] for row in conn.execute("PRAGMA table_info(debrum_run)").fetchall()
        }
        if not existing_columns:
            print("[INFO] Tabela debrum_run ainda nao existe; nada a migrar")
            return

        add_column(
            conn,
            existing_columns,
            "ALTER TABLE debrum_run ADD COLUMN altura_placa_real_m REAL NOT NULL DEFAULT 1.35",
            "altura_placa_real_m",
        )
        add_column(
            conn,
            existing_columns,
            "ALTER TABLE debrum_run ADD COLUMN gramatura_linear_g_m REAL",
            "gramatura_linear_g_m",
        )
        add_column(
            conn,
            existing_columns,
            "ALTER TABLE debrum_run ADD COLUMN placas_para_consumo INTEGER NOT NULL DEFAULT 0",
            "placas_para_consumo",
        )
        add_column(
            conn,
            existing_columns,
            "ALTER TABLE debrum_run ADD COLUMN peso_total_placas_g REAL",
            "peso_total_placas_g",
        )
        add_column(
            conn,
            existing_columns,
            "ALTER TABLE debrum_run ADD COLUMN peso_placa_real_g REAL",
            "peso_placa_real_g",
        )
        add_column(
            conn,
            existing_columns,
            "ALTER TABLE debrum_run ADD COLUMN peso_unitario_tecnico_g REAL",
            "peso_unitario_tecnico_g",
        )

        rows = conn.execute(
            """
            SELECT id, placas_necessarias, altura_placa_real_m, total_pecas,
                   gramatura_linear_g_m, gramatura_vies_g_m2, pecas_por_placa
            FROM debrum_run
            WHERE total_pecas > 0
            """
        ).fetchall()

        updated = 0
        for row in rows:
            placas_para_consumo = math.ceil(row["placas_necessarias"])
            altura_placa_real_m = row["altura_placa_real_m"] or 1.35
            gramatura_linear_g_m = normalizar_gramatura_linear_g_m(
                row["gramatura_linear_g_m"]
                if row["gramatura_linear_g_m"] is not None
                else row["gramatura_vies_g_m2"]
            )
            peso_placa_real_g = None
            peso_unitario_tecnico_g = None
            peso_total_placas_g = None
            gramatura_por_peca_g = None

            if gramatura_linear_g_m is not None:
                peso_placa_real_g = arredondar_decimal(
                    altura_placa_real_m * gramatura_linear_g_m,
                    2,
                )
                if row["pecas_por_placa"] and row["pecas_por_placa"] > 0:
                    peso_unitario_tecnico_g = arredondar_decimal(
                        peso_placa_real_g / row["pecas_por_placa"],
                        2,
                    )
                peso_total_placas_g = arredondar_decimal(
                    placas_para_consumo * peso_placa_real_g,
                    2,
                )
                gramatura_por_peca_g = arredondar_decimal(
                    peso_total_placas_g / row["total_pecas"],
                    2,
                )

            conn.execute(
                """
                UPDATE debrum_run
                SET placas_para_consumo = ?,
                    gramatura_linear_g_m = ?,
                    peso_placa_real_g = COALESCE(?, peso_placa_real_g),
                    peso_unitario_tecnico_g = COALESCE(?, peso_unitario_tecnico_g),
                    peso_total_placas_g = ?,
                    gramatura_por_peca_g = COALESCE(?, gramatura_por_peca_g)
                WHERE id = ?
                """,
                (
                    placas_para_consumo,
                    gramatura_linear_g_m,
                    peso_placa_real_g,
                    peso_unitario_tecnico_g,
                    peso_total_placas_g,
                    gramatura_por_peca_g,
                    row["id"],
                ),
            )
            updated += 1

        conn.commit()
        print(f"[OK] Campos de consumo real aplicados. Registros revisados: {updated}")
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