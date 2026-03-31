"""Cria o schema relacional das variantes de distribuição.

Run:
    python create_distribution_variants_v3.py --db path/to/database.db

Por padrão usa o banco principal do BACKEND.
"""

from __future__ import annotations

import argparse
import sqlite3
from pathlib import Path


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS distribution_run_variant (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    distribution_run_id INTEGER NOT NULL,
    variant_kind TEXT NOT NULL,
    display_order INTEGER NOT NULL DEFAULT 1,
    source_variant_id INTEGER,
    title TEXT NOT NULL,
    description TEXT,
    available_kg_initial REAL NOT NULL,
    loss_kg REAL NOT NULL DEFAULT 0,
    adjusted_kg REAL NOT NULL,
    used_kg REAL NOT NULL,
    remaining_kg REAL NOT NULL,
    total_sheets INTEGER NOT NULL,
    is_feasible INTEGER NOT NULL DEFAULT 1,
    utilization_percent REAL,
    adjustment_type TEXT,
    calculation_mode TEXT NOT NULL DEFAULT 'weight',
    piece_weight_base_g REAL,
    piece_weight_real_g REAL,
    real_consumption_total_kg REAL,
    real_average_piece_weight_g REAL,
    has_multi_size_page INTEGER NOT NULL DEFAULT 0,
    plan_is_approximate INTEGER NOT NULL DEFAULT 0,
    possible_pieces_by_average INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (distribution_run_id) REFERENCES distribution_run(id) ON DELETE CASCADE,
    FOREIGN KEY (source_variant_id) REFERENCES distribution_run_variant(id),
    UNIQUE (distribution_run_id, variant_kind)
);

CREATE TABLE IF NOT EXISTS distribution_run_variant_size (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    distribution_run_variant_id INTEGER NOT NULL,
    size_code TEXT NOT NULL,
    demanded_qty INTEGER NOT NULL,
    produced_qty INTEGER NOT NULL,
    piece_weight_g_used REAL,
    real_consumption_kg REAL,
    measure_unit TEXT NOT NULL DEFAULT 'g',
    FOREIGN KEY (distribution_run_variant_id) REFERENCES distribution_run_variant(id) ON DELETE CASCADE,
    UNIQUE (distribution_run_variant_id, size_code)
);

CREATE TABLE IF NOT EXISTS distribution_run_variant_page_allocation (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    distribution_run_variant_id INTEGER NOT NULL,
    risk_cut_page_id INTEGER NOT NULL,
    sheet_qty INTEGER NOT NULL,
    used_kg REAL NOT NULL,
    is_multi_size INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (distribution_run_variant_id) REFERENCES distribution_run_variant(id) ON DELETE CASCADE,
    FOREIGN KEY (risk_cut_page_id) REFERENCES risk_cut_page(id)
);

CREATE TABLE IF NOT EXISTS distribution_run_variant_page_allocation_size (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    allocation_id INTEGER NOT NULL,
    size_code TEXT NOT NULL,
    produced_qty INTEGER NOT NULL,
    FOREIGN KEY (allocation_id) REFERENCES distribution_run_variant_page_allocation(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_distribution_run_strategy
    ON distribution_run(selected_strategy);

CREATE INDEX IF NOT EXISTS idx_distribution_run_variant_run
    ON distribution_run_variant(distribution_run_id);

CREATE INDEX IF NOT EXISTS idx_distribution_run_variant_source
    ON distribution_run_variant(source_variant_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_distribution_run_variant_unique
    ON distribution_run_variant(distribution_run_id, variant_kind);

CREATE UNIQUE INDEX IF NOT EXISTS idx_distribution_run_variant_size_unique
    ON distribution_run_variant_size(distribution_run_variant_id, size_code);

CREATE INDEX IF NOT EXISTS idx_distribution_run_variant_alloc_variant
    ON distribution_run_variant_page_allocation(distribution_run_variant_id);

CREATE INDEX IF NOT EXISTS idx_distribution_run_variant_alloc_page
    ON distribution_run_variant_page_allocation(risk_cut_page_id);
"""


def migrate(db_path: Path) -> None:
    if not db_path.exists():
        raise FileNotFoundError(f"Database not found: {db_path}")

    conn = sqlite3.connect(str(db_path))
    try:
        existing_columns = {
            row[1] for row in conn.execute("PRAGMA table_info(distribution_run)").fetchall()
        }

        if "selected_strategy" not in existing_columns:
            conn.execute(
                "ALTER TABLE distribution_run ADD COLUMN selected_strategy TEXT NOT NULL DEFAULT 'base_only'"
            )

        if "has_surplus_variant" not in existing_columns:
            conn.execute(
                "ALTER TABLE distribution_run ADD COLUMN has_surplus_variant INTEGER NOT NULL DEFAULT 0"
            )

        conn.executescript(SCHEMA_SQL)
        conn.commit()
        print("[OK] Schema de variantes aplicado com sucesso")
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