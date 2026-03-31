"""
Repositório relacional para Histórico de Distribuições — Schema v2.0

Substitui distribuicao_historico_repository.py (que usava JSONs).
Persiste e recupera dados das tabelas:
  distribution_run, distribution_run_size,
  distribution_run_page_allocation, distribution_run_page_allocation_size
"""

import sqlite3
from typing import List, Optional, Dict
from datetime import datetime

from models.distribuicao import DistribuicaoResponse, RiscoUtilizado
from models.distribuicao_historico import (
    DistribuicaoHistoricoCreate,
    DistribuicaoHistoricoResponse,
    DistribuicaoHistoricoListItem,
    RiscoDetalhadoHistorico,
)
from utils.paths import get_database_path


class DistributionRunRepository:
    """Repositório CRUD para execuções de distribuição com schema relacional v2."""

    def __init__(self, db_path: str = None):
        self.db_path = db_path or get_database_path()

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    # ------------------------------------------------------------------
    # Escrita
    # ------------------------------------------------------------------

    def criar_a_partir_de_response(
        self,
        response: DistribuicaoResponse,
        risk_cut_id: int,
        page_id_map: Dict[int, int],
        num_rolls: int = None,
        tare_per_roll_kg: float = 1.0,
    ) -> int:
        """
        Persiste uma DistribuicaoResponse nas tabelas relacionais.

        Args:
            response: Resultado do cálculo de distribuição.
            risk_cut_id: ID do risk_cut correspondente (nova tabela).
            page_id_map: {page_number: risk_cut_page_id} para vincular alocações.
            num_rolls: Quantidade de rolos (opcional).
            tare_per_roll_kg: Tara por rolo em kg.

        Returns:
            ID do distribution_run criado.
        """
        agora = datetime.now().isoformat()
        is_feasible = 1 if response.viavel else 0
        adjustment_type = response.tipo_ajuste or ("none" if response.viavel else "redistribution")
        calculation_mode = self._resolver_calculation_mode(
            response.metodo_calculo,
            response.tem_pagina_dupla,
            response.riscos_utilizados,
        )

        with self._get_connection() as conn:
            # 1. distribution_run
            cur = conn.execute(
                """INSERT INTO distribution_run (
                    risk_cut_id, available_kg_initial, num_rolls, tare_per_roll_kg,
                    loss_kg, adjusted_kg, used_kg, remaining_kg,
                    total_sheets, is_feasible, utilization_percent,
                    adjustment_type, calculation_mode, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    risk_cut_id,
                    response.kg_disponivel_inicial,
                    num_rolls,
                    tare_per_roll_kg,
                    response.perda_tecido,
                    response.kg_ajustado,
                    response.kg_gasto,
                    response.kg_sobrando,
                    response.total_chapas,
                    is_feasible,
                    self._calcular_utilizacao(response),
                    adjustment_type,
                    calculation_mode,
                    agora,
                ),
            )
            run_id = cur.lastrowid

            # 2. distribution_run_size (demanda + producao por tamanho)
            todos_tamanhos = set(response.demanda_original.keys()) | set(response.distribuicao_final.keys())
            for tamanho in todos_tamanhos:
                dem = response.demanda_original.get(tamanho, 0)
                prod = response.distribuicao_final.get(tamanho, 0)
                piece_weight_g_used = None
                if response.gramatura_real_por_tamanho:
                    piece_weight_g_used = response.gramatura_real_por_tamanho.get(str(tamanho))
                elif response.tem_pagina_dupla and response.media_real_gramatura is not None:
                    piece_weight_g_used = response.media_real_gramatura

                conn.execute(
                    """INSERT OR IGNORE INTO distribution_run_size
                       (distribution_run_id, size_code, demanded_qty, produced_qty,
                        piece_weight_g_used, measure_unit)
                       VALUES (?, ?, ?, ?, ?, 'g')""",
                    (run_id, str(tamanho), dem, prod, piece_weight_g_used),
                )

            # 3. distribution_run_page_allocation + allocation_size
            for risco in response.riscos_utilizados:
                page_id = page_id_map.get(risco.numero_pagina)
                if page_id is None:
                    continue  # pagina nao mapeada, pular

                cur2 = conn.execute(
                    """INSERT INTO distribution_run_page_allocation
                       (distribution_run_id, risk_cut_page_id, sheet_qty, used_kg, is_multi_size)
                       VALUES (?, ?, ?, ?, ?)""",
                    (
                        run_id,
                        page_id,
                        risco.quantidade_chapas,
                        risco.kg_utilizado,
                        1 if risco.eh_distribuicao_dupla else 0,
                    ),
                )
                alloc_id = cur2.lastrowid

                for tamanho, qty in risco.distribuicao_produzida.items():
                    conn.execute(
                        """INSERT INTO distribution_run_page_allocation_size
                           (allocation_id, size_code, produced_qty)
                           VALUES (?, ?, ?)""",
                        (alloc_id, str(tamanho), qty),
                    )

            conn.commit()

        return run_id

    def criar(self, dados: DistribuicaoHistoricoCreate) -> DistribuicaoHistoricoResponse:
        """
        Compatibilidade com a interface antiga (DistribuicaoHistoricoCreate).
        Persiste de forma relacional usando os dados disponíveis.
        """
        agora = datetime.now().isoformat()
        viavel = 1 if dados.viabilidade else 0
        adjustment_type = "none" if dados.viabilidade else "redistribution"
        calculation_mode = self._resolver_calculation_mode(
            dados.metodo_calculo,
            dados.tem_pagina_dupla,
            dados.riscos_detalhados,
        )

        # Montar page_id_map buscando do banco pelo risk_cut_id
        page_id_map = self._buscar_page_id_map(dados.risco_corte_id)

        with self._get_connection() as conn:
            cur = conn.execute(
                """INSERT INTO distribution_run (
                    risk_cut_id, available_kg_initial, num_rolls, tare_per_roll_kg,
                    loss_kg, adjusted_kg, used_kg, remaining_kg,
                    total_sheets, is_feasible, utilization_percent,
                    adjustment_type, calculation_mode, created_at
                ) VALUES (?, ?, NULL, 1.0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    dados.risco_corte_id,
                    dados.kg_disponivel_inicial,
                    dados.perda_tecido,
                    dados.kg_ajustado,
                    dados.kg_gasto,
                    dados.kg_sobrando,
                    dados.total_chapas,
                    viavel,
                    dados.percentual_utilizacao,
                    adjustment_type,
                    calculation_mode,
                    agora,
                ),
            )
            run_id = cur.lastrowid

            # distribution_run_size
            todos_tamanhos = set(dados.demanda_tamanhos.keys()) | set(dados.producao_tamanhos.keys())
            for tamanho in todos_tamanhos:
                piece_weight_g_used = None
                if dados.tem_pagina_dupla and dados.media_real_gramatura is not None:
                    piece_weight_g_used = dados.media_real_gramatura
                conn.execute(
                    """INSERT OR IGNORE INTO distribution_run_size
                       (distribution_run_id, size_code, demanded_qty, produced_qty,
                        piece_weight_g_used, measure_unit)
                       VALUES (?, ?, ?, ?, ?, 'g')""",
                    (
                        run_id,
                        str(tamanho),
                        dados.demanda_tamanhos.get(tamanho, 0),
                        dados.producao_tamanhos.get(tamanho, 0),
                        piece_weight_g_used,
                    ),
                )

            # distribution_run_page_allocation
            for risco_det in dados.riscos_detalhados:
                page_id = page_id_map.get(risco_det.numero_pagina)
                if page_id is None:
                    continue
                cur2 = conn.execute(
                    """INSERT INTO distribution_run_page_allocation
                       (distribution_run_id, risk_cut_page_id, sheet_qty, used_kg, is_multi_size)
                       VALUES (?, ?, ?, ?, ?)""",
                    (
                        run_id,
                        page_id,
                        risco_det.quantidade_chapas,
                        risco_det.kg_utilizado,
                        1 if risco_det.eh_distribuicao_dupla else 0,
                    ),
                )
                alloc_id = cur2.lastrowid

                # Parsear producao_str para allocation_size
                for tamanho, qty in self._parse_producao_str(risco_det.producao_str).items():
                    conn.execute(
                        """INSERT INTO distribution_run_page_allocation_size
                           (allocation_id, size_code, produced_qty)
                           VALUES (?, ?, ?)""",
                        (alloc_id, str(tamanho), qty),
                    )

            conn.commit()

        resultado = self.buscar_por_id(run_id)
        if resultado is None:
            raise RuntimeError(f"Falha ao recuperar distribuição recém-criada ID {run_id}")
        return resultado

    def deletar(self, run_id: int) -> bool:
        with self._get_connection() as conn:
            cur = conn.execute("DELETE FROM distribution_run WHERE id = ?", (run_id,))
            conn.commit()
            return cur.rowcount > 0

    # ------------------------------------------------------------------
    # Leitura
    # ------------------------------------------------------------------

    def listar(self, limit: int = 100, offset: int = 0) -> List[DistribuicaoHistoricoListItem]:
        with self._get_connection() as conn:
            rows = conn.execute(
                """SELECT dr.*, rc.file_name AS nome_arquivo_risco
                   FROM distribution_run dr
                   JOIN risk_cut rc ON rc.id = dr.risk_cut_id
                   ORDER BY dr.created_at DESC
                   LIMIT ? OFFSET ?""",
                (limit, offset),
            ).fetchall()

        return [self._row_to_list_item(row) for row in rows]

    def buscar_por_id(self, run_id: int) -> Optional[DistribuicaoHistoricoResponse]:
        with self._get_connection() as conn:
            row = conn.execute(
                """SELECT dr.*, rc.file_name AS nome_arquivo_risco
                   FROM distribution_run dr
                   JOIN risk_cut rc ON rc.id = dr.risk_cut_id
                   WHERE dr.id = ?""",
                (run_id,),
            ).fetchone()

            if not row:
                return None

            return self._montar_response(conn, row)

    def listar_por_risco(self, risk_cut_id: int) -> List[DistribuicaoHistoricoListItem]:
        with self._get_connection() as conn:
            rows = conn.execute(
                """SELECT dr.*, rc.file_name AS nome_arquivo_risco
                   FROM distribution_run dr
                   JOIN risk_cut rc ON rc.id = dr.risk_cut_id
                   WHERE dr.risk_cut_id = ?
                   ORDER BY dr.created_at DESC""",
                (risk_cut_id,),
            ).fetchall()

        return [self._row_to_list_item(row) for row in rows]

    # ------------------------------------------------------------------
    # Auxiliares
    # ------------------------------------------------------------------

    def _buscar_page_id_map(self, risk_cut_id: int) -> Dict[int, int]:
        """Retorna {page_number: risk_cut_page_id} para um dado risk_cut_id."""
        with self._get_connection() as conn:
            rows = conn.execute(
                "SELECT id, page_number FROM risk_cut_page WHERE risk_cut_id = ?",
                (risk_cut_id,),
            ).fetchall()
        return {row["page_number"]: row["id"] for row in rows}

    @staticmethod
    def _calcular_utilizacao(response: DistribuicaoResponse) -> float:
        if response.kg_ajustado and response.kg_ajustado > 0:
            return round((response.kg_gasto / response.kg_ajustado) * 100, 2)
        return 0.0

    @staticmethod
    def _resolver_calculation_mode(
        metodo_calculo: Optional[str],
        tem_pagina_dupla: Optional[bool],
        riscos: List[object],
    ) -> str:
        if metodo_calculo == "consumo_folha":
            return "page"
        if metodo_calculo == "media_global":
            return "media"
        if tem_pagina_dupla:
            return "page"
        if any(getattr(r, "eh_distribuicao_dupla", False) for r in riscos):
            return "page"
        return "weight"

    @staticmethod
    def _mapear_metodo_calculo(calculation_mode: Optional[str], tem_pagina_dupla: bool) -> Optional[str]:
        if calculation_mode == "page" or tem_pagina_dupla:
            return "consumo_folha"
        if calculation_mode == "media":
            return "media_global"
        if calculation_mode == "weight":
            return "gramatura_real"
        return calculation_mode

    @staticmethod
    def _parse_producao_str(producao_str: str) -> Dict[str, int]:
        """Parseia 'P: 10, M: 5' -> {'P': 10, 'M': 5}. Retorna {} em caso de falha."""
        result = {}
        if not producao_str:
            return result
        try:
            for parte in producao_str.split(","):
                parte = parte.strip()
                if ":" in parte:
                    tam, qty = parte.split(":", 1)
                    result[tam.strip()] = int(qty.strip())
        except Exception:
            pass
        return result

    def _row_to_list_item(self, row: sqlite3.Row) -> DistribuicaoHistoricoListItem:
        return DistribuicaoHistoricoListItem(
            id=row["id"],
            risco_corte_id=row["risk_cut_id"],
            nome_arquivo_risco=row["nome_arquivo_risco"],
            kg_disponivel_inicial=row["available_kg_initial"],
            kg_gasto=row["used_kg"],
            kg_sobrando=row["remaining_kg"],
            total_chapas=row["total_sheets"],
            viabilidade=bool(row["is_feasible"]),
            percentual_utilizacao=row["utilization_percent"] or 0.0,
            data_criacao=datetime.fromisoformat(row["created_at"]),
        )

    def _montar_response(self, conn: sqlite3.Connection, row: sqlite3.Row) -> DistribuicaoHistoricoResponse:
        run_id = row["id"]

        # distribution_run_size
        size_rows = conn.execute(
            "SELECT size_code, demanded_qty, produced_qty FROM distribution_run_size WHERE distribution_run_id = ?",
            (run_id,),
        ).fetchall()

        demanda = {r["size_code"]: r["demanded_qty"] for r in size_rows}
        producao = {r["size_code"]: r["produced_qty"] for r in size_rows}
        total_pecas = sum(producao.values())

        # distribution_run_page_allocation
        alloc_rows = conn.execute(
            """SELECT dpa.*, rcp.page_number, rcp.width_cm, rcp.length_cm
               FROM distribution_run_page_allocation dpa
               JOIN risk_cut_page rcp ON rcp.id = dpa.risk_cut_page_id
               WHERE dpa.distribution_run_id = ?
               ORDER BY rcp.page_number""",
            (run_id,),
        ).fetchall()

        tem_pagina_dupla = any(bool(alloc["is_multi_size"]) for alloc in alloc_rows)
        metodo_calculo = self._mapear_metodo_calculo(row["calculation_mode"], tem_pagina_dupla)
        consumo_total_real = row["used_kg"]
        media_real_gramatura = None
        if tem_pagina_dupla and total_pecas > 0:
            media_real_gramatura = round((row["used_kg"] / total_pecas) * 1000, 2)

        riscos_detalhados: List[RiscoDetalhadoHistorico] = []
        for alloc in alloc_rows:
            # Buscar produção por tamanho nessa alocação
            prod_size_rows = conn.execute(
                "SELECT size_code, produced_qty FROM distribution_run_page_allocation_size WHERE allocation_id = ?",
                (alloc["id"],),
            ).fetchall()

            page_size_rows = conn.execute(
                "SELECT size_code, pieces_per_sheet FROM risk_cut_page_size WHERE risk_cut_page_id = ? ORDER BY size_code",
                (alloc["risk_cut_page_id"],),
            ).fetchall()

            prod_dict = {r["size_code"]: r["produced_qty"] for r in prod_size_rows}
            tamanhos_por_chapa = {r["size_code"]: r["pieces_per_sheet"] for r in page_size_rows}
            total_pecas_alocacao = sum(prod_dict.values())
            producao_str = ", ".join(f"{t}: {q}" for t, q in prod_dict.items())
            tamanhos_str = ", ".join(f"{t} ({q}x)" for t, q in tamanhos_por_chapa.items())

            gramatura_real = None
            if total_pecas_alocacao > 0:
                gramatura_real = round((alloc["used_kg"] / total_pecas_alocacao) * 1000, 2)

            riscos_detalhados.append(
                RiscoDetalhadoHistorico(
                    numero_pagina=alloc["page_number"],
                    quantidade_chapas=alloc["sheet_qty"],
                    tamanhos_str=tamanhos_str,
                    producao_str=producao_str,
                    kg_utilizado=alloc["used_kg"],
                    gramatura_real=gramatura_real,
                    eh_distribuicao_dupla=bool(alloc["is_multi_size"]),
                )
            )

        return DistribuicaoHistoricoResponse(
            id=run_id,
            risco_corte_id=row["risk_cut_id"],
            nome_arquivo_risco=row["nome_arquivo_risco"],
            kg_disponivel_inicial=row["available_kg_initial"],
            perda_tecido=row["loss_kg"],
            kg_ajustado=row["adjusted_kg"],
            kg_gasto=row["used_kg"],
            kg_sobrando=row["remaining_kg"],
            total_chapas=row["total_sheets"],
            viabilidade=bool(row["is_feasible"]),
            percentual_utilizacao=row["utilization_percent"] or 0.0,
            demanda_tamanhos=demanda,
            producao_tamanhos=producao,
            riscos_detalhados=riscos_detalhados,
            metodo_calculo=metodo_calculo,
            consumo_total_real=consumo_total_real,
            media_real_gramatura=media_real_gramatura,
            tem_pagina_dupla=tem_pagina_dupla,
            data_criacao=datetime.fromisoformat(row["created_at"]),
        )


def get_distribution_run_repository() -> DistributionRunRepository:
    """Dependency provider para injeção via FastAPI Depends."""
    return DistributionRunRepository()
