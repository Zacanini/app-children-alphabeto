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
        assert resultado["placas_para_consumo"] == 6
        assert resultado["pecas_produzidas_exatas"] == pytest.approx(599.55)
        assert resultado["pecas_produzidas_sugeridas"] == 630
        assert resultado["altura_placa_real_m"] == pytest.approx(1.35)
        assert resultado["peso_placa_real_g"] is None
        assert resultado["peso_unitario_tecnico_g"] is None
        assert resultado["peso_total_placas_g"] is None
        assert resultado["gramatura_por_peca_g"] is None

    def test_calcula_gramatura_opcional_por_peca(self):
        """Usa placa inteira e altura real de consumo para pesar o debrum."""
        dados = DebrumRunCreate(
            altura_placa_m=1.15,
            altura_placa_real_m=1.35,
            largura_placa_m=1.65,
            largura_vies_m=0.032,
            comprimento_vies_peca_m=0.50,
            total_pecas=600,
            gramatura_linear_g_m=300,
        )

        resultado = calcular_debrum(dados)

        assert resultado["placas_para_consumo"] == 6
        assert resultado["peso_placa_real_g"] == pytest.approx(405)
        assert resultado["peso_unitario_tecnico_g"] == pytest.approx(3.86)
        assert resultado["peso_total_placas_g"] == pytest.approx(2430)
        assert resultado["gramatura_por_peca_g"] == pytest.approx(4.05)

    def test_peso_unitario_tecnico_nao_rateia_lote_pequeno(self):
        dados = DebrumRunCreate(
            altura_placa_m=1.15,
            altura_placa_real_m=1.35,
            largura_placa_m=1.60,
            largura_vies_m=0.033,
            comprimento_vies_peca_m=0.50,
            total_pecas=15,
            gramatura_linear_g_m=300,
        )

        resultado = calcular_debrum(dados)

        assert resultado["tiras_por_placa"] == 34
        assert resultado["pecas_por_tira"] == 3
        assert resultado["pecas_por_placa"] == 102
        assert resultado["peso_placa_real_g"] == pytest.approx(405)
        assert resultado["peso_unitario_tecnico_g"] == pytest.approx(3.97)
        assert resultado["gramatura_por_peca_g"] == pytest.approx(27)

    def test_nao_perde_peca_por_erro_de_ponto_flutuante_em_divisao_exata(self):
        """Evita que 1.65 / 0.55 vire 2 por erro binário de precisão."""
        dados = DebrumRunCreate(
            altura_placa_m=1.10,
            largura_placa_m=1.65,
            largura_vies_m=0.55,
            comprimento_vies_peca_m=0.55,
            total_pecas=10,
        )

        resultado = calcular_debrum(dados)

        assert resultado["tiras_por_placa"] == 2
        assert resultado["pecas_por_tira"] == 3
        assert resultado["pecas_por_placa"] == 6

    def test_aceita_gramatura_linear_em_kg_por_metro(self):
        """Permite informar 0,300 kg/m e normaliza para 300 g/m."""
        dados = DebrumRunCreate(
            altura_placa_m=1.15,
            largura_placa_m=1.65,
            largura_vies_m=0.032,
            comprimento_vies_peca_m=0.50,
            total_pecas=600,
            gramatura_linear_g_m=0.300,
        )

        resultado = calcular_debrum(dados)

        assert resultado["gramatura_linear_g_m"] == pytest.approx(300)
        assert resultado["peso_total_placas_g"] == pytest.approx(2430)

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