"""Repositório com consultas agregadas para o módulo de Relatórios."""

import sqlite3
from typing import Any, Dict, List, Optional

from utils.paths import get_database_path
from utils.historico_filtros import clausulas_busca_historico


class RelatoriosRepository:
    def __init__(self, db_path: Optional[str] = None) -> None:
        self.db_path = db_path or get_database_path()

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    @staticmethod
    def _rows_to_dicts(rows: List[sqlite3.Row]) -> List[Dict[str, Any]]:
        return [dict(row) for row in rows]

    def obter_totais_periodo(
        self, data_inicio: Optional[str] = None, data_fim: Optional[str] = None
    ) -> Dict[str, Any]:
        """Totais de consumo do período. Kg e metros nunca são somados entre si."""
        clauses, params = clausulas_busca_historico(
            None, colunas_texto=[], coluna_data="created_at",
            data_inicio=data_inicio, data_fim=data_fim,
        )
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""

        with self._get_connection() as conn:
            distribuicao_row = conn.execute(
                f"""
                SELECT
                    ROUND(COALESCE(SUM(CASE WHEN COALESCE(calculation_mode, 'weight') != 'length' THEN used_kg END), 0), 3) AS kg_gasto_total,
                    ROUND(COALESCE(SUM(CASE WHEN calculation_mode = 'length' THEN used_kg END), 0), 3) AS m_gasto_total,
                    COUNT(CASE WHEN COALESCE(calculation_mode, 'weight') != 'length' THEN 1 END) AS distribution_run_kg_count,
                    COUNT(CASE WHEN calculation_mode = 'length' THEN 1 END) AS distribution_run_m_count
                FROM distribution_run
                {where_sql}
                """,
                params,
            ).fetchone()

            debrum_row = conn.execute(
                f"""
                SELECT
                    ROUND(COALESCE(SUM(peso_total_placas_g), 0) / 1000.0, 3) AS debrum_kg_total,
                    COUNT(*) AS debrum_run_count
                FROM debrum_run
                {where_sql}
                """,
                params,
            ).fetchone()

        return {**dict(distribuicao_row), **dict(debrum_row)}

    def listar_consumo_por_tecido_periodo(
        self,
        data_inicio: Optional[str] = None,
        data_fim: Optional[str] = None,
        limit: int = 20,
    ) -> List[Dict[str, Any]]:
        """Consumo do período agrupado por tecido, mantendo kg e metros separados."""
        clauses, params = clausulas_busca_historico(
            None, colunas_texto=[], coluna_data="dr.created_at",
            data_inicio=data_inicio, data_fim=data_fim,
        )
        clauses.append("dr.fabric_name_normalized IS NOT NULL AND dr.fabric_name_normalized != ''")
        where_sql = f"WHERE {' AND '.join(clauses)}"

        with self._get_connection() as conn:
            rows = conn.execute(
                f"""
                WITH grouped AS (
                    SELECT
                        dr.fabric_name_normalized,
                        COALESCE(dr.calculation_mode, 'weight') AS calculation_mode,
                        ROUND(COALESCE(SUM(dr.used_kg), 0), 3) AS used_total,
                        COUNT(*) AS distribution_run_count,
                        MAX(dr.created_at) AS last_created_at
                    FROM distribution_run dr
                    {where_sql}
                    GROUP BY dr.fabric_name_normalized, COALESCE(dr.calculation_mode, 'weight')
                )
                SELECT
                    COALESCE(
                        (
                            SELECT dr2.fabric_name
                            FROM distribution_run dr2
                            WHERE dr2.fabric_name_normalized = grouped.fabric_name_normalized
                              AND dr2.fabric_name IS NOT NULL
                            ORDER BY dr2.created_at DESC, dr2.id DESC
                            LIMIT 1
                        ),
                        grouped.fabric_name_normalized
                    ) AS fabric_name_display,
                    grouped.fabric_name_normalized,
                    grouped.calculation_mode,
                    grouped.used_total,
                    grouped.distribution_run_count,
                    grouped.last_created_at
                FROM grouped
                ORDER BY grouped.used_total DESC, grouped.distribution_run_count DESC
                LIMIT ?
                """,
                (*params, limit),
            ).fetchall()

        return self._rows_to_dicts(rows)

    def listar_lancamentos_periodo(
        self,
        data_inicio: Optional[str] = None,
        data_fim: Optional[str] = None,
        limit: int = 100,
    ) -> List[Dict[str, Any]]:
        """Lançamentos individuais do período (distribuição + debrum), para auditoria."""
        clauses_dr, params_dr = clausulas_busca_historico(
            None, colunas_texto=[], coluna_data="dr.created_at",
            data_inicio=data_inicio, data_fim=data_fim,
        )
        where_dr = f"WHERE {' AND '.join(clauses_dr)}" if clauses_dr else ""

        clauses_de, params_de = clausulas_busca_historico(
            None, colunas_texto=[], coluna_data="de.created_at",
            data_inicio=data_inicio, data_fim=data_fim,
        )
        where_de = f"WHERE {' AND '.join(clauses_de)}" if clauses_de else ""

        with self._get_connection() as conn:
            rows = conn.execute(
                f"""
                SELECT * FROM (
                    SELECT
                        'distribuicao' AS origem,
                        dr.id AS origem_id,
                        rc.file_name AS file_name,
                        dr.fabric_name AS fabric_name,
                        COALESCE(dr.calculation_mode, 'weight') AS calculation_mode,
                        dr.used_kg AS quantidade,
                        dr.created_at AS created_at
                    FROM distribution_run dr
                    JOIN risk_cut rc ON rc.id = dr.risk_cut_id
                    {where_dr}

                    UNION ALL

                    SELECT
                        'debrum' AS origem,
                        de.id AS origem_id,
                        COALESCE(rc.file_name, 'Debrum avulso') AS file_name,
                        NULL AS fabric_name,
                        'debrum_g' AS calculation_mode,
                        ROUND(COALESCE(de.peso_total_placas_g, 0) / 1000.0, 3) AS quantidade,
                        de.created_at AS created_at
                    FROM debrum_run de
                    LEFT JOIN risk_cut rc ON rc.id = de.risk_cut_id
                    {where_de}
                ) lancamentos
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (*params_dr, *params_de, limit),
            ).fetchall()

        return self._rows_to_dicts(rows)


def get_relatorios_repository() -> RelatoriosRepository:
    return RelatoriosRepository()
