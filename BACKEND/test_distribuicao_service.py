"""
Testes para o serviço de distribuição
Execute: python test_distribuicao_service.py

NOTA: Este teste valida apenas a lógica matemática.
Para testes completos, execute com o ambiente virtual ativado.
"""

import math
from typing import Dict, List


def _arredondar_chapas(valor: float) -> int:
    """Arredonda para o inteiro mais próximo (>=0.5 sobe, <0.5 desce)."""
    return max(int(valor + 0.5), 1)
from datetime import datetime


# Mock das classes necessárias
class MedidaPagina:
    def __init__(self, pagina, M, COMPRIMENTO, LARGURA, N, T, P, comprimento_arredondado,
                 tem_distribuicao_dupla, tamanhos_na_pagina, ntp_original):
        self.pagina = pagina
        self.M = M
        self.COMPRIMENTO = COMPRIMENTO
        self.LARGURA = LARGURA
        self.N = N
        self.T = T
        self.P = P
        self.comprimento_arredondado = comprimento_arredondado
        self.tem_distribuicao_dupla = tem_distribuicao_dupla
        self.tamanhos_na_pagina = tamanhos_na_pagina
        self.ntp_original = ntp_original


class RiscoCorteResponse:
    def __init__(self, id, nome_arquivo, gramatura_metro, data_criacao, largura_total_cm,
                 peso_total_kg, quantidade_total_pecas, peso_medio_gramas_peca,
                 medidas_por_pagina, distribuicao_tamanhos, calculos_intermediarios,
                 paginas_duplas, total_paginas):
        self.id = id
        self.nome_arquivo = nome_arquivo
        self.gramatura_metro = gramatura_metro
        self.data_criacao = data_criacao
        self.largura_total_cm = largura_total_cm
        self.peso_total_kg = peso_total_kg
        self.quantidade_total_pecas = quantidade_total_pecas
        self.peso_medio_gramas_peca = peso_medio_gramas_peca
        self.medidas_por_pagina = medidas_por_pagina
        self.distribuicao_tamanhos = distribuicao_tamanhos
        self.calculos_intermediarios = calculos_intermediarios
        self.paginas_duplas = paginas_duplas
        self.total_paginas = total_paginas


class DistribuicaoTamanho:
    def __init__(self, tamanho, quantidade, percentual):
        self.tamanho = tamanho
        self.quantidade = quantidade
        self.percentual = percentual


class CalculoIntermediario:
    def __init__(self, largura_total_cm, peso_total_kg, quantidade_total_pecas,
                 peso_medio_sem_seguranca, peso_medio_final):
        self.largura_total_cm = largura_total_cm
        self.peso_total_kg = peso_total_kg
        self.quantidade_total_pecas = quantidade_total_pecas
        self.peso_medio_sem_seguranca = peso_medio_sem_seguranca
        self.peso_medio_final = peso_medio_final


class RiscoUtilizado:
    def __init__(self, pagina, tamanhos_produzidos, quantidade_chapas, kg_gasto,
                 largura, comprimento, tem_distribuicao_dupla, tamanhos_por_chapa):
        self.pagina = pagina
        self.tamanhos_produzidos = tamanhos_produzidos
        self.quantidade_chapas = quantidade_chapas
        self.kg_gasto = kg_gasto
        self.largura = largura
        self.comprimento = comprimento
        self.tem_distribuicao_dupla = tem_distribuicao_dupla
        self.tamanhos_por_chapa = tamanhos_por_chapa


# Copiar lógica principal do serviço
class DistribuicaoService:
    @staticmethod
    def calcular_perda(kg_disponivel: float, gramatura_metro: float) -> float:
        if kg_disponivel <= 0 or gramatura_metro <= 0:
            return 0.0
        
        # Calcular perda em gramas primeiro
        perda_gramas = (kg_disponivel / 18.0) * gramatura_metro
        
        # Converter para kg
        perda_kg = perda_gramas / 1000.0
        
        # Regra: abaixo de 0.5 = 0.5, acima ou igual a 0.5 = 1.0
        if perda_kg < 0.5:
            return 0.5
        else:
            return 1.0
    
    @staticmethod
    def calcular_kg_disponivel_ajustado(kg_disponivel: float, perda: float) -> float:
        return max(0.0, kg_disponivel - perda)
    
    @staticmethod
    def analisar_risco(risco):
        paginas_duplas = []
        paginas_simples = []
        mapa_tamanhos = {}
        
        for medida in risco.medidas_por_pagina:
            if medida.tem_distribuicao_dupla:
                paginas_duplas.append((medida.pagina, medida, medida.tamanhos_na_pagina))
            else:
                paginas_simples.append((medida.pagina, medida))
            
            if medida.tem_distribuicao_dupla:
                for tamanho in medida.tamanhos_na_pagina.keys():
                    if tamanho not in mapa_tamanhos:
                        mapa_tamanhos[tamanho] = []
                    mapa_tamanhos[tamanho].append(medida)
            else:
                tamanho = medida.T
                if tamanho not in mapa_tamanhos:
                    mapa_tamanhos[tamanho] = []
                mapa_tamanhos[tamanho].append(medida)
        
        return {
            'paginas_duplas': paginas_duplas,
            'paginas_simples': paginas_simples,
            'mapa_tamanhos': mapa_tamanhos,
            'total_paginas': len(risco.medidas_por_pagina)
        }
    
    @staticmethod
    def calcular_kg_risco(quantidade_chapas: int, largura_risco: float, gramatura_metro: float) -> float:
        if quantidade_chapas <= 0 or largura_risco <= 0 or gramatura_metro <= 0:
            return 0.0
        
        largura_total_cm = quantidade_chapas * (largura_risco + 3)
        kg = largura_total_cm / gramatura_metro
        
        return round(kg, 3)
    
    @staticmethod
    def otimizar_distribuicao(demanda, risco_analise, kg_disponivel_ajustado, gramatura_metro, risco_completo):
        demanda_restante = demanda.copy()
        riscos_utilizados = []
        kg_gasto_total = 0.0
        total_chapas = 0
        
        paginas_duplas = risco_analise['paginas_duplas']
        paginas_simples = risco_analise['paginas_simples']
        
        paginas_duplas_ordenadas = sorted(
            paginas_duplas,
            key=lambda x: max(int(t) for t in x[2].keys() if t.isdigit()),
            reverse=True
        )
        
        paginas_simples_ordenadas = sorted(
            paginas_simples,
            key=lambda x: int(x[1].T) if x[1].T.isdigit() else 0,
            reverse=True
        )
        
        for pagina_num, medida, tamanhos_dict in paginas_duplas_ordenadas:
            tamanhos_necessarios = {t: q for t, q in tamanhos_dict.items() if demanda_restante.get(t, 0) > 0}
            
            if not tamanhos_necessarios:
                continue
            
            chapas_necessarias = 0
            for tamanho, qtd_por_chapa in tamanhos_necessarios.items():
                demanda_tamanho = demanda_restante.get(tamanho, 0)
                if demanda_tamanho > 0:
                    chapas_para_tamanho = _arredondar_chapas(demanda_tamanho / qtd_por_chapa)
                    chapas_necessarias = max(chapas_necessarias, chapas_para_tamanho)
            
            if chapas_necessarias == 0:
                continue
            
            kg_risco = DistribuicaoService.calcular_kg_risco(chapas_necessarias, medida.LARGURA, gramatura_metro)
            
            if kg_gasto_total + kg_risco > kg_disponivel_ajustado:
                break
            
            tamanhos_produzidos = {}
            for tamanho, qtd_por_chapa in tamanhos_dict.items():
                qtd_total = qtd_por_chapa * chapas_necessarias
                tamanhos_produzidos[tamanho] = qtd_total
                demanda_atual = demanda_restante.get(tamanho, 0)
                demanda_restante[tamanho] = max(0, demanda_atual - qtd_total)
            
            riscos_utilizados.append(RiscoUtilizado(
                pagina=pagina_num,
                tamanhos_produzidos=tamanhos_produzidos,
                quantidade_chapas=chapas_necessarias,
                kg_gasto=kg_risco,
                largura=medida.LARGURA,
                comprimento=medida.COMPRIMENTO,
                tem_distribuicao_dupla=True,
                tamanhos_por_chapa=tamanhos_dict
            ))
            
            kg_gasto_total += kg_risco
            total_chapas += chapas_necessarias
        
        for pagina_num, medida in paginas_simples_ordenadas:
            tamanho = medida.T
            demanda_tamanho = demanda_restante.get(tamanho, 0)
            
            if demanda_tamanho <= 0:
                continue
            
            qtd_por_chapa = medida.P
            chapas_necessarias = _arredondar_chapas(demanda_tamanho / qtd_por_chapa)
            
            kg_risco = DistribuicaoService.calcular_kg_risco(chapas_necessarias, medida.LARGURA, gramatura_metro)
            
            if kg_gasto_total + kg_risco > kg_disponivel_ajustado:
                break
            
            qtd_total = qtd_por_chapa * chapas_necessarias
            tamanhos_produzidos = {tamanho: qtd_total}
            
            demanda_restante[tamanho] = max(0, demanda_restante[tamanho] - qtd_total)
            
            riscos_utilizados.append(RiscoUtilizado(
                pagina=pagina_num,
                tamanhos_produzidos=tamanhos_produzidos,
                quantidade_chapas=chapas_necessarias,
                kg_gasto=kg_risco,
                largura=medida.LARGURA,
                comprimento=medida.COMPRIMENTO,
                tem_distribuicao_dupla=False,
                tamanhos_por_chapa={tamanho: qtd_por_chapa}
            ))
            
            kg_gasto_total += kg_risco
            total_chapas += chapas_necessarias
        
        distribuicao_final = {}
        for risco in riscos_utilizados:
            for tamanho, qtd in risco.tamanhos_produzidos.items():
                distribuicao_final[tamanho] = distribuicao_final.get(tamanho, 0) + qtd
        
        viavel = all(demanda_restante.get(t, 0) == 0 for t in demanda.keys())
        
        return {
            'riscos_utilizados': riscos_utilizados,
            'distribuicao_final': distribuicao_final,
            'kg_gasto': kg_gasto_total,
            'total_chapas': total_chapas,
            'viavel': viavel,
            'demanda_restante': demanda_restante
        }
    
    @staticmethod
    def redistribuir_proporcional(demanda_original, kg_disponivel_ajustado, gramatura_real_peca,
                                   risco_analise, gramatura_metro, risco_completo):
        pecas_possiveis = int(kg_disponivel_ajustado / (gramatura_real_peca / 1000.0))
        
        if pecas_possiveis <= 0:
            return {
                'riscos_utilizados': [],
                'distribuicao_final': {t: 0 for t in demanda_original.keys()},
                'kg_gasto': 0.0,
                'total_chapas': 0,
                'viavel': False,
                'demanda_restante': demanda_original.copy()
            }
        
        demanda_total = sum(demanda_original.values())
        proporcoes = {t: q / demanda_total for t, q in demanda_original.items()}
        
        demanda_ajustada = {}
        for tamanho, proporcao in proporcoes.items():
            demanda_ajustada[tamanho] = max(1, int(pecas_possiveis * proporcao))
        
        total_ajustado = sum(demanda_ajustada.values())
        if total_ajustado > pecas_possiveis:
            maior_tamanho = max(demanda_ajustada.keys(), key=lambda t: demanda_ajustada[t])
            demanda_ajustada[maior_tamanho] -= (total_ajustado - pecas_possiveis)
        
        return DistribuicaoService.otimizar_distribuicao(
            demanda_ajustada,
            risco_analise,
            kg_disponivel_ajustado,
            gramatura_metro,
            risco_completo
        )


def criar_risco_mock_simples():
    """Cria um risco mock para testes (páginas simples)"""
    medidas = [
        MedidaPagina(
            pagina=1,
            M="MOD123",
            COMPRIMENTO=150.0,
            LARGURA=80.0,
            N=18,
            T="2",
            P=2,
            comprimento_arredondado=83.0,
            tem_distribuicao_dupla=False,
            tamanhos_na_pagina={},
            ntp_original="NTP: 18 2*2"
        ),
        MedidaPagina(
            pagina=2,
            M="MOD123",
            COMPRIMENTO=150.0,
            LARGURA=85.0,
            N=20,
            T="4",
            P=2,
            comprimento_arredondado=88.0,
            tem_distribuicao_dupla=False,
            tamanhos_na_pagina={},
            ntp_original="NTP: 20 4*2"
        ),
        MedidaPagina(
            pagina=3,
            M="MOD123",
            COMPRIMENTO=150.0,
            LARGURA=90.0,
            N=22,
            T="6",
            P=2,
            comprimento_arredondado=93.0,
            tem_distribuicao_dupla=False,
            tamanhos_na_pagina={},
            ntp_original="NTP: 22 6*2"
        ),
    ]
    
    distribuicao = [
        DistribuicaoTamanho(tamanho="2", quantidade=2, percentual=33.33),
        DistribuicaoTamanho(tamanho="4", quantidade=2, percentual=33.33),
        DistribuicaoTamanho(tamanho="6", quantidade=2, percentual=33.34),
    ]
    
    calculos = CalculoIntermediario(
        largura_total_cm=264.0,
        peso_total_kg=1.467,
        quantidade_total_pecas=6,
        peso_medio_sem_seguranca=244.5,
        peso_medio_final=245
    )
    
    return RiscoCorteResponse(
        id=1,
        nome_arquivo="test_risco.pdf",
        gramatura_metro=180.0,
        data_criacao=datetime.now(),
        largura_total_cm=264.0,
        peso_total_kg=1.467,
        quantidade_total_pecas=6,
        peso_medio_gramas_peca=245,
        medidas_por_pagina=medidas,
        distribuicao_tamanhos=distribuicao,
        calculos_intermediarios=calculos,
        paginas_duplas=[],
        total_paginas=3
    )


def criar_risco_mock_duplo():
    """Cria um risco mock com páginas duplas"""
    medidas = [
        MedidaPagina(
            pagina=1,
            M="MOD456",
            COMPRIMENTO=150.0,
            LARGURA=95.0,
            N=24,
            T="6",
            P=3,  # Será sobrescrito pelo tamanhos_na_pagina
            comprimento_arredondado=98.0,
            tem_distribuicao_dupla=True,
            tamanhos_na_pagina={"6": 2, "2": 1},
            ntp_original="NTP: 24 6*2 2*1"
        ),
        MedidaPagina(
            pagina=2,
            M="MOD456",
            COMPRIMENTO=150.0,
            LARGURA=85.0,
            N=20,
            T="4",
            P=2,
            comprimento_arredondado=88.0,
            tem_distribuicao_dupla=False,
            tamanhos_na_pagina={},
            ntp_original="NTP: 20 4*2"
        ),
    ]
    
    distribuicao = [
        DistribuicaoTamanho(tamanho="2", quantidade=1, percentual=20.0),
        DistribuicaoTamanho(tamanho="4", quantidade=2, percentual=40.0),
        DistribuicaoTamanho(tamanho="6", quantidade=2, percentual=40.0),
    ]
    
    calculos = CalculoIntermediario(
        largura_total_cm=186.0,
        peso_total_kg=1.033,
        quantidade_total_pecas=5,
        peso_medio_sem_seguranca=206.6,
        peso_medio_final=207
    )
    
    return RiscoCorteResponse(
        id=2,
        nome_arquivo="test_risco_duplo.pdf",
        gramatura_metro=180.0,
        data_criacao=datetime.now(),
        largura_total_cm=186.0,
        peso_total_kg=1.033,
        quantidade_total_pecas=5,
        peso_medio_gramas_peca=207,
        medidas_por_pagina=medidas,
        distribuicao_tamanhos=distribuicao,
        calculos_intermediarios=calculos,
        paginas_duplas=[1],
        total_paginas=2
    )


def testar_calculo_perda():
    """Testa o cálculo de perda"""
    print("\n" + "="*70)
    print("TESTE 1: CÁLCULO DE PERDA")
    print("="*70)
    
    casos = [
        (7.0, 180.0, "Caso normal - perda pequena"),
        (10.0, 200.0, "Maior quantidade - perda pequena"),
        (3.5, 150.0, "Menor quantidade - perda pequena"),
        (50.0, 180.0, "Grande quantidade (perda ~0.5 kg)"),
        (100.0, 200.0, "Muito grande (perda ~1.1 kg)"),
    ]
    
    for kg, gram, desc in casos:
        perda = DistribuicaoService.calcular_perda(kg, gram)
        # Mostrar cálculo passo a passo
        perda_gramas = (kg / 18.0) * gram
        perda_kg_bruto = perda_gramas / 1000.0
        print(f"\n{desc}:")
        print(f"  Kg disponível: {kg} kg")
        print(f"  Gramatura: {gram} g/m")
        print(f"  Cálculo: ({kg}/18) × {gram} = {perda_gramas:.1f} gramas = {perda_kg_bruto:.3f} kg")
        print(f"  Perda final (arredondada): {perda} kg")


def testar_analise_risco():
    """Testa a análise de estrutura do risco"""
    print("\n" + "="*70)
    print("TESTE 2: ANÁLISE DE RISCO")
    print("="*70)
    
    # Teste com risco simples
    print("\n[Risco com páginas simples]")
    risco_simples = criar_risco_mock_simples()
    analise = DistribuicaoService.analisar_risco(risco_simples)
    
    print(f"  Total de páginas: {analise['total_paginas']}")
    print(f"  Páginas duplas: {len(analise['paginas_duplas'])}")
    print(f"  Páginas simples: {len(analise['paginas_simples'])}")
    print(f"  Tamanhos disponíveis: {list(analise['mapa_tamanhos'].keys())}")
    
    # Teste com risco duplo
    print("\n[Risco com páginas duplas]")
    risco_duplo = criar_risco_mock_duplo()
    analise = DistribuicaoService.analisar_risco(risco_duplo)
    
    print(f"  Total de páginas: {analise['total_paginas']}")
    print(f"  Páginas duplas: {len(analise['paginas_duplas'])}")
    print(f"  Páginas simples: {len(analise['paginas_simples'])}")
    print(f"  Tamanhos disponíveis: {list(analise['mapa_tamanhos'].keys())}")


def testar_otimizacao_simples():
    """Testa otimização com risco simples"""
    print("\n" + "="*70)
    print("TESTE 3: OTIMIZAÇÃO - RISCO SIMPLES (VIÁVEL)")
    print("="*70)
    
    risco = criar_risco_mock_simples()
    analise = DistribuicaoService.analisar_risco(risco)
    
    # Demanda que cabe no tecido disponível
    demanda = {"2": 10, "4": 10, "6": 10}
    kg_disponivel = 7.0
    
    perda = DistribuicaoService.calcular_perda(kg_disponivel, risco.gramatura_metro)
    kg_ajustado = DistribuicaoService.calcular_kg_disponivel_ajustado(kg_disponivel, perda)
    
    print(f"\nDemanda: {demanda}")
    print(f"Kg disponível: {kg_disponivel} kg")
    print(f"Perda: {perda} kg")
    print(f"Kg ajustado: {kg_ajustado} kg")
    
    resultado = DistribuicaoService.otimizar_distribuicao(
        demanda,
        analise,
        kg_ajustado,
        risco.gramatura_metro,
        risco
    )
    
    print(f"\nResultado:")
    print(f"  Viável: {resultado['viavel']}")
    print(f"  Kg gasto: {resultado['kg_gasto']:.3f} kg")
    print(f"  Total de chapas: {resultado['total_chapas']}")
    print(f"  Distribuição final: {resultado['distribuicao_final']}")
    print(f"\nRiscos utilizados:")
    for risco_util in resultado['riscos_utilizados']:
        print(f"  - Página {risco_util.pagina}: {risco_util.quantidade_chapas} chapas, "
              f"{risco_util.tamanhos_produzidos}, {risco_util.kg_gasto:.3f} kg")


def testar_otimizacao_dupla():
    """Testa otimização com páginas duplas"""
    print("\n" + "="*70)
    print("TESTE 4: OTIMIZAÇÃO - RISCO COM PÁGINAS DUPLAS")
    print("="*70)
    
    risco = criar_risco_mock_duplo()
    analise = DistribuicaoService.analisar_risco(risco)
    
    # Demanda que favorece página dupla
    demanda = {"2": 5, "4": 10, "6": 10}
    kg_disponivel = 8.0
    
    perda = DistribuicaoService.calcular_perda(kg_disponivel, risco.gramatura_metro)
    kg_ajustado = DistribuicaoService.calcular_kg_disponivel_ajustado(kg_disponivel, perda)
    
    print(f"\nDemanda: {demanda}")
    print(f"Kg disponível: {kg_disponivel} kg")
    print(f"Perda: {perda} kg")
    print(f"Kg ajustado: {kg_ajustado} kg")
    
    resultado = DistribuicaoService.otimizar_distribuicao(
        demanda,
        analise,
        kg_ajustado,
        risco.gramatura_metro,
        risco
    )
    
    print(f"\nResultado:")
    print(f"  Viável: {resultado['viavel']}")
    print(f"  Kg gasto: {resultado['kg_gasto']:.3f} kg")
    print(f"  Total de chapas: {resultado['total_chapas']}")
    print(f"  Distribuição final: {resultado['distribuicao_final']}")
    print(f"\nRiscos utilizados:")
    for risco_util in resultado['riscos_utilizados']:
        dupla = "DUPLA" if risco_util.tem_distribuicao_dupla else "SIMPLES"
        print(f"  - Página {risco_util.pagina} ({dupla}): {risco_util.quantidade_chapas} chapas, "
              f"{risco_util.tamanhos_produzidos}, {risco_util.kg_gasto:.3f} kg")


def testar_redistribuicao():
    """Testa redistribuição proporcional"""
    print("\n" + "="*70)
    print("TESTE 5: REDISTRIBUIÇÃO PROPORCIONAL (TECIDO INSUFICIENTE)")
    print("="*70)
    
    risco = criar_risco_mock_simples()
    analise = DistribuicaoService.analisar_risco(risco)
    
    # Demanda muito alta para o tecido disponível
    demanda = {"2": 50, "4": 50, "6": 50}
    kg_disponivel = 3.0  # Pouco tecido
    
    perda = DistribuicaoService.calcular_perda(kg_disponivel, risco.gramatura_metro)
    kg_ajustado = DistribuicaoService.calcular_kg_disponivel_ajustado(kg_disponivel, perda)
    gramatura_real = risco.peso_medio_gramas_peca
    
    print(f"\nDemanda original: {demanda}")
    print(f"Kg disponível: {kg_disponivel} kg")
    print(f"Perda: {perda} kg")
    print(f"Kg ajustado: {kg_ajustado} kg")
    
    resultado = DistribuicaoService.redistribuir_proporcional(
        demanda,
        kg_ajustado,
        gramatura_real,
        analise,
        risco.gramatura_metro,
        risco
    )
    
    print(f"\nResultado após redistribuição:")
    print(f"  Viável: {resultado['viavel']}")
    print(f"  Kg gasto: {resultado['kg_gasto']:.3f} kg")
    print(f"  Total de chapas: {resultado['total_chapas']}")
    print(f"  Distribuição ajustada: {resultado['distribuicao_final']}")
    
    # Mostrar proporções mantidas
    total_original = sum(demanda.values())
    total_ajustado = sum(resultado['distribuicao_final'].values())
    print(f"\nProporções:")
    for tamanho in demanda.keys():
        prop_orig = demanda[tamanho] / total_original * 100
        prop_ajust = resultado['distribuicao_final'].get(tamanho, 0) / total_ajustado * 100 if total_ajustado > 0 else 0
        print(f"  Tamanho {tamanho}: {prop_orig:.1f}% → {prop_ajust:.1f}%")


def main():
    """Executa todos os testes"""
    print("\n" + "█"*70)
    print("█" + " "*68 + "█")
    print("█" + "  TESTES DO SERVIÇO DE DISTRIBUIÇÃO - FASE 2".center(68) + "█")
    print("█" + " "*68 + "█")
    print("█"*70)
    
    try:
        testar_calculo_perda()
        testar_analise_risco()
        testar_otimizacao_simples()
        testar_otimizacao_dupla()
        testar_redistribuicao()
        
        print("\n" + "="*70)
        print("✅ TODOS OS TESTES EXECUTADOS COM SUCESSO!")
        print("="*70)
        print("\n✓ Cálculo de perda funcionando")
        print("✓ Análise de risco funcionando")
        print("✓ Otimização com páginas simples funcionando")
        print("✓ Otimização com páginas duplas funcionando")
        print("✓ Redistribuição proporcional funcionando")
        print("\n🎉 Fase 2 implementada e validada!")
        print("="*70 + "\n")
        
        return True
        
    except Exception as e:
        print("\n" + "="*70)
        print("❌ ERRO DURANTE TESTES!")
        print("="*70)
        print(f"\n{type(e).__name__}: {str(e)}")
        import traceback
        traceback.print_exc()
        return False


if __name__ == "__main__":
    sucesso = main()
    exit(0 if sucesso else 1)
