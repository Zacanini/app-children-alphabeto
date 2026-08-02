"""Testes do repositório de Relatórios — consumo de tecido/debrum por período.

Run: pytest test_relatorios_repository.py -v
"""

import sqlite3
from pathlib import Path

import pytest

from repository.relatorios_repository import RelatoriosRepository


def _criar_banco_seed(db_path) -> None:
    schema_path = Path(__file__).resolve().parent / "database" / "schema.sql"
    with sqlite3.connect(db_path) as conn:
        conn.executescript(schema_path.read_text(encoding="utf-8"))

        conn.execute(
            """
            INSERT INTO risk_cut (
                id, file_name, fabric_weight_gm2, total_length_cm, total_weight_kg,
                total_pieces, average_piece_weight_g, calculation_mode, created_at
            ) VALUES (1, 'risco_malha.pdf', 200, 100, 20, 100, 200, 'weight', '2026-07-10 10:00:00')
            """
        )
        conn.execute(
            """
            INSERT INTO risk_cut (
                id, file_name, fabric_weight_gm2, total_length_cm, total_weight_kg,
                total_pieces, average_piece_weight_g, calculation_mode, created_at
            ) VALUES (2, 'risco_tecido.pdf', 0, 100, 0, 100, 0, 'length', '2026-07-12 10:00:00')
            """
        )

        # Distribuição em modo Malha (kg) dentro do período.
        conn.execute(
            """
            INSERT INTO distribution_run (
                id, risk_cut_id, available_kg_initial, adjusted_kg, used_kg, remaining_kg,
                total_sheets, calculation_mode, fabric_name, fabric_name_normalized, created_at
            ) VALUES (1, 1, 100, 100, 40, 60, 10, 'weight', 'Malha Azul', 'malha azul', '2026-07-15 09:00:00')
            """
        )
        # Distribuição em modo Tecido (metros) dentro do período.
        conn.execute(
            """
            INSERT INTO distribution_run (
                id, risk_cut_id, available_kg_initial, adjusted_kg, used_kg, remaining_kg,
                total_sheets, calculation_mode, fabric_name, fabric_name_normalized, created_at
            ) VALUES (2, 2, 200, 200, 15, 185, 5, 'length', 'Sarja Verde', 'sarja verde', '2026-07-16 09:00:00')
            """
        )
        # Distribuição fora do período (deve ser ignorada pelo filtro de data).
        conn.execute(
            """
            INSERT INTO distribution_run (
                id, risk_cut_id, available_kg_initial, adjusted_kg, used_kg, remaining_kg,
                total_sheets, calculation_mode, fabric_name, fabric_name_normalized, created_at
            ) VALUES (3, 1, 100, 100, 999, 1, 10, 'weight', 'Malha Azul', 'malha azul', '2026-06-01 09:00:00')
            """
        )

        # Debrum vinculado ao risco 1, dentro do período.
        conn.execute(
            """
            INSERT INTO debrum_run (
                id, tipo_debrum, altura_placa_m, largura_placa_m, largura_vies_m,
                comprimento_vies_peca_m, tiras_por_placa, pecas_por_placa,
                peso_total_placas_g, risk_cut_id, created_at
            ) VALUES (1, 'aberto', 1.15, 1.6, 0.032, 0.5, 34, 102, 2000, 1, '2026-07-15 09:30:00')
            """
        )

        conn.commit()


@pytest.fixture()
def repository(tmp_path) -> RelatoriosRepository:
    db_path = tmp_path / "database.db"
    _criar_banco_seed(db_path)
    return RelatoriosRepository(str(db_path))


class TestRelatoriosRepository:
    def test_obter_totais_periodo_separa_kg_de_metros(self, repository: RelatoriosRepository):
        totais = repository.obter_totais_periodo(data_inicio="2026-07-01", data_fim="2026-07-31")

        assert totais["kg_gasto_total"] == pytest.approx(40)
        assert totais["m_gasto_total"] == pytest.approx(15)
        assert totais["debrum_kg_total"] == pytest.approx(2.0)  # 2000g / 1000
        assert totais["distribution_run_kg_count"] == 1
        assert totais["distribution_run_m_count"] == 1
        assert totais["debrum_run_count"] == 1

    def test_obter_totais_periodo_ignora_fora_do_intervalo(self, repository: RelatoriosRepository):
        totais = repository.obter_totais_periodo(data_inicio="2026-07-01", data_fim="2026-07-31")

        # A distribuição de 999kg em 2026-06-01 não deve entrar no total de julho.
        assert totais["kg_gasto_total"] < 999

    def test_obter_totais_sem_filtro_soma_tudo(self, repository: RelatoriosRepository):
        totais = repository.obter_totais_periodo()

        assert totais["kg_gasto_total"] == pytest.approx(40 + 999)
        assert totais["distribution_run_kg_count"] == 2

    def test_listar_consumo_por_tecido_periodo(self, repository: RelatoriosRepository):
        itens = repository.listar_consumo_por_tecido_periodo(
            data_inicio="2026-07-01", data_fim="2026-07-31"
        )

        por_tecido = {item["fabric_name_normalized"]: item for item in itens}
        assert por_tecido["malha azul"]["calculation_mode"] == "weight"
        assert por_tecido["malha azul"]["used_total"] == pytest.approx(40)
        assert por_tecido["sarja verde"]["calculation_mode"] == "length"
        assert por_tecido["sarja verde"]["used_total"] == pytest.approx(15)

    def test_listar_lancamentos_periodo_inclui_distribuicao_e_debrum(
        self, repository: RelatoriosRepository
    ):
        lancamentos = repository.listar_lancamentos_periodo(
            data_inicio="2026-07-01", data_fim="2026-07-31"
        )

        origens = {item["origem"] for item in lancamentos}
        assert origens == {"distribuicao", "debrum"}
        assert len(lancamentos) == 3  # 2 distribuicao (jul) + 1 debrum

        debrum_item = next(item for item in lancamentos if item["origem"] == "debrum")
        assert debrum_item["quantidade"] == pytest.approx(2.0)
