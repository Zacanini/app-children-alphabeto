"""
Repositório para operações CRUD da tabela debrum_run.
"""

import math
import sqlite3
from decimal import Decimal, ROUND_HALF_UP
from typing import List, Optional

from models.debrum import DebrumRunCreate, DebrumRunResponse
from utils.paths import get_database_path


def _arredondar_decimal(valor: float, casas: int = 2) -> float:
    quantizador = Decimal("1").scaleb(-casas)
    return float(Decimal(str(valor)).quantize(quantizador, rounding=ROUND_HALF_UP))


class DebrumRepository:

    def __init__(self, db_path: Optional[str] = None) -> None:
        self.db_path = db_path or get_database_path()

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def _ensure_schema(self, conn: sqlite3.Connection) -> None:
        """Garante que a tabela debrum_run existe (idempotente)."""
        conn.execute("""
            CREATE TABLE IF NOT EXISTS debrum_run (
                id                      INTEGER PRIMARY KEY AUTOINCREMENT,
                altura_placa_m          REAL NOT NULL,
                largura_placa_m         REAL NOT NULL,
                largura_vies_m          REAL NOT NULL,
                comprimento_vies_peca_m REAL NOT NULL,
                total_pecas             INTEGER NOT NULL,
                gramatura_vies_g_m2     REAL,
                tiras_por_placa         INTEGER NOT NULL,
                pecas_por_tira          INTEGER NOT NULL,
                pecas_por_placa         INTEGER NOT NULL,
                placas_necessarias      REAL NOT NULL,
                pecas_produzidas_exatas REAL NOT NULL,
                pecas_produzidas_sugeridas INTEGER NOT NULL,
                gramatura_por_peca_g    REAL,
                risk_cut_id             INTEGER,
                distribution_run_id     INTEGER,
                source_context          TEXT,
                observacoes             TEXT,
                created_at              TEXT NOT NULL DEFAULT (datetime('now'))
            )
        """)

        existing_columns = {
            row["name"] for row in conn.execute("PRAGMA table_info(debrum_run)").fetchall()
        }

        if "pecas_produzidas_exatas" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN pecas_produzidas_exatas REAL NOT NULL DEFAULT 0"
            )
        if "pecas_produzidas_sugeridas" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN pecas_produzidas_sugeridas INTEGER NOT NULL DEFAULT 0"
            )
        if "source_context" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN source_context TEXT"
            )

        self._backfill_metricas_producao(conn)
        self._backfill_source_context(conn)

    def _backfill_metricas_producao(self, conn: sqlite3.Connection) -> None:
        rows = conn.execute(
            """
            SELECT id, placas_necessarias, pecas_por_placa,
                   pecas_produzidas_exatas, pecas_produzidas_sugeridas
            FROM debrum_run
            WHERE pecas_por_placa > 0
              AND (pecas_produzidas_exatas = 0 OR pecas_produzidas_sugeridas = 0)
            """
        ).fetchall()

        for row in rows:
            placas_exatas_exibidas = _arredondar_decimal(row["placas_necessarias"], 2)
            pecas_produzidas_exatas = _arredondar_decimal(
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

    def _backfill_source_context(self, conn: sqlite3.Connection) -> None:
        conn.execute(
            """
            UPDATE debrum_run
            SET source_context = 'standalone'
            WHERE source_context IS NULL OR TRIM(source_context) = ''
            """
        )

    def _row_to_response(self, row: sqlite3.Row) -> DebrumRunResponse:
        return DebrumRunResponse(
            id=row["id"],
            altura_placa_m=row["altura_placa_m"],
            largura_placa_m=row["largura_placa_m"],
            largura_vies_m=row["largura_vies_m"],
            comprimento_vies_peca_m=row["comprimento_vies_peca_m"],
            total_pecas=row["total_pecas"],
            gramatura_vies_g_m2=row["gramatura_vies_g_m2"],
            tiras_por_placa=row["tiras_por_placa"],
            pecas_por_tira=row["pecas_por_tira"],
            pecas_por_placa=row["pecas_por_placa"],
            placas_necessarias=row["placas_necessarias"],
            pecas_produzidas_exatas=row["pecas_produzidas_exatas"],
            pecas_produzidas_sugeridas=row["pecas_produzidas_sugeridas"],
            gramatura_por_peca_g=row["gramatura_por_peca_g"],
            risk_cut_id=row["risk_cut_id"],
            distribution_run_id=row["distribution_run_id"],
            source_context=row["source_context"],
            observacoes=row["observacoes"],
            created_at=row["created_at"],
        )

    def criar(self, dados: DebrumRunCreate) -> DebrumRunResponse:
        with self._get_connection() as conn:
            self._ensure_schema(conn)
            cursor = conn.execute(
                """
                INSERT INTO debrum_run (
                    altura_placa_m, largura_placa_m, largura_vies_m,
                    comprimento_vies_peca_m, total_pecas, gramatura_vies_g_m2,
                    tiras_por_placa, pecas_por_tira, pecas_por_placa,
                    placas_necessarias, pecas_produzidas_exatas,
                    pecas_produzidas_sugeridas, gramatura_por_peca_g,
                    risk_cut_id, distribution_run_id, source_context, observacoes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    dados.altura_placa_m,
                    dados.largura_placa_m,
                    dados.largura_vies_m,
                    dados.comprimento_vies_peca_m,
                    dados.total_pecas,
                    dados.gramatura_vies_g_m2,
                    dados.tiras_por_placa,
                    dados.pecas_por_tira,
                    dados.pecas_por_placa,
                    dados.placas_necessarias,
                    dados.pecas_produzidas_exatas,
                    dados.pecas_produzidas_sugeridas,
                    dados.gramatura_por_peca_g,
                    dados.risk_cut_id,
                    dados.distribution_run_id,
                    dados.source_context,
                    dados.observacoes,
                ),
            )
            conn.commit()
            row = conn.execute(
                "SELECT * FROM debrum_run WHERE id = ?", (cursor.lastrowid,)
            ).fetchone()
            return self._row_to_response(row)

    def listar(
        self,
        risk_cut_id: Optional[int] = None,
        distribution_run_id: Optional[int] = None,
        source_context: Optional[str] = None,
        limite: int = 100,
        offset: int = 0,
    ) -> List[DebrumRunResponse]:
        with self._get_connection() as conn:
            self._ensure_schema(conn)
            where_clauses = []
            params: list = []

            if risk_cut_id is not None:
                where_clauses.append("risk_cut_id = ?")
                params.append(risk_cut_id)
            if distribution_run_id is not None:
                where_clauses.append("distribution_run_id = ?")
                params.append(distribution_run_id)
            if source_context is not None:
                where_clauses.append("source_context = ?")
                params.append(source_context)

            where_sql = ""
            if where_clauses:
                where_sql = "WHERE " + " AND ".join(where_clauses)

            params += [limite, offset]
            rows = conn.execute(
                f"SELECT * FROM debrum_run {where_sql} ORDER BY created_at DESC LIMIT ? OFFSET ?",
                params,
            ).fetchall()
            return [self._row_to_response(r) for r in rows]

    def buscar_por_id(self, debrum_id: int) -> Optional[DebrumRunResponse]:
        with self._get_connection() as conn:
            self._ensure_schema(conn)
            row = conn.execute(
                "SELECT * FROM debrum_run WHERE id = ?", (debrum_id,)
            ).fetchone()
            return self._row_to_response(row) if row else None

    def buscar_por_risk_cut_id(
        self,
        risk_cut_id: int,
        source_context: Optional[str] = None,
    ) -> Optional[DebrumRunResponse]:
        with self._get_connection() as conn:
            self._ensure_schema(conn)

            query = "SELECT * FROM debrum_run WHERE risk_cut_id = ?"
            params: list = [risk_cut_id]

            if source_context is not None:
                query += " AND source_context = ?"
                params.append(source_context)

            query += " ORDER BY created_at DESC, id DESC LIMIT 1"
            row = conn.execute(query, params).fetchone()
            return self._row_to_response(row) if row else None

    def deletar(self, debrum_id: int) -> bool:
        with self._get_connection() as conn:
            self._ensure_schema(conn)
            cursor = conn.execute("DELETE FROM debrum_run WHERE id = ?", (debrum_id,))
            conn.commit()
            return cursor.rowcount > 0

    def deletar_por_risk_cut_id(
        self,
        risk_cut_id: int,
        source_context: Optional[str] = None,
    ) -> int:
        with self._get_connection() as conn:
            self._ensure_schema(conn)
            query = "DELETE FROM debrum_run WHERE risk_cut_id = ?"
            params: list = [risk_cut_id]
            if source_context is not None:
                query += " AND source_context = ?"
                params.append(source_context)
            cursor = conn.execute(query, params)
            conn.commit()
            return cursor.rowcount


_instance: Optional[DebrumRepository] = None


def get_debrum_repository() -> DebrumRepository:
    global _instance
    if _instance is None:
        _instance = DebrumRepository()
    return _instance
