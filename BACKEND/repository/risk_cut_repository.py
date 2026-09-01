"""
Repositório relacional para Riscos de Corte — Schema v2.0

Substitui risco_corte_repository.py (que usava JSONs).
Persiste e recupera dados das tabelas:
  risk_cut, risk_cut_file, risk_cut_page, risk_cut_page_size,
  risk_cut_size_summary, risk_cut_calc_snapshot
"""

import sqlite3
from decimal import Decimal, ROUND_HALF_UP
from typing import List, Optional, Dict
from datetime import datetime

from models.risco_corte import (
    RiscoCorteCreate,
    RiscoCorteResponse,
    RiscoCorteListItem,
    MedidaPagina,
    GradeItem,
    DistribuicaoTamanho,
    CalculoIntermediario,
)
from utils.paths import get_database_path
from utils.historico_filtros import clausulas_busca_historico
from services.consumption_policy import MEIA_MALHA_MARGEM_FINAL_M_PECA


DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO = "calculo_medio_mesmo_tecido"


def _arredondar_decimal(valor: float, casas: int = 2) -> float:
    quantizador = Decimal("1").scaleb(-casas)
    return float(Decimal(str(valor)).quantize(quantizador, rounding=ROUND_HALF_UP))


def _normalizar_gramatura_linear_g_m(valor: Optional[float]) -> Optional[float]:
    if valor is None or valor <= 0:
        # Em modo comprimento (Tecido) a gramatura do risco e 0.0: nao existe
        # gramatura para derivar peso — tratar como ausente, nunca como zero.
        return None
    if valor < 10:
        return _arredondar_decimal(valor * 1000, 2)
    return valor


class RiskCutRepository:
    """Repositório CRUD para Riscos de Corte com schema relacional v2."""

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

    def criar(self, risco: RiscoCorteCreate, calculos: CalculoIntermediario) -> RiscoCorteResponse:
        """
        Persiste um novo risco de corte nas tabelas relacionais.
        Retorna RiscoCorteResponse com o registro criado.
        """
        agora = datetime.now().isoformat()
        gramatura_por_tamanho: Dict[str, float] = calculos.gramatura_por_tamanho or {}

        with self._get_connection() as conn:
            # 1. risk_cut_file (PDF base64, se houver)
            source_pdf_id = None
            if risco.pdf_base64:
                cur = conn.execute(
                    """INSERT INTO risk_cut_file (storage_type, file_ref, uploaded_at)
                       VALUES ('base64', ?, ?)""",
                    (risco.pdf_base64, agora),
                )
                source_pdf_id = cur.lastrowid

            # 2. risk_cut (cabeçalho)
            cur = conn.execute(
                """INSERT INTO risk_cut (
                    file_name, fabric_weight_gm2, total_length_cm, total_weight_kg,
                    total_pieces, average_piece_weight_g, calculation_mode,
                    source_pdf_id, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    risco.nome_arquivo,
                    risco.gramatura_metro,
                    calculos.largura_total_cm,
                    calculos.peso_total_kg,
                    calculos.quantidade_total_pecas,
                    calculos.peso_medio_final,
                    calculos.calculation_mode,
                    source_pdf_id,
                    agora,
                ),
            )
            risk_cut_id = cur.lastrowid

            # 3. risk_cut_page + risk_cut_page_size
            for medida in risco.medidas_por_pagina:
                grades = medida.grades if medida.grades else []
                if not grades and medida.T and medida.P:
                    grades = [GradeItem(tamanho=medida.T, quantidade=medida.P)]

                has_multi_size = 1 if len(grades) >= 2 else 0

                cur_p = conn.execute(
                    """INSERT INTO risk_cut_page (
                        risk_cut_id, page_number, model_code, model_base,
                        length_cm, width_cm, rounded_length_cm,
                        has_multi_size, ntp_original
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        risk_cut_id,
                        medida.pagina,
                        medida.M,
                        medida.modelo_base,
                        medida.COMPRIMENTO,
                        medida.LARGURA,
                        medida.comprimento_arredondado,
                        has_multi_size,
                        medida.ntp_original,
                    ),
                )
                page_id = cur_p.lastrowid

                for grade in grades:
                    conn.execute(
                        """INSERT INTO risk_cut_page_size
                           (risk_cut_page_id, size_code, pieces_per_sheet)
                           VALUES (?, ?, ?)""",
                        (page_id, str(grade.tamanho), grade.quantidade),
                    )

            # 4. risk_cut_size_summary
            for dist in risco.distribuicao_tamanhos:
                # piece_weight_g: usa gramatura_peca do model se presente,
                # senão tenta de gramatura_por_tamanho nos calculos
                piece_weight_g = dist.gramatura_peca or gramatura_por_tamanho.get(dist.tamanho)
                piece_length_cm = None
                if calculos.calculation_mode == "length":
                    piece_length_cm = (
                        dist.comprimento_peca_m * 100
                        if dist.comprimento_peca_m is not None
                        else (calculos.average_piece_consumption or 0) * 100
                    )

                conn.execute(
                    """INSERT INTO risk_cut_size_summary
                       (risk_cut_id, size_code, total_quantity, percentage, piece_weight_g, piece_length_cm)
                       VALUES (?, ?, ?, ?, ?, ?)""",
                    (risk_cut_id, dist.tamanho, dist.quantidade, dist.percentual, piece_weight_g, piece_length_cm),
                )

            # 5. risk_cut_calc_snapshot
            conn.execute(
                """INSERT OR IGNORE INTO risk_cut_calc_snapshot
                   (risk_cut_id, avg_without_safety_g, safety_margin_g, formula_version)
                   VALUES (?, ?, 1.0, '2.0')""",
                (
                    risk_cut_id,
                    calculos.peso_medio_sem_seguranca,
                ),
            )

            conn.commit()

        resultado = self.buscar_por_id(risk_cut_id)
        if not resultado:
            raise RuntimeError(f"Falha ao buscar risco recém-criado com ID {risk_cut_id}")
        return resultado

    def deletar(self, risk_cut_id: int) -> bool:
        """Deleta um risco e todos os seus dados (CASCADE)."""
        with self._get_connection() as conn:
            cur = conn.execute("DELETE FROM risk_cut WHERE id = ?", (risk_cut_id,))
            conn.commit()
            return cur.rowcount > 0

    # ------------------------------------------------------------------
    # Leitura
    # ------------------------------------------------------------------

    def buscar_por_id(self, risk_cut_id: int) -> Optional[RiscoCorteResponse]:
        """Monta RiscoCorteResponse a partir das tabelas relacionais."""
        with self._get_connection() as conn:
            row = conn.execute(
                "SELECT * FROM risk_cut WHERE id = ?", (risk_cut_id,)
            ).fetchone()

            if not row:
                return None

            return self._montar_response(conn, row)

    def listar_todos(
        self,
        limite: int = 100,
        offset: int = 0,
        q: Optional[str] = None,
        mode: Optional[str] = None,
        data_inicio: Optional[str] = None,
        data_fim: Optional[str] = None,
    ) -> List[RiscoCorteListItem]:
        """Lista riscos para exibição na tela (sem carregar páginas/PDF).

        Filtros opcionais: `q` (nome do arquivo), `mode` ('weight' | 'length')
        e intervalo de datas inclusivo sobre created_at.
        """
        clauses, params = clausulas_busca_historico(
            q,
            colunas_texto=["rc.file_name"],
            coluna_data="rc.created_at",
            data_inicio=data_inicio,
            data_fim=data_fim,
        )
        if mode:
            clauses.append("COALESCE(rc.calculation_mode, 'weight') = ?")
            params.append(mode)
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""

        with self._get_connection() as conn:
            rows = conn.execute(
                f"""SELECT
                    rc.id, rc.file_name, rc.created_at, rc.fabric_weight_gm2, rc.calculation_mode,
                    rc.total_pieces, rc.average_piece_weight_g,
                    COUNT(DISTINCT rcp.id) AS total_paginas,
                    CASE WHEN rf.id IS NOT NULL THEN 1 ELSE 0 END AS has_pdf,
                    rcs.id AS risk_cut_set_id,
                    rcs.name AS risk_cut_set_name
                FROM risk_cut rc
                LEFT JOIN risk_cut_page rcp ON rcp.risk_cut_id = rc.id
                LEFT JOIN risk_cut_file rf ON rf.id = rc.source_pdf_id
                LEFT JOIN risk_cut_set_item rcsi ON rcsi.risk_cut_id = rc.id
                LEFT JOIN risk_cut_set rcs ON rcs.id = rcsi.risk_cut_set_id
                {where_sql}
                GROUP BY rc.id
                ORDER BY rc.created_at DESC
                LIMIT ? OFFSET ?""",
                (*params, limite, offset),
            ).fetchall()

            result = []
            for row in rows:
                # Páginas duplas
                paginas_duplas = [
                    r["page_number"]
                    for r in conn.execute(
                        "SELECT page_number FROM risk_cut_page WHERE risk_cut_id = ? AND has_multi_size = 1",
                        (row["id"],),
                    ).fetchall()
                ]
                result.append(
                    RiscoCorteListItem(
                        id=row["id"],
                        nome_arquivo=row["file_name"],
                        data_criacao=datetime.fromisoformat(row["created_at"]),
                        gramatura_metro=row["fabric_weight_gm2"],
                        calculation_mode=row["calculation_mode"] or "weight",
                        quantidade_total_pecas=row["total_pieces"],
                        peso_medio_gramas_peca=row["average_piece_weight_g"],
                        resource_unit="m" if (row["calculation_mode"] or "weight") == "length" else "kg",
                        average_unit="m/peca" if (row["calculation_mode"] or "weight") == "length" else "g/peca",
                        average_piece_consumption=row["average_piece_weight_g"],
                        total_paginas=row["total_paginas"],
                        paginas_duplas=paginas_duplas,
                        has_pdf=bool(row["has_pdf"]),
                        risk_cut_set_id=row["risk_cut_set_id"],
                        risk_cut_set_name=row["risk_cut_set_name"],
                    )
                )
            return result

    def contar_total(self) -> int:
        with self._get_connection() as conn:
            return conn.execute("SELECT COUNT(*) FROM risk_cut").fetchone()[0]

    def buscar_pdf_por_id(self, risk_cut_id: int) -> Optional[str]:
        """Retorna o PDF em base64 de um risco."""
        with self._get_connection() as conn:
            row = conn.execute(
                """SELECT rf.file_ref
                   FROM risk_cut rc
                   JOIN risk_cut_file rf ON rf.id = rc.source_pdf_id
                   WHERE rc.id = ?""",
                (risk_cut_id,),
            ).fetchone()
        return row["file_ref"] if row else None

    def buscar_gramatura_por_tamanho(self, risk_cut_id: int) -> Dict[str, float]:
        """
        Retorna {size_code: piece_weight_g} para uso no motor de distribuição.
        Inclui apenas tamanhos que têm piece_weight_g preenchido.
        """
        with self._get_connection() as conn:
            rows = conn.execute(
                """SELECT size_code, piece_weight_g
                   FROM risk_cut_size_summary
                   WHERE risk_cut_id = ? AND piece_weight_g IS NOT NULL""",
                (risk_cut_id,),
            ).fetchall()
        return {row["size_code"]: row["piece_weight_g"] for row in rows}

    def _resolver_peso_tecnico_debrum_integrado(
        self,
        conn: sqlite3.Connection,
        risk_cut_id: int,
        gramatura_risco_g_m: Optional[float],
    ) -> Optional[float]:
        table_exists = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'debrum_run'"
        ).fetchone()
        if not table_exists:
            return None

        columns = {
            row["name"] for row in conn.execute("PRAGMA table_info(debrum_run)").fetchall()
        }
        if "source_context" not in columns:
            return None

        def select_column(name: str, fallback: str = "NULL") -> str:
            return name if name in columns else f"{fallback} AS {name}"

        # Vies/Fio Reto nao tem peso: quem consome esses tipos e a metragem
        # (ver _resolver_metragem_vies_integrada).
        filtro_tipo = (
            "AND COALESCE(tipo_debrum, 'aberto') NOT IN ('vies', 'fio_reto')"
            if "tipo_debrum" in columns
            else ""
        )

        row = conn.execute(
            f"""
            SELECT
                {select_column('altura_placa_real_m', '1.35')},
                {select_column('gramatura_linear_g_m')},
                {select_column('gramatura_vies_g_m2')},
                {select_column('pecas_por_placa')},
                {select_column('peso_placa_real_g')},
                {select_column('peso_unitario_tecnico_g')}
            FROM debrum_run
            WHERE risk_cut_id = ?
              AND source_context = ?
              {filtro_tipo}
            ORDER BY created_at DESC, id DESC
            LIMIT 1
            """,
            (risk_cut_id, DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO),
        ).fetchone()
        if not row:
            return None

        if row["peso_unitario_tecnico_g"] is not None:
            return row["peso_unitario_tecnico_g"]

        pecas_por_placa = row["pecas_por_placa"] or 0
        if pecas_por_placa <= 0:
            return None

        peso_placa_real_g = row["peso_placa_real_g"]
        if peso_placa_real_g is None:
            gramatura_linear_g_m = _normalizar_gramatura_linear_g_m(
                row["gramatura_linear_g_m"]
                if row["gramatura_linear_g_m"] is not None
                else gramatura_risco_g_m
                if gramatura_risco_g_m is not None
                else row["gramatura_vies_g_m2"]
            )
            if gramatura_linear_g_m is None:
                return None
            peso_placa_real_g = _arredondar_decimal(
                (row["altura_placa_real_m"] or 1.35) * gramatura_linear_g_m,
                2,
            )

        return _arredondar_decimal(peso_placa_real_g / pecas_por_placa, 2)

    def _resolver_metragem_vies_integrada(
        self,
        conn: sqlite3.Connection,
        risk_cut_id: int,
    ) -> Optional[float]:
        """Soma a metragem por peca de TODOS os vies do calculo medio (modo Tecido).

        Espelha RiscoCorteService._somar_metragem_debrum_vies: a media em metros
        e media_sem_margem + margem fixa + esta soma. Diferente do peso, aqui
        somam-se todos os vies (a peca pode ter varios) e nao ha arredondamento
        para inteiro.
        """
        table_exists = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'debrum_run'"
        ).fetchone()
        if not table_exists:
            return None

        columns = {
            row["name"] for row in conn.execute("PRAGMA table_info(debrum_run)").fetchall()
        }
        if "source_context" not in columns or "metragem_por_peca_vies_m" not in columns:
            return None
        if "tipo_debrum" not in columns:
            return None

        rows = conn.execute(
            """
            SELECT metragem_por_peca_vies_m
            FROM debrum_run
            WHERE risk_cut_id = ?
              AND source_context = ?
              AND COALESCE(tipo_debrum, 'aberto') = 'vies'
            """,
            (risk_cut_id, DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO),
        ).fetchall()
        valores = [
            row["metragem_por_peca_vies_m"]
            for row in rows
            if row["metragem_por_peca_vies_m"] is not None
        ]
        if not valores:
            return None
        return _arredondar_decimal(sum(valores), 4)

    # ------------------------------------------------------------------
    # Montagem de objetos
    # ------------------------------------------------------------------

    def _montar_response(self, conn: sqlite3.Connection, row: sqlite3.Row) -> RiscoCorteResponse:
        """Monta RiscoCorteResponse consultando todas as tabelas relacionadas."""
        risk_cut_id = row["id"]
        calculation_mode = row["calculation_mode"] if "calculation_mode" in row.keys() and row["calculation_mode"] else "weight"
        resource_unit = "m" if calculation_mode == "length" else "kg"
        average_unit = "m/peca" if calculation_mode == "length" else "g/peca"

        # Páginas
        pages_rows = conn.execute(
            "SELECT * FROM risk_cut_page WHERE risk_cut_id = ? ORDER BY page_number",
            (risk_cut_id,),
        ).fetchall()

        medidas: List[MedidaPagina] = []
        paginas_duplas: List[int] = []

        for p in pages_rows:
            grades_rows = conn.execute(
                "SELECT size_code, pieces_per_sheet FROM risk_cut_page_size WHERE risk_cut_page_id = ?",
                (p["id"],),
            ).fetchall()

            grades = [
                GradeItem(tamanho=g["size_code"], quantidade=g["pieces_per_sheet"])
                for g in grades_rows
            ]

            medida = MedidaPagina(
                pagina=p["page_number"],
                M=p["model_code"] or "",
                modelo_base=p["model_base"] or "",
                COMPRIMENTO=p["length_cm"],
                LARGURA=p["width_cm"],
                N=sum(g.quantidade for g in grades) if grades else 0,
                grades=grades,
                comprimento_arredondado=p["rounded_length_cm"],
                ntp_original=p["ntp_original"],
            )
            medidas.append(medida)
            if p["has_multi_size"]:
                paginas_duplas.append(p["page_number"])

        # Distribuição por tamanho
        dist_rows = conn.execute(
            "SELECT * FROM risk_cut_size_summary WHERE risk_cut_id = ? ORDER BY size_code",
            (risk_cut_id,),
        ).fetchall()

        distribuicao: List[DistribuicaoTamanho] = []
        gramatura_por_tamanho: Dict[str, float] = {}

        for d in dist_rows:
            comprimento_peca_m = None
            if "piece_length_cm" in d.keys() and d["piece_length_cm"] is not None:
                comprimento_peca_m = d["piece_length_cm"] / 100
            distribuicao.append(
                DistribuicaoTamanho(
                    tamanho=d["size_code"],
                    quantidade=d["total_quantity"],
                    percentual=d["percentage"],
                    gramatura_peca=d["piece_weight_g"],
                    comprimento_peca_m=comprimento_peca_m,
                )
            )
            if d["piece_weight_g"] is not None:
                gramatura_por_tamanho[d["size_code"]] = d["piece_weight_g"]

        # Snapshot de cálculo
        snap = conn.execute(
            "SELECT * FROM risk_cut_calc_snapshot WHERE risk_cut_id = ?",
            (risk_cut_id,),
        ).fetchone()

        margem_final_por_peca = (
            MEIA_MALHA_MARGEM_FINAL_M_PECA if calculation_mode == "length" else 1.0
        )
        peso_medio_sem_seguranca = (
            snap["avg_without_safety_g"]
            if snap
            else (row["average_piece_weight_g"] - margem_final_por_peca)
        )
        peso_medio_final = row["average_piece_weight_g"]
        peso_roupa_g_peca = None
        peso_debrum_g_peca = 0.0
        if calculation_mode == "length":
            # Modo Tecido: o debrum e Vies e entra em METROS, sem arredondamento
            # para inteiro. Aplicar aqui a formula de peso (int(media + 1) + int(peso))
            # transformava uma media de ~1,04 m/peca em 2 m/peca e quebrava a
            # distribuicao (a media do modulo Media ja vem correta do servico).
            metragem_vies = self._resolver_metragem_vies_integrada(conn, risk_cut_id)
            if snap and metragem_vies is not None:
                peso_debrum_g_peca = metragem_vies
                peso_medio_final = _arredondar_decimal(
                    peso_medio_sem_seguranca
                    + MEIA_MALHA_MARGEM_FINAL_M_PECA
                    + metragem_vies,
                    4,
                )
        else:
            peso_tecnico_debrum = self._resolver_peso_tecnico_debrum_integrado(
                conn,
                risk_cut_id,
                row["fabric_weight_gm2"],
            )
            if snap and peso_tecnico_debrum is not None:
                peso_roupa_g_peca = int(round(peso_medio_sem_seguranca + 1))
                peso_debrum_g_peca = round(peso_tecnico_debrum, 2)
                peso_medio_final = peso_roupa_g_peca + int(round(peso_debrum_g_peca))

        calculos = CalculoIntermediario(
            largura_total_cm=row["total_length_cm"],
            peso_total_kg=row["total_weight_kg"],
            quantidade_total_pecas=row["total_pieces"],
            peso_medio_sem_seguranca=peso_medio_sem_seguranca,
            peso_roupa_g_peca=peso_roupa_g_peca,
            peso_debrum_g_peca=peso_debrum_g_peca,
            peso_medio_final=peso_medio_final,
            calculation_mode=calculation_mode,
            resource_unit=resource_unit,
            average_unit=average_unit,
            average_piece_consumption=peso_medio_final,
            total_resource_consumption=row["total_weight_kg"],
            margem_final_por_peca=margem_final_por_peca,
            gramatura_por_tamanho=gramatura_por_tamanho,
        )

        # PDF base64 (só referência, não carregado por padrão)
        has_pdf = bool(row["source_pdf_id"])

        return RiscoCorteResponse(
            id=risk_cut_id,
            nome_arquivo=row["file_name"],
            gramatura_metro=row["fabric_weight_gm2"],
            calculation_mode=calculation_mode,
            data_criacao=datetime.fromisoformat(row["created_at"]),
            largura_total_cm=row["total_length_cm"],
            peso_total_kg=row["total_weight_kg"],
            quantidade_total_pecas=row["total_pieces"],
            peso_medio_gramas_peca=peso_medio_final,
            resource_unit=resource_unit,
            average_unit=average_unit,
            average_piece_consumption=peso_medio_final,
            total_resource_consumption=row["total_weight_kg"],
            gramatura_por_tamanho=gramatura_por_tamanho,
            medidas_por_pagina=medidas,
            distribuicao_tamanhos=distribuicao,
            calculos_intermediarios=calculos,
            paginas_duplas=paginas_duplas,
            total_paginas=len(medidas),
            pdf_base64=None,  # não carregado por padrão (usar buscar_pdf_por_id)
            has_pdf=has_pdf,
        )


def get_risk_cut_repository() -> RiskCutRepository:
    """Dependency provider para injeção via FastAPI Depends."""
    return RiskCutRepository()
