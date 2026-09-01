"""
Repositório de Conjuntos Coordenados — Schema v2.0

Um conjunto coordenado agrupa N riscos que serão cortados do MESMO tecido/malha.
Cada risco mantém a média dele; o conjunto só amarra quem divide o mesmo rolo.

Persiste nas tabelas: risk_cut_set, risk_cut_set_item
"""

import sqlite3
from typing import List, Optional

from models.risco_corte import (
    RiscoCorteConjuntoItem,
    RiscoCorteConjuntoResponse,
)
from repository.risk_cut_repository import RiskCutRepository
from utils.paths import get_database_path


# Tolerância na comparação de gramatura entre referências do conjunto.
# O valor é digitado pelo usuário em g/m e guardado como REAL; comparar por
# igualdade exata rejeitaria 180.0 vs 180.00000000000003 vindo de conversões.
_TOLERANCIA_GRAMATURA_G_M = 0.01


class RiskCutSetRepository:
    """Repositório CRUD para conjuntos coordenados."""

    def __init__(self, db_path: str = None):
        self.db_path = db_path or get_database_path()

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    # ------------------------------------------------------------------
    # Validação
    # ------------------------------------------------------------------

    @staticmethod
    def _validar_referencias(linhas: List[sqlite3.Row]) -> None:
        """
        Garante que as referências podem realmente dividir o mesmo rolo.

        Regra de negócio: o conjunto coordenado existe porque N referências
        saem do MESMO tecido/malha. Dois riscos em modos diferentes têm
        unidades diferentes (kg vs m) e não há pool comum possível; duas
        gramaturas diferentes descrevem materiais diferentes.
        """
        modos = {linha["calculation_mode"] for linha in linhas}
        if len(modos) > 1:
            raise ValueError(
                "Nao e possivel coordenar tecido e malha no mesmo conjunto: "
                "as referencias precisam do mesmo modo de calculo"
            )

        # No modo length a gramatura nao participa do calculo (fica 0), entao
        # comparar seria comparar zeros — a checagem so faz sentido em weight.
        if modos == {"weight"}:
            gramaturas = [linha["fabric_weight_gm2"] for linha in linhas]
            menor, maior = min(gramaturas), max(gramaturas)
            if (maior - menor) > _TOLERANCIA_GRAMATURA_G_M:
                raise ValueError(
                    "Todas as referencias do conjunto precisam ter a mesma "
                    f"gramatura: encontradas de {menor:.2f} a {maior:.2f} g/m"
                )

    # ------------------------------------------------------------------
    # Escrita
    # ------------------------------------------------------------------

    def criar(self, nome: str, risk_cut_ids: List[int]) -> RiscoCorteConjuntoResponse:
        """
        Cria um conjunto a partir de riscos JÁ calculados e salvos.

        A ordem de `risk_cut_ids` vira a ordem de exibição do conjunto.
        """
        if len(risk_cut_ids) < 2:
            raise ValueError("Um conjunto coordenado precisa de pelo menos 2 referencias")

        with self._get_connection() as conn:
            placeholders = ",".join("?" for _ in risk_cut_ids)
            linhas = conn.execute(
                f"SELECT id, calculation_mode, fabric_weight_gm2 "
                f"FROM risk_cut WHERE id IN ({placeholders})",
                risk_cut_ids,
            ).fetchall()

            encontrados = {linha["id"] for linha in linhas}
            faltando = [rid for rid in risk_cut_ids if rid not in encontrados]
            if faltando:
                raise ValueError(f"Riscos nao encontrados: {faltando}")

            self._validar_referencias(linhas)

            cursor = conn.execute(
                "INSERT INTO risk_cut_set (name) VALUES (?)",
                (nome.strip(),),
            )
            conjunto_id = cursor.lastrowid

            conn.executemany(
                "INSERT INTO risk_cut_set_item "
                "(risk_cut_set_id, risk_cut_id, display_order) VALUES (?, ?, ?)",
                [
                    (conjunto_id, risk_cut_id, ordem)
                    for ordem, risk_cut_id in enumerate(risk_cut_ids, start=1)
                ],
            )
            conn.commit()

        return self.buscar_por_id(conjunto_id)

    def deletar(self, conjunto_id: int) -> bool:
        """Remove o conjunto. Os riscos em si NAO sao apagados."""
        with self._get_connection() as conn:
            cursor = conn.execute(
                "DELETE FROM risk_cut_set WHERE id = ?", (conjunto_id,)
            )
            conn.commit()
            return cursor.rowcount > 0

    # ------------------------------------------------------------------
    # Leitura
    # ------------------------------------------------------------------

    def buscar_por_id(self, conjunto_id: int) -> Optional[RiscoCorteConjuntoResponse]:
        with self._get_connection() as conn:
            cabecalho = conn.execute(
                "SELECT * FROM risk_cut_set WHERE id = ?", (conjunto_id,)
            ).fetchone()

            if not cabecalho:
                return None

            linhas = conn.execute(
                """
                SELECT item.risk_cut_id,
                       item.display_order,
                       risco.file_name,
                       risco.total_pieces,
                       risco.average_piece_weight_g,
                       risco.calculation_mode,
                       risco.fabric_weight_gm2
                  FROM risk_cut_set_item AS item
                  JOIN risk_cut AS risco ON risco.id = item.risk_cut_id
                 WHERE item.risk_cut_set_id = ?
                 ORDER BY item.display_order
                """,
                (conjunto_id,),
            ).fetchall()

        return self._montar_response(cabecalho, linhas)

    def listar_todos(self, limite: int = 100, offset: int = 0) -> List[RiscoCorteConjuntoResponse]:
        with self._get_connection() as conn:
            ids = [
                linha["id"]
                for linha in conn.execute(
                    "SELECT id FROM risk_cut_set ORDER BY created_at DESC, id DESC "
                    "LIMIT ? OFFSET ?",
                    (limite, offset),
                ).fetchall()
            ]

        return [conjunto for conjunto in (self.buscar_por_id(cid) for cid in ids) if conjunto]

    def buscar_riscos_do_conjunto(self, conjunto_id: int) -> List:
        """
        Devolve os riscos do conjunto HIDRATADOS (RiscoCorteResponse completo,
        com medidas_por_pagina), na ordem de exibição.

        É o que o motor coordenado consome: ele precisa das páginas de cada
        referência para montar o plano de corte.
        """
        conjunto = self.buscar_por_id(conjunto_id)
        if not conjunto:
            return []

        repositorio_riscos = RiskCutRepository(self.db_path)
        riscos = []
        for referencia in conjunto.referencias:
            risco = repositorio_riscos.buscar_por_id(referencia.risk_cut_id)
            if risco:
                riscos.append(risco)
        return riscos

    # ------------------------------------------------------------------
    # Montagem
    # ------------------------------------------------------------------

    @staticmethod
    def _montar_response(
        cabecalho: sqlite3.Row,
        linhas: List[sqlite3.Row],
    ) -> RiscoCorteConjuntoResponse:
        # O conjunto e homogeneo por construcao (validado na criacao), entao a
        # primeira referencia define modo/gramatura de todo o conjunto.
        modo = linhas[0]["calculation_mode"] if linhas else "weight"
        gramatura = float(linhas[0]["fabric_weight_gm2"]) if linhas else 0.0

        referencias = [
            RiscoCorteConjuntoItem(
                risk_cut_id=linha["risk_cut_id"],
                display_order=linha["display_order"],
                nome_arquivo=linha["file_name"],
                quantidade_total_pecas=linha["total_pieces"],
                peso_medio_gramas_peca=linha["average_piece_weight_g"],
                average_unit="m/peca" if linha["calculation_mode"] == "length" else "g/peca",
            )
            for linha in linhas
        ]

        return RiscoCorteConjuntoResponse(
            id=cabecalho["id"],
            nome=cabecalho["name"],
            data_criacao=cabecalho["created_at"],
            calculation_mode=modo,
            resource_unit="m" if modo == "length" else "kg",
            gramatura_metro=gramatura,
            quantidade_referencias=len(referencias),
            referencias=referencias,
        )


def get_risk_cut_set_repository() -> RiskCutSetRepository:
    """Dependency provider para injeção via FastAPI Depends."""
    return RiskCutSetRepository()
