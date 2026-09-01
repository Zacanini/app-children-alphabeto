"""Repositório relacional do histórico de distribuições."""

import sqlite3
from unicodedata import normalize as unicode_normalize
from datetime import datetime
from typing import Dict, Iterable, List, Optional, Literal, cast

from models.distribuicao import (
    DistribuicaoResponse,
    DistribuicaoResumoConsolidado,
    DistribuicaoVariante,
    RiscoUtilizado,
)
from models.distribuicao_historico import (
    DistribuicaoHistoricoCreate,
    DistribuicaoHistoricoListItem,
    DistribuicaoHistoricoResponse,
    RiscoDetalhadoHistorico,
)
from utils.paths import get_database_path
from utils.historico_filtros import clausulas_busca_historico


VARIANT_SCHEMA_SQL = """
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
    unlimited_resource INTEGER NOT NULL DEFAULT 0,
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


class DistributionRunRepository:
    """CRUD do histórico de distribuições com suporte a variantes relacionais."""

    def __init__(self, db_path: Optional[str] = None):
        self.db_path = db_path or get_database_path()
        self._ensure_variant_schema()

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def _ensure_variant_schema(self) -> None:
        with self._get_connection() as conn:
            existing_columns = {
                row["name"]
                for row in conn.execute("PRAGMA table_info(distribution_run)").fetchall()
            }

            if "selected_strategy" not in existing_columns:
                conn.execute(
                    "ALTER TABLE distribution_run ADD COLUMN selected_strategy TEXT NOT NULL DEFAULT 'base_only'"
                )
            if "has_surplus_variant" not in existing_columns:
                conn.execute(
                    "ALTER TABLE distribution_run ADD COLUMN has_surplus_variant INTEGER NOT NULL DEFAULT 0"
                )
            if "color_name" not in existing_columns:
                conn.execute(
                    "ALTER TABLE distribution_run ADD COLUMN color_name TEXT"
                )
            if "fabric_name" not in existing_columns:
                conn.execute(
                    "ALTER TABLE distribution_run ADD COLUMN fabric_name TEXT"
                )
            if "fabric_name_normalized" not in existing_columns:
                conn.execute(
                    "ALTER TABLE distribution_run ADD COLUMN fabric_name_normalized TEXT"
                )
            if "group_id" not in existing_columns:
                conn.execute(
                    "ALTER TABLE distribution_run ADD COLUMN group_id TEXT"
                )
                conn.execute(
                    "CREATE INDEX IF NOT EXISTS idx_distribution_run_group_id ON distribution_run(group_id)"
                )
            if "unlimited_resource" not in existing_columns:
                conn.execute(
                    "ALTER TABLE distribution_run ADD COLUMN unlimited_resource INTEGER NOT NULL DEFAULT 0"
                )
            if "risk_cut_set_id" not in existing_columns:
                # Conjunto coordenado: as N execucoes de um mesmo conjunto
                # compartilham este id (alem do group_id) para que o historico
                # consiga agrupa-las como uma entrega so.
                conn.execute(
                    "ALTER TABLE distribution_run ADD COLUMN risk_cut_set_id INTEGER"
                )
                conn.execute(
                    "CREATE INDEX IF NOT EXISTS idx_distribution_run_risk_cut_set "
                    "ON distribution_run(risk_cut_set_id)"
                )

            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_distribution_run_fabric_name_normalized ON distribution_run(fabric_name_normalized)"
            )
            conn.execute(
                "UPDATE distribution_run SET fabric_name = TRIM(fabric_name) WHERE fabric_name IS NOT NULL"
            )
            conn.execute(
                "UPDATE distribution_run SET fabric_name = NULL WHERE fabric_name = ''"
            )
            conn.execute(
                "UPDATE distribution_run SET fabric_name_normalized = LOWER(fabric_name) "
                "WHERE fabric_name IS NOT NULL AND (fabric_name_normalized IS NULL OR fabric_name_normalized = '')"
            )

            conn.executescript(VARIANT_SCHEMA_SQL)

            # distribution_run_variant e criada com CREATE TABLE IF NOT EXISTS acima,
            # entao colunas novas na constante NAO chegam em banco ja existente —
            # precisam do ALTER proprio, e so depois do executescript (a tabela pode
            # nao existir ainda na primeira execucao).
            variant_columns = {
                row["name"]
                for row in conn.execute("PRAGMA table_info(distribution_run_variant)").fetchall()
            }
            if variant_columns and "unlimited_resource" not in variant_columns:
                conn.execute(
                    "ALTER TABLE distribution_run_variant ADD COLUMN unlimited_resource INTEGER NOT NULL DEFAULT 0"
                )

            conn.commit()

    @staticmethod
    def _sanitize_fabric_name(value: Optional[str]) -> Optional[str]:
        if value is None:
            return None

        sanitized = value.strip()
        return sanitized or None

    @classmethod
    def _normalize_fabric_name(cls, value: Optional[str]) -> Optional[str]:
        sanitized = cls._sanitize_fabric_name(value)
        if sanitized is None:
            return None

        return unicode_normalize('NFKC', sanitized).casefold()

    def criar_a_partir_de_response(
        self,
        response: DistribuicaoResponse,
        risk_cut_id: int,
        page_id_map: Dict[int, int],
        num_rolls: Optional[int] = None,
        tare_per_roll_kg: float = 1.0,
    ) -> int:
        dados = DistribuicaoHistoricoCreate(
            risco_corte_id=risk_cut_id,
            nome_arquivo_risco=response.nome_risco or "",
            kg_disponivel_inicial=response.kg_disponivel_inicial,
            perda_tecido=response.perda_tecido,
            kg_ajustado=response.kg_ajustado,
            kg_gasto=response.kg_gasto,
            kg_sobrando=response.kg_sobrando,
            calculation_mode=response.calculation_mode,
            resource_unit=response.resource_unit,
            average_unit=response.average_unit,
            total_chapas=response.total_chapas,
            viabilidade=response.viavel,
            recurso_ilimitado=response.recurso_ilimitado,
            # NULL (nao 0) em producao a vontade: o dashboard faz AVG desta coluna
            # e o SQLite ignora NULL, entao a media de aproveitamento nao e afetada.
            percentual_utilizacao=(
                None
                if response.recurso_ilimitado
                else self._calcular_percentual(response.kg_gasto, response.kg_ajustado)
            ),
            demanda_tamanhos=response.demanda_original,
            producao_tamanhos=response.distribuicao_final,
            producao_plano_corte_tamanhos=response.producao_plano_corte,
            riscos_detalhados=self._converter_riscos_para_historico(response.riscos_utilizados),
            metodo_calculo=response.metodo_calculo,
            consumo_total_real=response.consumo_total_real,
            media_real_gramatura=response.media_real_gramatura,
            tem_pagina_dupla=response.tem_pagina_dupla,
            selected_strategy=response.selected_strategy,
            has_surplus_variant=response.has_surplus_variant,
            variantes=response.variantes,
            consolidado_final=response.consolidado_final,
        )
        criado = self.criar(dados)
        return criado.id

    def criar(self, dados: DistribuicaoHistoricoCreate) -> DistribuicaoHistoricoResponse:
        agora = datetime.now().isoformat()
        viavel = 1 if dados.viabilidade else 0
        adjustment_type = self._resolver_adjustment_type(dados.selected_strategy, dados.viabilidade)
        calculation_mode = (
            dados.calculation_mode
            if dados.calculation_mode in ("weight", "length")
            else self._resolver_calculation_mode(
                dados.metodo_calculo,
                dados.tem_pagina_dupla,
                dados.riscos_detalhados,
            )
        )
        fabric_name = self._sanitize_fabric_name(dados.fabric_name)
        fabric_name_normalized = self._normalize_fabric_name(dados.fabric_name)
        page_id_map = self._buscar_page_id_map(dados.risco_corte_id)
        variantes = self._normalizar_variantes_create(dados)

        with self._get_connection() as conn:
            cur = conn.execute(
                """INSERT INTO distribution_run (
                    risk_cut_id, available_kg_initial, num_rolls, tare_per_roll_kg,
                    loss_kg, adjusted_kg, used_kg, remaining_kg,
                    total_sheets, is_feasible, utilization_percent,
                    adjustment_type, calculation_mode, selected_strategy,
                    has_surplus_variant, color_name, fabric_name, fabric_name_normalized, group_id,
                    unlimited_resource, risk_cut_set_id, created_at
                ) VALUES (?, ?, NULL, 1.0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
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
                    dados.selected_strategy,
                    1 if dados.has_surplus_variant else 0,
                    dados.color_name,
                    fabric_name,
                    fabric_name_normalized,
                    dados.group_id,
                    1 if dados.recurso_ilimitado else 0,
                    dados.risk_cut_set_id,
                    agora,
                ),
            )
            run_id = cur.lastrowid
            assert run_id is not None

            source_ids: Dict[str, int] = {}
            for variante in sorted(variantes, key=lambda item: item.display_order):
                variant_id = self._persistir_variante(conn, run_id, variante, page_id_map, source_ids)
                source_ids[variante.variant_kind] = variant_id

            conn.commit()

        resultado = self.buscar_por_id(run_id)
        if resultado is None:
            raise RuntimeError(f"Falha ao recuperar distribuição recém-criada ID {run_id}")
        return resultado

    def _persistir_variante(
        self,
        conn: sqlite3.Connection,
        run_id: int,
        variante: DistribuicaoVariante,
        page_id_map: Dict[int, int],
        source_ids: Dict[str, int],
    ) -> int:
        tem_pagina_dupla = bool(
            variante.tem_pagina_dupla
            or any(risco.eh_distribuicao_dupla for risco in variante.riscos_utilizados)
        )
        calculation_mode = (
            variante.calculation_mode
            if variante.calculation_mode in ("weight", "length")
            else self._resolver_calculation_mode(
                variante.metodo_calculo,
                tem_pagina_dupla,
                variante.riscos_utilizados,
            )
        )
        adjustment_type = variante.tipo_ajuste or self._resolver_adjustment_type('base_only', variante.viavel)
        utilization_percent = (
            None
            if variante.recurso_ilimitado
            else self._calcular_percentual(variante.kg_gasto, variante.kg_ajustado)
        )

        cur = conn.execute(
            """INSERT INTO distribution_run_variant (
                distribution_run_id, variant_kind, display_order, source_variant_id,
                title, description, available_kg_initial, loss_kg,
                adjusted_kg, used_kg, remaining_kg, total_sheets,
                is_feasible, utilization_percent, adjustment_type, calculation_mode,
                piece_weight_base_g, piece_weight_real_g, real_consumption_total_kg,
                real_average_piece_weight_g, has_multi_size_page, plan_is_approximate,
                possible_pieces_by_average, unlimited_resource, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                run_id,
                variante.variant_kind,
                variante.display_order,
                source_ids.get(variante.source_variant_kind) if variante.source_variant_kind else None,
                variante.title,
                variante.description,
                variante.kg_disponivel_inicial,
                variante.perda_tecido,
                variante.kg_ajustado,
                variante.kg_gasto,
                variante.kg_sobrando,
                variante.total_chapas,
                1 if variante.viavel else 0,
                utilization_percent,
                adjustment_type,
                calculation_mode,
                variante.gramatura_peca_inicial,
                variante.gramatura_peca_real,
                variante.consumo_total_real,
                variante.media_real_gramatura,
                1 if tem_pagina_dupla else 0,
                1 if variante.plano_corte_aproximado else 0,
                variante.pecas_possiveis_media,
                1 if variante.recurso_ilimitado else 0,
                datetime.now().isoformat(),
            ),
        )
        variant_id = cur.lastrowid
        assert variant_id is not None

        todos_tamanhos = set(variante.demanda_original.keys()) | set(variante.distribuicao_final.keys())
        for tamanho in todos_tamanhos:
            size_code = str(tamanho)
            piece_weight_g_used = None
            if variante.gramatura_real_por_tamanho:
                piece_weight_g_used = variante.gramatura_real_por_tamanho.get(size_code)
            elif tem_pagina_dupla and variante.media_real_gramatura is not None:
                piece_weight_g_used = variante.media_real_gramatura

            real_consumption_kg = None
            if variante.consumo_real_por_tamanho:
                real_consumption_kg = variante.consumo_real_por_tamanho.get(size_code)

            conn.execute(
                """INSERT INTO distribution_run_variant_size (
                    distribution_run_variant_id, size_code, demanded_qty, produced_qty,
                    piece_weight_g_used, real_consumption_kg, measure_unit
                ) VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (
                    variant_id,
                    size_code,
                    variante.demanda_original.get(tamanho, variante.demanda_original.get(size_code, 0)),
                    variante.distribuicao_final.get(tamanho, variante.distribuicao_final.get(size_code, 0)),
                    piece_weight_g_used,
                    real_consumption_kg,
                    "m" if calculation_mode == "length" else "g",
                ),
            )

        for risco in variante.riscos_utilizados:
            page_id = page_id_map.get(risco.numero_pagina)
            if page_id is None:
                continue

            cur_alloc = conn.execute(
                """INSERT INTO distribution_run_variant_page_allocation (
                    distribution_run_variant_id, risk_cut_page_id, sheet_qty, used_kg, is_multi_size
                ) VALUES (?, ?, ?, ?, ?)""",
                (
                    variant_id,
                    page_id,
                    risco.quantidade_chapas,
                    risco.kg_utilizado,
                    1 if risco.eh_distribuicao_dupla else 0,
                ),
            )
            alloc_id = cur_alloc.lastrowid

            for tamanho, qty in risco.distribuicao_produzida.items():
                conn.execute(
                    """INSERT INTO distribution_run_variant_page_allocation_size
                       (allocation_id, size_code, produced_qty)
                       VALUES (?, ?, ?)""",
                    (alloc_id, str(tamanho), qty),
                )

        return variant_id

    def deletar(self, run_id: int) -> bool:
        with self._get_connection() as conn:
            cur = conn.execute("DELETE FROM distribution_run WHERE id = ?", (run_id,))
            conn.commit()
            return cur.rowcount > 0

    def listar(
        self,
        limit: int = 100,
        offset: int = 0,
        q: Optional[str] = None,
        mode: Optional[str] = None,
        data_inicio: Optional[str] = None,
        data_fim: Optional[str] = None,
    ) -> List[DistribuicaoHistoricoListItem]:
        """Lista o histórico com filtros opcionais.

        `q` busca no nome do risco, nome do tecido (normalizado) e cor.
        """
        clauses, params = clausulas_busca_historico(
            q,
            colunas_texto=[
                "rc.file_name",
                "dr.fabric_name_normalized",
                "dr.fabric_name",
                "dr.color_name",
            ],
            coluna_data="dr.created_at",
            data_inicio=data_inicio,
            data_fim=data_fim,
        )
        if mode:
            clauses.append("COALESCE(dr.calculation_mode, 'weight') = ?")
            params.append(mode)
        where_sql = f"WHERE {' AND '.join(clauses)}" if clauses else ""

        with self._get_connection() as conn:
            rows = conn.execute(
                f"""SELECT dr.*, rc.file_name AS nome_arquivo_risco
                   FROM distribution_run dr
                   JOIN risk_cut rc ON rc.id = dr.risk_cut_id
                   {where_sql}
                   ORDER BY dr.created_at DESC
                   LIMIT ? OFFSET ?""",
                (*params, limit, offset),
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

            if self._run_has_variant_rows(conn, run_id):
                return self._montar_response_variantes(conn, row)

            return self._montar_response_legado(conn, row)

    def buscar_por_ids(self, ids: List[int]) -> List[DistribuicaoHistoricoResponse]:
        if not ids:
            return []
        placeholders = ', '.join('?' for _ in ids)
        with self._get_connection() as conn:
            rows = conn.execute(
                f"""SELECT dr.*, rc.file_name AS nome_arquivo_risco
                   FROM distribution_run dr
                   JOIN risk_cut rc ON rc.id = dr.risk_cut_id
                   WHERE dr.id IN ({placeholders})""",
                ids,
            ).fetchall()
        resultados = []
        for row in rows:
            run_id = row['id']
            with self._get_connection() as conn:
                if self._run_has_variant_rows(conn, run_id):
                    resultados.append(self._montar_response_variantes(conn, row))
                else:
                    resultados.append(self._montar_response_legado(conn, row))
        return resultados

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

    def _run_has_variant_rows(self, conn: sqlite3.Connection, run_id: int) -> bool:
        table_exists = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'distribution_run_variant'"
        ).fetchone()
        if not table_exists:
            return False

        row = conn.execute(
            "SELECT 1 FROM distribution_run_variant WHERE distribution_run_id = ? LIMIT 1",
            (run_id,),
        ).fetchone()
        return row is not None

    def _buscar_page_id_map(self, risk_cut_id: int) -> Dict[int, int]:
        with self._get_connection() as conn:
            rows = conn.execute(
                "SELECT id, page_number FROM risk_cut_page WHERE risk_cut_id = ?",
                (risk_cut_id,),
            ).fetchall()
        return {row["page_number"]: row["id"] for row in rows}

    @staticmethod
    def _ler_recurso_ilimitado(row: sqlite3.Row) -> bool:
        """Le a flag de producao a vontade tolerando SELECTs que nao trouxeram a coluna."""
        if 'unlimited_resource' not in row.keys():
            return False
        return bool(row['unlimited_resource'])

    @staticmethod
    def _calcular_percentual(kg_gasto: float, kg_ajustado: float) -> float:
        if kg_ajustado and kg_ajustado > 0:
            return round((kg_gasto / kg_ajustado) * 100, 2)
        return 0.0

    @staticmethod
    def _resolver_adjustment_type(selected_strategy: str, viavel: bool) -> str:
        if selected_strategy == 'base_plus_surplus':
            return 'surplus_redistribution'
        return 'none' if viavel else 'redistribution'

    @staticmethod
    def _resolver_calculation_mode(
        metodo_calculo: Optional[str],
        tem_pagina_dupla: Optional[bool],
        riscos: Iterable[object],
    ) -> str:
        if metodo_calculo == 'consumo_folha':
            return 'page'
        if metodo_calculo == 'media_global':
            return 'media'
        if tem_pagina_dupla:
            return 'page'
        if any(getattr(r, 'eh_distribuicao_dupla', False) for r in riscos):
            return 'page'
        return 'weight'

    @staticmethod
    def _normalizar_calculation_mode(row: sqlite3.Row) -> str:
        """Normaliza valores legados da coluna ('page', 'media') para o contrato atual."""
        valor = row['calculation_mode'] if 'calculation_mode' in row.keys() else 'weight'
        return valor if valor in ('weight', 'length') else 'weight'

    @staticmethod
    def _mapear_metodo_calculo(calculation_mode: Optional[str], tem_pagina_dupla: bool) -> Optional[str]:
        if calculation_mode == 'length':
            return 'consumo_folha'
        if calculation_mode == 'page' or tem_pagina_dupla:
            return 'consumo_folha'
        if calculation_mode == 'media':
            return 'media_global'
        if calculation_mode == 'weight':
            return 'gramatura_real'
        return calculation_mode

    @staticmethod
    def _parse_producao_str(producao_str: str) -> Dict[str, int]:
        resultado: Dict[str, int] = {}
        if not producao_str:
            return resultado
        try:
            for parte in producao_str.split(','):
                parte = parte.strip()
                if ':' in parte:
                    tam, qty = parte.split(':', 1)
                    resultado[tam.strip()] = int(qty.strip())
        except Exception:
            pass
        return resultado

    @staticmethod
    def _parse_tamanhos_str(tamanhos_str: str) -> Dict[str, int]:
        resultado: Dict[str, int] = {}
        if not tamanhos_str:
            return resultado
        try:
            for parte in tamanhos_str.split(','):
                parte = parte.strip()
                if '(' in parte and 'x' in parte:
                    tamanho, resto = parte.split('(', 1)
                    quantidade = resto.replace('x)', '').replace(')', '').strip()
                    resultado[tamanho.strip()] = int(quantidade)
        except Exception:
            pass
        return resultado

    def _normalizar_variantes_create(self, dados: DistribuicaoHistoricoCreate) -> List[DistribuicaoVariante]:
        if dados.variantes:
            return list(dados.variantes)

        return [
            DistribuicaoVariante(
                variant_kind='base',
                display_order=1,
                title='Distribuição Inicial',
                description='Variante base sintetizada para compatibilidade',
                source_variant_kind=None,
                viavel=dados.viabilidade,
                kg_disponivel_inicial=dados.kg_disponivel_inicial,
                perda_tecido=dados.perda_tecido,
                kg_ajustado=dados.kg_ajustado,
                kg_gasto=dados.kg_gasto,
                kg_sobrando=dados.kg_sobrando,
                calculation_mode=dados.calculation_mode,
                resource_unit=dados.resource_unit,
                average_unit=dados.average_unit,
                distribuicao_final=dados.producao_tamanhos,
                producao_plano_corte=dados.producao_plano_corte_tamanhos or dados.producao_tamanhos,
                demanda_original=dados.demanda_tamanhos,
                riscos_utilizados=self._converter_historico_para_riscos(dados.riscos_detalhados),
                total_chapas=dados.total_chapas,
                houve_ajuste=not dados.viabilidade,
                tipo_ajuste='redistribuicao_proporcional' if not dados.viabilidade else 'none',
                gramatura_peca_inicial=None,
                gramatura_peca_real=dados.media_real_gramatura,
                mensagens=[],
                plano_corte_aproximado=not dados.viabilidade,
                kg_gasto_plano_corte=dados.kg_gasto,
                consumo_real_por_tamanho=None,
                consumo_total_real=dados.consumo_total_real,
                metodo_calculo=dados.metodo_calculo,
                pecas_possiveis_media=None,
                gramatura_real_por_tamanho=None,
                media_real_gramatura=dados.media_real_gramatura,
                tem_pagina_dupla=dados.tem_pagina_dupla,
            )
        ]

    def _converter_historico_para_riscos(
        self,
        riscos_detalhados: List[RiscoDetalhadoHistorico],
    ) -> List[RiscoUtilizado]:
        riscos = []
        for risco in riscos_detalhados:
            tamanhos = self._parse_tamanhos_str(risco.tamanhos_str)
            producao = self._parse_producao_str(risco.producao_str)
            riscos.append(
                RiscoUtilizado(
                    numero_pagina=risco.numero_pagina,
                    tamanhos_na_pagina=tamanhos,
                    eh_distribuicao_dupla=risco.eh_distribuicao_dupla,
                    quantidade_chapas=risco.quantidade_chapas,
                    distribuicao_produzida=producao,
                    kg_utilizado=risco.kg_utilizado,
                    calculation_mode=risco.calculation_mode,
                    resource_unit=risco.resource_unit,
                    gramatura_real=risco.gramatura_real or 0.01,
                    gramatura_por_tamanho_pagina=None,
                    largura=None,
                    comprimento=None,
                )
            )
        return riscos

    @staticmethod
    def _converter_riscos_para_historico(riscos: List[RiscoUtilizado]) -> List[RiscoDetalhadoHistorico]:
        resultado = []
        for risco in riscos:
            resultado.append(
                RiscoDetalhadoHistorico(
                    numero_pagina=risco.numero_pagina,
                    quantidade_chapas=risco.quantidade_chapas,
                    tamanhos_str=', '.join(f"{t} ({q}x)" for t, q in risco.tamanhos_na_pagina.items()),
                    producao_str=', '.join(f"{t}: {q}" for t, q in risco.distribuicao_produzida.items()),
                    kg_utilizado=risco.kg_utilizado,
                    calculation_mode=getattr(risco, "calculation_mode", "weight"),
                    resource_unit=getattr(risco, "resource_unit", "kg"),
                    gramatura_real=risco.gramatura_real,
                    eh_distribuicao_dupla=risco.eh_distribuicao_dupla,
                )
            )
        return resultado

    @staticmethod
    def _somar_producao_variantes(variantes: List[DistribuicaoVariante]) -> Dict[str, int]:
        total: Dict[str, int] = {}
        for variante in variantes:
            for tamanho, quantidade in variante.distribuicao_final.items():
                total[tamanho] = total.get(tamanho, 0) + quantidade
        return total

    @staticmethod
    def _somar_producao_plano_variantes(variantes: List[DistribuicaoVariante]) -> Dict[str, int]:
        total: Dict[str, int] = {}
        for variante in variantes:
            for tamanho, quantidade in variante.producao_plano_corte.items():
                total[tamanho] = total.get(tamanho, 0) + quantidade
        return total

    @staticmethod
    def _agrupar_riscos_utilizados(variantes: List[DistribuicaoVariante]) -> List[RiscoUtilizado]:
        agrupados: Dict[int, RiscoUtilizado] = {}
        for variante in variantes:
            for risco in variante.riscos_utilizados:
                existente = agrupados.get(risco.numero_pagina)
                if existente is None:
                    agrupados[risco.numero_pagina] = RiscoUtilizado(
                        numero_pagina=risco.numero_pagina,
                        tamanhos_na_pagina=dict(risco.tamanhos_na_pagina),
                        eh_distribuicao_dupla=risco.eh_distribuicao_dupla,
                        quantidade_chapas=risco.quantidade_chapas,
                        distribuicao_produzida=dict(risco.distribuicao_produzida),
                        kg_utilizado=risco.kg_utilizado,
                        calculation_mode=getattr(risco, "calculation_mode", "weight"),
                        resource_unit=getattr(risco, "resource_unit", "kg"),
                        gramatura_real=risco.gramatura_real,
                        gramatura_por_tamanho_pagina=(
                            dict(risco.gramatura_por_tamanho_pagina)
                            if risco.gramatura_por_tamanho_pagina
                            else None
                        ),
                        largura=risco.largura,
                        comprimento=risco.comprimento,
                    )
                    continue

                existente.quantidade_chapas += risco.quantidade_chapas
                existente.kg_utilizado = round(existente.kg_utilizado + risco.kg_utilizado, 4)
                existente.eh_distribuicao_dupla = (
                    existente.eh_distribuicao_dupla or risco.eh_distribuicao_dupla
                )

                for tamanho, quantidade in risco.distribuicao_produzida.items():
                    existente.distribuicao_produzida[tamanho] = (
                        existente.distribuicao_produzida.get(tamanho, 0) + quantidade
                    )

                for tamanho, quantidade in risco.tamanhos_na_pagina.items():
                    existente.tamanhos_na_pagina[tamanho] = quantidade

                total_pecas = sum(existente.distribuicao_produzida.values())
                if total_pecas > 0:
                    existente.gramatura_real = (
                        round(existente.kg_utilizado / total_pecas, 4)
                        if getattr(existente, "calculation_mode", "weight") == "length"
                        else round((existente.kg_utilizado / total_pecas) * 1000, 2)
                    )

        return [agrupados[numero] for numero in sorted(agrupados.keys())]

    @staticmethod
    def _calcular_media_real_total(
        kg_total: float,
        producao_total: Dict[str, int],
        calculation_mode: str = "weight",
    ) -> Optional[float]:
        total_pecas = sum(producao_total.values())
        if kg_total <= 0 or total_pecas <= 0:
            return None
        return (
            round(kg_total / total_pecas, 4)
            if calculation_mode == "length"
            else round((kg_total / total_pecas) * 1000, 2)
        )

    def _row_to_list_item(self, row: sqlite3.Row) -> DistribuicaoHistoricoListItem:
        return DistribuicaoHistoricoListItem(
            id=row['id'],
            risco_corte_id=row['risk_cut_id'],
            nome_arquivo_risco=row['nome_arquivo_risco'],
            kg_disponivel_inicial=row['available_kg_initial'],
            kg_gasto=row['used_kg'],
            kg_sobrando=row['remaining_kg'],
            calculation_mode=self._normalizar_calculation_mode(row),
            resource_unit='m' if self._normalizar_calculation_mode(row) == 'length' else 'kg',
            total_chapas=row['total_sheets'],
            viabilidade=bool(row['is_feasible']),
            # Sem "or 0.0": NULL significa "sem aproveitamento aplicavel" (producao
            # a vontade) e precisa chegar como null no frontend.
            percentual_utilizacao=row['utilization_percent'],
            recurso_ilimitado=self._ler_recurso_ilimitado(row),
            selected_strategy=row['selected_strategy'] or 'base_only',
            has_surplus_variant=bool(row['has_surplus_variant']),
            color_name=row['color_name'] if 'color_name' in row.keys() else None,
            fabric_name=row['fabric_name'] if 'fabric_name' in row.keys() else None,
            group_id=row['group_id'] if 'group_id' in row.keys() else None,
            risk_cut_set_id=(
                row['risk_cut_set_id'] if 'risk_cut_set_id' in row.keys() else None
            ),
            data_criacao=datetime.fromisoformat(row['created_at']),
        )

    def _montar_response_variantes(
        self,
        conn: sqlite3.Connection,
        row: sqlite3.Row,
    ) -> DistribuicaoHistoricoResponse:
        run_id = row['id']
        variant_rows = conn.execute(
            """SELECT * FROM distribution_run_variant
               WHERE distribution_run_id = ?
               ORDER BY display_order, id""",
            (run_id,),
        ).fetchall()
        id_to_kind = {variant_row['id']: variant_row['variant_kind'] for variant_row in variant_rows}
        variantes = [
            self._carregar_variante(conn, variant_row, id_to_kind)
            for variant_row in variant_rows
        ]

        base_variant = next((variant for variant in variantes if variant.variant_kind == 'base'), None)
        selected_strategy = row['selected_strategy'] or 'base_only'
        has_surplus_variant = bool(row['has_surplus_variant']) or any(
            variant.variant_kind == 'surplus' for variant in variantes
        )

        if selected_strategy == 'base_plus_surplus' and has_surplus_variant:
            variantes_oficiais = variantes
            producao_tamanhos = self._somar_producao_variantes(variantes_oficiais)
            producao_plano_corte_tamanhos = self._somar_producao_plano_variantes(variantes_oficiais)
            riscos_oficiais = self._agrupar_riscos_utilizados(variantes_oficiais)
            consolidado_final = DistribuicaoResumoConsolidado(
                producao_total=producao_tamanhos,
                producao_plano_corte_total=producao_plano_corte_tamanhos,
                kg_gasto_total=row['used_kg'],
                kg_sobrando_total=row['remaining_kg'],
                calculation_mode=self._normalizar_calculation_mode(row),
                resource_unit='m' if self._normalizar_calculation_mode(row) == 'length' else 'kg',
                total_chapas_total=row['total_sheets'],
                percentual_utilizacao_total=row['utilization_percent'] or 0.0,
            )
            consumo_total_real = round(
                sum((variant.consumo_total_real or 0.0) for variant in variantes_oficiais),
                4,
            )
            media_real_gramatura = self._calcular_media_real_total(
                row['used_kg'],
                producao_plano_corte_tamanhos,
                self._normalizar_calculation_mode(row),
            )
            tem_pagina_dupla = any(bool(variant.tem_pagina_dupla) for variant in variantes_oficiais)
        else:
            variante_principal = base_variant or variantes[0]
            producao_tamanhos = variante_principal.distribuicao_final
            producao_plano_corte_tamanhos = variante_principal.producao_plano_corte
            riscos_oficiais = variante_principal.riscos_utilizados
            consolidado_final = None
            consumo_total_real = variante_principal.consumo_total_real
            media_real_gramatura = variante_principal.media_real_gramatura
            tem_pagina_dupla = variante_principal.tem_pagina_dupla

        demanda_tamanhos = base_variant.demanda_original if base_variant else {}

        return DistribuicaoHistoricoResponse(
            id=run_id,
            risco_corte_id=row['risk_cut_id'],
            nome_arquivo_risco=row['nome_arquivo_risco'],
            kg_disponivel_inicial=row['available_kg_initial'],
            perda_tecido=row['loss_kg'],
            kg_ajustado=row['adjusted_kg'],
            kg_gasto=row['used_kg'],
            kg_sobrando=row['remaining_kg'],
            calculation_mode=self._normalizar_calculation_mode(row),
            resource_unit='m' if self._normalizar_calculation_mode(row) == 'length' else 'kg',
            average_unit='m/peca' if self._normalizar_calculation_mode(row) == 'length' else 'g/peca',
            total_chapas=row['total_sheets'],
            viabilidade=bool(row['is_feasible']),
            percentual_utilizacao=row['utilization_percent'],
            recurso_ilimitado=self._ler_recurso_ilimitado(row),
            demanda_tamanhos=demanda_tamanhos,
            producao_tamanhos=producao_tamanhos,
            producao_plano_corte_tamanhos=producao_plano_corte_tamanhos,
            riscos_detalhados=self._converter_riscos_para_historico(riscos_oficiais),
            metodo_calculo=base_variant.metodo_calculo if base_variant else None,
            consumo_total_real=consumo_total_real,
            media_real_gramatura=media_real_gramatura,
            tem_pagina_dupla=tem_pagina_dupla,
            selected_strategy=selected_strategy,
            has_surplus_variant=has_surplus_variant,
            variantes=variantes,
            consolidado_final=consolidado_final,
            color_name=row['color_name'] if 'color_name' in row.keys() else None,
            fabric_name=row['fabric_name'] if 'fabric_name' in row.keys() else None,
            group_id=row['group_id'] if 'group_id' in row.keys() else None,
            risk_cut_set_id=(
                row['risk_cut_set_id'] if 'risk_cut_set_id' in row.keys() else None
            ),
            data_criacao=datetime.fromisoformat(row['created_at']),
        )

    def _carregar_variante(
        self,
        conn: sqlite3.Connection,
        variant_row: sqlite3.Row,
        id_to_kind: Dict[int, str],
    ) -> DistribuicaoVariante:
        size_rows = conn.execute(
            """SELECT size_code, demanded_qty, produced_qty, piece_weight_g_used, real_consumption_kg
               FROM distribution_run_variant_size
               WHERE distribution_run_variant_id = ?""",
            (variant_row['id'],),
        ).fetchall()
        demanda = {size_row['size_code']: size_row['demanded_qty'] for size_row in size_rows}
        producao = {size_row['size_code']: size_row['produced_qty'] for size_row in size_rows}
        gramatura_real_por_tamanho = {
            size_row['size_code']: size_row['piece_weight_g_used']
            for size_row in size_rows
            if size_row['piece_weight_g_used'] is not None
        }
        consumo_real_por_tamanho = {
            size_row['size_code']: size_row['real_consumption_kg']
            for size_row in size_rows
            if size_row['real_consumption_kg'] is not None
        }

        alloc_rows = conn.execute(
            """SELECT dpa.*, rcp.page_number, rcp.width_cm, rcp.length_cm
               FROM distribution_run_variant_page_allocation dpa
               JOIN risk_cut_page rcp ON rcp.id = dpa.risk_cut_page_id
               WHERE dpa.distribution_run_variant_id = ?
               ORDER BY rcp.page_number""",
            (variant_row['id'],),
        ).fetchall()

        riscos_utilizados: List[RiscoUtilizado] = []
        producao_plano_corte: Dict[str, int] = {}
        tem_pagina_dupla = bool(variant_row['has_multi_size_page'])
        calculation_mode = variant_row['calculation_mode'] or 'weight'
        resource_unit = 'm' if calculation_mode == 'length' else 'kg'
        average_unit = 'm/peca' if calculation_mode == 'length' else 'g/peca'
        for alloc in alloc_rows:
            prod_size_rows = conn.execute(
                """SELECT size_code, produced_qty
                   FROM distribution_run_variant_page_allocation_size
                   WHERE allocation_id = ?""",
                (alloc['id'],),
            ).fetchall()
            page_size_rows = conn.execute(
                """SELECT size_code, pieces_per_sheet
                   FROM risk_cut_page_size
                   WHERE risk_cut_page_id = ?
                   ORDER BY size_code""",
                (alloc['risk_cut_page_id'],),
            ).fetchall()

            prod_dict = {prod_row['size_code']: prod_row['produced_qty'] for prod_row in prod_size_rows}
            for size_code, produced_qty in prod_dict.items():
                producao_plano_corte[size_code] = producao_plano_corte.get(size_code, 0) + produced_qty
            tamanhos_por_chapa = {
                page_row['size_code']: page_row['pieces_per_sheet']
                for page_row in page_size_rows
            }
            total_pecas_alocacao = sum(prod_dict.values())
            gramatura_real = 0.01
            if total_pecas_alocacao > 0:
                gramatura_real = (
                    round(alloc['used_kg'] / total_pecas_alocacao, 4)
                    if calculation_mode == 'length'
                    else round((alloc['used_kg'] / total_pecas_alocacao) * 1000, 2)
                )

            gramatura_por_tamanho_pagina = None
            if not bool(alloc['is_multi_size']) and gramatura_real_por_tamanho:
                gramatura_por_tamanho_pagina = {
                    size_code: gramatura_real_por_tamanho[size_code]
                    for size_code in tamanhos_por_chapa.keys()
                    if size_code in gramatura_real_por_tamanho
                } or None

            riscos_utilizados.append(
                RiscoUtilizado(
                    numero_pagina=alloc['page_number'],
                    tamanhos_na_pagina=tamanhos_por_chapa,
                    eh_distribuicao_dupla=bool(alloc['is_multi_size']),
                    quantidade_chapas=alloc['sheet_qty'],
                    distribuicao_produzida=prod_dict,
                    kg_utilizado=alloc['used_kg'],
                    calculation_mode=calculation_mode if calculation_mode in ('weight', 'length') else 'weight',
                    resource_unit=resource_unit,
                    gramatura_real=gramatura_real,
                    gramatura_por_tamanho_pagina=gramatura_por_tamanho_pagina,
                    largura=alloc['width_cm'],
                    comprimento=alloc['length_cm'],
                )
            )

        metodo_calculo = self._mapear_metodo_calculo(
            variant_row['calculation_mode'],
            tem_pagina_dupla,
        )

        for size_code in demanda.keys():
            producao_plano_corte.setdefault(size_code, 0)

        if not producao_plano_corte:
            producao_plano_corte = dict(producao)

        return DistribuicaoVariante(
            variant_kind=cast(Literal['base', 'surplus'], variant_row['variant_kind']),
            display_order=variant_row['display_order'],
            title=variant_row['title'],
            description=variant_row['description'],
            source_variant_kind=cast(Optional[Literal['base', 'surplus']], id_to_kind.get(variant_row['source_variant_id'])),
            viavel=bool(variant_row['is_feasible']),
            recurso_ilimitado=self._ler_recurso_ilimitado(variant_row),
            kg_disponivel_inicial=variant_row['available_kg_initial'],
            perda_tecido=variant_row['loss_kg'],
            kg_ajustado=variant_row['adjusted_kg'],
            kg_gasto=variant_row['used_kg'],
            kg_sobrando=variant_row['remaining_kg'],
            calculation_mode=calculation_mode if calculation_mode in ('weight', 'length') else 'weight',
            resource_unit=resource_unit,
            average_unit=average_unit,
            distribuicao_final=producao,
            producao_plano_corte=producao_plano_corte,
            demanda_original=demanda,
            riscos_utilizados=riscos_utilizados,
            total_chapas=variant_row['total_sheets'],
            houve_ajuste=(variant_row['adjustment_type'] or 'none') != 'none',
            tipo_ajuste=variant_row['adjustment_type'],
            gramatura_peca_inicial=variant_row['piece_weight_base_g'],
            gramatura_peca_real=variant_row['piece_weight_real_g'],
            mensagens=[],
            plano_corte_aproximado=bool(variant_row['plan_is_approximate']),
            kg_gasto_plano_corte=variant_row['used_kg'],
            consumo_real_por_tamanho=consumo_real_por_tamanho or None,
            consumo_total_real=variant_row['real_consumption_total_kg'],
            metodo_calculo=metodo_calculo,
            pecas_possiveis_media=variant_row['possible_pieces_by_average'],
            gramatura_real_por_tamanho=gramatura_real_por_tamanho or None,
            media_real_gramatura=variant_row['real_average_piece_weight_g'],
            tem_pagina_dupla=tem_pagina_dupla,
        )

    def _montar_response_legado(
        self,
        conn: sqlite3.Connection,
        row: sqlite3.Row,
    ) -> DistribuicaoHistoricoResponse:
        run_id = row['id']
        size_rows = conn.execute(
            """SELECT size_code, demanded_qty, produced_qty, piece_weight_g_used
               FROM distribution_run_size
               WHERE distribution_run_id = ?""",
            (run_id,),
        ).fetchall()

        demanda = {size_row['size_code']: size_row['demanded_qty'] for size_row in size_rows}
        producao = {size_row['size_code']: size_row['produced_qty'] for size_row in size_rows}
        gramatura_real_por_tamanho = {
            size_row['size_code']: size_row['piece_weight_g_used']
            for size_row in size_rows
            if size_row['piece_weight_g_used'] is not None
        }

        alloc_rows = conn.execute(
            """SELECT dpa.*, rcp.page_number, rcp.width_cm, rcp.length_cm
               FROM distribution_run_page_allocation dpa
               JOIN risk_cut_page rcp ON rcp.id = dpa.risk_cut_page_id
               WHERE dpa.distribution_run_id = ?
               ORDER BY rcp.page_number""",
            (run_id,),
        ).fetchall()

        riscos_utilizados: List[RiscoUtilizado] = []
        tem_pagina_dupla = any(bool(alloc['is_multi_size']) for alloc in alloc_rows)
        for alloc in alloc_rows:
            prod_size_rows = conn.execute(
                """SELECT size_code, produced_qty
                   FROM distribution_run_page_allocation_size
                   WHERE allocation_id = ?""",
                (alloc['id'],),
            ).fetchall()
            page_size_rows = conn.execute(
                """SELECT size_code, pieces_per_sheet
                   FROM risk_cut_page_size
                   WHERE risk_cut_page_id = ?
                   ORDER BY size_code""",
                (alloc['risk_cut_page_id'],),
            ).fetchall()

            prod_dict = {prod_row['size_code']: prod_row['produced_qty'] for prod_row in prod_size_rows}
            tamanhos_por_chapa = {
                page_row['size_code']: page_row['pieces_per_sheet']
                for page_row in page_size_rows
            }
            total_pecas_alocacao = sum(prod_dict.values())
            gramatura_real = 0.01
            if total_pecas_alocacao > 0:
                gramatura_real = (
                    round(alloc['used_kg'] / total_pecas_alocacao, 4)
                    if self._normalizar_calculation_mode(row) == 'length'
                    else round((alloc['used_kg'] / total_pecas_alocacao) * 1000, 2)
                )

            gramatura_por_tamanho_pagina = None
            if not bool(alloc['is_multi_size']) and gramatura_real_por_tamanho:
                gramatura_por_tamanho_pagina = {
                    size_code: gramatura_real_por_tamanho[size_code]
                    for size_code in tamanhos_por_chapa.keys()
                    if size_code in gramatura_real_por_tamanho
                } or None

            riscos_utilizados.append(
                RiscoUtilizado(
                    numero_pagina=alloc['page_number'],
                    tamanhos_na_pagina=tamanhos_por_chapa,
                    eh_distribuicao_dupla=bool(alloc['is_multi_size']),
                    quantidade_chapas=alloc['sheet_qty'],
                    distribuicao_produzida=prod_dict,
                    kg_utilizado=alloc['used_kg'],
                    calculation_mode=self._normalizar_calculation_mode(row),
                    resource_unit='m' if self._normalizar_calculation_mode(row) == 'length' else 'kg',
                    gramatura_real=gramatura_real,
                    gramatura_por_tamanho_pagina=gramatura_por_tamanho_pagina,
                    largura=alloc['width_cm'],
                    comprimento=alloc['length_cm'],
                )
            )

        metodo_calculo = self._mapear_metodo_calculo(row['calculation_mode'], tem_pagina_dupla)
        producao_plano_corte = {}
        for risco in riscos_utilizados:
            for tamanho, quantidade in risco.distribuicao_produzida.items():
                producao_plano_corte[tamanho] = producao_plano_corte.get(tamanho, 0) + quantidade
        for size_code in demanda.keys():
            producao_plano_corte.setdefault(size_code, 0)
        if not producao_plano_corte:
            producao_plano_corte = dict(producao)

        media_real_gramatura = (
            self._calcular_media_real_total(
                row['used_kg'],
                producao_plano_corte,
                row['calculation_mode'] if 'calculation_mode' in row.keys() else 'weight',
            )
            if tem_pagina_dupla
            else None
        )

        variante_base = DistribuicaoVariante(
            calculation_mode=self._normalizar_calculation_mode(row),
            resource_unit='m' if self._normalizar_calculation_mode(row) == 'length' else 'kg',
            average_unit='m/peca' if self._normalizar_calculation_mode(row) == 'length' else 'g/peca',
            variant_kind='base',
            display_order=1,
            title='Distribuição Inicial',
            description='Variante base reconstruída do histórico legado',
            source_variant_kind=None,
            viavel=bool(row['is_feasible']),
            kg_disponivel_inicial=row['available_kg_initial'],
            perda_tecido=row['loss_kg'],
            kg_ajustado=row['adjusted_kg'],
            kg_gasto=row['used_kg'],
            kg_sobrando=row['remaining_kg'],
            distribuicao_final=producao,
            producao_plano_corte=producao_plano_corte,
            demanda_original=demanda,
            riscos_utilizados=riscos_utilizados,
            total_chapas=row['total_sheets'],
            houve_ajuste=(row['adjustment_type'] or 'none') != 'none',
            tipo_ajuste=row['adjustment_type'],
            gramatura_peca_inicial=None,
            gramatura_peca_real=media_real_gramatura,
            mensagens=[],
            plano_corte_aproximado=(row['adjustment_type'] or 'none') != 'none',
            kg_gasto_plano_corte=row['used_kg'],
            consumo_real_por_tamanho=None,
            consumo_total_real=row['used_kg'],
            metodo_calculo=metodo_calculo,
            pecas_possiveis_media=None,
            gramatura_real_por_tamanho=gramatura_real_por_tamanho or None,
            media_real_gramatura=media_real_gramatura,
            tem_pagina_dupla=tem_pagina_dupla,
        )

        return DistribuicaoHistoricoResponse(
            id=run_id,
            risco_corte_id=row['risk_cut_id'],
            nome_arquivo_risco=row['nome_arquivo_risco'],
            kg_disponivel_inicial=row['available_kg_initial'],
            perda_tecido=row['loss_kg'],
            kg_ajustado=row['adjusted_kg'],
            kg_gasto=row['used_kg'],
            kg_sobrando=row['remaining_kg'],
            calculation_mode=self._normalizar_calculation_mode(row),
            resource_unit='m' if self._normalizar_calculation_mode(row) == 'length' else 'kg',
            average_unit='m/peca' if self._normalizar_calculation_mode(row) == 'length' else 'g/peca',
            total_chapas=row['total_sheets'],
            viabilidade=bool(row['is_feasible']),
            percentual_utilizacao=row['utilization_percent'],
            recurso_ilimitado=self._ler_recurso_ilimitado(row),
            demanda_tamanhos=demanda,
            producao_tamanhos=producao,
            producao_plano_corte_tamanhos=producao_plano_corte,
            riscos_detalhados=self._converter_riscos_para_historico(riscos_utilizados),
            metodo_calculo=metodo_calculo,
            consumo_total_real=row['used_kg'],
            media_real_gramatura=media_real_gramatura,
            tem_pagina_dupla=tem_pagina_dupla,
            selected_strategy=row['selected_strategy'] or 'base_only',
            has_surplus_variant=False,
            variantes=[variante_base],
            consolidado_final=None,
            color_name=row['color_name'] if 'color_name' in row.keys() else None,
            fabric_name=row['fabric_name'] if 'fabric_name' in row.keys() else None,
            group_id=row['group_id'] if 'group_id' in row.keys() else None,
            risk_cut_set_id=(
                row['risk_cut_set_id'] if 'risk_cut_set_id' in row.keys() else None
            ),
            data_criacao=datetime.fromisoformat(row['created_at']),
        )


def get_distribution_run_repository() -> DistributionRunRepository:
    return DistributionRunRepository()
