"""Testes do fechamento de Debrum apos salvar distribuicao."""

import sqlite3
from datetime import datetime
from pathlib import Path

import pytest

from models.debrum import DebrumRunCreate
from models.debrum import DebrumRunResponse
from models.distribuicao_historico import DistribuicaoHistoricoResponse
from repository.debrum_repository import DebrumRepository
from repository.debrum_repository import DEBRUM_SOURCE_CONTEXTO_FECHAMENTO_DISTRIBUICAO
from services.debrum_fechamento_service import (
    DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
    fechar_debrum_integrado_pos_distribuicao,
    fechar_debruns_integrados_pos_distribuicao,
)


class FakeDebrumRepository:
    def __init__(self, base_run: DebrumRunResponse) -> None:
        self.base_run = base_run
        self.updated: list[tuple[int, object]] = []

    def buscar_por_risk_cut_id(self, risk_cut_id: int, source_context: str | None = None):
        if risk_cut_id == self.base_run.risk_cut_id and source_context == self.base_run.source_context:
            return self.base_run
        return None

    def listar_por_risk_cut_id(self, risk_cut_id: int, source_context: str | None = None):
        run = self.buscar_por_risk_cut_id(risk_cut_id, source_context)
        return [run] if run else []

    def atualizar_fechamento_calculo_medio(self, debrum_id: int, dados):
        self.updated.append((debrum_id, dados))
        return DebrumRunResponse(
            id=debrum_id,
            tipo_debrum=dados.tipo_debrum or "aberto",
            altura_placa_m=dados.altura_placa_m,
            altura_placa_real_m=dados.altura_placa_real_m,
            largura_placa_m=dados.largura_placa_m,
            largura_vies_m=dados.largura_vies_m,
            comprimento_vies_peca_m=dados.comprimento_vies_peca_m,
            total_pecas=dados.total_pecas,
            gramatura_linear_g_m=dados.gramatura_linear_g_m,
            gramatura_vies_g_m2=dados.gramatura_vies_g_m2,
            tiras_por_placa=dados.tiras_por_placa,
            pecas_por_tira=dados.pecas_por_tira,
            pecas_por_placa=dados.pecas_por_placa,
            placas_necessarias=dados.placas_necessarias,
            placas_para_consumo=dados.placas_para_consumo,
            pecas_produzidas_exatas=dados.pecas_produzidas_exatas,
            pecas_produzidas_sugeridas=dados.pecas_produzidas_sugeridas,
            peso_placa_real_g=dados.peso_placa_real_g,
            peso_unitario_tecnico_g=dados.peso_unitario_tecnico_g,
            peso_total_placas_g=dados.peso_total_placas_g,
            gramatura_por_peca_g=dados.gramatura_por_peca_g,
            metragem_total_vies_m=dados.metragem_total_vies_m,
            metragem_por_peca_vies_m=dados.metragem_por_peca_vies_m,
            risk_cut_id=dados.risk_cut_id,
            distribution_run_id=dados.distribution_run_id,
            source_context=dados.source_context,
            observacoes=dados.observacoes,
            label=dados.label,
            display_order=dados.display_order,
            created_at=datetime.now().isoformat(),
        )


def criar_debrum_integrado_base() -> DebrumRunResponse:
    return DebrumRunResponse(
        id=1,
        altura_placa_m=1.15,
        altura_placa_real_m=1.35,
        largura_placa_m=1.60,
        largura_vies_m=0.033,
        comprimento_vies_peca_m=0.50,
        total_pecas=None,
        gramatura_linear_g_m=300,
        gramatura_vies_g_m2=300,
        tiras_por_placa=34,
        pecas_por_tira=3,
        pecas_por_placa=102,
        placas_necessarias=None,
        placas_para_consumo=None,
        pecas_produzidas_exatas=None,
        pecas_produzidas_sugeridas=None,
        peso_placa_real_g=405,
        peso_unitario_tecnico_g=3.97,
        peso_total_placas_g=None,
        gramatura_por_peca_g=None,
        risk_cut_id=136,
        distribution_run_id=None,
        source_context="calculo_medio_mesmo_tecido",
        observacoes=None,
        created_at=datetime.now().isoformat(),
    )


def criar_debrum_integrado_vies_base() -> DebrumRunResponse:
    return DebrumRunResponse(
        id=3,
        tipo_debrum="vies",
        altura_placa_m=1.15,
        altura_placa_real_m=1.15,
        largura_placa_m=1.60,
        largura_vies_m=0.05,
        comprimento_vies_peca_m=0.40,
        total_pecas=None,
        gramatura_linear_g_m=None,
        gramatura_vies_g_m2=None,
        tiras_por_placa=23,
        pecas_por_tira=4,
        pecas_por_placa=92,
        placas_necessarias=None,
        placas_para_consumo=None,
        pecas_produzidas_exatas=None,
        pecas_produzidas_sugeridas=None,
        peso_placa_real_g=None,
        peso_unitario_tecnico_g=None,
        peso_total_placas_g=None,
        gramatura_por_peca_g=None,
        metragem_total_vies_m=None,
        metragem_por_peca_vies_m=None,
        risk_cut_id=136,
        distribution_run_id=None,
        source_context="calculo_medio_mesmo_tecido",
        observacoes=None,
        created_at=datetime.now().isoformat(),
    )


def criar_distribuicao() -> DistribuicaoHistoricoResponse:
    return DistribuicaoHistoricoResponse(
        id=33,
        risco_corte_id=136,
        nome_arquivo_risco="risco.pdf",
        kg_disponivel_inicial=20,
        perda_tecido=0,
        kg_ajustado=20,
        kg_gasto=10,
        kg_sobrando=10,
        total_chapas=10,
        viabilidade=True,
        percentual_utilizacao=50,
        demanda_tamanhos={"P": 400},
        producao_tamanhos={"P": 500},
        producao_plano_corte_tamanhos={"P": 492},
        riscos_detalhados=[],
        data_criacao=datetime.now(),
    )


def test_controller_dispara_fechamento_tambem_em_modo_comprimento():
    """O fechamento vale para os dois modos: Viés só fecha se o controller não filtrar.

    Guarda contra a regressão de voltar a pular o fechamento quando
    `calculation_mode == 'length'` (o Viés integrado nunca receberia a
    metragem real da produção).
    """
    fonte = Path(__file__).resolve().parent / "controllers" / "distribuicao_controller.py"
    corpo = fonte.read_text(encoding="utf-8")

    assert 'calculation_mode", "weight") != "length"' not in corpo


def test_fechamento_recalcula_rateio_com_producao_real_sem_mudar_peso_tecnico():
    repository = FakeDebrumRepository(criar_debrum_integrado_base())

    resultado = fechar_debrum_integrado_pos_distribuicao(criar_distribuicao(), repository)

    assert resultado is not None
    assert resultado.id == 1
    assert resultado.source_context == DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO
    assert resultado.distribution_run_id == 33
    assert resultado.total_pecas == 492
    assert resultado.pecas_por_placa == 102
    assert resultado.placas_para_consumo == 5
    assert resultado.peso_placa_real_g == pytest.approx(405)
    assert resultado.peso_unitario_tecnico_g == pytest.approx(3.97)
    assert resultado.peso_total_placas_g == pytest.approx(2025)
    assert resultado.gramatura_por_peca_g == pytest.approx(4.12)
    assert repository.updated[0][0] == 1


def test_fechamento_vies_calcula_metragem_com_producao_real():
    repository = FakeDebrumRepository(criar_debrum_integrado_vies_base())

    resultado = fechar_debrum_integrado_pos_distribuicao(criar_distribuicao(), repository)

    assert resultado is not None
    assert resultado.tipo_debrum == "vies"
    assert resultado.total_pecas == 492
    assert resultado.pecas_por_placa == 92
    # 492/92 = 5,347... → meia placa: fração 0,347 ≤ 0,5 → 5,5 placas
    assert resultado.placas_para_consumo == 5.5
    # Validado com Felipe/Alphabeto: 5,5 × 2 + 3 = 14 metros.
    assert resultado.metragem_total_vies_m == pytest.approx(14.0)
    # Valor técnico: 2 m ÷ 92 peças por placa. Não muda com a produção real.
    assert resultado.metragem_por_peca_vies_m == pytest.approx(2 / 92, abs=1e-4)
    assert resultado.peso_placa_real_g is None
    assert resultado.peso_unitario_tecnico_g is None


class FakeDebrumRepositoryMultiplos(FakeDebrumRepository):
    def __init__(self, runs: list[DebrumRunResponse]) -> None:
        super().__init__(runs[0])
        self.runs = runs

    def listar_por_risk_cut_id(self, risk_cut_id: int, source_context: str | None = None):
        return [
            run for run in self.runs
            if run.risk_cut_id == risk_cut_id and run.source_context == source_context
        ]


def test_fechamento_fecha_todos_os_debruns_do_risco_preservando_labels():
    base = criar_debrum_integrado_base()
    gola = base.model_copy(update={"id": 1, "label": "gola", "display_order": 0})
    punho = base.model_copy(update={
        "id": 2,
        "label": "punho",
        "display_order": 1,
        "largura_vies_m": 0.05,
        "comprimento_vies_peca_m": 0.55,
        "tiras_por_placa": 23,
        "pecas_por_tira": 2,
        "pecas_por_placa": 46,
    })
    repository = FakeDebrumRepositoryMultiplos([gola, punho])

    fechados = fechar_debruns_integrados_pos_distribuicao(criar_distribuicao(), repository)

    assert len(fechados) == 2
    assert [f.id for f in fechados] == [1, 2]
    # Todos fecham com a MESMA produção real do plano
    assert all(f.total_pecas == 492 for f in fechados)
    assert all(f.distribution_run_id == 33 for f in fechados)
    # Labels e ordem preservados após o UPDATE de fechamento
    assert fechados[0].label == "gola"
    assert fechados[1].label == "punho"
    assert fechados[0].display_order == 0
    assert fechados[1].display_order == 1
    # Cada um mantém o próprio rateio (pecas_por_placa diferentes)
    assert fechados[0].placas_para_consumo == 5    # ceil(492/102)
    assert fechados[1].placas_para_consumo == 11   # ceil(492/46)


def test_repositorio_absorve_fechamento_legado_no_registro_original(tmp_path):
    db_path = tmp_path / "database.db"
    schema_path = Path(__file__).resolve().parent / "database" / "schema.sql"
    with sqlite3.connect(db_path) as conn:
        conn.executescript(schema_path.read_text(encoding="utf-8"))
        conn.execute(
            """
            INSERT INTO risk_cut (
                id, file_name, fabric_weight_gm2, total_length_cm, total_weight_kg,
                total_pieces, average_piece_weight_g, calculation_mode, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (136, "risco.pdf", 300, 100, 0.3, 15, 24, "weight", datetime.now().isoformat()),
        )
        conn.execute(
            """
            INSERT INTO distribution_run (
                id, risk_cut_id, available_kg_initial, loss_kg, adjusted_kg,
                used_kg, remaining_kg, total_sheets, is_feasible, calculation_mode,
                selected_strategy, has_surplus_variant, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (33, 136, 20, 0, 20, 10, 10, 10, 1, "weight", "base_only", 0, datetime.now().isoformat()),
        )
        conn.commit()

    repository = DebrumRepository(str(db_path))
    base = repository.criar(
        DebrumRunCreate(
            altura_placa_m=1.15,
            altura_placa_real_m=1.35,
            largura_placa_m=1.60,
            largura_vies_m=0.033,
            comprimento_vies_peca_m=0.50,
            total_pecas=None,
            gramatura_linear_g_m=300,
            gramatura_vies_g_m2=300,
            tiras_por_placa=34,
            pecas_por_tira=3,
            pecas_por_placa=102,
            placas_necessarias=None,
            placas_para_consumo=None,
            pecas_produzidas_exatas=None,
            pecas_produzidas_sugeridas=None,
            peso_placa_real_g=405,
            peso_unitario_tecnico_g=3.97,
            peso_total_placas_g=None,
            gramatura_por_peca_g=None,
            risk_cut_id=136,
            source_context=DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
        )
    )
    repository.criar(
        DebrumRunCreate(
            altura_placa_m=1.15,
            altura_placa_real_m=1.35,
            largura_placa_m=1.60,
            largura_vies_m=0.033,
            comprimento_vies_peca_m=0.50,
            total_pecas=492,
            gramatura_linear_g_m=300,
            gramatura_vies_g_m2=300,
            tiras_por_placa=34,
            pecas_por_tira=3,
            pecas_por_placa=102,
            placas_necessarias=492 / 102,
            placas_para_consumo=5,
            pecas_produzidas_exatas=492.66,
            pecas_produzidas_sugeridas=510,
            peso_placa_real_g=405,
            peso_unitario_tecnico_g=3.97,
            peso_total_placas_g=2025,
            gramatura_por_peca_g=4.12,
            risk_cut_id=136,
            distribution_run_id=33,
            source_context=DEBRUM_SOURCE_CONTEXTO_FECHAMENTO_DISTRIBUICAO,
        )
    )

    historico = repository.listar(risk_cut_id=136)

    assert len(historico) == 1
    assert historico[0].id == base.id
    assert historico[0].source_context == DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO
    assert historico[0].distribution_run_id == 33
    assert historico[0].total_pecas == 492
    assert historico[0].gramatura_por_peca_g == pytest.approx(4.12)


def test_repositorio_migra_campos_pendentes_para_nullable(tmp_path):
    db_path = tmp_path / "database.db"
    schema_path = Path(__file__).resolve().parent / "database" / "schema.sql"
    with sqlite3.connect(db_path) as conn:
        conn.executescript(schema_path.read_text(encoding="utf-8"))
        conn.execute("DROP TABLE debrum_run")
        conn.execute(
            """
            CREATE TABLE debrum_run (
                id                      INTEGER PRIMARY KEY AUTOINCREMENT,
                altura_placa_m          REAL NOT NULL,
                altura_placa_real_m     REAL NOT NULL DEFAULT 1.35,
                largura_placa_m         REAL NOT NULL,
                largura_vies_m          REAL NOT NULL,
                comprimento_vies_peca_m REAL NOT NULL,
                total_pecas             INTEGER NOT NULL,
                gramatura_linear_g_m    REAL,
                gramatura_vies_g_m2     REAL,
                tiras_por_placa         INTEGER NOT NULL,
                pecas_por_tira          INTEGER NOT NULL,
                pecas_por_placa         INTEGER NOT NULL,
                placas_necessarias      REAL NOT NULL,
                placas_para_consumo     INTEGER NOT NULL DEFAULT 0,
                pecas_produzidas_exatas REAL NOT NULL,
                pecas_produzidas_sugeridas INTEGER NOT NULL,
                peso_placa_real_g       REAL,
                peso_unitario_tecnico_g REAL,
                peso_total_placas_g     REAL,
                gramatura_por_peca_g    REAL,
                risk_cut_id             INTEGER,
                distribution_run_id     INTEGER,
                source_context          TEXT,
                observacoes             TEXT,
                created_at              TEXT NOT NULL DEFAULT (datetime('now'))
            )
            """
        )
        conn.commit()

    repository = DebrumRepository(str(db_path))
    pendente = repository.criar(
        DebrumRunCreate(
            altura_placa_m=1.15,
            altura_placa_real_m=1.35,
            largura_placa_m=1.60,
            largura_vies_m=0.033,
            comprimento_vies_peca_m=0.50,
            total_pecas=None,
            gramatura_linear_g_m=300,
            gramatura_vies_g_m2=300,
            tiras_por_placa=34,
            pecas_por_tira=3,
            pecas_por_placa=102,
            placas_necessarias=None,
            placas_para_consumo=None,
            pecas_produzidas_exatas=None,
            pecas_produzidas_sugeridas=None,
            peso_placa_real_g=405,
            peso_unitario_tecnico_g=3.97,
            peso_total_placas_g=None,
            gramatura_por_peca_g=None,
            source_context=DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
        )
    )

    assert pendente.total_pecas is None
    assert pendente.placas_necessarias is None

    with sqlite3.connect(db_path) as conn:
        colunas = {row[1]: row[3] for row in conn.execute("PRAGMA table_info(debrum_run)")}

    assert colunas["total_pecas"] == 0
    assert colunas["placas_necessarias"] == 0