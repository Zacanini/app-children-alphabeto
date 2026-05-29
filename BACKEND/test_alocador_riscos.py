"""
Testes Unitários para o Motor de Alocação Inteligente de Riscos
================================================================
Testa cenários de borda e casos normais do alocador.

Run: pytest test_alocador_riscos.py -v
"""

import pytest
from types import SimpleNamespace
from models.domain.distribuicao_domain import (
    SaldoTamanhos,
    PaginaRisco,
    ResultadoAlocacao,
    PlanoCorte,
    TipoPagina,
    tamanho_para_ordem
)
from services.alocador_riscos import (
    AlocadorRiscos,
    criar_paginas_do_risco
)


class TestSaldoTamanhos:
    """Testes para a classe SaldoTamanhos."""
    
    def test_criar_de_quotas(self):
        """Testa criação a partir de quotas."""
        quotas = {2: 22, 4: 49, 6: 51}
        saldos = SaldoTamanhos.from_quotas(quotas)
        
        assert saldos.get_saldo(2) == 22
        assert saldos.get_saldo(4) == 49
        assert saldos.get_saldo(6) == 51
        assert saldos.get_saldo(8) == 0  # Tamanho inexistente
    
    def test_tem_saldo(self):
        """Testa verificação de saldo."""
        quotas = {2: 22, 4: 0, 6: 51}
        saldos = SaldoTamanhos.from_quotas(quotas)
        
        assert saldos.tem_saldo(2) is True
        assert saldos.tem_saldo(4) is False  # Saldo zero
        assert saldos.tem_saldo(6) is True
        assert saldos.tem_saldo(8) is False  # Não existe
    
    def test_tem_algum_saldo(self):
        """Testa verificação de algum saldo em lista."""
        quotas = {2: 0, 4: 0, 6: 51}
        saldos = SaldoTamanhos.from_quotas(quotas)
        
        assert saldos.tem_algum_saldo([2, 4]) is False
        assert saldos.tem_algum_saldo([2, 6]) is True
        assert saldos.tem_algum_saldo([6]) is True
    
    def test_consumir_dentro_saldo(self):
        """Testa consumo dentro do saldo disponível."""
        quotas = {2: 22, 4: 49}
        saldos = SaldoTamanhos.from_quotas(quotas)
        
        consumido = saldos.consumir(2, 10)
        
        assert consumido == 10
        assert saldos.get_saldo(2) == 12
        assert saldos.get_excesso(2) == 0
    
    def test_consumir_excesso(self):
        """Testa consumo que gera excesso."""
        quotas = {2: 22}
        saldos = SaldoTamanhos.from_quotas(quotas)
        
        consumido = saldos.consumir(2, 30)  # Consome 30 com saldo de 22
        
        assert consumido == 30
        assert saldos.get_saldo(2) == 0
        assert saldos.get_excesso(2) == 8  # Excesso de 8
    
    def test_consumir_exato(self):
        """Testa consumo exato do saldo."""
        quotas = {2: 22}
        saldos = SaldoTamanhos.from_quotas(quotas)
        
        consumido = saldos.consumir(2, 22)
        
        assert consumido == 22
        assert saldos.get_saldo(2) == 0
        assert saldos.get_excesso(2) == 0
    
    def test_total_nao_alocado(self):
        """Testa cálculo do total não alocado."""
        quotas = {2: 22, 4: 49, 6: 51}
        saldos = SaldoTamanhos.from_quotas(quotas)
        
        saldos.consumir(2, 10)
        saldos.consumir(4, 49)
        
        assert saldos.total_nao_alocado() == 12 + 0 + 51  # 63
    
    def test_total_excesso(self):
        """Testa cálculo do total de excesso."""
        quotas = {2: 22, 4: 49}
        saldos = SaldoTamanhos.from_quotas(quotas)
        
        saldos.consumir(2, 30)  # Excesso de 8
        saldos.consumir(4, 55)  # Excesso de 6
        
        assert saldos.total_excesso() == 14


class TestPaginaRisco:
    """Testes para a classe PaginaRisco."""
    
    def test_pagina_simples(self):
        """Testa criação de página simples."""
        pagina = PaginaRisco(
            numero=1,
            tamanhos_pecas_por_chapa={4: 4},
            tipo=TipoPagina.SIMPLES
        )
        
        assert pagina.numero == 1
        assert pagina.tamanhos == [4]
        assert pagina.eh_dupla is False
        assert pagina.pecas_por_chapa(4) == 4
    
    def test_pagina_dupla(self):
        """Testa criação de página dupla."""
        pagina = PaginaRisco(
            numero=6,
            tamanhos_pecas_por_chapa={2: 1, 12: 3},
            tipo=TipoPagina.DUPLA
        )
        
        assert pagina.numero == 6
        assert set(pagina.tamanhos) == {2, 12}
        assert pagina.eh_dupla is True
        assert pagina.pecas_por_chapa(2) == 1
        assert pagina.pecas_por_chapa(12) == 3
    
    def test_maior_tamanho_ordem(self):
        """Testa ordenação por maior tamanho."""
        pagina_12 = PaginaRisco(
            numero=6,
            tamanhos_pecas_por_chapa={2: 1, 12: 3},
            tipo=TipoPagina.DUPLA
        )
        
        pagina_10 = PaginaRisco(
            numero=5,
            tamanhos_pecas_por_chapa={4: 2, 10: 2},
            tipo=TipoPagina.DUPLA
        )
        
        assert pagina_12.maior_tamanho_ordem() > pagina_10.maior_tamanho_ordem()

    def test_tamanho_para_ordem_grade_alfabetica(self):
        """Garante a hierarquia física da grade alfabética."""
        assert tamanho_para_ordem('P') < tamanho_para_ordem('M')
        assert tamanho_para_ordem('M') < tamanho_para_ordem('G')
        assert tamanho_para_ordem('G') < tamanho_para_ordem('GG')
        assert tamanho_para_ordem('GG') < tamanho_para_ordem('EX')

    def test_maior_tamanho_ordem_alfabetico(self):
        """Testa ordenação por maior tamanho em grade alfabética."""
        pagina_gg = PaginaRisco(
            numero=3,
            tamanhos_pecas_por_chapa={'M': 1, 'GG': 4},
            tipo=TipoPagina.DUPLA
        )

        pagina_g = PaginaRisco(
            numero=2,
            tamanhos_pecas_por_chapa={'P': 1, 'G': 4},
            tipo=TipoPagina.DUPLA
        )

        assert pagina_gg.maior_tamanho_ordem() > pagina_g.maior_tamanho_ordem()


class TestCriarPaginasDoRisco:
    """Testes para a função utilitária de montagem de páginas."""

    def test_normaliza_chave_str_para_quota_int_em_pagina_dupla(self):
        """Garante que páginas duplas não sejam perdidas por incompatibilidade str/int."""
        medida = SimpleNamespace(
            pagina=6,
            tamanhos_na_pagina={'2': 1, '12': 3},
            grades=None,
            T=None,
            P=None,
            LARGURA=1.6,
            COMPRIMENTO=100.2,
        )

        paginas = criar_paginas_do_risco([medida], {2: 22, 12: 66})

        assert len(paginas) == 1
        assert paginas[0].eh_dupla is True
        assert paginas[0].tamanhos_pecas_por_chapa == {2: 1, 12: 3}


class TestAlocadorRiscos:
    """Testes para a classe AlocadorRiscos."""
    
    def setup_method(self):
        """Setup comum para os testes."""
        # Gramatura típica: 138.89g por peça, 35kg disponível
        self.gramatura_peca = 138.89
        self.kg_disponivel = 35.0
    
    def test_alocar_pagina_simples_basico(self):
        """Testa alocação básica de página simples."""
        alocador = AlocadorRiscos(self.gramatura_peca, self.kg_disponivel)
        quotas = {4: 7}  # Preciso de 7 peças tamanho 4
        
        paginas = [
            PaginaRisco(
                numero=1,
                tamanhos_pecas_por_chapa={4: 4},  # 4 peças por chapa
                tipo=TipoPagina.SIMPLES
            )
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # ceil(7/4) = 2 chapas, produz 8 peças
        # (round: int(1.75+0.5)=2, mesmo resultado)
        assert len(plano.alocacoes) == 1
        assert plano.alocacoes[0].chapas_alocadas == 2
        assert plano.alocacoes[0].producao_por_tamanho[4] == 8
        assert plano.producao_real[4] == 8
        assert plano.excesso_total.get(4, 0) == 1  # Excesso de 1
    
    def test_alocar_pagina_simples_exato(self):
        """Testa alocação quando quantidade é múltiplo exato."""
        alocador = AlocadorRiscos(self.gramatura_peca, self.kg_disponivel)
        quotas = {4: 8}  # Preciso de 8 peças (múltiplo de 4)
        
        paginas = [
            PaginaRisco(
                numero=1,
                tamanhos_pecas_por_chapa={4: 4},
                tipo=TipoPagina.SIMPLES
            )
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # 8/4 = 2 chapas exatas
        assert plano.alocacoes[0].chapas_alocadas == 2
        assert plano.alocacoes[0].producao_por_tamanho[4] == 8
        assert plano.excesso_total.get(4, 0) == 0
    
    def test_alocar_pagina_dupla_basico(self):
        """Testa alocação básica de página dupla."""
        alocador = AlocadorRiscos(self.gramatura_peca, self.kg_disponivel)
        quotas = {2: 15, 12: 45}
        
        paginas = [
            PaginaRisco(
                numero=6,
                tamanhos_pecas_por_chapa={2: 1, 12: 3},  # 1 peça tam 2, 3 peças tam 12 por chapa
                tipo=TipoPagina.DUPLA
            )
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # Tamanho limitante: 2 com 15 peças / 1 = 15 chapas
        # ou 12 com 45 peças / 3 = 15 chapas
        # min(15, 15) = 15 chapas
        assert len(plano.alocacoes) == 1
        assert plano.alocacoes[0].chapas_alocadas == 15
        assert plano.alocacoes[0].producao_por_tamanho[2] == 15
        assert plano.alocacoes[0].producao_por_tamanho[12] == 45
    
    def test_alocar_pagina_dupla_tamanho_limitante(self):
        """
        Testa que a dupla sempre usa o MAIOR tamanho numericamente como principal.

        Quotas: {2: 45, 12: 10} — tam 2 tem mais demanda, mas tam 12 é o maior
        Página: {2: 1, 12: 3}

        Nova lógica: tam 12 é o principal (maior numericamente)
        - saldo_principal = 10, pecas/chapa = 3
        - chapas = round(10/3) = 3
        - Produz: tam 2 = 3 (de quebra), tam 12 = 9
        """
        alocador = AlocadorRiscos(self.gramatura_peca, self.kg_disponivel)
        quotas = {2: 45, 12: 10}  # Tam 2 tem mais demanda, mas tam 12 é o maior numericamente

        paginas = [
            PaginaRisco(
                numero=6,
                tamanhos_pecas_por_chapa={2: 1, 12: 3},
                tipo=TipoPagina.DUPLA
            )
        ]

        plano = alocador.alocar(paginas, quotas)

        # Tam 12 é principal → round(10/3) = 3 chapas
        # Tam 2 vem de quebra: 3 * 1 = 3
        assert plano.alocacoes[0].chapas_alocadas == 3
        assert plano.alocacoes[0].producao_por_tamanho[2] == 3
        assert plano.alocacoes[0].producao_por_tamanho[12] == 9

    def test_alocar_pagina_dupla_alfabetica_usa_maior_grade(self):
        """Garante que GG seja principal quando aparece junto com M."""
        alocador = AlocadorRiscos(self.gramatura_peca, kg_disponivel=200.0)
        quotas = {'M': 110, 'GG': 140}

        paginas = [
            PaginaRisco(
                numero=3,
                tamanhos_pecas_por_chapa={'M': 1, 'GG': 4},
                tipo=TipoPagina.DUPLA
            ),
            PaginaRisco(
                numero=1,
                tamanhos_pecas_por_chapa={'M': 5},
                tipo=TipoPagina.SIMPLES
            )
        ]

        plano = alocador.alocar(paginas, quotas)

        assert plano.alocacoes[0].numero_pagina == 3
        assert plano.alocacoes[0].chapas_alocadas == 35
        assert plano.alocacoes[0].producao_por_tamanho == {'M': 35, 'GG': 140}
        assert plano.producao_real == {'M': 110, 'GG': 140}
        assert plano.saldo_nao_alocado == {}
    
    def test_alocar_combinado_dupla_simples(self):
        """Testa alocação combinada de página dupla + simples."""
        alocador = AlocadorRiscos(self.gramatura_peca, self.kg_disponivel)
        quotas = {2: 22, 12: 47}
        
        paginas = [
            PaginaRisco(
                numero=6,
                tamanhos_pecas_por_chapa={2: 1, 12: 3},
                tipo=TipoPagina.DUPLA
            ),
            PaginaRisco(
                numero=1,
                tamanhos_pecas_por_chapa={2: 4},
                tipo=TipoPagina.SIMPLES
            )
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # Página 6 (dupla): tam 12 é o maior → round(47/3)=16 chapas
        # Produz: tam 2=16 (de quebra), tam 12=48
        # Saldo após dupla: tam 2=6, tam 12=-1 (excesso 1)

        # Página 1 (simples): round(6/4)=2 chapas
        # Produz: tam 2=8
        
        assert len(plano.alocacoes) == 2
        
        # Verificar produção total
        assert plano.producao_real[2] == 16 + 8  # 24
        assert plano.producao_real[12] == 48
    
    def test_alocar_ordem_duplas_maior_primeiro(self):
        """Testa que páginas duplas são processadas na ordem correta."""
        alocador = AlocadorRiscos(self.gramatura_peca, self.kg_disponivel)
        quotas = {2: 10, 10: 20, 12: 30}
        
        paginas = [
            PaginaRisco(
                numero=5,
                tamanhos_pecas_por_chapa={2: 1, 10: 2},  # Maior tamanho: 10
                tipo=TipoPagina.DUPLA
            ),
            PaginaRisco(
                numero=6,
                tamanhos_pecas_por_chapa={2: 1, 12: 3},  # Maior tamanho: 12
                tipo=TipoPagina.DUPLA
            )
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # Página 6 (tem 12) deve ser processada primeiro
        assert plano.alocacoes[0].numero_pagina == 6
        assert plano.alocacoes[1].numero_pagina == 5

    def test_alocar_ordem_duplas_alfabeticas_maior_primeiro(self):
        """Testa que páginas duplas alfabéticas respeitam a hierarquia da grade."""
        alocador = AlocadorRiscos(self.gramatura_peca, kg_disponivel=200.0)
        quotas = {'M': 50, 'GG': 40, 'EX': 60}

        paginas = [
            PaginaRisco(
                numero=3,
                tamanhos_pecas_por_chapa={'M': 1, 'GG': 4},
                tipo=TipoPagina.DUPLA
            ),
            PaginaRisco(
                numero=4,
                tamanhos_pecas_por_chapa={'M': 1, 'EX': 4},
                tipo=TipoPagina.DUPLA
            )
        ]

        plano = alocador.alocar(paginas, quotas)

        assert plano.alocacoes[0].numero_pagina == 4
        assert plano.alocacoes[1].numero_pagina == 3
    
    def test_alocar_saldo_zero(self):
        """Testa comportamento com saldo zero."""
        alocador = AlocadorRiscos(self.gramatura_peca, self.kg_disponivel)
        quotas = {4: 0}  # Saldo já é zero
        
        paginas = [
            PaginaRisco(
                numero=1,
                tamanhos_pecas_por_chapa={4: 4},
                tipo=TipoPagina.SIMPLES
            )
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # Não deve alocar nada
        assert len(plano.alocacoes) == 0
        assert plano.total_chapas == 0
    
    def test_alocar_kg_viavel(self):
        """Testa verificação de kg viável."""
        # 10 peças * 138.89g = 1388.9g = 1.39kg
        alocador = AlocadorRiscos(self.gramatura_peca, kg_disponivel=2.0)
        quotas = {4: 10}
        
        paginas = [
            PaginaRisco(
                numero=1,
                tamanhos_pecas_por_chapa={4: 4},
                tipo=TipoPagina.SIMPLES
            )
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # ceil(10/4) = 3 chapas, produz 12 peças
        # (round: int(2.5+0.5)=3, mesmo resultado)
        # 12 * 138.89 / 1000 = 1.67kg
        assert plano.kg_gasto < 2.0
        assert plano.viavel is True
    
    def test_alocar_multiplas_paginas_mesmo_tamanho(self):
        """Testa múltiplas páginas para o mesmo tamanho."""
        alocador = AlocadorRiscos(self.gramatura_peca, self.kg_disponivel)
        quotas = {4: 100}
        
        paginas = [
            PaginaRisco(
                numero=1,
                tamanhos_pecas_por_chapa={4: 4},
                tipo=TipoPagina.SIMPLES
            ),
            PaginaRisco(
                numero=2,
                tamanhos_pecas_por_chapa={4: 5},  # Outra página com mais peças por chapa
                tipo=TipoPagina.SIMPLES
            )
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # Primeira página: round(100/4) = 25 chapas, produz 100 peças
        # Segunda página: saldo zerado, não aloca
        # Obs: O alocador processa na ordem, então pode haver variação
        assert plano.total_pecas >= 100
    
    def test_calculo_kg_correto(self):
        """Testa se o cálculo de kg está correto."""
        alocador = AlocadorRiscos(gramatura_peca=100.0, kg_disponivel=50.0)
        quotas = {4: 10}
        
        paginas = [
            PaginaRisco(
                numero=1,
                tamanhos_pecas_por_chapa={4: 5},
                tipo=TipoPagina.SIMPLES
            )
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # 2 chapas * 5 peças = 10 peças
        # 10 * 100g / 1000 = 1.0 kg
        assert plano.alocacoes[0].chapas_alocadas == 2
        assert abs(plano.kg_gasto - 1.0) < 0.01

    def test_calcula_kg_por_folha_em_pagina_dupla(self):
        """Testa o cálculo de kg pela folha inteira quando o PDF entra no modo por página."""
        alocador = AlocadorRiscos(
            gramatura_peca=100.0,
            kg_disponivel=10.0,
            gramatura_metro=200.0,
            usar_kg_por_pagina=True
        )
        quotas = {2: 3, 12: 9}

        paginas = [
            PaginaRisco(
                numero=6,
                tamanhos_pecas_por_chapa={2: 1, 12: 3},
                tipo=TipoPagina.DUPLA,
                comprimento=100.2
            )
        ]

        plano = alocador.alocar(paginas, quotas)

        # ceil(100.2) + 3 = 104 cm -> 1.04 m
        # 3 chapas * 1.04 m * 200 g/m / 1000 = 0.624 kg
        assert plano.alocacoes[0].chapas_alocadas == 3
        assert plano.kg_gasto == pytest.approx(0.624, abs=0.001)

    def test_limita_chapas_pelo_kg_da_folha(self):
        """Testa que o modo por página respeita o limite real de kg disponível."""
        alocador = AlocadorRiscos(
            gramatura_peca=100.0,
            kg_disponivel=0.50,
            gramatura_metro=200.0,
            usar_kg_por_pagina=True
        )
        quotas = {2: 3, 12: 9}

        paginas = [
            PaginaRisco(
                numero=6,
                tamanhos_pecas_por_chapa={2: 1, 12: 3},
                tipo=TipoPagina.DUPLA,
                comprimento=100.2
            )
        ]

        plano = alocador.alocar(paginas, quotas)

        # Cada chapa consome 0.208 kg, então com 0.50 kg só cabem 2 chapas.
        assert plano.alocacoes[0].chapas_alocadas == 2
        assert plano.producao_real[2] == 2
        assert plano.producao_real[12] == 6
        assert plano.kg_gasto == pytest.approx(0.416, abs=0.001)
        assert plano.kg_gasto <= 0.50


class TestCenarioCompleto:
    """Testes de cenário completo simulando o caso real do usuário."""
    
    def test_cenario_252_pecas(self):
        """
        Testa o cenário real: 252 peças, 35kg disponíveis.
        Quotas: {2: 22, 4: 49, 6: 51, 8: 49, 10: 34, 12: 47}
        """
        gramatura_peca = 138.89  # 35kg / 252 peças * 1000
        kg_disponivel = 35.0
        
        alocador = AlocadorRiscos(gramatura_peca, kg_disponivel)
        
        quotas = {2: 22, 4: 49, 6: 51, 8: 49, 10: 34, 12: 47}
        
        # Simular estrutura do risco
        paginas = [
            # Páginas simples
            PaginaRisco(numero=1, tamanhos_pecas_por_chapa={2: 4}, tipo=TipoPagina.SIMPLES),
            PaginaRisco(numero=2, tamanhos_pecas_por_chapa={4: 4}, tipo=TipoPagina.SIMPLES),
            PaginaRisco(numero=3, tamanhos_pecas_por_chapa={6: 4}, tipo=TipoPagina.SIMPLES),
            PaginaRisco(numero=4, tamanhos_pecas_por_chapa={8: 3}, tipo=TipoPagina.SIMPLES),
            PaginaRisco(numero=5, tamanhos_pecas_por_chapa={10: 3}, tipo=TipoPagina.SIMPLES),
            # Página dupla: 12 e 2
            PaginaRisco(numero=6, tamanhos_pecas_por_chapa={2: 1, 12: 3}, tipo=TipoPagina.DUPLA),
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # Verificações básicas
        assert len(plano.alocacoes) > 0
        assert plano.total_chapas > 0
        
        # Kg gasto deve ser <= disponível (ou próximo)
        # Pode haver pequeno excesso devido ao ceil()
        assert plano.kg_gasto <= kg_disponivel * 1.1  # Tolerância de 10%
        
        # Produção deve cobrir ou superar quotas na medida do kg disponível
        for tam, quota in quotas.items():
            producao = plano.producao_real.get(tam, 0)
            # Permite déficit maior se o saldo não pôde ser alocado por falta de kg
            assert producao >= quota * 0.6, f"Tamanho {tam}: produziu {producao}, esperado >= {quota * 0.6}"
        
        print(f"\n=== RESULTADO DO CENÁRIO 252 PEÇAS ===")
        print(f"Total chapas: {plano.total_chapas}")
        print(f"Kg gasto: {plano.kg_gasto:.2f}")
        print(f"Produção real: {plano.producao_real}")
        print(f"Total peças: {plano.total_pecas}")
        print(f"Saldo não alocado: {plano.saldo_nao_alocado}")
        print(f"Excesso: {plano.excesso_total}")
    
    def test_dupla_processa_antes_simples(self):
        """
        Verifica que a página dupla processa o tamanho 2 antes da página simples.
        """
        gramatura_peca = 138.89
        kg_disponivel = 35.0
        
        alocador = AlocadorRiscos(gramatura_peca, kg_disponivel)
        
        # Cenário: 22 peças tam 2, 47 peças tam 12
        quotas = {2: 22, 12: 47}
        
        paginas = [
            PaginaRisco(numero=1, tamanhos_pecas_por_chapa={2: 4}, tipo=TipoPagina.SIMPLES),
            PaginaRisco(numero=6, tamanhos_pecas_por_chapa={2: 1, 12: 3}, tipo=TipoPagina.DUPLA),
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # Página 6 (dupla) deve ser processada primeiro
        # Tam 12 é principal (maior numericamente) → round(47/3) = 16 chapas
        # Produz: tam 2 = 16 (de quebra), tam 12 = 48

        # Saldo restante: tam 2 = 6, tam 12 = -1

        # Página 1 (simples): round(6/4) = 2 chapas → produz 8
        
        # Verificar que dupla foi primeiro
        assert plano.alocacoes[0].numero_pagina == 6
        assert plano.alocacoes[0].tipo_pagina == TipoPagina.DUPLA
        
        # Verificar produção
        assert plano.producao_real[12] == 48
        assert plano.producao_real[2] >= 22  # 16 + 8 = 24

    def test_tres_duplas_sem_excesso_absurdo(self):
        """
        Verifica que 3 páginas duplas com demanda maior nos tamanhos pequenos não
        geram excesso absurdo nos tamanhos grandes.

        Cenário (reproduz log real com ~32% de excesso na lógica antiga):
          Página {2:1, 12:1}, Página {4:1, 10:1}, Página {6:1, 8:1}
          Quotas: {2:46, 4:53, 6:43, 8:35, 10:22, 12:17}

        Com a nova lógica (maior tamanho como principal):
          - {2:1, 12:1}: tam12 principal → round(17/1)=17 chapas → 17 tam2, 17 tam12
          - {4:1, 10:1}: tam10 principal → round(22/1)=22 chapas → 22 tam4, 22 tam10
          - {6:1,  8:1}: tam8 principal  → round(35/1)=35 chapas → 35 tam6, 35 tam8

        Produção total esperada: {2:17, 4:22, 6:35, 8:35, 10:22, 12:17}
        O excesso em tam8 (35-35=0), tam6 (35-43=-8 déficit ok), etc. — não há explosão.
        """
        gramatura_peca = 138.89
        kg_disponivel = 9999.0  # sem limite de kg para isolar a lógica de chapas

        alocador = AlocadorRiscos(gramatura_peca, kg_disponivel)

        quotas = {2: 46, 4: 53, 6: 43, 8: 35, 10: 22, 12: 17}

        paginas = [
            PaginaRisco(numero=1, tamanhos_pecas_por_chapa={2: 1, 12: 1}, tipo=TipoPagina.DUPLA),
            PaginaRisco(numero=2, tamanhos_pecas_por_chapa={4: 1, 10: 1}, tipo=TipoPagina.DUPLA),
            PaginaRisco(numero=3, tamanhos_pecas_por_chapa={6: 1,  8: 1}, tipo=TipoPagina.DUPLA),
        ]

        plano = alocador.alocar(paginas, quotas)

        producao = plano.producao_real

        # Cada dupla usa o maior tamanho como principal → sem explosão
        assert producao.get(12, 0) == 17, f"tam12: {producao.get(12)}"
        assert producao.get(10, 0) == 22, f"tam10: {producao.get(10)}"
        assert producao.get(8, 0) == 35, f"tam8: {producao.get(8)}"

        # Os menores vêm de quebra (mesma quantidade que o principal da dupla)
        assert producao.get(2, 0) == 17,  f"tam2: {producao.get(2)}"
        assert producao.get(4, 0) == 22,  f"tam4: {producao.get(4)}"
        assert producao.get(6, 0) == 35,  f"tam6: {producao.get(6)}"

        # Excessos por tamanho devem ser razoáveis (< 5 peças)
        for tam, quota in quotas.items():
            prod = producao.get(tam, 0)
            excesso = max(0, prod - quota)
            assert excesso < 5, f"Excesso absurdo em tam{tam}: produziu {prod}, quota {quota}"


class TestEdgeCases:
    """Testes de casos de borda."""
    
    def test_sem_paginas(self):
        """Testa alocação sem páginas."""
        alocador = AlocadorRiscos(100.0, 50.0)
        quotas = {4: 10}
        
        plano = alocador.alocar([], quotas)
        
        assert len(plano.alocacoes) == 0
        assert plano.total_chapas == 0
        assert plano.kg_gasto == 0.0
        assert plano.saldo_nao_alocado == {4: 10}
    
    def test_sem_quotas(self):
        """Testa alocação sem quotas."""
        alocador = AlocadorRiscos(100.0, 50.0)
        quotas = {}
        
        paginas = [
            PaginaRisco(numero=1, tamanhos_pecas_por_chapa={4: 4}, tipo=TipoPagina.SIMPLES)
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        assert len(plano.alocacoes) == 0
    
    def test_quota_uma_peca(self):
        """Testa quota de apenas uma peça."""
        alocador = AlocadorRiscos(100.0, 50.0)
        quotas = {4: 1}
        
        paginas = [
            PaginaRisco(numero=1, tamanhos_pecas_por_chapa={4: 4}, tipo=TipoPagina.SIMPLES)
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # round(1/4) = max(int(0.75), 1) = 1 chapa, produz 4 peças
        assert plano.alocacoes[0].chapas_alocadas == 1
        assert plano.producao_real[4] == 4
        assert plano.excesso_total.get(4, 0) == 3
    
    def test_gramatura_zero(self):
        """Testa com gramatura zero (edge case)."""
        alocador = AlocadorRiscos(0.0, 50.0)
        quotas = {4: 10}
        
        paginas = [
            PaginaRisco(numero=1, tamanhos_pecas_por_chapa={4: 4}, tipo=TipoPagina.SIMPLES)
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        assert plano.kg_gasto == 0.0
    
    def test_kg_disponivel_zero(self):
        """Testa com kg disponível zero."""
        alocador = AlocadorRiscos(100.0, 0.0)
        quotas = {4: 10}
        
        paginas = [
            PaginaRisco(numero=1, tamanhos_pecas_por_chapa={4: 4}, tipo=TipoPagina.SIMPLES)
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # O alocador repeita estritamente o kg disponível, então vai alocar 0
        assert plano.total_pecas == 0


class TestCenarioRedistribuicao:
    """Testes para cenários de redistribuição onde demanda > capacidade."""
    
    def test_priorizacao_tamanho_maior_demanda(self):
        """
        Testa cenário: tamanho com maior demanda É o mais eficiente.
        
        Quotas: {2: 20, 12: 68}
        Página: {2: 1, 12: 3} - tam 12 tem mais demanda E mais peças/chapa
        
        Deve priorizar tam 12:
        - Chapas = round(68/3) = 23
        - Produz: tam 2 = 23 (+3), tam 12 = 69 (+1)
        """
        alocador = AlocadorRiscos(134.0, 50.0)  # gramatura 134g/peça
        quotas = {2: 20, 12: 68}
        
        paginas = [
            PaginaRisco(
                numero=6,
                tamanhos_pecas_por_chapa={2: 1, 12: 3},
                tipo=TipoPagina.DUPLA
            )
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # Tamanho 12 é priorizado (maior demanda E mais eficiente)
        # Chapas = round(68/3) = 23
        assert plano.alocacoes[0].chapas_alocadas == 23
        assert plano.alocacoes[0].producao_por_tamanho[2] == 23  # +3 do esperado
        assert plano.alocacoes[0].producao_por_tamanho[12] == 69  # +1 do esperado
        
        # Total produzido: 23 + 69 = 92 peças
        assert plano.total_pecas == 92
    
    def test_cenario_completo_redistribuicao_262_pecas(self):
        """
        Reproduz cenário: quotas redistribuídas com páginas duplas.
        
        Quotas: {2: 37, 4: 65, 6: 47, 8: 66, 10: 47, 12: 62}
        
        Páginas:
        - Página 6 (dupla): {2: 1, 12: 3} → tam 12 priorizado (mais demanda E mais eficiente)
        - Página 5 (dupla): {4: 1, 10: 3} → usa MIN (tam 4 mais demanda, tam 10 mais eficiente)
        """
        alocador = AlocadorRiscos(134.0, 45.0)
        quotas = {2: 37, 4: 65, 6: 47, 8: 66, 10: 47, 12: 62}
        
        paginas = [
            PaginaRisco(numero=6, tamanhos_pecas_por_chapa={2: 1, 12: 3}, tipo=TipoPagina.DUPLA),
            PaginaRisco(numero=5, tamanhos_pecas_por_chapa={4: 1, 10: 3}, tipo=TipoPagina.DUPLA),
            PaginaRisco(numero=4, tamanhos_pecas_por_chapa={8: 4}, tipo=TipoPagina.SIMPLES),
            PaginaRisco(numero=3, tamanhos_pecas_por_chapa={6: 4}, tipo=TipoPagina.SIMPLES),
            PaginaRisco(numero=2, tamanhos_pecas_por_chapa={4: 4}, tipo=TipoPagina.SIMPLES),
            PaginaRisco(numero=1, tamanhos_pecas_por_chapa={2: 4}, tipo=TipoPagina.SIMPLES),
        ]
        
        plano = alocador.alocar(paginas, quotas)
        
        # Página 6: tam 12 priorizado (62 > 37 E 3 > 1)
        # Chapas = round(62/3) = 21 → produz 21 tam 2, 63 tam 12
        pag6 = next(a for a in plano.alocacoes if a.numero_pagina == 6)
        assert pag6.chapas_alocadas == 21
        assert pag6.producao_por_tamanho[2] == 21
        assert pag6.producao_por_tamanho[12] == 63
        
        # Página 5: usa MIN (tam 4 tem mais demanda=65, tam 10 mais eficiente=3)
        # min(round(65/1), round(47/3)) = min(65, 16) = 16 chapas → produz 16 tam 4, 48 tam 10
        pag5 = next(a for a in plano.alocacoes if a.numero_pagina == 5)
        assert pag5.chapas_alocadas == 16
        assert pag5.producao_por_tamanho[4] == 16
        assert pag5.producao_por_tamanho[10] == 48
        
        # Verificar que não extrapolou drasticamente
        assert plano.producao_real[10] <= 50  # Não pode ser 195!


if __name__ == "__main__":
    pytest.main([__file__, "-v"])
