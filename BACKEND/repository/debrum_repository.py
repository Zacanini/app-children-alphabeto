"""
Repositório para operações CRUD da tabela debrum_run.
"""

import math
import re
import sqlite3
from decimal import Decimal, ROUND_HALF_UP
from typing import List, Optional

from models.debrum import DebrumRunCreate, DebrumRunResponse
from utils.paths import get_database_path
from utils.placas import arredondar_placas_meia
from utils.historico_filtros import clausulas_busca_historico


DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO = "calculo_medio_mesmo_tecido"
DEBRUM_SOURCE_CONTEXTO_FECHAMENTO_DISTRIBUICAO = "calculo_medio_fechamento_distribuicao"
# Espelha services/debrum_service.py::METRAGEM_VIES_POR_PLACA_M/_MARGEM_FIXA_M (backfill).
_METRAGEM_VIES_POR_PLACA_M = 2.0
_METRAGEM_VIES_MARGEM_FIXA_M = 3.0
FECHAMENTO_DISTRIBUICAO_RE = re.compile(r"distribuicao #(\d+)", re.IGNORECASE)
DEBRUM_CAMPOS_FECHAMENTO_PENDENTE = (
    "total_pecas",
    "placas_necessarias",
    "placas_para_consumo",
    "pecas_produzidas_exatas",
    "pecas_produzidas_sugeridas",
    # Ribana grava NULL; em bancos antigos a coluna é NOT NULL e precisa relaxar (rebuild).
    "pecas_por_tira",
)


def _arredondar_decimal(valor: float, casas: int = 2) -> float:
    quantizador = Decimal("1").scaleb(-casas)
    return float(Decimal(str(valor)).quantize(quantizador, rounding=ROUND_HALF_UP))


def _normalizar_gramatura_linear_g_m(valor: Optional[float]) -> Optional[float]:
    if valor is None:
        return None
    if valor < 10:
        return _arredondar_decimal(valor * 1000, 2)
    return valor


def _extrair_distribution_run_id_observacoes(observacoes: Optional[str]) -> Optional[int]:
    if not observacoes:
        return None
    match = FECHAMENTO_DISTRIBUICAO_RE.search(observacoes)
    if not match:
        return None
    return int(match.group(1))


class DebrumRepository:

    def __init__(self, db_path: Optional[str] = None) -> None:
        self.db_path = db_path or get_database_path()

    def _get_connection(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
        return conn

    def _criar_tabela_debrum_run(
        self,
        conn: sqlite3.Connection,
        table_name: str = "debrum_run",
    ) -> None:
        if table_name not in {"debrum_run", "debrum_run__rebuild"}:
            raise ValueError("Nome de tabela de Debrum invalido")

        conn.execute(f"""
            CREATE TABLE IF NOT EXISTS {table_name} (
                id                      INTEGER PRIMARY KEY AUTOINCREMENT,
                tipo_debrum             TEXT NOT NULL DEFAULT 'aberto',
                altura_placa_m          REAL NOT NULL,
                altura_placa_real_m     REAL NOT NULL DEFAULT 1.35,
                largura_placa_m         REAL NOT NULL,
                largura_vies_m          REAL NOT NULL,
                comprimento_vies_peca_m REAL NOT NULL,
                total_pecas             INTEGER,
                gramatura_linear_g_m    REAL,
                gramatura_vies_g_m2     REAL,
                tiras_por_placa         INTEGER NOT NULL,
                pecas_por_tira          INTEGER,
                pecas_por_placa         INTEGER NOT NULL,
                placas_necessarias      REAL,
                placas_para_consumo     INTEGER,
                pecas_produzidas_exatas REAL,
                pecas_produzidas_sugeridas INTEGER,
                peso_placa_real_g       REAL,
                peso_unitario_tecnico_g REAL,
                peso_total_placas_g     REAL,
                gramatura_por_peca_g    REAL,
                metragem_total_vies_m   REAL,
                metragem_por_peca_vies_m REAL,
                risk_cut_id             INTEGER,
                distribution_run_id     INTEGER,
                source_context          TEXT,
                observacoes             TEXT,
                label                   TEXT,
                display_order           INTEGER NOT NULL DEFAULT 0,
                created_at              TEXT NOT NULL DEFAULT (datetime('now')),
                FOREIGN KEY (risk_cut_id) REFERENCES risk_cut(id),
                FOREIGN KEY (distribution_run_id) REFERENCES distribution_run(id)
            )
        """)

    def _relaxar_campos_pendentes_calculo_medio(self, conn: sqlite3.Connection) -> None:
        columns = conn.execute("PRAGMA table_info(debrum_run)").fetchall()
        columns_by_name = {row["name"]: row for row in columns}

        precisa_recriar = any(
            columns_by_name.get(column_name)
            and columns_by_name[column_name]["notnull"]
            for column_name in DEBRUM_CAMPOS_FECHAMENTO_PENDENTE
        )
        if not precisa_recriar:
            return

        temp_table = "debrum_run__rebuild"
        conn.execute(f"DROP TABLE IF EXISTS {temp_table}")
        self._criar_tabela_debrum_run(conn, temp_table)

        new_columns = [
            row["name"]
            for row in conn.execute(f"PRAGMA table_info({temp_table})").fetchall()
        ]
        common_columns = [column_name for column_name in new_columns if column_name in columns_by_name]
        column_sql = ", ".join(common_columns)

        conn.execute(
            f"INSERT INTO {temp_table} ({column_sql}) SELECT {column_sql} FROM debrum_run"
        )
        conn.execute("DROP TABLE debrum_run")
        conn.execute(f"ALTER TABLE {temp_table} RENAME TO debrum_run")

    def _ensure_schema(self, conn: sqlite3.Connection) -> None:
        """Garante que a tabela debrum_run existe (idempotente)."""
        self._criar_tabela_debrum_run(conn)

        existing_columns = {
            row["name"] for row in conn.execute("PRAGMA table_info(debrum_run)").fetchall()
        }

        if "tipo_debrum" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN tipo_debrum TEXT NOT NULL DEFAULT 'aberto'"
            )
        if "pecas_produzidas_exatas" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN pecas_produzidas_exatas REAL NOT NULL DEFAULT 0"
            )
        if "pecas_produzidas_sugeridas" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN pecas_produzidas_sugeridas INTEGER NOT NULL DEFAULT 0"
            )
        if "altura_placa_real_m" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN altura_placa_real_m REAL NOT NULL DEFAULT 1.35"
            )
        if "gramatura_linear_g_m" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN gramatura_linear_g_m REAL"
            )
        if "placas_para_consumo" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN placas_para_consumo INTEGER NOT NULL DEFAULT 0"
            )
        if "peso_total_placas_g" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN peso_total_placas_g REAL"
            )
        if "peso_placa_real_g" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN peso_placa_real_g REAL"
            )
        if "peso_unitario_tecnico_g" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN peso_unitario_tecnico_g REAL"
            )
        if "source_context" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN source_context TEXT"
            )
        if "distribution_run_id" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN distribution_run_id INTEGER"
            )
        if "gramatura_por_peca_g" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN gramatura_por_peca_g REAL"
            )
        if "metragem_total_vies_m" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN metragem_total_vies_m REAL"
            )
        if "metragem_por_peca_vies_m" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN metragem_por_peca_vies_m REAL"
            )
        if "label" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN label TEXT"
            )
        if "display_order" not in existing_columns:
            conn.execute(
                "ALTER TABLE debrum_run ADD COLUMN display_order INTEGER NOT NULL DEFAULT 0"
            )

        self._relaxar_campos_pendentes_calculo_medio(conn)

        self._backfill_metricas_producao(conn)
        self._backfill_consumo_real(conn)
        self._backfill_metragem_vies(conn)
        self._backfill_source_context(conn)
        self._backfill_distribution_run_id_por_observacoes(conn)
        self._migrar_fechamentos_integrados(conn)

    def _backfill_metricas_producao(self, conn: sqlite3.Connection) -> None:
        rows = conn.execute(
            """
            SELECT id, placas_necessarias, pecas_por_placa,
                   pecas_produzidas_exatas, pecas_produzidas_sugeridas
            FROM debrum_run
            WHERE pecas_por_placa > 0
              AND COALESCE(tipo_debrum, 'aberto') NOT IN ('vies', 'fio_reto')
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

    def _backfill_consumo_real(self, conn: sqlite3.Connection) -> None:
        rows = conn.execute(
            """
            SELECT id, placas_necessarias, placas_para_consumo,
                   altura_placa_real_m, total_pecas, gramatura_linear_g_m,
                                     gramatura_vies_g_m2, pecas_por_placa, peso_total_placas_g,
                                     peso_placa_real_g, peso_unitario_tecnico_g
            FROM debrum_run
            WHERE total_pecas > 0
                            AND placas_necessarias IS NOT NULL
              AND COALESCE(tipo_debrum, 'aberto') NOT IN ('vies', 'fio_reto')
              AND (
                  placas_para_consumo = 0
                  OR (gramatura_linear_g_m IS NULL AND gramatura_vies_g_m2 IS NOT NULL)
                  OR (peso_total_placas_g IS NULL AND (gramatura_linear_g_m IS NOT NULL OR gramatura_vies_g_m2 IS NOT NULL))
                                    OR (peso_placa_real_g IS NULL AND (gramatura_linear_g_m IS NOT NULL OR gramatura_vies_g_m2 IS NOT NULL))
                                    OR (peso_unitario_tecnico_g IS NULL AND pecas_por_placa > 0 AND (gramatura_linear_g_m IS NOT NULL OR gramatura_vies_g_m2 IS NOT NULL))
              )
            """
        ).fetchall()

        for row in rows:
            placas_para_consumo = arredondar_placas_meia(row["placas_necessarias"])
            altura_placa_real_m = row["altura_placa_real_m"] or 1.35
            gramatura_linear_g_m = _normalizar_gramatura_linear_g_m(
                row["gramatura_linear_g_m"]
                if row["gramatura_linear_g_m"] is not None
                else row["gramatura_vies_g_m2"]
            )
            peso_total_placas_g = None
            gramatura_por_peca_g = None
            peso_placa_real_g = None
            peso_unitario_tecnico_g = None

            if gramatura_linear_g_m is not None:
                peso_placa_real_g = _arredondar_decimal(
                    altura_placa_real_m * gramatura_linear_g_m,
                    2,
                )
                if row["pecas_por_placa"] and row["pecas_por_placa"] > 0:
                    peso_unitario_tecnico_g = _arredondar_decimal(
                        peso_placa_real_g / row["pecas_por_placa"],
                        2,
                    )
                peso_total_placas_g = _arredondar_decimal(
                    placas_para_consumo * peso_placa_real_g,
                    2,
                )
                gramatura_por_peca_g = _arredondar_decimal(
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

    def _backfill_metragem_vies(self, conn: sqlite3.Connection) -> None:
        """Preenche/corrige a metragem dos registros de Viés.

        `metragem_por_peca_vies_m` é recalculada sempre que divergir do valor
        correto: registros salvos na 1.4.0 usavam a fórmula antiga
        (metragem_total / total_pecas) e precisam ser corrigidos para
        2 / pecas_por_placa. `metragem_total_vies_m` só é preenchida quando
        ainda estiver vazia — ela depende do lote e não muda de fórmula.
        """
        rows = conn.execute(
            """
            SELECT id, placas_para_consumo, pecas_por_placa,
                   metragem_total_vies_m, metragem_por_peca_vies_m
            FROM debrum_run
            WHERE tipo_debrum = 'vies'
              AND pecas_por_placa > 0
            """
        ).fetchall()

        for row in rows:
            metragem_por_peca = _arredondar_decimal(
                _METRAGEM_VIES_POR_PLACA_M / row["pecas_por_placa"],
                4,
            )
            metragem_total = row["metragem_total_vies_m"]
            if metragem_total is None and row["placas_para_consumo"] is not None:
                metragem_total = _arredondar_decimal(
                    row["placas_para_consumo"] * _METRAGEM_VIES_POR_PLACA_M
                    + _METRAGEM_VIES_MARGEM_FIXA_M,
                    2,
                )

            ja_correto = (
                row["metragem_por_peca_vies_m"] == metragem_por_peca
                and row["metragem_total_vies_m"] == metragem_total
            )
            if ja_correto:
                continue

            conn.execute(
                """
                UPDATE debrum_run
                SET metragem_total_vies_m = ?,
                    metragem_por_peca_vies_m = ?
                WHERE id = ?
                """,
                (metragem_total, metragem_por_peca, row["id"]),
            )

    def _backfill_source_context(self, conn: sqlite3.Connection) -> None:
        conn.execute(
            """
            UPDATE debrum_run
            SET source_context = 'standalone'
            WHERE source_context IS NULL OR TRIM(source_context) = ''
            """
        )

    def _backfill_distribution_run_id_por_observacoes(self, conn: sqlite3.Connection) -> None:
        distribution_table_exists = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'distribution_run'"
        ).fetchone()

        rows = conn.execute(
            """
            SELECT id, observacoes
            FROM debrum_run
            WHERE distribution_run_id IS NULL
              AND observacoes LIKE '%distribuicao #%'
            """
        ).fetchall()

        for row in rows:
            distribution_run_id = _extrair_distribution_run_id_observacoes(row["observacoes"])
            if distribution_run_id is None:
                continue
            if distribution_table_exists:
                distribution_exists = conn.execute(
                    "SELECT 1 FROM distribution_run WHERE id = ?",
                    (distribution_run_id,),
                ).fetchone()
                if not distribution_exists:
                    continue
            conn.execute(
                "UPDATE debrum_run SET distribution_run_id = ? WHERE id = ?",
                (distribution_run_id, row["id"]),
            )

    def _migrar_fechamentos_integrados(self, conn: sqlite3.Connection) -> None:
        fechamentos = conn.execute(
            """
            SELECT * FROM debrum_run
            WHERE source_context = ?
              AND risk_cut_id IS NOT NULL
            ORDER BY created_at ASC, id ASC
            """,
            (DEBRUM_SOURCE_CONTEXTO_FECHAMENTO_DISTRIBUICAO,),
        ).fetchall()

        for fechamento in fechamentos:
            distribution_run_id = (
                fechamento["distribution_run_id"]
                or _extrair_distribution_run_id_observacoes(fechamento["observacoes"])
            )
            base = conn.execute(
                """
                SELECT id FROM debrum_run
                WHERE risk_cut_id = ?
                  AND source_context = ?
                  AND id <> ?
                ORDER BY created_at DESC, id DESC
                LIMIT 1
                """,
                (
                    fechamento["risk_cut_id"],
                    DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
                    fechamento["id"],
                ),
            ).fetchone()

            if not base:
                conn.execute(
                    "UPDATE debrum_run SET source_context = ? WHERE id = ?",
                    (DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO, fechamento["id"]),
                )
                continue

            conn.execute(
                """
                UPDATE debrum_run
                SET total_pecas = ?,
                    gramatura_linear_g_m = ?,
                    gramatura_vies_g_m2 = ?,
                    tiras_por_placa = ?,
                    pecas_por_tira = ?,
                    pecas_por_placa = ?,
                    placas_necessarias = ?,
                    placas_para_consumo = ?,
                    pecas_produzidas_exatas = ?,
                    pecas_produzidas_sugeridas = ?,
                    peso_placa_real_g = ?,
                    peso_unitario_tecnico_g = ?,
                    peso_total_placas_g = ?,
                    gramatura_por_peca_g = ?,
                    distribution_run_id = COALESCE(?, distribution_run_id),
                    observacoes = COALESCE(?, observacoes),
                    source_context = ?
                WHERE id = ?
                """,
                (
                    fechamento["total_pecas"],
                    fechamento["gramatura_linear_g_m"],
                    fechamento["gramatura_vies_g_m2"],
                    fechamento["tiras_por_placa"],
                    fechamento["pecas_por_tira"],
                    fechamento["pecas_por_placa"],
                    fechamento["placas_necessarias"],
                    fechamento["placas_para_consumo"],
                    fechamento["pecas_produzidas_exatas"],
                    fechamento["pecas_produzidas_sugeridas"],
                    fechamento["peso_placa_real_g"],
                    fechamento["peso_unitario_tecnico_g"],
                    fechamento["peso_total_placas_g"],
                    fechamento["gramatura_por_peca_g"],
                    distribution_run_id,
                    fechamento["observacoes"],
                    DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
                    base["id"],
                ),
            )
            conn.execute("DELETE FROM debrum_run WHERE id = ?", (fechamento["id"],))

    def _row_to_response(self, row: sqlite3.Row) -> DebrumRunResponse:
        distribution_run_id = row["distribution_run_id"] or _extrair_distribution_run_id_observacoes(
            row["observacoes"]
        )

        return DebrumRunResponse(
            id=row["id"],
            tipo_debrum=row["tipo_debrum"] or "aberto",
            altura_placa_m=row["altura_placa_m"],
            altura_placa_real_m=row["altura_placa_real_m"],
            largura_placa_m=row["largura_placa_m"],
            largura_vies_m=row["largura_vies_m"],
            comprimento_vies_peca_m=row["comprimento_vies_peca_m"],
            total_pecas=row["total_pecas"],
            gramatura_linear_g_m=row["gramatura_linear_g_m"],
            gramatura_vies_g_m2=row["gramatura_vies_g_m2"],
            tiras_por_placa=row["tiras_por_placa"],
            pecas_por_tira=row["pecas_por_tira"],
            pecas_por_placa=row["pecas_por_placa"],
            placas_necessarias=row["placas_necessarias"],
            placas_para_consumo=row["placas_para_consumo"],
            pecas_produzidas_exatas=row["pecas_produzidas_exatas"],
            pecas_produzidas_sugeridas=row["pecas_produzidas_sugeridas"],
            peso_placa_real_g=row["peso_placa_real_g"],
            peso_unitario_tecnico_g=row["peso_unitario_tecnico_g"],
            peso_total_placas_g=row["peso_total_placas_g"],
            gramatura_por_peca_g=row["gramatura_por_peca_g"],
            metragem_total_vies_m=row["metragem_total_vies_m"],
            metragem_por_peca_vies_m=row["metragem_por_peca_vies_m"],
            risk_cut_id=row["risk_cut_id"],
            distribution_run_id=distribution_run_id,
            source_context=row["source_context"],
            observacoes=row["observacoes"],
            label=row["label"],
            display_order=row["display_order"] or 0,
            created_at=row["created_at"],
        )

    def criar(self, dados: DebrumRunCreate) -> DebrumRunResponse:
        with self._get_connection() as conn:
            self._ensure_schema(conn)
            cursor = conn.execute(
                """
                INSERT INTO debrum_run (
                    tipo_debrum,
                    altura_placa_m, altura_placa_real_m, largura_placa_m,
                    largura_vies_m, comprimento_vies_peca_m, total_pecas,
                    gramatura_linear_g_m, gramatura_vies_g_m2,
                    tiras_por_placa, pecas_por_tira, pecas_por_placa,
                    placas_necessarias, placas_para_consumo,
                    pecas_produzidas_exatas, pecas_produzidas_sugeridas,
                    peso_placa_real_g, peso_unitario_tecnico_g,
                    peso_total_placas_g, gramatura_por_peca_g,
                    metragem_total_vies_m, metragem_por_peca_vies_m,
                    risk_cut_id, distribution_run_id, source_context, observacoes,
                    label, display_order
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    dados.tipo_debrum or "aberto",
                    dados.altura_placa_m,
                    dados.altura_placa_real_m,
                    dados.largura_placa_m,
                    dados.largura_vies_m,
                    dados.comprimento_vies_peca_m,
                    dados.total_pecas,
                    dados.gramatura_linear_g_m,
                    dados.gramatura_vies_g_m2,
                    dados.tiras_por_placa,
                    dados.pecas_por_tira,
                    dados.pecas_por_placa,
                    dados.placas_necessarias,
                    dados.placas_para_consumo,
                    dados.pecas_produzidas_exatas,
                    dados.pecas_produzidas_sugeridas,
                    dados.peso_placa_real_g,
                    dados.peso_unitario_tecnico_g,
                    dados.peso_total_placas_g,
                    dados.gramatura_por_peca_g,
                    dados.metragem_total_vies_m,
                    dados.metragem_por_peca_vies_m,
                    dados.risk_cut_id,
                    dados.distribution_run_id,
                    dados.source_context,
                    dados.observacoes,
                    dados.label,
                    dados.display_order,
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
        q: Optional[str] = None,
        tipo_debrum: Optional[str] = None,
        data_inicio: Optional[str] = None,
        data_fim: Optional[str] = None,
        limite: int = 100,
        offset: int = 0,
    ) -> List[DebrumRunResponse]:
        """Lista debruns com filtros opcionais.

        `q` busca no label, observações e nome do arquivo do risco vinculado.
        """
        with self._get_connection() as conn:
            self._ensure_schema(conn)
            where_clauses, params = clausulas_busca_historico(
                q,
                colunas_texto=["d.label", "d.observacoes", "rc.file_name"],
                coluna_data="d.created_at",
                data_inicio=data_inicio,
                data_fim=data_fim,
            )

            if risk_cut_id is not None:
                where_clauses.append("d.risk_cut_id = ?")
                params.append(risk_cut_id)
            if distribution_run_id is not None:
                where_clauses.append("d.distribution_run_id = ?")
                params.append(distribution_run_id)
            if source_context is not None:
                where_clauses.append("d.source_context = ?")
                params.append(source_context)
            if tipo_debrum:
                # Aceita lista separada por vírgula ('vies,fio_reto'): o modo Viés
                # da UI lista os dois tipos do domínio numa consulta só.
                tipos = [t.strip() for t in tipo_debrum.split(",") if t.strip()]
                if tipos:
                    marcadores = ", ".join("?" for _ in tipos)
                    where_clauses.append(
                        f"COALESCE(d.tipo_debrum, 'aberto') IN ({marcadores})"
                    )
                    params.extend(tipos)

            where_sql = ""
            if where_clauses:
                where_sql = "WHERE " + " AND ".join(where_clauses)

            params += [limite, offset]
            rows = conn.execute(
                f"""SELECT d.* FROM debrum_run d
                    LEFT JOIN risk_cut rc ON rc.id = d.risk_cut_id
                    {where_sql}
                    ORDER BY d.created_at DESC LIMIT ? OFFSET ?""",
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

    def listar_por_risk_cut_id(
        self,
        risk_cut_id: int,
        source_context: Optional[str] = None,
    ) -> List[DebrumRunResponse]:
        """Retorna todos os debruns de um risco, na ordem de exibição (suporta N debruns)."""
        with self._get_connection() as conn:
            self._ensure_schema(conn)

            query = "SELECT * FROM debrum_run WHERE risk_cut_id = ?"
            params: list = [risk_cut_id]

            if source_context is not None:
                query += " AND source_context = ?"
                params.append(source_context)

            query += " ORDER BY display_order ASC, id ASC"
            rows = conn.execute(query, params).fetchall()
            return [self._row_to_response(row) for row in rows]

    def atualizar_fechamento_calculo_medio(
        self,
        debrum_id: int,
        dados: DebrumRunCreate,
    ) -> DebrumRunResponse:
        if dados.distribution_run_id is None:
            raise ValueError("Fechamento de Debrum exige distribution_run_id preenchido")

        with self._get_connection() as conn:
            self._ensure_schema(conn)
            conn.execute(
                """
                UPDATE debrum_run
                SET tipo_debrum = ?,
                    altura_placa_m = ?,
                    altura_placa_real_m = ?,
                    largura_placa_m = ?,
                    largura_vies_m = ?,
                    comprimento_vies_peca_m = ?,
                    total_pecas = ?,
                    gramatura_linear_g_m = ?,
                    gramatura_vies_g_m2 = ?,
                    tiras_por_placa = ?,
                    pecas_por_tira = ?,
                    pecas_por_placa = ?,
                    placas_necessarias = ?,
                    placas_para_consumo = ?,
                    pecas_produzidas_exatas = ?,
                    pecas_produzidas_sugeridas = ?,
                    peso_placa_real_g = ?,
                    peso_unitario_tecnico_g = ?,
                    peso_total_placas_g = ?,
                    gramatura_por_peca_g = ?,
                    metragem_total_vies_m = ?,
                    metragem_por_peca_vies_m = ?,
                    risk_cut_id = ?,
                    distribution_run_id = ?,
                    source_context = ?,
                    observacoes = ?,
                    label = ?,
                    display_order = ?
                WHERE id = ?
                """,
                (
                    dados.tipo_debrum or "aberto",
                    dados.altura_placa_m,
                    dados.altura_placa_real_m,
                    dados.largura_placa_m,
                    dados.largura_vies_m,
                    dados.comprimento_vies_peca_m,
                    dados.total_pecas,
                    dados.gramatura_linear_g_m,
                    dados.gramatura_vies_g_m2,
                    dados.tiras_por_placa,
                    dados.pecas_por_tira,
                    dados.pecas_por_placa,
                    dados.placas_necessarias,
                    dados.placas_para_consumo,
                    dados.pecas_produzidas_exatas,
                    dados.pecas_produzidas_sugeridas,
                    dados.peso_placa_real_g,
                    dados.peso_unitario_tecnico_g,
                    dados.peso_total_placas_g,
                    dados.gramatura_por_peca_g,
                    dados.metragem_total_vies_m,
                    dados.metragem_por_peca_vies_m,
                    dados.risk_cut_id,
                    dados.distribution_run_id,
                    dados.source_context,
                    dados.observacoes,
                    dados.label,
                    dados.display_order,
                    debrum_id,
                ),
            )
            conn.commit()
            row = conn.execute("SELECT * FROM debrum_run WHERE id = ?", (debrum_id,)).fetchone()
            if not row:
                raise ValueError(f"Debrum #{debrum_id} nao encontrado para atualizar fechamento")
            if row["distribution_run_id"] != dados.distribution_run_id:
                raise RuntimeError(
                    "Falha ao persistir distribution_run_id no fechamento do Debrum "
                    f"#{debrum_id}"
                )
            return self._row_to_response(row)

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

    def deletar_fechamento_distribuicao(
        self,
        risk_cut_id: int,
        distribution_run_id: int,
        source_context: str,
    ) -> int:
        with self._get_connection() as conn:
            self._ensure_schema(conn)
            cursor = conn.execute(
                """
                DELETE FROM debrum_run
                WHERE risk_cut_id = ?
                  AND distribution_run_id = ?
                  AND source_context = ?
                """,
                (risk_cut_id, distribution_run_id, source_context),
            )
            conn.commit()
            return cursor.rowcount


_instance: Optional[DebrumRepository] = None


def get_debrum_repository() -> DebrumRepository:
    global _instance
    if _instance is None:
        _instance = DebrumRepository()
    return _instance
