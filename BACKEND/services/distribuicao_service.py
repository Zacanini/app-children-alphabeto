"""
Serviço de Distribuição de Produção Têxtil
Implementa lógica de otimização de recursos e distribuição de tamanhos
"""

import math
from typing import Dict, List, Tuple, Optional, Literal


def _arredondar_chapas(valor: float) -> int:
    """Arredonda para o inteiro mais próximo (>=0.5 sobe, <0.5 desce).
    
    Usa int(valor + 0.5) em vez de round() para evitar o banker's rounding
    do Python onde round(2.5) = 2 em vez de 3.
    Garante mínimo de 1 chapa quando há demanda.
    """
    return max(int(valor + 0.5), 1)


def _saldo_toleravel(saldo_nao_alocado) -> bool:
    """Tolera saldo <= 1 por tamanho (resíduo de arredondamento)."""
    if not saldo_nao_alocado:
        return True
    return all(v <= 1 for v in saldo_nao_alocado.values())

from fastapi import Depends
from models.distribuicao import (
    DistribuicaoMultiplaItemResponse,
    DistribuicaoMultiplaRequest,
    DistribuicaoMultiplaResponse,
    DistribuicaoRequest,
    DistribuicaoResponse,
    DistribuicaoResumoConsolidado,
    DistribuicaoVariante,
    RiscoUtilizado
)
from models.risco_corte import RiscoCorteResponse, MedidaPagina
from repository.risk_cut_repository import RiskCutRepository, get_risk_cut_repository

# Motor de alocação inteligente (SOLID)
from models.domain.distribuicao_domain import (
    PaginaRisco,
    TipoPagina,
    tamanho_para_ordem as tamanho_para_ordem_grade
)
from services.alocador_riscos import (
    AlocadorRiscos,
    criar_paginas_do_risco
)
from services.consumption_policy import get_consumption_policy


# Recurso "infinito" usado para medir o custo da grade desejada inteira sem que
# o alocador pare no meio por falta de tecido. Qualquer valor muito acima do
# consumo possível serve — só precisa nunca virar o fator limitante.
_RECURSO_SEM_LIMITE = 1e9

# Folga para cima na busca do alvo, cobrindo o caso de a média real subestimar
# levemente quantas peças cabem (arredondamento de chapa muda com a escala).
_MARGEM_BUSCA_PECAS = 10


# ========================================================================
# HELPER: CONVERSÃO DE TAMANHO PARA ORDEM NUMÉRICA
# ========================================================================

def tamanho_para_ordem(tamanho: str) -> int:
    """
    Converte tamanho para valor numérico para ordenação decrescente.
    
    Regra de Negócio:
    - Tamanhos numéricos: valor direto (2, 4, 6, 8, 10, 12...)
    - Tamanhos alfabéticos: PP=50, P=100, M=200, G=300, GG=400, XG=500...
    
    Isso garante que tamanhos maiores tenham valores maiores.
    
    Args:
        tamanho: String do tamanho (ex: "10", "P", "GG")
    
    Returns:
        Valor numérico para ordenação
    """
    return tamanho_para_ordem_grade(tamanho)


class DistribuicaoService:
    """Serviço para cálculo e otimização de distribuição de produção"""
    
    def __init__(self, repository: Optional[RiskCutRepository] = None):
        """
        Inicializa o serviço

        Args:
            repository: Instância do repositório (se None, cria uma nova)
        """
        self.repository = repository or RiskCutRepository()
    
    # ========================================================================
    # ETAPA 1: CÁLCULO DE PERDA E KG DISPONÍVEL AJUSTADO
    # ========================================================================
    
    @staticmethod
    def calcular_perda(kg_disponivel: float, gramatura_metro: float) -> float:
        """
        Calcula a perda de tecido.

        Regra atual de negócio: não aplicar perda fixa adicional; toda
        redução de peso já veio do front via tara por rolo.
        """
        return 0.0
    
    @staticmethod
    def calcular_kg_disponivel_ajustado(kg_disponivel: float, perda: float) -> float:
        """
        Calcula o kg disponível real após descontar a perda.
        
        Args:
            kg_disponivel: Kg original
            perda: Perda calculada
        
        Returns:
            Kg disponível ajustado (disponível - perda)
        """
        return max(0.0, kg_disponivel - perda)
    
    # ========================================================================
    # ETAPA 2: QUANTIDADE DE PEÇAS POSSÍVEL
    # ========================================================================
    
    @staticmethod
    def calcular_pecas_possiveis(kg_ajustado: float, gramatura_peca: float) -> int:
        """
        Calcula quantas peças é possível produzir com o tecido disponível.
        
        Args:
            kg_ajustado: Kg disponível após descontar perda
            gramatura_peca: Peso médio por peça em gramas
        
        Returns:
            Quantidade de peças possível (arredondado para baixo)
        """
        if kg_ajustado <= 0 or gramatura_peca <= 0:
            return 0
        
        kg_peca = gramatura_peca / 1000.0  # Converter gramas para kg
        return int(kg_ajustado / kg_peca)
    
    # ========================================================================
    # ETAPA 3: ANÁLISE DO RISCO
    # ========================================================================
    
    @staticmethod
    def analisar_risco(risco: RiscoCorteResponse) -> Dict:
        """
        Analisa a estrutura do risco e organiza informações para otimização.
        
        Retorna um dicionário com:
        - paginas_duplas: Lista de (pagina_num, medida, tamanhos_dict)
        - paginas_simples: Lista de (pagina_num, medida)
        - mapa_tamanhos: Dict[tamanho] -> List[MedidaPagina]
        - total_paginas: int
        
        Args:
            risco: RiscoCorteResponse completo
        
        Returns:
            Dict com análise estruturada do risco
        """
        paginas_duplas = []
        paginas_simples = []
        mapa_tamanhos = {}  # tamanho -> lista de páginas que produzem esse tamanho
        
        for medida in risco.medidas_por_pagina:
            # CORREÇÃO: Usar grades como fonte de verdade para tamanhos_na_pagina
            # Isso garante compatibilidade com dados antigos salvos com tamanhos_na_pagina vazio
            tamanhos_na_pagina = medida.tamanhos_na_pagina
            if not tamanhos_na_pagina and medida.grades:
                # Reconstruir tamanhos_na_pagina a partir de grades
                tamanhos_na_pagina = {g.tamanho: g.quantidade for g in medida.grades}
            
            # Se ainda não tem tamanhos_na_pagina, usar T/P como fallback
            if not tamanhos_na_pagina and medida.T and medida.P:
                tamanhos_na_pagina = {medida.T: medida.P}
            
            # Determinar se é distribuição dupla (2+ tamanhos diferentes)
            eh_dupla = len(tamanhos_na_pagina) >= 2 if tamanhos_na_pagina else medida.tem_distribuicao_dupla
            
            # DEBUG: Log para verificar
            print(f"[DEBUG] Página {medida.pagina}: eh_dupla={eh_dupla}, tamanhos={tamanhos_na_pagina}")
            
            # Classificar página
            if eh_dupla:
                paginas_duplas.append((medida.pagina, medida, tamanhos_na_pagina))
            else:
                paginas_simples.append((medida.pagina, medida))
            
            # Mapear tamanhos para páginas
            if eh_dupla:
                # Múltiplos tamanhos
                for tamanho in tamanhos_na_pagina.keys():
                    if tamanho not in mapa_tamanhos:
                        mapa_tamanhos[tamanho] = []
                    mapa_tamanhos[tamanho].append(medida)
            else:
                # Um tamanho - usar o primeiro da lista de tamanhos
                tamanho = list(tamanhos_na_pagina.keys())[0] if tamanhos_na_pagina else medida.T
                if tamanho and tamanho not in mapa_tamanhos:
                    mapa_tamanhos[tamanho] = []
                if tamanho:
                    mapa_tamanhos[tamanho].append(medida)
        
        return {
            'paginas_duplas': paginas_duplas,
            'paginas_simples': paginas_simples,
            'mapa_tamanhos': mapa_tamanhos,
            'total_paginas': len(risco.medidas_por_pagina)
        }
    
    # ========================================================================
    # ETAPA 4: OTIMIZAÇÃO DE DISTRIBUIÇÃO (CORE)
    # ========================================================================
    
    @staticmethod
    def otimizar_distribuicao(
        demanda: Dict[str, int],
        risco_analise: Dict,
        kg_disponivel_ajustado: float,
        gramatura_metro: float,
        risco_completo: RiscoCorteResponse
    ) -> Dict:
        """
        Algoritmo principal de otimização de distribuição.
        
        Prioriza:
        1. Páginas duplas com maior tamanho primeiro
        2. Maior tamanho restante
        
        Args:
            demanda: Dict com quantidade desejada por tamanho
            risco_analise: Resultado de analisar_risco()
            kg_disponivel_ajustado: Kg disponível após descontar perda
            gramatura_metro: Gramatura do tecido em g/m
            risco_completo: RiscoCorteResponse completo
        
        Returns:
            Dict com:
            - riscos_utilizados: List[RiscoUtilizado]
            - distribuicao_final: Dict[str, int]
            - kg_gasto: float
            - total_chapas: int
            - viavel: bool
        """
        # Copiar demanda para trabalhar sem modificar original
        demanda_restante = demanda.copy()
        riscos_utilizados = []
        kg_gasto_total = 0.0
        total_chapas = 0
        
        print(f"[DEBUG] === INÍCIO OTIMIZAR_DISTRIBUICAO ===")
        print(f"[DEBUG] Demanda recebida: {demanda}")
        print(f"[DEBUG] Kg disponível ajustado: {kg_disponivel_ajustado}")
        
        # Criar lista de prioridades
        # REGRA DE NEGÓCIO - ORDEM DE PRIORIDADE ESTRITA:
        # 1. Páginas DUPLAS (mistas) - SEMPRE primeiro, independente dos tamanhos
        # 2. Páginas SIMPLES - ordenadas por tamanho DECRESCENTE
        
        paginas_duplas = risco_analise['paginas_duplas']
        paginas_simples = risco_analise['paginas_simples']
        
        # Ordenar páginas duplas por maior tamanho (suporta numérico e alfabético)
        paginas_duplas_ordenadas = sorted(
            paginas_duplas,
            key=lambda x: max(tamanho_para_ordem(t) for t in x[2].keys()) if x[2] else 0,
            reverse=True
        )
        
        # Ordenar páginas simples por tamanho DECRESCENTE (suporta numérico e alfabético)
        paginas_simples_ordenadas = sorted(
            paginas_simples,
            key=lambda x: tamanho_para_ordem(x[1].T) if x[1].T else 0,
            reverse=True
        )
        
        # Processar páginas duplas primeiro
        print(f"[DEBUG] === PROCESSANDO PÁGINAS DUPLAS ({len(paginas_duplas_ordenadas)} páginas) ===")
        for pagina_num, medida, tamanhos_dict in paginas_duplas_ordenadas:
            print(f"[DEBUG] Avaliando página {pagina_num}: tamanhos={tamanhos_dict}")
            # Verificar se ainda precisa de algum tamanho desta página
            tamanhos_necessarios = {t: q for t, q in tamanhos_dict.items() if demanda_restante.get(t, 0) > 0}
            print(f"[DEBUG] Demanda restante para esses tamanhos: {tamanhos_necessarios}")
            
            if not tamanhos_necessarios:
                print(f"[DEBUG] Página {pagina_num} PULADA: nenhum tamanho necessário")
                continue  # Esta página não ajuda mais
            
            # CORREÇÃO: Para páginas duplas, identificar tamanhos EXCLUSIVOS
            # (que só existem nesta página) e priorizar atendê-los
            # 
            # Estratégia: usar o MENOR número de chapas que atende pelo menos
            # um tamanho completamente, para não estourar o kg
            chapas_por_tamanho = {}
            for tamanho, qtd_por_chapa in tamanhos_necessarios.items():
                demanda_tamanho = demanda_restante.get(tamanho, 0)
                if demanda_tamanho > 0:
                    chapas_para_tamanho = _arredondar_chapas(demanda_tamanho / qtd_por_chapa)
                    chapas_por_tamanho[tamanho] = chapas_para_tamanho
            
            # Usar o MENOR número de chapas (para caber no kg disponível)
            # Os outros tamanhos receberão produção parcial (bônus)
            if chapas_por_tamanho:
                chapas_necessarias = min(chapas_por_tamanho.values())
            else:
                chapas_necessarias = 0
            
            print(f"[DEBUG] Chapas por tamanho: {chapas_por_tamanho}")
            print(f"[DEBUG] Chapas escolhidas (MIN): {chapas_necessarias}")
            
            if chapas_necessarias == 0:
                print(f"[DEBUG] Página {pagina_num} PULADA: 0 chapas necessárias")
                continue
            
            # Calcular kg gasto
            kg_risco = DistribuicaoService.calcular_kg_risco(
                chapas_necessarias,
                medida.LARGURA,
                gramatura_metro
            )
            
            print(f"[DEBUG] Kg para página {pagina_num}: {kg_risco:.2f} (total até agora: {kg_gasto_total:.2f}, disponível: {kg_disponivel_ajustado:.2f})")
            
            # CORREÇÃO: Se não cabe todas as chapas, calcular quantas CABEM
            kg_restante = kg_disponivel_ajustado - kg_gasto_total
            if kg_risco > kg_restante:
                # Calcular kg por chapa e quantas cabem
                kg_por_chapa = DistribuicaoService.calcular_kg_risco(1, medida.LARGURA, gramatura_metro)
                chapas_que_cabem = int(kg_restante / kg_por_chapa)
                
                print(f"[DEBUG] Ajustando chapas: {chapas_necessarias} -> {chapas_que_cabem} (cabem no kg restante)")
                
                if chapas_que_cabem <= 0:
                    print(f"[DEBUG] Página {pagina_num} PULADA: não cabe nenhuma chapa")
                    continue
                
                chapas_necessarias = chapas_que_cabem
                kg_risco = DistribuicaoService.calcular_kg_risco(
                    chapas_necessarias,
                    medida.LARGURA,
                    gramatura_metro
                )
            
            # Calcular produção total desta página
            tamanhos_produzidos = {}
            for tamanho, qtd_por_chapa in tamanhos_dict.items():
                qtd_total = qtd_por_chapa * chapas_necessarias
                tamanhos_produzidos[tamanho] = qtd_total
                
                # Descontar da demanda restante
                demanda_atual = demanda_restante.get(tamanho, 0)
                demanda_restante[tamanho] = max(0, demanda_atual - qtd_total)
            
            # Registrar uso deste risco
            riscos_utilizados.append(RiscoUtilizado(
                numero_pagina=pagina_num,
                tamanhos_na_pagina=tamanhos_dict,
                eh_distribuicao_dupla=True,
                quantidade_chapas=chapas_necessarias,
                distribuicao_produzida=tamanhos_produzidos,
                kg_utilizado=kg_risco,
                gramatura_real=gramatura_metro,
                gramatura_por_tamanho_pagina=None,
                largura=medida.LARGURA,
                comprimento=medida.COMPRIMENTO
            ))
            
            kg_gasto_total += kg_risco
            total_chapas += chapas_necessarias
        
        # Processar páginas simples para completar demanda restante
        for pagina_num, medida in paginas_simples_ordenadas:
            tamanho = medida.T
            demanda_tamanho = demanda_restante.get(tamanho, 0)
            
            if demanda_tamanho <= 0:
                continue  # Não precisa mais deste tamanho
            
            # Calcular chapas necessárias (arredondamento padrão: >=0.5 sobe, <0.5 desce)
            qtd_por_chapa = medida.P
            chapas_necessarias = _arredondar_chapas(demanda_tamanho / qtd_por_chapa)
            
            # Calcular kg gasto
            kg_risco = DistribuicaoService.calcular_kg_risco(
                chapas_necessarias,
                medida.LARGURA,
                gramatura_metro
            )
            
            # CORREÇÃO: Se não cabe todas as chapas, calcular quantas CABEM
            kg_restante = kg_disponivel_ajustado - kg_gasto_total
            if kg_risco > kg_restante:
                # Calcular kg por chapa e quantas cabem
                kg_por_chapa = DistribuicaoService.calcular_kg_risco(1, medida.LARGURA, gramatura_metro)
                chapas_que_cabem = int(kg_restante / kg_por_chapa)
                
                if chapas_que_cabem <= 0:
                    continue  # Pular para próxima página
                
                chapas_necessarias = chapas_que_cabem
                kg_risco = DistribuicaoService.calcular_kg_risco(
                    chapas_necessarias,
                    medida.LARGURA,
                    gramatura_metro
                )
            
            # Calcular produção
            qtd_total = qtd_por_chapa * chapas_necessarias
            tamanhos_produzidos = {tamanho: qtd_total}
            
            # Descontar da demanda
            demanda_restante[tamanho] = max(0, demanda_restante[tamanho] - qtd_total)
            
            # Registrar uso
            riscos_utilizados.append(RiscoUtilizado(
                numero_pagina=pagina_num,
                tamanhos_na_pagina={tamanho: qtd_por_chapa},
                eh_distribuicao_dupla=False,
                quantidade_chapas=chapas_necessarias,
                distribuicao_produzida=tamanhos_produzidos,
                kg_utilizado=kg_risco,
                gramatura_real=gramatura_metro,
                gramatura_por_tamanho_pagina=None,
                largura=medida.LARGURA,
                comprimento=medida.COMPRIMENTO
            ))
            
            kg_gasto_total += kg_risco
            total_chapas += chapas_necessarias
        
        # Calcular distribuição final
        distribuicao_final = {}
        for risco in riscos_utilizados:
            for tamanho, qtd in risco.distribuicao_produzida.items():
                distribuicao_final[tamanho] = distribuicao_final.get(tamanho, 0) + qtd
        
        # Verificar se é viável (atendeu toda demanda)
        viavel = all(demanda_restante.get(t, 0) == 0 for t in demanda.keys())
        
        return {
            'riscos_utilizados': riscos_utilizados,
            'distribuicao_final': distribuicao_final,
            'kg_gasto': kg_gasto_total,
            'total_chapas': total_chapas,
            'viavel': viavel,
            'demanda_restante': demanda_restante
        }
    
    # ========================================================================
    # ETAPA 5: CÁLCULO DE KG POR RISCO
    # ========================================================================
    
    @staticmethod
    def calcular_kg_risco(
        quantidade_chapas: int,
        largura_risco: float,
        gramatura_metro: float
    ) -> float:
        """
        Calcula quantos kg de tecido serão gastos para produzir X chapas.
        
        Fórmula: quantidade_chapas * (largura_risco + 3) * (gramatura_metro / 1000)
        
        Args:
            quantidade_chapas: Número de chapas deste risco
            largura_risco: Largura do risco em cm
            gramatura_metro: Gramatura do tecido em g/m
        
        Returns:
            Kg de tecido necessário
        """
        if quantidade_chapas <= 0 or largura_risco <= 0 or gramatura_metro <= 0:
            return 0.0
        
        largura_total_cm = quantidade_chapas * (largura_risco + 3)
        kg = largura_total_cm / gramatura_metro
        
        return round(kg, 3)
    
    # ========================================================================
    # HAMILTON/HARE — DISTRIBUIÇÃO PROPORCIONAL PURA
    # ========================================================================

    @staticmethod
    def _aplicar_hamilton_hare(
        demanda: Dict[str, int],
        pecas_possiveis: int
    ) -> Dict[str, int]:
        """
        Distribui `pecas_possiveis` proporcionalmente à `demanda` usando
        o método de maiores restos (Hamilton/Hare).

        Função PURA: só faz a matemática, sem rodar alocador ou chapas.

        Args:
            demanda: Demanda original por tamanho. Ex: {"2": 352, "4": 627}
            pecas_possiveis: Total de peças a distribuir

        Returns:
            Dict com grade distribuída. Ex: {"2": 347, "4": 617}
            A soma dos valores == pecas_possiveis (exato)
        """
        total_desejado = sum(demanda.values())

        if total_desejado <= 0 or pecas_possiveis <= 0:
            return {t: 0 for t in demanda.keys()}

        # Passo 1: Quotas exatas (decimais) e partes inteiras
        quotas = {}
        restos = {}

        for tamanho, qtd_desejada in demanda.items():
            proporcao = qtd_desejada / total_desejado
            quota_exata = pecas_possiveis * proporcao
            quota_inteira = int(quota_exata)
            resto = quota_exata - quota_inteira
            quotas[tamanho] = quota_inteira
            restos[tamanho] = resto

        # Passo 2: Sobra do floor
        soma_quotas = sum(quotas.values())
        sobra = int(pecas_possiveis - soma_quotas)

        # Passo 3: Distribuir sobra aos maiores restos
        if sobra > 0:
            tamanhos_ordenados = sorted(
                demanda.keys(),
                key=lambda t: restos[t],
                reverse=True
            )
            for i in range(min(sobra, len(tamanhos_ordenados))):
                quotas[tamanhos_ordenados[i]] += 1

        print(f"[DEBUG] Hamilton/Hare: {total_desejado} desejado → {pecas_possiveis} possivel → {quotas}")

        return quotas

    # ========================================================================
    # ETAPA 7: REDISTRIBUIÇÃO PROPORCIONAL
    # ========================================================================

    @staticmethod
    def redistribuir_proporcional(
        demanda_original: Dict[str, int],
        kg_disponivel_ajustado: float,
        gramatura_real_peca: float,
        risco_analise: Dict,
        gramatura_metro: float,
        risco_completo: RiscoCorteResponse,
        pecas_possiveis_override: Optional[int] = None,
        gramatura_real_por_tamanho: Optional[Dict[int, float]] = None,
        tem_pagina_dupla: bool = False,
        calculation_mode: str = "weight",
    ) -> Dict:
        """
        Redistribui a demanda RIGOROSAMENTE PROPORCIONAL quando não há tecido suficiente.
        
        FLUXO CORRIGIDO (SEM otimizar_distribuicao):
        1. Calcula quantas peças realmente cabem no tecido (Hamilton/Hare)
        2. Gera grade_normalizada com distribuição proporcional exata
        3. Retorna diretamente as quotas como distribuicao_final
        4. Gera plano de corte simplificado para exibição no frontend
        
        IMPORTANTE: NÃO chama otimizar_distribuicao pois ele distorce as proporções!
        
        Implementa o Método de Maiores Restos (Hamilton/Hare) para garantir que:
        1. A proporção do MIX seja mantida
        2. A soma total seja exatamente igual a pecas_possiveis
        3. Não hajam valores decimais
        4. TODOS os tamanhos recebem peças proporcionalmente (não apenas um)
        
        Args:
            demanda_original: Demanda original por tamanho
            kg_disponivel_ajustado: Kg disponível
            gramatura_real_peca: Gramatura real por peça
            risco_analise: Análise do risco
            gramatura_metro: Gramatura do tecido
            risco_completo: Risco completo
        
        Returns:
            Dict com distribuição normalizada exata (quotas)
        
        Exemplo:
            Demanda: {"2": 45, "4": 35, "6": 56, "8": 67, "10": 80, "12": 65}
            Total Desejado: 348 peças
            Total Possível: 44 peças
            
            Resultado CORRETO:
            {"2": 6, "4": 5, "6": 7, "8": 9, "10": 10, "12": 7}
            Total: 44 peças (TODOS os tamanhos proporcionais)
        """
        # Calcular total de peças possível (permitindo sobrescrever pelo total realmente produzido)
        policy = get_consumption_policy(calculation_mode)

        if pecas_possiveis_override is not None:
            pecas_possiveis = int(pecas_possiveis_override)
        else:
            pecas_possiveis = policy.possible_pieces(
                kg_disponivel_ajustado,
                gramatura_real_peca
            )
        
        if pecas_possiveis <= 0:
            # Não é possível produzir nada
            return {
                'riscos_utilizados': [],
                'distribuicao_final': {t: 0 for t in demanda_original.keys()},
                'kg_gasto': 0.0,
                'total_chapas': 0,
                'viavel': False,
                'demanda_restante': demanda_original.copy(),
                'saldo_nao_alocado': demanda_original.copy(),
                'producao_real': {t: 0 for t in demanda_original.keys()},
            }
        
        # Calcular demanda total
        total_desejado = sum(demanda_original.values())
        
        # Se pode atender tudo e NÃO estamos forçando um override, retorna a demanda original
        if pecas_possiveis_override is None and pecas_possiveis >= total_desejado:
            return DistribuicaoService.otimizar_distribuicao(
                demanda_original,
                risco_analise,
                kg_disponivel_ajustado,
                gramatura_metro,
                risco_completo
            )
        
        # ========================================================================
        # MÉTODO DE MAIORES RESTOS (Hamilton/Hare)
        # ========================================================================
        
        # Passo 1: Calcular quotas exatas (valores decimais)
        quotas = {}
        restos = {}
        
        for tamanho, qtd_desejada in demanda_original.items():
            # Proporção exata deste tamanho
            proporcao = qtd_desejada / total_desejado
            
            # Quota exata (pode ser decimal)
            quota_exata = pecas_possiveis * proporcao
            
            # Parte inteira (floor)
            quota_inteira = int(quota_exata)
            
            # Resto decimal (quanto "perdemos" ao arredondar)
            resto = quota_exata - quota_inteira
            
            quotas[tamanho] = quota_inteira
            restos[tamanho] = resto
        
        # Passo 2: Calcular quantas peças "sobraram" devido ao floor
        soma_quotas = sum(quotas.values())
        sobra = int(pecas_possiveis - soma_quotas)
        
        # Passo 3: Distribuir a sobra para os tamanhos com maiores restos
        if sobra > 0:
            # Ordenar tamanhos por resto (decrescente)
            tamanhos_ordenados = sorted(
                demanda_original.keys(),
                key=lambda t: restos[t],
                reverse=True
            )
            
            # Adicionar 1 peça para os N tamanhos com maiores restos
            for i in range(sobra):
                tamanho_beneficiado = tamanhos_ordenados[i]
                quotas[tamanho_beneficiado] += 1
        
        # Validação final
        total_distribuido = sum(quotas.values())
        print(f"[DEBUG] Redistribuição Proporcional:")
        print(f"  Total Desejado: {total_desejado}")
        print(f"  Total Possível: {pecas_possiveis}")
        print(f"  Total Distribuído: {total_distribuido}")
        print(f"  Quotas: {quotas}")
        
        # Garantir que temos exatamente o número de peças possíveis
        assert total_distribuido == int(pecas_possiveis), \
            f"Erro na redistribuição: distribuído {total_distribuido}, esperado {int(pecas_possiveis)}"
        
        # ========================================================================
        # GERAR PLANO DE CORTE USANDO O MOTOR DE ALOCAÇÃO INTELIGENTE
        # Delegamos a lógica complexa ao AlocadorRiscos (SOLID - SRP)
        # ========================================================================
        
        print(f"[DEBUG] === GERANDO PLANO DE CORTE (Motor Inteligente) ===")
        print(f"[DEBUG] Quotas calculadas: {quotas}")
        print(f"[DEBUG] Media por peça: {gramatura_real_peca:.4f} {policy.average_unit}")
        print(f"[DEBUG] Recurso disponível: {kg_disponivel_ajustado:.2f} {policy.resource_unit}")
        
        # Obter gramatura por tamanho — apenas informacional no fluxo unificado
        gram_por_tam: Dict[int, float] = {}

        # Inicializar alocador inteligente — sempre usa kg por página
        alocador = AlocadorRiscos(
            gramatura_peca=gramatura_real_peca,
            kg_disponivel=kg_disponivel_ajustado,
            gramatura_por_tamanho=gram_por_tam,
            gramatura_metro=gramatura_metro,
            usar_kg_por_pagina=True,
            calculation_mode=policy.calculation_mode,
        )
        
        # Converter páginas do risco para o formato do alocador
        riscos_utilizados = []
        total_chapas = 0
        producao_real = {t: 0 for t in quotas.keys()}
        kg_gasto_teorico = 0.0
        saldo_nao_alocado = {}
        limitado_por_recurso = False

        if risco_completo and risco_completo.medidas_por_pagina:
            # Criar lista de PaginaRisco a partir das medidas
            paginas = criar_paginas_do_risco(risco_completo.medidas_por_pagina, quotas)
            
            print(f"[DEBUG] Páginas convertidas: {len(paginas)}")
            for p in paginas:
                print(f"[DEBUG]   Página {p.numero}: {p.tamanhos_pecas_por_chapa} ({p.tipo.value})")
            
            # Executar alocação inteligente
            plano = alocador.alocar(paginas, quotas)
            
            # Converter resultados para RiscoUtilizado
            for alocacao in plano.alocacoes:
                # Buscar medida original para obter largura/comprimento
                medida_original = next(
                    (m for m in risco_completo.medidas_por_pagina if m.pagina == alocacao.numero_pagina),
                    None
                )
                
                if tem_pagina_dupla:
                    # PDF com dupla → sem gramatura por tamanho; usar média real da própria página
                    gram_tamanhos_pagina = None
                    total_pecas_pagina = sum(alocacao.producao_por_tamanho.values())
                    gram_ponderada = (
                        policy.real_average_from_plan(alocacao.kg_utilizado, total_pecas_pagina)
                        or gramatura_real_peca
                    )
                else:
                    # PDF sem dupla → gramatura real por tamanho funciona
                    gram_tamanhos_pagina = {}
                    if gram_por_tam:
                        for tam_str in alocacao.tamanhos_na_pagina.keys():
                            tam_int = int(tam_str) if isinstance(tam_str, str) else tam_str
                            gram_val = gram_por_tam.get(tam_int, gramatura_real_peca)
                            gram_tamanhos_pagina[str(tam_str)] = gram_val

                    # Gramatura ponderada da página (baseada na produção real)
                    total_pecas_pagina = sum(alocacao.producao_por_tamanho.values())
                    if total_pecas_pagina > 0 and gram_tamanhos_pagina:
                        gram_ponderada = sum(
                            alocacao.producao_por_tamanho.get(tam, 0) * gram_tamanhos_pagina.get(str(tam), gramatura_real_peca)
                            for tam in alocacao.tamanhos_na_pagina.keys()
                        ) / total_pecas_pagina
                    else:
                        gram_ponderada = gramatura_real_peca

                riscos_utilizados.append(RiscoUtilizado(
                    numero_pagina=alocacao.numero_pagina,
                    tamanhos_na_pagina={str(tamanho): quantidade for tamanho, quantidade in alocacao.tamanhos_na_pagina.items()},
                    eh_distribuicao_dupla=alocacao.tipo_pagina == TipoPagina.DUPLA,
                    quantidade_chapas=alocacao.chapas_alocadas,
                    distribuicao_produzida={str(tamanho): quantidade for tamanho, quantidade in alocacao.producao_por_tamanho.items()},
                    kg_utilizado=alocacao.kg_utilizado,
                    calculation_mode=policy.calculation_mode,
                    resource_unit=policy.resource_unit,
                    gramatura_real=gram_ponderada,
                    gramatura_por_tamanho_pagina=gram_tamanhos_pagina if gram_tamanhos_pagina else None,
                    largura=alocacao.largura or (medida_original.LARGURA if medida_original else None),
                    comprimento=alocacao.comprimento or (medida_original.COMPRIMENTO if medida_original else None)
                ))
            
            total_chapas = plano.total_chapas
            producao_real = plano.producao_real
            kg_gasto_teorico = plano.kg_gasto
            saldo_nao_alocado = plano.saldo_nao_alocado
            limitado_por_recurso = plano.limitado_por_recurso

            # Log de excesso produzido (para análise)
            if plano.excesso_total and any(v > 0 for v in plano.excesso_total.values()):
                print(f"[DEBUG] Excesso produzido: {plano.excesso_total}")
        
        # ========================================================================
        # VERIFICAÇÃO FINAL
        # ========================================================================
        
        total_pecas_produzidas = sum(producao_real.values())
        
        if saldo_nao_alocado:
            print(f"[DEBUG] AVISO: Saldo não alocado: {saldo_nao_alocado}")
        
        print(f"[DEBUG] === PLANO DE CORTE FINALIZADO ===")
        print(f"[DEBUG] Riscos gerados: {len(riscos_utilizados)}")
        print(f"[DEBUG] Total de chapas: {total_chapas}")
        print(f"[DEBUG] Produção real: {producao_real} = {total_pecas_produzidas} peças")
        print(f"[DEBUG] Recurso gasto: {kg_gasto_teorico:.2f} {policy.resource_unit}")
        print(f"[DEBUG] Recurso disponível: {kg_disponivel_ajustado:.2f} {policy.resource_unit}")
        
        # Retornar resultado com as quotas proporcionais exatas
        plano_corte_aproximado = total_distribuido < total_desejado

        return {
            'riscos_utilizados': riscos_utilizados,
            'distribuicao_final': quotas,  # ← QUOTAS NORMALIZADAS EXATAS
            'kg_gasto': kg_gasto_teorico,  # ← Usar kg TEÓRICO baseado nas peças
            'kg_gasto_plano_corte': kg_gasto_teorico,  # ← Agora é igual ao teórico
            'total_chapas': total_chapas,
            'viavel': _saldo_toleravel(saldo_nao_alocado) and total_distribuido >= total_desejado and kg_gasto_teorico <= kg_disponivel_ajustado,
            'plano_corte_aproximado': plano_corte_aproximado,
            'demanda_restante': {t: demanda_original[t] - quotas[t] for t in demanda_original},
            'saldo_nao_alocado': saldo_nao_alocado,
            'limitado_por_recurso': limitado_por_recurso,
            'producao_real': producao_real,
        }
    
    # ========================================================================
    # CÁLCULO DE CONSUMO REAL POR TAMANHO
    # ========================================================================

    @staticmethod
    def calcular_consumo_real_por_tamanho(
        demanda: Dict[str, int],
        medidas_por_pagina: List[MedidaPagina],
        gramatura_metro: float
    ) -> Tuple[Dict[str, float], float]:
        """
        Calcula o consumo REAL em kg para cada tamanho da demanda,
        usando a fórmula: folhas × comprimento_risco × gramatura_metro.

        Para cada tamanho:
          1. Encontra a(s) página(s) do risco que contêm esse tamanho
          2. folhas = demanda[tamanho] / x_riscado (peças por chapa daquele tamanho)
          3. consumo_kg = folhas × (ceil(COMPRIMENTO) + 3) / 100 × gramatura_metro / 1000

        Args:
            demanda: Dict com quantidade desejada por tamanho. Ex: {"2": 300, "4": 500}
            medidas_por_pagina: Lista de MedidaPagina do risco (com comprimento e grades)
            gramatura_metro: Gramatura do tecido em g/m

        Returns:
            Tuple de (consumo_por_tamanho, consumo_total)
            - consumo_por_tamanho: Dict com kg gasto por tamanho. Ex: {"2": 45.5, "4": 78.2}
            - consumo_total: float com total de kg
        """
        import math as _math

        consumo_por_tamanho: Dict[str, float] = {}

        # Mapear: para cada tamanho, qual página e quantas peças por chapa (x_riscado)
        # Se um tamanho aparece em múltiplas páginas, usamos a mais eficiente (maior x_riscado)
        tamanho_para_pagina: Dict[str, Tuple[float, int]] = {}  # {tamanho: (comprimento_arredondado, x_riscado)}

        for medida in medidas_por_pagina:
            comprimento_arred = _math.ceil(medida.COMPRIMENTO) + 3

            # Extrair tamanhos desta página
            tamanhos_pagina: Dict[str, int] = {}
            if medida.grades and len(medida.grades) > 0:
                for grade in medida.grades:
                    tamanhos_pagina[grade.tamanho] = grade.quantidade
            elif medida.tamanhos_na_pagina:
                tamanhos_pagina = medida.tamanhos_na_pagina
            elif medida.T and medida.P:
                tamanhos_pagina = {medida.T: medida.P}

            for tam, x_riscado in tamanhos_pagina.items():
                if x_riscado <= 0:
                    continue
                # Se já tem uma página pra este tamanho, manter a com maior x_riscado (mais eficiente)
                if tam in tamanho_para_pagina:
                    _, x_existente = tamanho_para_pagina[tam]
                    if x_riscado > x_existente:
                        tamanho_para_pagina[tam] = (comprimento_arred, x_riscado)
                else:
                    tamanho_para_pagina[tam] = (comprimento_arred, x_riscado)

        print(f"[DEBUG] === CALCULO CONSUMO REAL POR TAMANHO ===")
        print(f"[DEBUG] Gramatura metro: {gramatura_metro} g/m")
        print(f"[DEBUG] Mapeamento tamanho->pagina: {tamanho_para_pagina}")

        for tamanho, quantidade in demanda.items():
            if tamanho not in tamanho_para_pagina:
                print(f"[DEBUG] AVISO: Tamanho '{tamanho}' nao encontrado nas paginas do risco!")
                continue

            comprimento_arred, x_riscado = tamanho_para_pagina[tamanho]

            # Fórmula do vídeo do cliente:
            # folhas = quantidade_desejada / x_riscado
            # consumo_kg = folhas × comprimento_arredondado(cm) / 100(→m) × gramatura(g/m) / 1000(→kg)
            folhas = quantidade / x_riscado
            consumo_kg = folhas * (comprimento_arred / 100) * gramatura_metro / 1000

            consumo_por_tamanho[tamanho] = round(consumo_kg, 4)

            print(f"[DEBUG] Tamanho {tamanho}: {quantidade} pecas / {x_riscado} x_riscado = {folhas:.1f} folhas")
            print(f"[DEBUG]   comprimento={comprimento_arred}cm, consumo={consumo_kg:.4f} kg")

        consumo_total = round(sum(consumo_por_tamanho.values()), 4)

        print(f"[DEBUG] CONSUMO TOTAL REAL: {consumo_total:.4f} kg")
        print(f"[DEBUG] Consumo por tamanho: {consumo_por_tamanho}")

        return consumo_por_tamanho, consumo_total

    @staticmethod
    def _calcular_media_real_das_paginas(
        riscos_utilizados: List[RiscoUtilizado],
        calculation_mode: str = "weight",
    ) -> Optional[float]:
        """Calcula a média real final em g/peça a partir do plano de corte produzido."""
        total_kg_real = sum(r.kg_utilizado for r in riscos_utilizados)
        total_pecas_real = sum(sum(r.distribuicao_produzida.values()) for r in riscos_utilizados)

        if total_kg_real <= 0 or total_pecas_real <= 0:
            return None

        return get_consumption_policy(calculation_mode).real_average_from_plan(total_kg_real, total_pecas_real)

    @staticmethod
    def _calcular_media_real_da_distribuicao(
        kg_gasto: float,
        distribuicao_final: Dict[str, int],
        calculation_mode: str = "weight",
    ) -> Optional[float]:
        total_pecas = sum(distribuicao_final.values())
        if kg_gasto <= 0 or total_pecas <= 0:
            return None
        return get_consumption_policy(calculation_mode).real_average_from_plan(kg_gasto, total_pecas)

    @staticmethod
    def _response_para_variante(
        response: DistribuicaoResponse,
        variant_kind: Literal['base', 'surplus'],
        display_order: int,
        title: str,
        description: Optional[str] = None,
        source_variant_kind: Optional[Literal['base', 'surplus']] = None,
    ) -> DistribuicaoVariante:
        return DistribuicaoVariante(
            variant_kind=variant_kind,
            display_order=display_order,
            title=title,
            description=description,
            source_variant_kind=source_variant_kind,
            viavel=response.viavel,
            recurso_ilimitado=response.recurso_ilimitado,
            kg_disponivel_inicial=response.kg_disponivel_inicial,
            perda_tecido=response.perda_tecido,
            kg_ajustado=response.kg_ajustado,
            kg_gasto=response.kg_gasto,
            kg_sobrando=response.kg_sobrando,
            calculation_mode=response.calculation_mode,
            resource_unit=response.resource_unit,
            average_unit=response.average_unit,
            distribuicao_final=dict(response.distribuicao_final),
            producao_plano_corte=dict(response.producao_plano_corte),
            demanda_original=dict(response.demanda_original),
            riscos_utilizados=list(response.riscos_utilizados),
            total_chapas=response.total_chapas,
            houve_ajuste=response.houve_ajuste,
            tipo_ajuste=response.tipo_ajuste,
            gramatura_peca_inicial=response.gramatura_peca_inicial,
            gramatura_peca_real=response.gramatura_peca_real,
            mensagens=list(response.mensagens),
            plano_corte_aproximado=response.plano_corte_aproximado,
            kg_gasto_plano_corte=response.kg_gasto_plano_corte,
            consumo_real_por_tamanho=(
                dict(response.consumo_real_por_tamanho)
                if response.consumo_real_por_tamanho
                else None
            ),
            consumo_total_real=response.consumo_total_real,
            metodo_calculo=response.metodo_calculo,
            pecas_possiveis_media=response.pecas_possiveis_media,
            gramatura_real_por_tamanho=(
                dict(response.gramatura_real_por_tamanho)
                if response.gramatura_real_por_tamanho
                else None
            ),
            media_real_gramatura=response.media_real_gramatura,
            tem_pagina_dupla=response.tem_pagina_dupla,
        )

    @staticmethod
    def _normalizar_producao_por_tamanho(
        referencia_tamanhos: Dict[str, int],
        producao: Optional[Dict[str, int]],
    ) -> Dict[str, int]:
        normalizada: Dict[str, int] = {
            str(tamanho): 0 for tamanho in referencia_tamanhos.keys()
        }

        if not producao:
            return normalizada

        for tamanho, quantidade in producao.items():
            normalizada[str(tamanho)] = int(quantidade)

        return normalizada

    @staticmethod
    def _somar_producao_riscos_utilizados(riscos_utilizados: List[RiscoUtilizado]) -> Dict[str, int]:
        producao_total: Dict[str, int] = {}
        for risco in riscos_utilizados:
            for tamanho, quantidade in risco.distribuicao_produzida.items():
                producao_total[tamanho] = producao_total.get(tamanho, 0) + quantidade
        return producao_total

    @staticmethod
    def _somar_producao_variantes(variantes: List[DistribuicaoVariante]) -> Dict[str, int]:
        producao_total: Dict[str, int] = {}
        for variante in variantes:
            for tamanho, quantidade in variante.distribuicao_final.items():
                producao_total[tamanho] = producao_total.get(tamanho, 0) + quantidade
        return producao_total

    @staticmethod
    def _somar_producao_plano_variantes(variantes: List[DistribuicaoVariante]) -> Dict[str, int]:
        producao_total: Dict[str, int] = {}
        for variante in variantes:
            for tamanho, quantidade in variante.producao_plano_corte.items():
                producao_total[tamanho] = producao_total.get(tamanho, 0) + quantidade
        return producao_total

    @staticmethod
    def _somar_consumo_por_tamanho(variantes: List[DistribuicaoVariante]) -> Optional[Dict[str, float]]:
        if not any(variante.consumo_real_por_tamanho for variante in variantes):
            return None

        consumo_total: Dict[str, float] = {}
        for variante in variantes:
            if not variante.consumo_real_por_tamanho:
                continue
            for tamanho, consumo in variante.consumo_real_por_tamanho.items():
                consumo_total[tamanho] = round(consumo_total.get(tamanho, 0.0) + consumo, 4)

        return consumo_total or None

    @staticmethod
    def _calcular_gramatura_real_por_tamanho_variantes(
        variantes: List[DistribuicaoVariante],
        producao_total: Dict[str, int],
        consumo_total: Optional[Dict[str, float]],
    ) -> Optional[Dict[str, float]]:
        if not consumo_total:
            return None

        gramaturas: Dict[str, float] = {}
        for tamanho, consumo in consumo_total.items():
            quantidade = producao_total.get(tamanho, 0)
            if quantidade <= 0:
                continue
            gramaturas[tamanho] = round((consumo / quantidade) * 1000, 2)

        return gramaturas or None

    @staticmethod
    def _agrupar_riscos_variantes(variantes: List[DistribuicaoVariante]) -> List[RiscoUtilizado]:
        agrupados: Dict[int, RiscoUtilizado] = {}

        for variante in variantes:
            for risco in variante.riscos_utilizados:
                existente = agrupados.get(risco.numero_pagina)
                if existente is None:
                    agrupados[risco.numero_pagina] = RiscoUtilizado(
                        numero_pagina=risco.numero_pagina,
                        tamanhos_na_pagina=dict(risco.tamanhos_na_pagina),
                        eh_distribuicao_dupla=risco.eh_distribuicao_dupla,
                        quantidade_chapas=risco.quantidade_chapas,
                        distribuicao_produzida=dict(risco.distribuicao_produzida),
                        kg_utilizado=risco.kg_utilizado,
                        gramatura_real=risco.gramatura_real,
                        gramatura_por_tamanho_pagina=(
                            dict(risco.gramatura_por_tamanho_pagina)
                            if risco.gramatura_por_tamanho_pagina
                            else None
                        ),
                        largura=risco.largura,
                        comprimento=risco.comprimento,
                    )
                    continue

                existente.quantidade_chapas += risco.quantidade_chapas
                existente.kg_utilizado = round(existente.kg_utilizado + risco.kg_utilizado, 4)
                existente.eh_distribuicao_dupla = (
                    existente.eh_distribuicao_dupla or risco.eh_distribuicao_dupla
                )

                for tamanho, quantidade in risco.distribuicao_produzida.items():
                    existente.distribuicao_produzida[tamanho] = (
                        existente.distribuicao_produzida.get(tamanho, 0) + quantidade
                    )

                for tamanho, quantidade in risco.tamanhos_na_pagina.items():
                    existente.tamanhos_na_pagina[tamanho] = quantidade

                total_pecas = sum(existente.distribuicao_produzida.values())
                if total_pecas > 0:
                    existente.gramatura_real = round((existente.kg_utilizado / total_pecas) * 1000, 2)

        return [agrupados[numero] for numero in sorted(agrupados.keys())]

    @staticmethod
    def _buscar_melhor_resultado(
        demanda_original: Dict[str, int],
        kg_disponivel_ajustado: float,
        risco_analise: Dict,
        risco_completo: RiscoCorteResponse,
        gramatura_metro: float,
        gramatura_media_peca: float,
        calculation_mode: str = "weight",
    ) -> Dict:
        """
        Encontra o maior total de peças que o plano de corte consegue produzir
        MANTENDO a proporção do mix pedido.

        Reproduz o método conferido manualmente pelo cliente (validado em
        13/08/2026):

        1. Monta o plano de corte da grade desejada INTEIRA, sem limitar pelo
           tecido disponível.
        2. Soma o consumo desse plano.
        3. Se couber no tecido, é esse o resultado.
        4. Se não couber, divide o consumo pelas peças do plano → MÉDIA REAL
           (que já embute chapa inteira e o desperdício da página dupla, ao
           contrário da média estimada do risco).
        5. Tecido disponível ÷ média real = quantas peças cabem de fato.
        6. Redistribui esse total proporcionalmente pelo mix (Hamilton/Hare).
        7. Confere no plano de corte real; se não fechar, reduz e confere de
           novo até garantir que o plano é cortável.

        No passo 7 só reduzimos o alvo quando o corte foi limitado por FALTA DE
        RECURSO. Saldo remanescente por arredondamento de chapa (ex.: quota 208
        numa página de 3 peças/folha → 69 folhas → 207 peças) não é escassez de
        tecido e não pode encolher o alvo.
        """
        demanda_total = sum(demanda_original.values())
        policy = get_consumption_policy(calculation_mode)
        pecas_possiveis = policy.possible_pieces(kg_disponivel_ajustado, gramatura_media_peca)
        pecas_a_produzir = min(pecas_possiveis, demanda_total)

        def _tentar(alvo: int, recurso: Optional[float] = None) -> Dict:
            return DistribuicaoService.redistribuir_proporcional(
                demanda_original,
                kg_disponivel_ajustado if recurso is None else recurso,
                gramatura_media_peca,
                risco_analise,
                gramatura_metro,
                risco_completo,
                pecas_possiveis_override=alvo,
                gramatura_real_por_tamanho=None,
                tem_pagina_dupla=True,
                calculation_mode=policy.calculation_mode,
            )

        def _coube(resultado: Dict) -> bool:
            if resultado.get('limitado_por_recurso'):
                return False
            return resultado.get('kg_gasto', 0.0) <= kg_disponivel_ajustado

        resultado = _tentar(pecas_a_produzir)

        if _coube(resultado):
            return resultado

        # ------------------------------------------------------------------
        # Passos 1 e 2: plano da grade desejada inteira, SEM limite de tecido.
        # Precisa ser sem limite para medir o custo real da grade cheia — se o
        # alocador parasse na metade, a média sairia distorcida.
        # ------------------------------------------------------------------
        plano_cheio = _tentar(demanda_total, recurso=_RECURSO_SEM_LIMITE)
        producao_cheia = sum((plano_cheio.get('producao_real') or {}).values())
        custo_cheio = plano_cheio.get('kg_gasto', 0.0)

        # Passo 4: média real da grade cheia.
        media_real = policy.real_average_from_plan(custo_cheio, producao_cheia)

        producao_real = resultado.get('producao_real') or {}
        piso = sum(producao_real.values())

        if media_real:
            # Passo 5: quantas peças cabem de fato no tecido disponível.
            alvo_estimado = policy.possible_pieces(kg_disponivel_ajustado, media_real)
            print(
                f"[DEBUG] Grade cheia: {producao_cheia} pecas custam "
                f"{custo_cheio:.2f} {policy.resource_unit} -> media real "
                f"{media_real} {policy.average_unit}"
            )
            print(
                f"[DEBUG] Cabem {alvo_estimado} pecas em "
                f"{kg_disponivel_ajustado:.2f} {policy.resource_unit}"
            )
        else:
            alvo_estimado = pecas_a_produzir

        melhor = resultado

        # Passos 6 e 7: redistribui e confere, reduzindo se o plano não fechar.
        # A margem para cima cobre o caso de a média real subestimar levemente o
        # que cabe; o piso é a produção já comprovada, então nunca pioramos.
        teto = min(max(alvo_estimado, piso) + _MARGEM_BUSCA_PECAS, pecas_a_produzir - 1)
        baixo, alto = piso, teto
        while baixo <= alto:
            meio = (baixo + alto) // 2
            candidato = _tentar(meio)
            if _coube(candidato):
                melhor = candidato
                baixo = meio + 1
            else:
                alto = meio - 1

        print(
            f"[DEBUG] Alvo ajustado para {sum(melhor['distribuicao_final'].values())} "
            f"pecas (proporcional ao mix)"
        )
        return melhor

    # ========================================================================
    # GRAMATURA REAL POR PEÇA (para o AlocadorRiscos)
    # ========================================================================

    @staticmethod
    def _calcular_gramatura_real_por_tamanho(
        medidas_por_pagina: List,
        gramatura_metro: float
    ) -> Dict[int, float]:
        """
        Calcula a gramatura real (em gramas) por peça de cada tamanho,
        usando os dados físicos das páginas do risco.

        Fórmula: gramatura_g = (comprimento_arred_cm / 100) × gramatura_metro / x_riscado

        Onde:
        - comprimento_arred = ceil(COMPRIMENTO) + 3 (cm)
        - gramatura_metro = gramatura do tecido (g/m)
        - x_riscado = quantas peças daquele tamanho por chapa

        Returns:
            Dict {tamanho_int: gramas_por_peca}
            Ex: {2: 136.0, 4: 147.0, 6: 160.0, 8: 202.0, 10: 274.67, 12: 288.0}
        """
        import math as _math

        # Mapear: para cada tamanho, qual página e quantas peças por chapa
        # Se um tamanho aparece em múltiplas páginas, usamos a mais eficiente (maior x_riscado)
        tamanho_para_pagina: Dict[str, Tuple[float, int]] = {}

        for medida in medidas_por_pagina:
            comprimento_arred = _math.ceil(medida.COMPRIMENTO) + 3

            tamanhos_pagina: Dict[str, int] = {}
            if medida.grades and len(medida.grades) > 0:
                for grade in medida.grades:
                    tamanhos_pagina[grade.tamanho] = grade.quantidade
            elif medida.tamanhos_na_pagina:
                tamanhos_pagina = medida.tamanhos_na_pagina
            elif medida.T and medida.P:
                tamanhos_pagina = {medida.T: medida.P}

            for tam, x_riscado in tamanhos_pagina.items():
                if x_riscado <= 0:
                    continue
                if tam in tamanho_para_pagina:
                    _, x_existente = tamanho_para_pagina[tam]
                    if x_riscado > x_existente:
                        tamanho_para_pagina[tam] = (comprimento_arred, x_riscado)
                else:
                    tamanho_para_pagina[tam] = (comprimento_arred, x_riscado)

        gram_por_tamanho: Dict[int, float] = {}
        for tam_str, (comprimento_arred, x_riscado) in tamanho_para_pagina.items():
            # (comprimento_cm / 100 → metros) × gramatura_g/m / x_riscado
            gram_peca = (comprimento_arred / 100) * gramatura_metro / x_riscado
            try:
                gram_por_tamanho[int(tam_str)] = round(gram_peca, 2)
            except (ValueError, TypeError):
                pass

        print(f"[DEBUG] === GRAMATURA REAL POR TAMANHO (para AlocadorRiscos) ===")
        print(f"[DEBUG] Gramatura metro: {gramatura_metro} g/m")
        for tam, gram in sorted(gram_por_tamanho.items()):
            print(f"[DEBUG]   Tamanho {tam}: {gram:.2f} g/peça")

        return gram_por_tamanho

    # ========================================================================
    # MÉTODO PRINCIPAL
    # ========================================================================

    async def calcular_multiplas(
        self,
        request: DistribuicaoMultiplaRequest
    ) -> DistribuicaoMultiplaResponse:
        """Calcula múltiplas distribuições independentes usando o mesmo risco."""
        resultados: List[DistribuicaoMultiplaItemResponse] = []

        for distribuicao in request.distribuicoes:
            resultado = await self.calcular_distribuicao(
                DistribuicaoRequest(
                    risco_corte_id=request.risco_corte_id,
                    kg_disponivel=distribuicao.kg_disponivel,
                    recurso_ilimitado=distribuicao.recurso_ilimitado,
                    demanda_tamanhos=distribuicao.demanda_tamanhos,
                    # A flag de sobra e global da operacao, mas nao se aplica a um
                    # item a vontade — sem este "and not", o validator do request
                    # rejeitaria esse item e quebraria a operacao multi-cor inteira.
                    incluir_redistribuicao_sobra=(
                        request.incluir_redistribuicao_sobra and not distribuicao.recurso_ilimitado
                    ),
                )
            )
            resultados.append(
                DistribuicaoMultiplaItemResponse(
                    nome=distribuicao.nome,
                    resultado=resultado,
                )
            )

        return DistribuicaoMultiplaResponse(
            risco_corte_id=request.risco_corte_id,
            resultados=resultados,
            quantidade=len(resultados),
        )

    async def calcular_distribuicao(
        self,
        request: DistribuicaoRequest
    ) -> DistribuicaoResponse:
        """
        Método principal que orquestra todo o processo de cálculo de distribuição.
        
        Fluxo:
        1. Buscar risco do banco
        2. Calcular perda e kg ajustado
        3. Analisar estrutura do risco
        4. Otimizar distribuição
        5. Verificar viabilidade
        6. Ajustar se necessário (gramatura real ou redistribuição)
        7. Retornar resultado completo
        
        Args:
            request: DistribuicaoRequest com dados da requisição
        
        Returns:
            DistribuicaoResponse com resultado completo
        
        Raises:
            ValueError: Se risco não encontrado ou dados inválidos
        """
        mensagens = []
        
        # 1. Buscar risco
        risco = self.repository.buscar_por_id(request.risco_corte_id)
        if not risco:
            raise ValueError(f"Risco com ID {request.risco_corte_id} não encontrado")
        
        policy = get_consumption_policy(getattr(risco, "calculation_mode", "weight"))
        resource_unit = policy.resource_unit
        average_unit = policy.average_unit

        mensagens.append(f"[OK] Risco '{risco.nome_arquivo}' carregado com sucesso")
        
        # 2. Calcular perda e kg ajustado
        #
        # Producao a vontade: o motor roda com _RECURSO_SEM_LIMITE, mas TUDO que e
        # publicado (response, sobra, viabilidade, persistencia) usa os valores
        # zerados. Manter os dois nomes bem distintos e proposital — vazar o
        # 1e9 para um campo publicado seria um bug silencioso e grave.
        ilimitado = request.recurso_ilimitado
        kg_informado = 0.0 if ilimitado else request.kg_disponivel
        perda = 0.0 if ilimitado else self.calcular_perda(kg_informado, risco.gramatura_metro)
        kg_ajustado = 0.0 if ilimitado else self.calcular_kg_disponivel_ajustado(kg_informado, perda)
        kg_ajustado_motor = _RECURSO_SEM_LIMITE if ilimitado else kg_ajustado

        if ilimitado:
            mensagens.append("[OK] Producao a vontade: sem limite de material ou rolos")
        else:
            mensagens.append(f"[OK] Perda calculada: {perda:.2f} {resource_unit}")
            mensagens.append(f"[OK] Recurso disponivel ajustado: {kg_ajustado:.2f} {resource_unit}")
        
        # 3. Analisar risco
        risco_analise = self.analisar_risco(risco)
        mensagens.append(f"[OK] Risco analisado: {len(risco_analise['paginas_duplas'])} paginas duplas, "
                        f"{len(risco_analise['paginas_simples'])} paginas simples")
        
        tipo_ajuste = "nenhum"
        gramatura_real = None
        houve_ajuste = False

        demanda_total = sum(request.demanda_tamanhos.values())
        consumo_por_tamanho = None
        consumo_total_real = None
        gram_real = None
        pecas_possiveis_media = None
        metodo_calculo = "media_global"

        # A regra de negócio é do PDF inteiro: se existir ao menos uma página dupla,
        # todo o cálculo final precisa migrar para consumo por folha.
        tem_pagina_dupla = len(risco_analise['paginas_duplas']) > 0

        print(f"[DEBUG] === DISTRIBUICAO ===")
        print(f"[DEBUG] Demanda total: {demanda_total} pecas")
        print(
            "[DEBUG] Recurso disponivel: SEM LIMITE (producao a vontade)"
            if ilimitado
            else f"[DEBUG] Recurso disponivel: {kg_ajustado:.2f} {resource_unit}"
        )
        print(f"[DEBUG] Media por peca (media global): {risco.peso_medio_gramas_peca}{average_unit}")

        # Verificar se temos dados de página para o cálculo real
        tem_dados_para_consumo_real = (
            risco.medidas_por_pagina and len(risco.medidas_por_pagina) > 0
        )

        if tem_dados_para_consumo_real:
            # ==============================================================
            # FLUXO UNIFICADO: CONSUMO POR FOLHA
            # Usa o motor de alocação por página (bisseção) para TODOS os
            # PDFs com dados de página, independente de ter página dupla.
            # Gramatura real por tamanho é mantida como dado informacional.
            # ==============================================================
            metodo_calculo = "consumo_folha"
            pecas_possiveis_media = policy.possible_pieces(kg_ajustado_motor, risco.peso_medio_gramas_peca)

            print(f"[DEBUG] === FLUXO CONSUMO POR FOLHA (unificado) ===")
            print(f"[DEBUG] Pecas possiveis pela MEDIA (informativo): {pecas_possiveis_media}")
            print(f"[DEBUG] tem_pagina_dupla={tem_pagina_dupla}")

            mensagens.append(
                "[INFO] Consumo final calculado por folha para todas as páginas"
            )

            resultado = DistribuicaoService._buscar_melhor_resultado(
                request.demanda_tamanhos,
                kg_ajustado_motor,
                risco_analise,
                risco,
                risco.gramatura_metro,
                risco.peso_medio_gramas_peca,
                policy.calculation_mode,
            )

            consumo_total_real = resultado['kg_gasto']
            gramatura_real = DistribuicaoService._calcular_media_real_das_paginas(
                resultado['riscos_utilizados'],
                policy.calculation_mode,
            )

            producao_plano_corte = DistribuicaoService._normalizar_producao_por_tamanho(
                request.demanda_tamanhos,
                resultado.get('producao_real'),
            )
            total_redistribuido = sum(resultado['distribuicao_final'].values())
            total_plano_corte = sum(producao_plano_corte.values())
            print(
                f"[DEBUG] Resultado fluxo unificado: {total_redistribuido} pecas possiveis, "
                f"{total_plano_corte} pecas no plano, {consumo_total_real:.2f} kg"
            )

            # O ajuste é decidido pelo total efetivamente redistribuído, não pela
            # estimativa por média: o plano físico pode não fechar mesmo quando a
            # média sugeria que o tecido bastava.
            if total_redistribuido < demanda_total:
                tipo_ajuste = "redistribuicao_proporcional"
                houve_ajuste = True
                mensagens.append(
                    f"[ATENCAO] Escassez no plano por folha: {demanda_total} desejadas, "
                    f"{total_redistribuido} possíveis pelo mix e {total_plano_corte} no plano de corte"
                )
                mensagens.append(
                    f"[INFO] Consumo total real recalculado por folha: {consumo_total_real:.2f} {resource_unit} de {kg_ajustado:.2f} {resource_unit}"
                    if not ilimitado
                    else f"[INFO] Consumo total real por folha: {consumo_total_real:.2f} {resource_unit}"
                )
            else:
                mensagens.append(
                    f"[OK] Consumo total real por folha: {consumo_total_real:.2f} {resource_unit} (plano produz {total_plano_corte} peças)"
                )
        else:
            # ==================================================================
            # FLUXO LEGADO: SEM DADOS DE PÁGINA (retrocompatibilidade)
            # ==================================================================
            print(f"[DEBUG] Sem dados de pagina, usando fluxo por media global")
            metodo_calculo = "media_global"

            pecas_possiveis_media = policy.possible_pieces(kg_ajustado_motor, risco.peso_medio_gramas_peca)
            houve_escassez = pecas_possiveis_media < demanda_total

            if houve_escassez:
                print(f"[DEBUG] ESCASSEZ (media): demanda {demanda_total} > possivel {pecas_possiveis_media}")
                mensagens.append(f"[ATENCAO] Escassez: {demanda_total} desejadas, {pecas_possiveis_media} possiveis")
                mensagens.append("[INFO] Aplicando redistribuicao proporcional (Hamilton/Hare)...")

                resultado = DistribuicaoService.redistribuir_proporcional(
                    request.demanda_tamanhos,
                    kg_ajustado_motor,
                    risco.peso_medio_gramas_peca,
                    risco_analise,
                    risco.gramatura_metro,
                    risco,
                    pecas_possiveis_override=pecas_possiveis_media,
                    tem_pagina_dupla=tem_pagina_dupla,
                    calculation_mode=policy.calculation_mode,
                )

                tipo_ajuste = "redistribuicao_proporcional"
                houve_ajuste = True
                gramatura_real = risco.peso_medio_gramas_peca

                total_redistribuido = sum(resultado['distribuicao_final'].values())
                mensagens.append(f"[OK] Redistribuicao aplicada: {total_redistribuido} pecas")
            else:
                print(f"[DEBUG] SEM ESCASSEZ (media): demanda {demanda_total} <= possivel {pecas_possiveis_media}")

                resultado = DistribuicaoService.redistribuir_proporcional(
                    request.demanda_tamanhos,
                    kg_ajustado_motor,
                    risco.peso_medio_gramas_peca,
                    risco_analise,
                    risco.gramatura_metro,
                    risco,
                    pecas_possiveis_override=demanda_total,
                    tem_pagina_dupla=tem_pagina_dupla,
                    calculation_mode=policy.calculation_mode,
                )

        # ========================================================================
        # VERIFICAÇÃO FINAL E RESPONSE
        # ========================================================================

        producao_plano_corte = DistribuicaoService._normalizar_producao_por_tamanho(
            request.demanda_tamanhos,
            resultado.get('producao_real')
            or DistribuicaoService._somar_producao_riscos_utilizados(resultado['riscos_utilizados']),
        )
        total_produzido_estimado = sum(resultado['distribuicao_final'].values())
        total_produzido_plano = sum(producao_plano_corte.values())
        if ilimitado:
            # Sem limite de tecido a viabilidade depende so do plano fechar a grade:
            # o alocador ainda pode nao fechar por restricao de pagina/chapa, e nesse
            # caso o usuario precisa ver o aviso (por isso nao e hardcoded True).
            viavel_final = total_produzido_estimado >= demanda_total
        else:
            viavel_final = pecas_possiveis_media >= demanda_total and resultado['kg_gasto'] <= kg_ajustado

        if viavel_final:
            mensagens.append("[SUCESSO] Distribuicao viavel! Producao pode ser realizada.")
        else:
            mensagens.append("[ATENCAO] Tecido insuficiente para atender toda a demanda")

        if total_produzido_plano != total_produzido_estimado:
            mensagens.append(
                f"[INFO] Mix ajustado indica {total_produzido_estimado} peças possíveis, "
                f"mas o plano de corte produz {total_produzido_plano} peças."
            )

        # Producao a vontade nao tem sobra: nao havia limite para sobrar.
        kg_sobrando = 0.0 if ilimitado else max(0, kg_ajustado - resultado['kg_gasto'])

        # Calcular média real a partir das páginas utilizadas
        media_real_gramatura = None
        if resultado.get('riscos_utilizados'):
            media_real_gramatura = DistribuicaoService._calcular_media_real_das_paginas(
                resultado['riscos_utilizados'],
                policy.calculation_mode,
            )
            if media_real_gramatura is not None:
                print(f"[DEBUG] Média real: {media_real_gramatura} {policy.average_unit}")
                gramatura_real = media_real_gramatura

        base_response = DistribuicaoResponse(
            viavel=viavel_final,
            recurso_ilimitado=ilimitado,
            kg_disponivel_inicial=kg_informado,
            perda_tecido=perda,
            kg_ajustado=kg_ajustado,
            kg_gasto=resultado['kg_gasto'],
            kg_sobrando=kg_sobrando,
            calculation_mode=policy.calculation_mode,
            resource_unit=policy.resource_unit,
            average_unit=policy.average_unit,
            available_resource_initial=kg_informado,
            adjusted_resource=kg_ajustado,
            used_resource=resultado['kg_gasto'],
            remaining_resource=kg_sobrando,
            average_piece_consumption=risco.peso_medio_gramas_peca,
            distribuicao_final=resultado['distribuicao_final'],
            producao_plano_corte=producao_plano_corte,
            demanda_original=request.demanda_tamanhos,
            riscos_utilizados=resultado['riscos_utilizados'],
            total_chapas=resultado['total_chapas'],
            risco_corte_id=request.risco_corte_id,
            nome_risco=risco.nome_arquivo,
            gramatura_metro=risco.gramatura_metro or None,
            houve_ajuste=houve_ajuste,
            tipo_ajuste=tipo_ajuste,
            gramatura_peca_inicial=risco.peso_medio_gramas_peca,
            gramatura_peca_real=gramatura_real,
            mensagens=mensagens,
            plano_corte_aproximado=resultado.get('plano_corte_aproximado', False),
            kg_gasto_plano_corte=resultado.get('kg_gasto_plano_corte'),
            consumo_real_por_tamanho=None,
            consumo_total_real=consumo_total_real,
            metodo_calculo=metodo_calculo,
            # Sem limite, "pecas possiveis pela media" seria ~1e9/media: numero sem
            # significado para o usuario. Publica None (o calculo interno acima
            # continua usando o valor real para escolher o ramo do fluxo legado).
            pecas_possiveis_media=None if ilimitado else pecas_possiveis_media,
            gramatura_real_por_tamanho=None,
            media_real_gramatura=media_real_gramatura,
            tem_pagina_dupla=tem_pagina_dupla,
            selected_strategy='base_only',
            has_surplus_variant=False,
            variantes=[],
            consolidado_final=None,
        )

        base_variant = DistribuicaoService._response_para_variante(
            base_response,
            variant_kind='base',
            display_order=1,
            title='Distribuição Inicial',
            description='Distribuição base calculada a partir da demanda original informada.',
        )
        base_response.variantes = [base_variant]

        # Guarda defensiva: o validator do request ja barra a combinacao, mas
        # chamadas internas nao passam por ele. Sem limite nao existe sobra.
        if ilimitado or not request.incluir_redistribuicao_sobra:
            return base_response

        if base_response.kg_sobrando <= 0:
            base_response.mensagens.append(
                '[INFO] Redistribuição da sobra ignorada porque não restou tecido após a distribuição base.'
            )
            return base_response

        media_referencia_sobra = (
            base_response.media_real_gramatura
            or base_response.gramatura_peca_real
            or DistribuicaoService._calcular_media_real_da_distribuicao(
                base_response.kg_gasto,
                base_response.producao_plano_corte,
                policy.calculation_mode,
            )
            or risco.peso_medio_gramas_peca
        )

        pecas_extras_estimadas = policy.possible_pieces(
            base_response.kg_sobrando,
            media_referencia_sobra,
        )

        if pecas_extras_estimadas <= 0:
            base_response.mensagens.append(
                '[INFO] Redistribuição da sobra ignorada porque a sobra não comporta nem uma peça pela média real calculada.'
            )
            return base_response

        demanda_sobra = DistribuicaoService._aplicar_hamilton_hare(
            request.demanda_tamanhos,
            pecas_extras_estimadas,
        )
        total_demanda_sobra = sum(demanda_sobra.values())

        if total_demanda_sobra <= 0:
            base_response.mensagens.append(
                '[INFO] Redistribuição da sobra ignorada porque não foi possível derivar uma nova grade proporcional para a sobra.'
            )
            return base_response

        base_response.mensagens.append(
            f"[INFO] Redistribuindo {base_response.kg_sobrando:.2f} {resource_unit} restantes pela media real de {media_referencia_sobra:.2f} {average_unit} ({total_demanda_sobra} pecas estimadas)."
        )

        surplus_request = DistribuicaoRequest(
            risco_corte_id=request.risco_corte_id,
            kg_disponivel=base_response.kg_sobrando,
            demanda_tamanhos=demanda_sobra,
            incluir_redistribuicao_sobra=False,
        )
        surplus_response = await self.calcular_distribuicao(surplus_request)
        surplus_variant = DistribuicaoService._response_para_variante(
            surplus_response,
            variant_kind='surplus',
            display_order=2,
            title='Redistribuição da Sobra',
            description=(
                f"Redistribuicao proporcional da sobra usando {base_response.kg_sobrando:.2f} {resource_unit} "
                f"e a media real de {media_referencia_sobra:.2f} {average_unit} da variante base."
            ),
            source_variant_kind='base',
        )
        surplus_variant.tipo_ajuste = 'redistribuicao_sobra'

        total_surplus_produzido = sum(surplus_variant.producao_plano_corte.values())
        if total_surplus_produzido <= 0 or surplus_variant.kg_gasto <= 0:
            base_response.mensagens.append(
                '[INFO] Redistribuição da sobra não gerou produção adicional aproveitável; mantendo somente a distribuição base.'
            )
            return base_response

        variantes = [base_variant, surplus_variant]
        producao_consolidada = DistribuicaoService._somar_producao_variantes(variantes)
        producao_plano_corte_consolidada = DistribuicaoService._somar_producao_plano_variantes(variantes)
        riscos_consolidados = DistribuicaoService._agrupar_riscos_variantes(variantes)
        consumo_real_por_tamanho_total = DistribuicaoService._somar_consumo_por_tamanho(variantes)
        gramatura_real_por_tamanho_total = (
            DistribuicaoService._calcular_gramatura_real_por_tamanho_variantes(
                variantes,
                producao_consolidada,
                consumo_real_por_tamanho_total,
            )
        )
        kg_gasto_total = round(sum(variante.kg_gasto for variante in variantes), 4)
        total_chapas_total = sum(variante.total_chapas for variante in variantes)
        consumo_total_real_total = None
        if any(variante.consumo_total_real is not None for variante in variantes):
            consumo_total_real_total = round(
                sum((variante.consumo_total_real or 0.0) for variante in variantes),
                4,
            )
        media_real_total = DistribuicaoService._calcular_media_real_da_distribuicao(
            kg_gasto_total,
            producao_plano_corte_consolidada,
            policy.calculation_mode,
        )
        viavel_consolidado = (
            sum(producao_plano_corte_consolidada.values()) >= sum(request.demanda_tamanhos.values())
            and kg_gasto_total <= base_response.kg_ajustado
        )
        consolidado_final = DistribuicaoResumoConsolidado(
            producao_total=producao_consolidada,
            producao_plano_corte_total=producao_plano_corte_consolidada,
            kg_gasto_total=kg_gasto_total,
            kg_sobrando_total=surplus_variant.kg_sobrando,
            calculation_mode=policy.calculation_mode,
            resource_unit=policy.resource_unit,
            total_chapas_total=total_chapas_total,
            percentual_utilizacao_total=round(
                (kg_gasto_total / base_response.kg_ajustado) * 100,
                2,
            ) if base_response.kg_ajustado > 0 else 0.0,
        )

        mensagens_consolidadas = list(base_response.mensagens)
        mensagens_consolidadas.append(
            f"[OK] Redistribuição da sobra gerou {total_surplus_produzido} peças adicionais em {surplus_variant.total_chapas} chapas."
        )

        return DistribuicaoResponse(
            viavel=viavel_consolidado,
            kg_disponivel_inicial=base_response.kg_disponivel_inicial,
            perda_tecido=base_response.perda_tecido,
            kg_ajustado=base_response.kg_ajustado,
            kg_gasto=kg_gasto_total,
            kg_sobrando=surplus_variant.kg_sobrando,
            calculation_mode=policy.calculation_mode,
            resource_unit=policy.resource_unit,
            average_unit=policy.average_unit,
            available_resource_initial=base_response.kg_disponivel_inicial,
            adjusted_resource=base_response.kg_ajustado,
            used_resource=kg_gasto_total,
            remaining_resource=surplus_variant.kg_sobrando,
            average_piece_consumption=risco.peso_medio_gramas_peca,
            distribuicao_final=producao_consolidada,
            producao_plano_corte=producao_plano_corte_consolidada,
            demanda_original=request.demanda_tamanhos,
            riscos_utilizados=riscos_consolidados,
            total_chapas=total_chapas_total,
            risco_corte_id=request.risco_corte_id,
            nome_risco=risco.nome_arquivo,
            gramatura_metro=risco.gramatura_metro or None,
            houve_ajuste=True,
            tipo_ajuste='redistribuicao_sobra',
            gramatura_peca_inicial=base_response.gramatura_peca_inicial,
            gramatura_peca_real=media_real_total,
            mensagens=mensagens_consolidadas,
            plano_corte_aproximado=any(variante.plano_corte_aproximado for variante in variantes),
            kg_gasto_plano_corte=round(
                sum((variante.kg_gasto_plano_corte or variante.kg_gasto) for variante in variantes),
                4,
            ),
            consumo_real_por_tamanho=consumo_real_por_tamanho_total,
            consumo_total_real=consumo_total_real_total,
            metodo_calculo=base_response.metodo_calculo,
            pecas_possiveis_media=base_response.pecas_possiveis_media,
            gramatura_real_por_tamanho=gramatura_real_por_tamanho_total,
            media_real_gramatura=media_real_total,
            tem_pagina_dupla=tem_pagina_dupla,
            selected_strategy='base_plus_surplus',
            has_surplus_variant=True,
            variantes=variantes,
            consolidado_final=consolidado_final,
        )


def get_distribuicao_service(repository=Depends(get_risk_cut_repository)) -> DistribuicaoService:
    """Dependency provider para DistribuicaoService"""
    return DistribuicaoService(repository=repository)

