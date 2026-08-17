"""Testes de repositório para o tipo Viés — filtro de listagem e guarda dos backfills.

Run: pytest test_debrum_vies_repository.py -v
"""

import sqlite3
from pathlib import Path

import pytest

from models.debrum import DebrumRunCreate
from repository.debrum_repository import DebrumRepository


def _criar_banco(db_path) -> None:
    schema_path = Path(__file__).resolve().parent / "database" / "schema.sql"
    with sqlite3.connect(db_path) as conn:
        conn.executescript(schema_path.read_text(encoding="utf-8"))
        conn.commit()


def _dados_vies(**overrides) -> DebrumRunCreate:
    campos = dict(
        tipo_debrum="vies",
        altura_placa_m=1.15,
        altura_placa_real_m=1.15,
        largura_vies_m=0.05,
        largura_placa_m=1.60,
        comprimento_vies_peca_m=0.40,
        total_pecas=600,
        tiras_por_placa=23,
        pecas_por_tira=4,
        pecas_por_placa=92,
        placas_necessarias=600 / 92,
        placas_para_consumo=7,
        pecas_produzidas_exatas=599.84,
        pecas_produzidas_sugeridas=644,
    )
    campos.update(overrides)
    return DebrumRunCreate(**campos)


def _dados_aberto(**overrides) -> DebrumRunCreate:
    campos = dict(
        tipo_debrum="aberto",
        altura_placa_m=1.15,
        altura_placa_real_m=1.35,
        largura_vies_m=0.032,
        largura_placa_m=1.65,
        comprimento_vies_peca_m=0.50,
        total_pecas=600,
        gramatura_linear_g_m=300,
        gramatura_vies_g_m2=300,
        tiras_por_placa=35,
        pecas_por_tira=3,
        pecas_por_placa=105,
        placas_necessarias=600 / 105,
        placas_para_consumo=6,
        pecas_produzidas_exatas=599.55,
        pecas_produzidas_sugeridas=630,
        peso_placa_real_g=405,
        peso_unitario_tecnico_g=3.86,
        peso_total_placas_g=2430,
        gramatura_por_peca_g=4.05,
    )
    campos.update(overrides)
    return DebrumRunCreate(**campos)


@pytest.fixture()
def repository(tmp_path) -> DebrumRepository:
    db_path = tmp_path / "database.db"
    _criar_banco(db_path)
    return DebrumRepository(str(db_path))


class TestListarPorTipoVies:
    def test_filtro_vies_retorna_somente_vies(self, repository: DebrumRepository):
        repository.criar(_dados_aberto())
        salvo_vies = repository.criar(_dados_vies())

        somente_vies = repository.listar(tipo_debrum="vies")
        todos = repository.listar()

        assert [item.id for item in somente_vies] == [salvo_vies.id]
        assert somente_vies[0].tipo_debrum == "vies"
        assert len(todos) == 2

    def test_registro_vies_persiste_sem_peso(self, repository: DebrumRepository):
        salvo = repository.criar(_dados_vies())

        assert salvo.pecas_por_tira == 4
        assert salvo.gramatura_linear_g_m is None
        assert salvo.peso_placa_real_g is None
        assert salvo.peso_total_placas_g is None
        assert salvo.altura_placa_real_m == pytest.approx(1.15)


class TestBackfillNaoContaminaVies:
    def test_backfill_ignora_vies_com_gramatura_residual(self, repository: DebrumRepository, tmp_path):
        """Registro viés com gramatura gravada por engano não deve ganhar pesos no backfill."""
        db_path = repository.db_path
        with sqlite3.connect(db_path) as conn:
            conn.execute(
                """
                INSERT INTO debrum_run (
                    tipo_debrum, altura_placa_m, altura_placa_real_m, largura_placa_m,
                    largura_vies_m, comprimento_vies_peca_m, total_pecas,
                    gramatura_vies_g_m2, tiras_por_placa, pecas_por_placa,
                    placas_necessarias, placas_para_consumo
                ) VALUES ('vies', 1.15, 1.15, 1.60, 0.05, 0.40, 600, 300, 23, 92, 6.52, 7)
                """
            )
            conn.commit()

        # Nova conexão dispara _ensure_schema → backfills idempotentes.
        registros = DebrumRepository(db_path).listar(tipo_debrum="vies")

        assert len(registros) == 1
        assert registros[0].peso_placa_real_g is None
        assert registros[0].peso_total_placas_g is None
        assert registros[0].gramatura_linear_g_m is None


class TestMetragemViesPersistencia:
    def test_round_trip_dos_campos_de_metragem(self, repository: DebrumRepository):
        # 2 / 92 peças por placa (ver _dados_vies) = 0,0217 m/peça
        salvo = repository.criar(
            _dados_vies(metragem_total_vies_m=17.0, metragem_por_peca_vies_m=0.0217)
        )

        recarregado = repository.buscar_por_id(salvo.id)

        assert recarregado is not None
        assert recarregado.metragem_total_vies_m == pytest.approx(17.0)
        assert recarregado.metragem_por_peca_vies_m == pytest.approx(0.0217)

    def test_aberto_persiste_metragem_como_none(self, repository: DebrumRepository):
        salvo = repository.criar(_dados_aberto())

        assert salvo.metragem_total_vies_m is None
        assert salvo.metragem_por_peca_vies_m is None

    def test_backfill_preenche_metragem_de_registro_vies_antigo(
        self, repository: DebrumRepository
    ):
        """Registro vies salvo antes da coluna existir deve ganhar a metragem no backfill."""
        db_path = repository.db_path
        with sqlite3.connect(db_path) as conn:
            conn.execute(
                """
                INSERT INTO debrum_run (
                    tipo_debrum, altura_placa_m, altura_placa_real_m, largura_placa_m,
                    largura_vies_m, comprimento_vies_peca_m, total_pecas,
                    tiras_por_placa, pecas_por_placa,
                    placas_necessarias, placas_para_consumo
                ) VALUES ('vies', 1.15, 1.15, 1.60, 0.05, 0.40, 600, 23, 92, 6.52, 7)
                """
            )
            conn.commit()

        # Nova conexão dispara _ensure_schema → _backfill_metragem_vies (idempotente).
        registros = DebrumRepository(db_path).listar(tipo_debrum="vies")

        assert len(registros) == 1
        # 7 placas × 2 + 3 = 17m; por peça = 2 / 92 peças por placa
        assert registros[0].metragem_total_vies_m == pytest.approx(17.0)
        assert registros[0].metragem_por_peca_vies_m == pytest.approx(0.0217, abs=1e-4)

    def test_backfill_corrige_metragem_por_peca_da_formula_antiga(
        self, repository: DebrumRepository
    ):
        """Registro salvo na 1.4.0 usava metragem_total/total_pecas; deve ser corrigido."""
        db_path = repository.db_path
        with sqlite3.connect(db_path) as conn:
            conn.execute(
                """
                INSERT INTO debrum_run (
                    tipo_debrum, altura_placa_m, altura_placa_real_m, largura_placa_m,
                    largura_vies_m, comprimento_vies_peca_m, total_pecas,
                    tiras_por_placa, pecas_por_placa,
                    placas_necessarias, placas_para_consumo,
                    metragem_total_vies_m, metragem_por_peca_vies_m
                ) VALUES ('vies', 1.15, 1.15, 1.60, 0.05, 0.40, 600, 23, 92, 6.52, 7, 17.0, 0.0283)
                """
            )
            conn.commit()

        registros = DebrumRepository(db_path).listar(tipo_debrum="vies")

        assert len(registros) == 1
        # Total não muda; a por peça é recalculada de 0,0283 para 2/92 = 0,0217.
        assert registros[0].metragem_total_vies_m == pytest.approx(17.0)
        assert registros[0].metragem_por_peca_vies_m == pytest.approx(0.0217, abs=1e-4)
