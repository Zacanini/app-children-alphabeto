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
        assert resultado["metragem_total_vies_m"] is None
        assert resultado["metragem_por_peca_vies_m"] is None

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
        assert resultado["metragem_total_vies_m"] is None
        assert resultado["metragem_por_peca_vies_m"] is None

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


class TestDebrumVies:
    """Valida o cálculo de Viés (corte enviesado — domínio próprio, sem peso).

    No Viés, `largura_placa_m` armazena o comprimento da placa enviesada e
    `comprimento_vies_peca_m` o comprimento de viés necessário por peça.
    """

    def _dados_base(self, **overrides) -> DebrumRunCreate:
        campos = dict(
            tipo_debrum="vies",
            altura_placa_m=1.15,
            largura_vies_m=0.05,
            largura_placa_m=1.60,          # comprimento da placa enviesada
            comprimento_vies_peca_m=0.40,  # comprimento de viés por peça
            total_pecas=600,
        )
        campos.update(overrides)
        return DebrumRunCreate(**campos)

    def test_rendimento_basico(self):
        resultado = calcular_debrum(self._dados_base())

        assert resultado["tipo_debrum"] == "vies"
        # tiras = floor(1,15 / 0,05) = 23; peças/tira = floor(1,60 / 0,40) = 4
        assert resultado["tiras_por_placa"] == 23
        assert resultado["pecas_por_tira"] == 4
        assert resultado["pecas_por_placa"] == 92

    def test_floor_descarta_sobra_de_tira_e_peca(self):
        resultado = calcular_debrum(
            self._dados_base(largura_vies_m=0.042, largura_placa_m=1.50, comprimento_vies_peca_m=0.45)
        )

        # 1,15/0,042 = 27,38 → 27; 1,50/0,45 = 3,33 → 3
        assert resultado["tiras_por_placa"] == 27
        assert resultado["pecas_por_tira"] == 3
        assert resultado["pecas_por_placa"] == 81

    def test_tolerancia_nao_perde_unidade_em_divisao_quase_exata(self):
        resultado = calcular_debrum(self._dados_base(largura_vies_m=0.023))

        # 1,15/0,023 = 50 exato em aritmética real; float chega a ~50±5e-15.
        assert resultado["tiras_por_placa"] == 50

    def test_placas_e_producao(self):
        resultado = calcular_debrum(self._dados_base())

        # 600/92 = 6,52... → meia placa: fração 0,52 > 0,5 → 7 placas
        assert resultado["placas_necessarias"] == pytest.approx(600 / 92)
        assert resultado["placas_para_consumo"] == 7
        assert resultado["pecas_produzidas_exatas"] == pytest.approx(599.84)  # 6,52 × 92
        assert resultado["pecas_produzidas_sugeridas"] == 644  # 7 × 92

    def test_meia_placa_para_lote_pequeno(self):
        resultado = calcular_debrum(self._dados_base(total_pecas=40))

        # 40/92 = 0,43 → fração ≤ 0,5 → 0,5 placa
        assert resultado["placas_para_consumo"] == 0.5

    def test_gramatura_enviada_e_ignorada(self):
        resultado = calcular_debrum(
            self._dados_base(gramatura_linear_g_m=300, gramatura_vies_g_m2=300)
        )

        assert resultado["gramatura_linear_g_m"] is None
        assert resultado["peso_placa_real_g"] is None
        assert resultado["peso_unitario_tecnico_g"] is None
        assert resultado["peso_total_placas_g"] is None
        assert resultado["gramatura_por_peca_g"] is None

    def test_altura_real_e_a_propria_altura_operacional(self):
        resultado = calcular_debrum(self._dados_base())

        assert resultado["altura_placa_real_m"] == pytest.approx(1.15)

    def test_nenhuma_peca_cabe_gera_erro(self):
        with pytest.raises(ValueError):
            calcular_debrum(self._dados_base(largura_vies_m=2.0))

    def test_metragem_total_bate_com_exemplo_validado_pelo_cliente(self):
        """Exemplo validado com Felipe/Alphabeto: 2 placas × 2 + 3 = 7 metros."""
        # 180/92 = 1,956... → meia placa: fração 0,956 > 0,5 → 2 placas
        resultado = calcular_debrum(self._dados_base(total_pecas=180))

        assert resultado["placas_para_consumo"] == 2
        assert resultado["metragem_total_vies_m"] == pytest.approx(7.0)

    def test_metragem_por_peca_usa_quatro_casas_decimais(self):
        resultado = calcular_debrum(self._dados_base(total_pecas=600))

        # 600/92 = 6,52... → 7 placas → 7×2+3 = 17m
        assert resultado["metragem_total_vies_m"] == pytest.approx(17.0)
        # Metragem por peça = comprimento da placa ÷ peças por placa = 2/92
        assert resultado["metragem_por_peca_vies_m"] == pytest.approx(0.0217, abs=1e-4)

    def test_metragem_por_peca_nao_depende_do_tamanho_do_lote(self):
        """Valor técnico: 2 m ÷ peças por placa, independente da demanda.

        Regra corrigida com o cliente (reunião 15/08/2026): antes era
        metragem_total ÷ total_pecas, o que fazia o valor variar com o lote.
        """
        lote_pequeno = calcular_debrum(self._dados_base(total_pecas=40))
        lote_grande = calcular_debrum(self._dados_base(total_pecas=6000))

        assert lote_pequeno["pecas_por_placa"] == 92
        esperado = pytest.approx(2 / 92, abs=1e-4)
        assert lote_pequeno["metragem_por_peca_vies_m"] == esperado
        assert lote_grande["metragem_por_peca_vies_m"] == esperado
        # A metragem TOTAL continua acompanhando o lote.
        assert lote_grande["metragem_total_vies_m"] > lote_pequeno["metragem_total_vies_m"]

    def test_metragem_por_peca_bate_com_o_print_do_cliente(self):
        """35 tiras × 3 = 105 peças/placa → 2/105 = 0,019 m/peça."""
        resultado = calcular_debrum(
            self._dados_base(largura_vies_m=0.032, largura_placa_m=1.65, comprimento_vies_peca_m=0.50)
        )

        assert resultado["pecas_por_placa"] == 105
        assert resultado["metragem_por_peca_vies_m"] == pytest.approx(0.0190, abs=1e-4)


def _fio_reto(total_pecas, largura_tecido_m=1.60, largura_tira_m=0.032, comprimento_tira_m=0.50, **extra):
    """Entrada canônica do Fio Reto (exemplo da folha: 1,60 / 3,2 cm / 0,50 m)."""
    return DebrumRunCreate(
        tipo_debrum="fio_reto",
        altura_placa_m=largura_tecido_m,
        largura_vies_m=largura_tira_m,
        comprimento_vies_peca_m=comprimento_tira_m,
        total_pecas=total_pecas,
        **extra,
    )


class TestFioReto:
    """Fio Reto: divisor é a largura do tecido e o comprimento vem da demanda."""

    def test_reproduz_o_exemplo_da_folha(self):
        """1,60 / 0,032 = 50 tiras por fileira; 150 peças fecham 3 fileiras."""
        resultado = calcular_debrum(_fio_reto(150))

        assert resultado["tipo_debrum"] == "fio_reto"
        assert resultado["tiras_por_placa"] == 50            # tiras por fileira
        assert resultado["pecas_por_tira"] == 3              # fileiras
        assert resultado["pecas_por_placa"] == 150           # total de tiras
        # 3 x 0,50 = 1,50 de comprimento util + 0,10 de margem
        assert resultado["largura_placa_m"] == pytest.approx(1.60)
        assert resultado["metragem_total_vies_m"] == pytest.approx(1.60)
        assert resultado["metragem_por_peca_vies_m"] == pytest.approx(0.01)

    def test_lote_que_nao_fecha_fileira_arredonda_para_cima(self):
        """140 peças ainda ocupam 3 fileiras e produzem 150 tiras."""
        resultado = calcular_debrum(_fio_reto(140))

        assert resultado["pecas_por_tira"] == 3
        assert resultado["pecas_por_placa"] == 150
        assert resultado["pecas_produzidas_sugeridas"] == 150
        assert resultado["largura_placa_m"] == pytest.approx(1.60)

    def test_lote_menor_que_uma_fileira_usa_uma_fileira(self):
        resultado = calcular_debrum(_fio_reto(20))

        assert resultado["pecas_por_tira"] == 1
        assert resultado["pecas_por_placa"] == 50
        # 1 x 0,50 + 0,10
        assert resultado["largura_placa_m"] == pytest.approx(0.60)
        assert resultado["metragem_total_vies_m"] == pytest.approx(0.60)

    def test_nao_calcula_peso_mesmo_com_gramatura_informada(self):
        resultado = calcular_debrum(_fio_reto(150, gramatura_linear_g_m=300))

        assert resultado["gramatura_linear_g_m"] is None
        assert resultado["peso_placa_real_g"] is None
        assert resultado["peso_unitario_tecnico_g"] is None
        assert resultado["peso_total_placas_g"] is None
        assert resultado["gramatura_por_peca_g"] is None
        # Coluna NOT NULL: recebe a propria largura do tecido informada.
        assert resultado["altura_placa_real_m"] == pytest.approx(1.60)

    def test_regra_da_meia_placa_nao_interfere(self):
        """O corte é uma peça contínua: sempre 1 placa, sem meia placa."""
        for total in (20, 140, 150, 999):
            resultado = calcular_debrum(_fio_reto(total))
            assert resultado["placas_necessarias"] == 1.0
            assert resultado["placas_para_consumo"] == 1.0
            assert resultado["pecas_produzidas_exatas"] == resultado["pecas_por_placa"]

    def test_metragem_por_peca_e_tecnica_e_independe_do_lote(self):
        """Mesmo corte, lotes diferentes: o valor unitário não muda."""
        pequeno = calcular_debrum(_fio_reto(20))
        grande = calcular_debrum(_fio_reto(1000))

        assert pequeno["metragem_por_peca_vies_m"] == grande["metragem_por_peca_vies_m"]

    def test_metragem_por_peca_fecha_com_o_comprimento_util(self):
        """total_tiras x metragem_por_peca = comprimento util (sem a margem)."""
        resultado = calcular_debrum(_fio_reto(150))

        comprimento_util = resultado["largura_placa_m"] - 0.10
        assert resultado["pecas_por_placa"] * resultado["metragem_por_peca_vies_m"] == pytest.approx(
            comprimento_util
        )

    def test_largura_placa_e_ignorada_quando_enviada(self):
        """O comprimento é sempre derivado, nunca aceito do cliente."""
        dados = _fio_reto(150)
        dados.largura_placa_m = 99.0

        resultado = calcular_debrum(dados)

        assert resultado["largura_placa_m"] == pytest.approx(1.60)

    def test_exige_total_de_pecas(self):
        dados = _fio_reto(None)

        with pytest.raises(ValueError, match="Total de peças"):
            calcular_debrum(dados)

    def test_tira_mais_larga_que_o_tecido_gera_erro(self):
        dados = _fio_reto(150, largura_tecido_m=0.02, largura_tira_m=0.032)

        with pytest.raises(ValueError, match="nenhuma peça cabe"):
            calcular_debrum(dados)


class TestLarguraPlacaObrigatoria:
    """Só o Fio Reto deriva o comprimento; os outros tipos continuam exigindo."""

    @pytest.mark.parametrize("tipo", ["aberto", "ribana", "vies"])
    def test_tipos_com_placa_exigem_largura(self, tipo):
        dados = DebrumRunCreate(
            tipo_debrum=tipo,
            altura_placa_m=1.15,
            largura_vies_m=0.032,
            comprimento_vies_peca_m=0.50,
            total_pecas=600,
        )

        with pytest.raises(ValueError, match="placa deve ser informado"):
            calcular_debrum(dados)

    def test_tipos_com_placa_devolvem_a_largura_informada(self):
        dados = DebrumRunCreate(
            altura_placa_m=1.15,
            largura_placa_m=1.65,
            largura_vies_m=0.032,
            comprimento_vies_peca_m=0.50,
            total_pecas=600,
        )

        assert calcular_debrum(dados)["largura_placa_m"] == pytest.approx(1.65)


class TestDespachoTipoDebrum:
    """O despacho por tipo rejeita valores desconhecidos (sem fallback mudo)."""

    def test_tipo_desconhecido_gera_erro(self):
        dados = DebrumRunCreate(
            tipo_debrum="qualquer",
            altura_placa_m=1.15,
            largura_placa_m=1.65,
            largura_vies_m=0.032,
            comprimento_vies_peca_m=0.50,
            total_pecas=600,
        )

        with pytest.raises(ValueError, match="desconhecido"):
            calcular_debrum(dados)

    def test_tipo_vazio_continua_caindo_em_aberto(self):
        dados = DebrumRunCreate(
            tipo_debrum="",
            altura_placa_m=1.15,
            largura_placa_m=1.65,
            largura_vies_m=0.032,
            comprimento_vies_peca_m=0.50,
            total_pecas=600,
        )

        resultado = calcular_debrum(dados)

        assert resultado["tipo_debrum"] == "aberto"