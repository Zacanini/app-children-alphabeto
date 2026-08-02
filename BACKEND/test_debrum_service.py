"""Testes unitários para o serviço de Debrum/Viés.

Run: pytest test_debrum_service.py -v
"""

import pytest

from models.debrum import DebrumRunCreate
from services.debrum_service import calcular_debrum
from utils.placas import arredondar_placas_meia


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
        # 15/102 = 0,147 placas → regra da meia placa fecha em 0,5 (antes: 1
        # placa inteira). O rateio do lote cai pela metade: 202,5 / 15 = 13,5.
        assert resultado["placas_para_consumo"] == 0.5
        assert resultado["gramatura_por_peca_g"] == pytest.approx(13.5)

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


class TestArredondamentoMeiaPlaca:
    """Regra da meia placa (reunião 16/07/2026): fração ≤ 0,5 sobe para 0,5;
    fração > 0,5 sobe para o inteiro seguinte."""

    @pytest.mark.parametrize(
        "entrada, esperado",
        [
            (5.0, 5.0),
            (5.2, 5.5),
            (5.5, 5.5),
            (5.7, 6.0),
            (0.3, 0.5),
            (0.0, 0.0),
            (6.0000000001, 6.0),  # ruído de float não deve subir meia placa
        ],
    )
    def test_arredondar_placas_meia(self, entrada, esperado):
        assert arredondar_placas_meia(entrada) == esperado

    def test_consumo_usa_meia_placa_quando_fracao_baixa(self):
        """105 peças/placa e 130 peças → 1,24 placas → fecha em 1,5 (não 2)."""
        dados = DebrumRunCreate(
            altura_placa_m=1.15,
            largura_placa_m=1.65,
            largura_vies_m=0.032,
            comprimento_vies_peca_m=0.50,
            total_pecas=130,
            gramatura_linear_g_m=300,
        )

        resultado = calcular_debrum(dados)

        assert resultado["pecas_por_placa"] == 105
        assert resultado["placas_para_consumo"] == 1.5
        # 1,5 placas × 105 = 157,5 → trunca para 157 peças sugeridas
        assert resultado["pecas_produzidas_sugeridas"] == 157
        # peso acompanha a meia placa: 1,5 × 405 g
        assert resultado["peso_total_placas_g"] == pytest.approx(607.5)

    def test_consumo_sobe_inteiro_quando_fracao_alta(self):
        """600 peças → 5,71 placas → fração > 0,5 fecha em 6 (comportamento anterior)."""
        dados = DebrumRunCreate(
            altura_placa_m=1.15,
            largura_placa_m=1.65,
            largura_vies_m=0.032,
            comprimento_vies_peca_m=0.50,
            total_pecas=600,
        )

        resultado = calcular_debrum(dados)

        assert resultado["placas_para_consumo"] == 6
        assert resultado["pecas_produzidas_sugeridas"] == 630


class TestDebrumRibana:
    """Valida o cálculo de Debrum Ribana (tecido tubular, sem peças por tira)."""

    def test_reproduz_a_folha_de_referencia_da_alphabeto(self):
        """Números da foto: 1,15 / 0,042 / 1,60 / 0,48 → 27 tiras, 90 peças/placa."""
        dados = DebrumRunCreate(
            tipo_debrum="ribana",
            altura_placa_m=1.15,          # comprimento da placa
            largura_vies_m=0.042,         # largura do debrum
            largura_placa_m=1.60,         # largura da ribana
            comprimento_vies_peca_m=0.48,  # comprimento da tira de debrum
            total_pecas=600,
        )

        resultado = calcular_debrum(dados)

        assert resultado["tipo_debrum"] == "ribana"
        # tiras = floor(1,15 / 0,042) = floor(27,38) = 27
        assert resultado["tiras_por_placa"] == 27
        # Ribana não tem o conceito de peças por tira
        assert resultado["pecas_por_tira"] is None
        # peças/placa = floor(27 × 1,60 / 0,48) = floor(90,0) = 90
        assert resultado["pecas_por_placa"] == 90

    def test_peso_tecnico_usa_pecas_por_placa_da_ribana(self):
        """O pipeline de peso é o mesmo do Aberto, a partir de pecas_por_placa.

        Ribana usa a altura real de consumo padrão de 1,30 m quando não informada
        explicitamente (Aberto continua em 1,35 m — ver test_default_aberto_*).
        """
        dados = DebrumRunCreate(
            tipo_debrum="ribana",
            altura_placa_m=1.15,
            largura_vies_m=0.042,
            largura_placa_m=1.60,
            comprimento_vies_peca_m=0.48,
            total_pecas=600,
            gramatura_linear_g_m=300,
        )

        resultado = calcular_debrum(dados)

        assert resultado["altura_placa_real_m"] == pytest.approx(1.30)
        assert resultado["peso_placa_real_g"] == pytest.approx(390)  # 1,30 × 300
        assert resultado["peso_unitario_tecnico_g"] == pytest.approx(4.33)  # 390 / 90

    def test_default_aberto_preserva_comportamento_atual(self):
        """Sem tipo_debrum, o cálculo segue como Aberto (retrocompatibilidade)."""
        dados = DebrumRunCreate(
            altura_placa_m=1.15,
            largura_placa_m=1.65,
            largura_vies_m=0.032,
            comprimento_vies_peca_m=0.50,
            total_pecas=600,
        )

        resultado = calcular_debrum(dados)

        assert resultado["tipo_debrum"] == "aberto"
        assert resultado["pecas_por_tira"] == 3