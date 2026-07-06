"""Repositório com consultas agregadas para a home do dashboard."""

import sqlite3
from typing import Any, Dict, List, Optional

from utils.paths import get_database_path


class DashboardRepository:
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

    def obter_totais(self) -> Dict[str, Any]:
        with self._get_connection() as conn:
            row = conn.execute(
                """
                SELECT
                    (SELECT COUNT(*) FROM risk_cut) AS risk_cut_total,
                    (SELECT COUNT(*) FROM distribution_run) AS distribution_run_total,
                    (SELECT COUNT(*) FROM debrum_run) AS debrum_run_total,
                    ROUND(COALESCE((SELECT SUM(used_kg) FROM distribution_run WHERE COALESCE(calculation_mode, 'weight') != 'length'), 0), 3) AS used_kg_total,
                    ROUND(COALESCE((SELECT SUM(remaining_kg) FROM distribution_run WHERE COALESCE(calculation_mode, 'weight') != 'length'), 0), 3) AS remaining_kg_total,
                    ROUND(COALESCE((SELECT SUM(used_kg) FROM distribution_run WHERE calculation_mode = 'length'), 0), 3) AS used_m_total,
                    ROUND(COALESCE((SELECT SUM(remaining_kg) FROM distribution_run WHERE calculation_mode = 'length'), 0), 3) AS remaining_m_total,
                    ROUND(COALESCE((SELECT AVG(utilization_percent) FROM distribution_run), 0), 2) AS average_utilization_percent,
                    (
                        SELECT COUNT(*)
                        FROM risk_cut rc
                        LEFT JOIN distribution_run dr ON dr.risk_cut_id = rc.id
                        WHERE dr.id IS NULL
                    ) AS pending_risks_without_distribution,
                    (
                        SELECT COUNT(*)
                        FROM distribution_run dr
                        LEFT JOIN debrum_run de ON de.distribution_run_id = dr.id
                        WHERE de.id IS NULL
                    ) AS pending_distributions_without_debrum,
                    (
                        SELECT COUNT(*)
                        FROM debrum_run
                        WHERE distribution_run_id IS NULL
                    ) AS standalone_debrum_total,
                    (
                        SELECT COUNT(DISTINCT fabric_name_normalized)
                        FROM distribution_run
                        WHERE fabric_name_normalized IS NOT NULL AND fabric_name_normalized != ''
                    ) AS distinct_fabric_count,
                    (
                        SELECT COUNT(*)
                        FROM distribution_run
                        WHERE fabric_name_normalized IS NULL OR fabric_name_normalized = ''
                    ) AS missing_fabric_name_count
                """
            ).fetchone()

        return dict(row) if row else {}

    def listar_pontos_producao(self, limit: int = 8) -> List[Dict[str, Any]]:
        with self._get_connection() as conn:
            rows = conn.execute(
                """
                WITH demand AS (
                    SELECT drv.distribution_run_id, SUM(dvs.demanded_qty) AS demanded_qty
                    FROM distribution_run_variant drv
                    JOIN distribution_run_variant_size dvs
                      ON dvs.distribution_run_variant_id = drv.id
                    WHERE drv.variant_kind = 'base'
                    GROUP BY drv.distribution_run_id
                ),
                produced AS (
                    SELECT
                        drv.distribution_run_id,
                        drv.variant_kind,
                        COALESCE(SUM(pas.produced_qty), 0) AS produced_qty
                    FROM distribution_run_variant drv
                    LEFT JOIN distribution_run_variant_page_allocation pa
                      ON pa.distribution_run_variant_id = drv.id
                    LEFT JOIN distribution_run_variant_page_allocation_size pas
                      ON pas.allocation_id = pa.id
                    GROUP BY drv.distribution_run_id, drv.variant_kind
                )
                SELECT
                    dr.id AS distribution_run_id,
                    rc.file_name,
                    dr.created_at,
                    COALESCE(d.demanded_qty, 0) AS demanded_qty,
                    COALESCE(MAX(CASE WHEN p.variant_kind = 'base' THEN p.produced_qty END), 0) AS base_produced_qty,
                    COALESCE(MAX(CASE WHEN p.variant_kind = 'surplus' THEN p.produced_qty END), 0) AS surplus_produced_qty,
                    COALESCE(SUM(p.produced_qty), 0) AS total_produced_qty,
                    COALESCE(MAX(CASE WHEN p.variant_kind = 'base' THEN p.produced_qty END), 0) - COALESCE(d.demanded_qty, 0) AS base_excess_qty,
                    COALESCE(SUM(p.produced_qty), 0) - COALESCE(d.demanded_qty, 0) AS total_excess_qty
                FROM distribution_run dr
                JOIN risk_cut rc ON rc.id = dr.risk_cut_id
                LEFT JOIN demand d ON d.distribution_run_id = dr.id
                LEFT JOIN produced p ON p.distribution_run_id = dr.id
                GROUP BY dr.id, rc.file_name, dr.created_at, d.demanded_qty
                ORDER BY dr.created_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()

        return self._rows_to_dicts(rows)

    def listar_pontos_consumo(self, limit: int = 8) -> List[Dict[str, Any]]:
        with self._get_connection() as conn:
            rows = conn.execute(
                """
                SELECT
                    dr.id AS distribution_run_id,
                    rc.file_name,
                    dr.fabric_name,
                    dr.used_kg,
                    dr.remaining_kg,
                    COALESCE(dr.utilization_percent, 0) AS utilization_percent,
                    dr.total_sheets,
                    dr.created_at
                FROM distribution_run dr
                JOIN risk_cut rc ON rc.id = dr.risk_cut_id
                ORDER BY dr.created_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()

        return self._rows_to_dicts(rows)

    def listar_consumo_por_tecido(self, limit: int = 8) -> List[Dict[str, Any]]:
        with self._get_connection() as conn:
            rows = conn.execute(
                """
                WITH grouped AS (
                    SELECT
                        dr.fabric_name_normalized,
                        ROUND(COALESCE(SUM(dr.used_kg), 0), 3) AS used_kg_total,
                        ROUND(COALESCE(SUM(dr.remaining_kg), 0), 3) AS remaining_kg_total,
                        COUNT(*) AS distribution_run_count,
                        MAX(dr.created_at) AS last_created_at
                    FROM distribution_run dr
                    WHERE dr.fabric_name_normalized IS NOT NULL AND dr.fabric_name_normalized != ''
                    GROUP BY dr.fabric_name_normalized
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
                    grouped.used_kg_total,
                    grouped.remaining_kg_total,
                    grouped.distribution_run_count,
                    grouped.last_created_at
                FROM grouped
                ORDER BY grouped.used_kg_total DESC, grouped.distribution_run_count DESC, grouped.last_created_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()

        return self._rows_to_dicts(rows)

    def listar_riscos_recentes(self, limit: int = 6) -> List[Dict[str, Any]]:
        with self._get_connection() as conn:
            rows = conn.execute(
                """
                SELECT
                    rc.id AS risk_cut_id,
                    rc.file_name,
                    rc.average_piece_weight_g,
                    rc.calculation_mode,
                    rc.created_at,
                    COUNT(rcp.id) AS total_pages,
                    COALESCE(SUM(CASE WHEN rcp.has_multi_size = 1 THEN 1 ELSE 0 END), 0) AS multi_size_pages,
                    CASE WHEN EXISTS (
                        SELECT 1 FROM distribution_run dr WHERE dr.risk_cut_id = rc.id
                    ) THEN 1 ELSE 0 END AS has_distribution
                FROM risk_cut rc
                LEFT JOIN risk_cut_page rcp ON rcp.risk_cut_id = rc.id
                GROUP BY rc.id, rc.file_name, rc.average_piece_weight_g, rc.calculation_mode, rc.created_at
                ORDER BY rc.created_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()

        return self._rows_to_dicts(rows)

    def listar_alertas(self, limit: int = 8) -> List[Dict[str, Any]]:
        with self._get_connection() as conn:
            rows = conn.execute(
                """
                SELECT *
                FROM (
                    SELECT
                        'risk_without_distribution' AS kind,
                        'warning' AS severity,
                        rc.id AS related_id,
                        rc.file_name,
                        rc.created_at,
                        CAST(rc.average_piece_weight_g AS REAL) AS value_primary,
                        NULL AS value_secondary
                    FROM risk_cut rc
                    LEFT JOIN distribution_run dr ON dr.risk_cut_id = rc.id
                    WHERE dr.id IS NULL

                    UNION ALL

                    SELECT
                        'distribution_without_debrum' AS kind,
                        'warning' AS severity,
                        dr.id AS related_id,
                        rc.file_name,
                        dr.created_at,
                        dr.used_kg AS value_primary,
                        dr.remaining_kg AS value_secondary
                    FROM distribution_run dr
                    JOIN risk_cut rc ON rc.id = dr.risk_cut_id
                    LEFT JOIN debrum_run de ON de.distribution_run_id = dr.id
                    WHERE de.id IS NULL

                    UNION ALL

                    SELECT
                        'standalone_debrum' AS kind,
                        'info' AS severity,
                        de.id AS related_id,
                        COALESCE(rc.file_name, 'Sem risco') AS file_name,
                        de.created_at,
                        COALESCE(de.gramatura_por_peca_g, 0) AS value_primary,
                        CAST(COALESCE(de.total_pecas, 0) AS REAL) AS value_secondary
                    FROM debrum_run de
                    LEFT JOIN risk_cut rc ON rc.id = de.risk_cut_id
                    WHERE de.distribution_run_id IS NULL
                ) alertas
                ORDER BY created_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()

        return self._rows_to_dicts(rows)

    def listar_pontos_precisao(self, limit: int = 6) -> List[Dict[str, Any]]:
        with self._get_connection() as conn:
            rows = conn.execute(
                """
                SELECT
                    dr.id AS distribution_run_id,
                    rc.file_name,
                    dr.created_at,
                    drv.piece_weight_base_g AS base_piece_weight_g,
                    drv.piece_weight_real_g AS real_piece_weight_g,
                    CASE
                        WHEN drv.piece_weight_base_g IS NULL OR drv.piece_weight_real_g IS NULL THEN NULL
                        ELSE ROUND(drv.piece_weight_real_g - drv.piece_weight_base_g, 2)
                    END AS delta_g,
                    CASE
                        WHEN drv.piece_weight_base_g IS NULL OR drv.piece_weight_base_g = 0 OR drv.piece_weight_real_g IS NULL THEN NULL
                        ELSE ROUND((drv.piece_weight_real_g - drv.piece_weight_base_g) * 100.0 / drv.piece_weight_base_g, 2)
                    END AS delta_pct,
                    drv.plan_is_approximate
                FROM distribution_run_variant drv
                JOIN distribution_run dr ON dr.id = drv.distribution_run_id
                JOIN risk_cut rc ON rc.id = dr.risk_cut_id
                WHERE drv.variant_kind = 'base'
                ORDER BY dr.created_at DESC
                LIMIT ?
                """,
                (limit,),
            ).fetchall()

        return self._rows_to_dicts(rows)

    def listar_mix_tamanhos(self, limit: int = 12) -> List[Dict[str, Any]]:
        with self._get_connection() as conn:
            rows = conn.execute(
                """
                SELECT
                    size_code,
                    SUM(total_quantity) AS total_quantity,
                    ROUND(AVG(percentage), 2) AS average_share_percent
                FROM risk_cut_size_summary
                GROUP BY size_code
                ORDER BY
                    CASE
                        WHEN size_code GLOB '[0-9]*' THEN CAST(size_code AS INTEGER)
                        ELSE 9999
                    END,
                    size_code
                LIMIT ?
                """,
                (limit,),
            ).fetchall()

        return self._rows_to_dicts(rows)


def get_dashboard_repository() -> DashboardRepository:
    return DashboardRepository()
