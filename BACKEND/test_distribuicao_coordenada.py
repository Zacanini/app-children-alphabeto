"""Testes da distribuicao coordenada (N referencias dividindo o mesmo tecido).

Run: pytest test_distribuicao_coordenada.py -v
"""

import asyncio
from datetime import datetime
from typing import Dict, List

import pytest

from models.distribuicao import DistribuicaoCoordenadaRequest, DistribuicaoRequest
from models.risco_corte import (
    CalculoIntermediario,
    DistribuicaoTamanho,
    MedidaPagina,
    RiscoCorteConjuntoItem,
    RiscoCorteConjuntoResponse,
    RiscoCorteResponse,
)
from services.distribuicao_coordenada_service import (
    MAX_RODADAS,
    DistribuicaoCoordenadaService,
)
from services.distribuicao_service import DistribuicaoService


# Grade natural do risco: 2 pecas do tam 2, 2 do tam 4, 1 do tam 6 por "rodada"
# completa de paginas. Pedir um multiplo exato disso mantem o mix do risco, que
# e o cenario onde a margem de seguranca da media fica visivel isolada.
DEMANDA = {"2": 40, "4": 40, "6": 20}

# Numeros derivados do fixture abaixo, conferidos na mao:
#   comp_arred por pagina = ceil(100) + 3 = 103 cm; 3 paginas = 309 cm
#   peso total = 309/100 * 200/1000 = 0.618 kg  para 5 pecas
#   media sem margem = 123.6 g/peca  ->  media final = int(123.6) + 1 = 124 g/peca
#   plano real de DEMANDA (100 pecas) = 60 chapas x 1.03 m x 200 g/m = 12.36 kg
#   estimativa pela media = 100 x 124 / 1000 = 12.40 kg
CUSTO_REAL_GRADE_CHEIA = 12.36
CUSTO_ESTIMADO_GRADE_CHEIA = 12.40
MEDIA_PECA_G = 124.0


def _medida(pagina: int, tamanho: str, quantidade: int) -> MedidaPagina:
    return MedidaPagina(
        pagina=pagina,
        M=f"MOD.{pagina:03d}",
        modelo_base="MOD",
        COMPRIMENTO=100,
        LARGURA=150,
        N=quantidade,
        grades=[{"tamanho": tamanho, "quantidade": quantidade}],
        T=tamanho,
        P=quantidade,
    )


def _risco(risco_id: int, calculation_mode: str = "weight") -> RiscoCorteResponse:
    medidas = [_medida(1, "2", 2), _medida(2, "4", 2), _medida(3, "6", 1)]
    total_pecas = sum(m.P for m in medidas)
    gramatura_metro = 0.0 if calculation_mode == "length" else 200.0
    media = 0.5 if calculation_mode == "length" else MEDIA_PECA_G

    return RiscoCorteResponse(
        id=risco_id,
        nome_arquivo=f"REF-{risco_id}.pdf",
        gramatura_metro=gramatura_metro,
        calculation_mode=calculation_mode,
        medidas_por_pagina=medidas,
        distribuicao_tamanhos=[
            DistribuicaoTamanho(tamanho="2", quantidade=2, percentual=40.0),
            DistribuicaoTamanho(tamanho="4", quantidade=2, percentual=40.0),
            DistribuicaoTamanho(tamanho="6", quantidade=1, percentual=20.0),
        ],
        data_criacao=datetime.now(),
        largura_total_cm=309.0,
        peso_total_kg=0.618,
        quantidade_total_pecas=total_pecas,
        peso_medio_gramas_peca=media,
        calculos_intermediarios=CalculoIntermediario(
            largura_total_cm=309.0,
            peso_total_kg=0.618,
            quantidade_total_pecas=total_pecas,
            peso_medio_sem_seguranca=media,
            peso_medio_final=media,
            calculation_mode=calculation_mode,
        ),
    )


class FakeRiskCutRepository:
    def __init__(self, riscos: List[RiscoCorteResponse]) -> None:
        self.por_id = {r.id: r for r in riscos}

    def buscar_por_id(self, risco_id: int):
        return self.por_id.get(risco_id)


class FakeConjuntoRepository:
    def __init__(self, conjunto: RiscoCorteConjuntoResponse) -> None:
        self.conjunto = conjunto

    def buscar_por_id(self, conjunto_id: int):
        return self.conjunto if conjunto_id == self.conjunto.id else None


def _montar(n_referencias: int = 4, calculation_mode: str = "weight"):
    """Monta servico coordenado com N referencias identicas."""
    riscos = [_risco(i, calculation_mode) for i in range(1, n_referencias + 1)]
    conjunto = RiscoCorteConjuntoResponse(
        id=99,
        nome="Coordenado Teste",
        data_criacao=datetime.now(),
        calculation_mode=calculation_mode,
        resource_unit="m" if calculation_mode == "length" else "kg",
        gramatura_metro=riscos[0].gramatura_metro,
        quantidade_referencias=len(riscos),
        referencias=[
            RiscoCorteConjuntoItem(
                risk_cut_id=r.id,
                display_order=i,
                nome_arquivo=r.nome_arquivo,
                quantidade_total_pecas=r.quantidade_total_pecas,
                peso_medio_gramas_peca=r.peso_medio_gramas_peca,
                average_unit="m/peca" if calculation_mode == "length" else "g/peca",
            )
            for i, r in enumerate(riscos, start=1)
        ],
    )

    return DistribuicaoCoordenadaService(
        distribuicao_service=DistribuicaoService(repository=FakeRiskCutRepository(riscos)),
        conjunto_repository=FakeConjuntoRepository(conjunto),
    )


def _calcular(disponivel: float, n_referencias: int = 4, calculation_mode: str = "weight"):
    servico = _montar(n_referencias, calculation_mode)
    demandas: Dict[int, Dict[str, int]] = {
        i: dict(DEMANDA) for i in range(1, n_referencias + 1)
    }
    return asyncio.run(
        servico.calcular(
            DistribuicaoCoordenadaRequest(
                risk_cut_set_id=99,
                kg_disponivel=disponivel,
                demandas=demandas,
            )
        )
    )


class TestPremissasDoFixture:
    """Ancora os numeros do fixture. Se o motor mudar, estes testes avisam primeiro."""

    def test_custo_real_e_estimativa_da_grade_cheia(self):
        servico = DistribuicaoService(repository=FakeRiskCutRepository([_risco(1)]))
        resultado = asyncio.run(
            servico.calcular_distribuicao(
                DistribuicaoRequest(
                    risco_corte_id=1,
                    kg_disponivel=1000.0,
                    demanda_tamanhos=dict(DEMANDA),
                )
            )
        )

        assert resultado.kg_gasto == pytest.approx(CUSTO_REAL_GRADE_CHEIA, abs=0.01)
        # A margem de +1 g/peca faz a estimativa ficar ACIMA do custo real.
        assert CUSTO_ESTIMADO_GRADE_CHEIA > CUSTO_REAL_GRADE_CHEIA


class TestRamoCabe:
    def test_material_folgado_entrega_as_grades_cheias(self):
        resultado = _calcular(disponivel=100.0)

        assert resultado.coube_direto is True
        assert resultado.total_rodadas == 0
        assert len(resultado.referencias) == 4
        for referencia in resultado.referencias:
            assert referencia.fechou_grade is True
            assert referencia.resultado.producao_plano_corte == DEMANDA

    def test_sobra_do_conjunto_nao_e_a_soma_das_sobras_individuais(self):
        """
        No ramo "cabe" cada referencia enxerga o pool inteiro, entao o
        kg_sobrando individual dela nao tem significado. So o conjunto sabe.
        """
        resultado = _calcular(disponivel=100.0)

        soma_sobras_individuais = sum(
            r.resultado.kg_sobrando for r in resultado.referencias
        )
        assert resultado.sobrando == pytest.approx(
            100.0 - resultado.consumo_total, abs=0.01
        )
        assert soma_sobras_individuais > resultado.sobrando


class TestRessalva1:
    """O teste que justifica a feature: medir em vez de estimar."""

    def test_estimativa_diz_que_nao_cabe_mas_o_plano_real_cabe(self):
        # Entre a soma das estimativas (49.60) e a soma dos custos reais (49.44).
        disponivel = 49.50
        assert CUSTO_REAL_GRADE_CHEIA * 4 < disponivel < CUSTO_ESTIMADO_GRADE_CHEIA * 4

        resultado = _calcular(disponivel=disponivel)

        # Decidiu pelo plano real: entrega as 4 grades cheias, sem ratear.
        assert resultado.coube_direto is True
        assert resultado.total_rodadas == 0
        for referencia in resultado.referencias:
            assert referencia.resultado.producao_plano_corte == DEMANDA

        # E avisa que a conta pela media discordava.
        assert resultado.estimativa_divergiu is True
        assert resultado.consumo_estimado_pela_media > disponivel
        assert resultado.consumo_real_medido <= disponivel
        assert any("ATENCAO" in m and "media" in m for m in resultado.mensagens)

    def test_consumo_real_medido_e_sempre_o_da_grade_cheia(self):
        """
        Mesmo com material curto — quando a medição volta truncada porque o pool
        nao comporta nem a grade cheia de uma referencia — o numero publicado
        precisa continuar sendo o custo da GRADE CHEIA, que e o que o rotulo diz.
        """
        esperado = CUSTO_REAL_GRADE_CHEIA * 4

        for disponivel in (10.0, 25.0, 49.0, 100.0):
            resultado = _calcular(disponivel=disponivel)
            assert resultado.consumo_real_medido == pytest.approx(esperado, abs=0.05), (
                f"com {disponivel} o consumo medido saiu "
                f"{resultado.consumo_real_medido}, esperado ~{esperado}"
            )

    def test_ambos_os_numeros_sao_publicados(self):
        """O operador precisa ver a conta dele e a do sistema lado a lado."""
        resultado = _calcular(disponivel=100.0)

        assert resultado.consumo_estimado_pela_media == pytest.approx(
            CUSTO_ESTIMADO_GRADE_CHEIA * 4, abs=0.01
        )
        assert resultado.consumo_real_medido == pytest.approx(
            CUSTO_REAL_GRADE_CHEIA * 4, abs=0.05
        )


class TestRamoNaoCabe:
    def test_rateio_e_igual_entre_as_referencias(self):
        resultado = _calcular(disponivel=30.0)

        assert resultado.coube_direto is False
        assert resultado.total_rodadas >= 1
        # 30 / 4 = 7.5 para cada, independentemente do numero de pecas.
        for referencia in resultado.referencias:
            assert referencia.fatia_recebida >= 7.5 - 0.01

    def test_nunca_estoura_o_material_disponivel(self):
        for disponivel in (5.0, 15.0, 30.0, 45.0, 49.0):
            resultado = _calcular(disponivel=disponivel)
            assert resultado.consumo_total <= disponivel + 1e-6, (
                f"estourou com {disponivel}: gastou {resultado.consumo_total}"
            )

    def test_producao_e_proporcional_ao_mix_de_cada_referencia(self):
        resultado = _calcular(disponivel=30.0)

        for referencia in resultado.referencias:
            produzido = referencia.resultado.producao_plano_corte
            assert sum(produzido.values()) > 0
            # Nenhum tamanho pode ficar zerado enquanto outro sai completo:
            # e exatamente a regressao que o Hamilton/Hare evita.
            assert all(qtd > 0 for qtd in produzido.values())


class TestRealocacaoDaSobra:
    def test_sobra_e_recolhida_de_todas_as_referencias(self):
        """
        Quem nao fechou tambem deixa residuo (parou por nao caber mais uma
        chapa). Somados, esses residuos podem valer uma chapa em alguem.
        """
        resultado = _calcular(disponivel=30.0)

        material_ocioso = resultado.disponivel_ajustado - resultado.consumo_total
        # A realocacao tem que ter espremido o pool: sobrar mais do que uma peca
        # media por referencia significaria que o residuo nao foi recolhido.
        assert material_ocioso < (MEDIA_PECA_G / 1000) * len(resultado.referencias) * 4

    def test_realocacao_nao_piora_a_producao(self):
        """Mais material nunca pode produzir menos."""
        anterior = 0
        for disponivel in (10.0, 20.0, 30.0, 40.0):
            resultado = _calcular(disponivel=disponivel)
            produzido = sum(
                sum(r.resultado.producao_plano_corte.values())
                for r in resultado.referencias
            )
            assert produzido >= anterior, f"producao caiu em {disponivel}"
            anterior = produzido


class TestTerminacao:
    def test_nunca_excede_o_limite_de_rodadas(self):
        for disponivel in (0.5, 1.0, 5.0, 12.0, 25.0, 49.0):
            resultado = _calcular(disponivel=disponivel)
            assert resultado.total_rodadas <= MAX_RODADAS

    def test_material_minusculo_termina_sem_travar(self):
        resultado = _calcular(disponivel=0.2)

        assert resultado.total_rodadas <= MAX_RODADAS
        assert resultado.consumo_total <= 0.2 + 1e-6


class TestParidadeComDistribuicaoNormal:
    """Um conjunto de 1 referencia tem que ser identico a distribuicao normal."""

    def test_plano_identico_ao_da_distribuicao_normal(self):
        disponivel = 100.0

        coordenada = _calcular(disponivel=disponivel, n_referencias=1)

        servico = DistribuicaoService(repository=FakeRiskCutRepository([_risco(1)]))
        normal = asyncio.run(
            servico.calcular_distribuicao(
                DistribuicaoRequest(
                    risco_corte_id=1,
                    kg_disponivel=disponivel,
                    demanda_tamanhos=dict(DEMANDA),
                )
            )
        )

        unica = coordenada.referencias[0].resultado
        assert unica.kg_gasto == pytest.approx(normal.kg_gasto)
        assert unica.total_chapas == normal.total_chapas
        assert unica.producao_plano_corte == normal.producao_plano_corte
        assert unica.distribuicao_final == normal.distribuicao_final


class TestModoLength:
    """A regra e a mesma nos dois modos — so a policy muda."""

    def test_malha_cabe_e_publica_unidade_correta(self):
        resultado = _calcular(disponivel=500.0, calculation_mode="length")

        assert resultado.resource_unit == "m"
        assert resultado.average_unit == "m/peca"
        assert resultado.coube_direto is True

    def test_malha_curta_rateia_igual(self):
        resultado = _calcular(disponivel=60.0, calculation_mode="length")

        assert resultado.coube_direto is False
        assert resultado.consumo_total <= 60.0 + 1e-6


class TestValidacoes:
    def test_conjunto_inexistente(self):
        servico = _montar()
        with pytest.raises(ValueError, match="nao encontrado"):
            asyncio.run(
                servico.calcular(
                    DistribuicaoCoordenadaRequest(
                        risk_cut_set_id=12345,
                        kg_disponivel=50.0,
                        demandas={1: dict(DEMANDA)},
                    )
                )
            )

    def test_grade_faltando_para_uma_referencia(self):
        servico = _montar()
        with pytest.raises(ValueError, match="Faltando"):
            asyncio.run(
                servico.calcular(
                    DistribuicaoCoordenadaRequest(
                        risk_cut_set_id=99,
                        kg_disponivel=50.0,
                        demandas={1: dict(DEMANDA), 2: dict(DEMANDA)},
                    )
                )
            )


# ============================================================================
# REGRESSAO: conjunto HETEROGENEO
# ============================================================================
# O fixture principal usa 4 referencias identicas, entao elas sempre fecham ou
# falham juntas — o caso assimetrico nunca acontecia e o bug abaixo passou.
#
# Cenario real do cliente (31/08/2026): um conjunto com uma referencia "leve"
# (9 g/peca, paginas de 9 pecas/chapa) e outras pesadas. A leve NUNCA fecha a
# grade, porque 67 pecas / 9 por chapa = 7,4 -> 7 chapas -> 63 pecas: falta 4
# por ARREDONDAMENTO DE CHAPA, nao por falta de material. Dar mais material nao
# muda nada, mas o loop a tratava como pendente e continuava doando o pool para
# ela — enquanto as que fechavam mantinham a fatia inteira reservada.
# Resultado: 276,40 kg alocados de um pool de 198,50 kg e 111% de aproveitamento.

DEMANDA_LEVE = {"M": 67, "G": 89, "GG": 98, "EX": 55}


def _risco_leve(risco_id: int) -> RiscoCorteResponse:
    """Paginas de 9 pecas/chapa: a grade nunca fecha exatamente."""
    medidas = [
        _medida(1, "M", 9),
        _medida(2, "G", 9),
        _medida(3, "GG", 9),
        _medida(4, "EX", 9),
    ]
    return RiscoCorteResponse(
        id=risco_id,
        nome_arquivo=f"LEVE-{risco_id}.pdf",
        gramatura_metro=200.0,
        calculation_mode="weight",
        medidas_por_pagina=medidas,
        distribuicao_tamanhos=[
            DistribuicaoTamanho(tamanho=t, quantidade=9, percentual=25.0)
            for t in ("M", "G", "GG", "EX")
        ],
        data_criacao=datetime.now(),
        largura_total_cm=412.0,
        peso_total_kg=0.824,
        quantidade_total_pecas=36,
        peso_medio_gramas_peca=9.0,
        calculos_intermediarios=CalculoIntermediario(
            largura_total_cm=412.0,
            peso_total_kg=0.824,
            quantidade_total_pecas=36,
            peso_medio_sem_seguranca=9.0,
            peso_medio_final=9.0,
            calculation_mode="weight",
        ),
    )


def _calcular_heterogeneo(disponivel: float):
    """1 referencia leve (nunca fecha por chapa) + 2 pesadas."""
    riscos = [_risco_leve(1), _risco(2), _risco(3)]
    conjunto = RiscoCorteConjuntoResponse(
        id=99,
        nome="Coordenado Heterogeneo",
        data_criacao=datetime.now(),
        calculation_mode="weight",
        resource_unit="kg",
        gramatura_metro=200.0,
        quantidade_referencias=len(riscos),
        referencias=[
            RiscoCorteConjuntoItem(
                risk_cut_id=r.id,
                display_order=i,
                nome_arquivo=r.nome_arquivo,
                quantidade_total_pecas=r.quantidade_total_pecas,
                peso_medio_gramas_peca=r.peso_medio_gramas_peca,
                average_unit="g/peca",
            )
            for i, r in enumerate(riscos, start=1)
        ],
    )
    servico = DistribuicaoCoordenadaService(
        distribuicao_service=DistribuicaoService(repository=FakeRiskCutRepository(riscos)),
        conjunto_repository=FakeConjuntoRepository(conjunto),
    )
    return asyncio.run(
        servico.calcular(
            DistribuicaoCoordenadaRequest(
                risk_cut_set_id=99,
                kg_disponivel=disponivel,
                demandas={1: dict(DEMANDA_LEVE), 2: dict(DEMANDA), 3: dict(DEMANDA)},
            )
        )
    )


class TestConjuntoHeterogeneo:
    def test_nunca_aloca_mais_material_do_que_existe(self):
        """A soma das FATIAS não pode passar do disponível. Era o bug: quem
        fechava mantinha a fatia inteira e ainda doava o resíduo dela."""
        for disponivel in (10.0, 25.0, 40.0, 60.0, 100.0):
            resultado = _calcular_heterogeneo(disponivel)
            soma_fatias = sum(r.fatia_recebida for r in resultado.referencias)
            assert soma_fatias <= disponivel + 0.01, (
                f"alocou {soma_fatias:.2f} de um pool de {disponivel:.2f}"
            )

    def test_nunca_gasta_mais_material_do_que_existe(self):
        """O sintoma que o cliente viu: aproveitamento acima de 100%."""
        for disponivel in (10.0, 25.0, 40.0, 60.0, 100.0):
            resultado = _calcular_heterogeneo(disponivel)
            assert resultado.consumo_total <= disponivel + 1e-6, (
                f"gastou {resultado.consumo_total:.2f} de {disponivel:.2f}"
            )
            assert resultado.percentual_utilizacao <= 100.0 + 1e-6, (
                f"aproveitamento de {resultado.percentual_utilizacao:.2f}%"
            )

    def test_referencia_travada_por_chapa_nao_segura_o_loop(self):
        """
        A referência leve não fecha a grade (falta peça por arredondamento de
        chapa), mas isso não é falta de material — ela não pode ficar pedindo
        material rodada após rodada.
        """
        resultado = _calcular_heterogeneo(disponivel=40.0)

        leve = next(r for r in resultado.referencias if r.risco_corte_id == 1)
        assert leve.fechou_grade is False  # de fato não fecha
        # ...e mesmo assim o loop converge rápido, sem varrer o teto de rodadas.
        assert resultado.total_rodadas < MAX_RODADAS

    def test_sobra_do_conjunto_nunca_e_negativa(self):
        for disponivel in (10.0, 25.0, 40.0, 60.0, 100.0):
            resultado = _calcular_heterogeneo(disponivel)
            assert resultado.sobrando >= 0
            assert resultado.consumo_total + resultado.sobrando <= disponivel + 0.01
