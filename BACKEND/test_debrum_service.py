"""Testes unitários para o serviço de Debrum/Viés.

Run: pytest test_debrum_service.py -v
"""

import pytest

from models.debrum import DebrumRunCreate
from services.debrum_service import calcular_debrum


class TestDebrumService:
    """Valida o fluxo operacional real usado no cálculo de debrum."""

    def test_reproduz_o_exemplo_real_da_folha(self):
        """Garante a ordem e os arredondamentos do método operacional."""
        dados = DebrumRunCreate(
            altura_placa_m=1.15,
            largura_placa_m=1.65,
            largura_vies_m=0.032,
            comprimento_vies_peca_m=0.50,
            total_pecas=600,
        )

        resultado = calcular_debrum(dados)

        assert resultado["tiras_por_placa"] == 35
        assert resultado["pecas_por_tira"] == 3
        assert resultado["pecas_por_placa"] == 105
        assert resultado["placas_necessarias"] == pytest.approx(600 / 105)
        assert resultado["pecas_produzidas_exatas"] == pytest.approx(599.55)
        assert resultado["pecas_produzidas_sugeridas"] == 630
        assert resultado["gramatura_por_peca_g"] is None

    def test_calcula_gramatura_opcional_por_peca(self):
        """Mantém a gramatura opcional coerente com o cálculo em metros."""
        dados = DebrumRunCreate(
            altura_placa_m=1.15,
            largura_placa_m=1.65,
            largura_vies_m=0.032,
            comprimento_vies_peca_m=0.50,
            total_pecas=600,
            gramatura_vies_g_m2=180,
        )

        resultado = calcular_debrum(dados)

        assert resultado["gramatura_por_peca_g"] == pytest.approx(2.88)

    def test_falha_quando_nenhuma_peca_cabe_na_placa(self):
        """Evita salvar configurações operacionais impossíveis."""
        dados = DebrumRunCreate(
            altura_placa_m=1.15,
            largura_placa_m=1.65,
            largura_vies_m=2.0,
            comprimento_vies_peca_m=2.0,
            total_pecas=600,
        )

        with pytest.raises(ValueError, match="nenhuma peça cabe em uma placa"):
            calcular_debrum(dados)