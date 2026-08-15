"""Testes unitários para as policies de consumo (Malha/Tecido).

Run: pytest test_consumption_policy.py -v
"""

import pytest

from services.consumption_policy import (
    MEIA_MALHA_MARGEM_FINAL_M_PECA,
    LengthConsumptionPolicy,
    WeightConsumptionPolicy,
    get_consumption_policy,
)


class TestLengthConsumptionPolicy:
    """Modo Tecido (calculation_mode='length') — consumo em metros."""

    def test_margem_final_aprovada_e_1cm_por_peca(self):
        assert MEIA_MALHA_MARGEM_FINAL_M_PECA == pytest.approx(0.01)

    def test_calculate_risk_metrics_aplica_margem_de_1cm(self):
        policy = LengthConsumptionPolicy()

        metrics = policy.calculate_risk_metrics(total_length_cm=1000, total_pieces=100)

        assert metrics.average_without_margin == pytest.approx(0.1)
        assert metrics.average_piece_consumption == pytest.approx(0.11)
        assert metrics.final_margin_per_piece == pytest.approx(0.01)

    def test_get_consumption_policy_retorna_length_policy(self):
        assert isinstance(get_consumption_policy("length"), LengthConsumptionPolicy)

    def test_extra_piece_consumption_zero_nao_afeta_a_media(self):
        """Sem viés integrado (default), o resultado é idêntico ao de antes desta feature."""
        policy = LengthConsumptionPolicy()

        metrics = policy.calculate_risk_metrics(total_length_cm=1000, total_pieces=100)

        assert metrics.average_piece_consumption == pytest.approx(0.11)

    def test_extra_piece_consumption_soma_metragem_do_vies_na_media(self):
        policy = LengthConsumptionPolicy()

        metrics = policy.calculate_risk_metrics(
            total_length_cm=1000, total_pieces=100, extra_piece_consumption=1.0
        )

        # 0,1 (sem margem) + 0,01 (margem) + 1,0 (viés) = 1,11
        assert metrics.average_without_margin == pytest.approx(0.1)
        assert metrics.average_piece_consumption == pytest.approx(1.11)


class TestWeightConsumptionPolicy:
    """Modo Malha (calculation_mode='weight') — margem própria de +1g, não afetada."""

    def test_calculate_risk_metrics_mantem_margem_de_1g(self):
        policy = WeightConsumptionPolicy()

        metrics = policy.calculate_risk_metrics(
            total_length_cm=1000, total_pieces=100, gramatura_metro=200
        )

        assert metrics.final_margin_per_piece == pytest.approx(1.0)

    def test_get_consumption_policy_retorna_weight_policy_por_padrao(self):
        assert isinstance(get_consumption_policy(None), WeightConsumptionPolicy)
        assert isinstance(get_consumption_policy("weight"), WeightConsumptionPolicy)
