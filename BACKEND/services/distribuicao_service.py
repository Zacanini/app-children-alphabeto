"""
Serviço de Distribuição de Produção Têxtil
Implementa lógica de otimização de recursos e distribuição de tamanhos
"""

import math
from typing import Dict, List, Tuple, Optional
from fastapi import Depends
from models.distribuicao import (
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
    TipoPagina
)
from services.alocador_riscos import (
    AlocadorRiscos,
    criar_paginas_do_risco
)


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
    if tamanho.isdigit():
        return int(tamanho)
    
    # Mapeamento de tamanhos alfabéticos (ordem crescente de tamanho físico)
    mapa_alfabetico = {
        'PP': 50, 'P': 100, 'M': 200, 'G': 300, 
        'GG': 400, 'XG': 500, 'XGG': 600, 'EG': 700,
        'EGG': 800, 'EXG': 900
    }
    return mapa_alfabetico.get(tamanho.upper(), 0)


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
                    chapas_para_tamanho = math.ceil(demanda_tamanho / qtd_por_chapa)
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
            
            # Calcular chapas necessárias
            qtd_por_chapa = medida.P
            chapas_necessarias = math.ceil(demanda_tamanho / qtd_por_chapa)
            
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
    # ETAPA 6: RECÁLCULO COM GRAMATURA REAL
    # ========================================================================
    
    @staticmethod
    def recalcular_com_gramatura_real(
        resultado_inicial: Dict,
        kg_disponivel_ajustado: float,
        risco_analise: Dict,
        gramatura_metro: float,
        risco_completo: RiscoCorteResponse,
        demanda_original: Dict[str, int]
    ) -> Dict:
        """
        Recalcula a distribuição usando o peso_medio_gramas_peca do RISCO.
        
        CORREÇÃO: Usa peso médio do risco cadastrado, não calcula a partir do resultado.
        
        Args:
            resultado_inicial: Resultado da otimização inicial
            kg_disponivel_ajustado: Kg disponível
            risco_analise: Análise do risco
            gramatura_metro: Gramatura do tecido
            risco_completo: Risco completo
            demanda_original: Demanda original
        
        Returns:
            Novo resultado otimizado
        """
        # CORREÇÃO: Usar peso médio do RISCO, não calcular a partir do resultado distorcido
        gramatura_real_peca = risco_completo.peso_medio_gramas_peca
        
        print(f"[DEBUG] recalcular_com_gramatura_real: usando {gramatura_real_peca}g do risco")
        
        # Recalcular quantidade possível com gramatura do RISCO
        pecas_possiveis = DistribuicaoService.calcular_pecas_possiveis(
            kg_disponivel_ajustado,
            gramatura_real_peca
        )
        
        # Se a quantidade possível é menor que a demanda, redistribuir
        demanda_total = sum(demanda_original.values())
        
        print(f"[DEBUG] Peças possíveis: {pecas_possiveis}, Demanda: {demanda_total}")
        
        if pecas_possiveis < demanda_total:
            # Redistribuir proporcionalmente
            return DistribuicaoService.redistribuir_proporcional(
                demanda_original,
                kg_disponivel_ajustado,
                gramatura_real_peca,
                risco_analise,
                gramatura_metro,
                risco_completo,
                pecas_possiveis_override=pecas_possiveis
            )
        
        return resultado_inicial
    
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
        tem_pagina_dupla: bool = False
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
        if pecas_possiveis_override is not None:
            pecas_possiveis = int(pecas_possiveis_override)
        else:
            pecas_possiveis = DistribuicaoService.calcular_pecas_possiveis(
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
                'demanda_restante': demanda_original.copy()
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
        print(f"[DEBUG] Gramatura por peça (média): {gramatura_real_peca:.2f}g")
        print(f"[DEBUG] Kg disponível: {kg_disponivel_ajustado:.2f}kg")
        
        # Obter gramatura por tamanho — PRIORIZAR o parâmetro calculado (gramatura real)
        # NOTA: será anulado abaixo se o PDF tiver páginas duplas
        gram_por_tam: Dict[int, float] = {}
        if gramatura_real_por_tamanho:
            gram_por_tam = gramatura_real_por_tamanho
            print(f"[DEBUG] Gramatura REAL por tamanho (calculada): {gram_por_tam}")
        elif hasattr(risco_completo, 'calculos_intermediarios') and risco_completo.calculos_intermediarios:
            # Fallback legado (compatibilidade)
            gram_dict = risco_completo.calculos_intermediarios.gramatura_por_tamanho
            if gram_dict:
                for k, v in gram_dict.items():
                    try:
                        gram_por_tam[int(k)] = v
                    except (ValueError, TypeError):
                        pass
                print(f"[DEBUG] Gramatura por tamanho (legado): {gram_por_tam}")

        if tem_pagina_dupla:
            # PDF com dupla → gramatura real por tamanho é inválida
            gram_por_tam = {}
            print(f"[DEBUG] PDF tem página dupla → gram_por_tam DESATIVADO, usando cálculo por página")

        # Inicializar alocador inteligente
        alocador = AlocadorRiscos(
            gramatura_peca=gramatura_real_peca,
            kg_disponivel=kg_disponivel_ajustado,
            gramatura_por_tamanho=gram_por_tam,
            gramatura_metro=gramatura_metro,
            usar_kg_por_pagina=tem_pagina_dupla
        )
        
        # Converter páginas do risco para o formato do alocador
        riscos_utilizados = []
        total_chapas = 0
        producao_real = {t: 0 for t in quotas.keys()}
        kg_gasto_teorico = 0.0
        saldo_nao_alocado = {}
        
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
                    if total_pecas_pagina > 0:
                        gram_ponderada = (alocacao.kg_utilizado / total_pecas_pagina) * 1000
                    else:
                        gram_ponderada = gramatura_real_peca
                else:
                    # PDF sem dupla → gramatura real por tamanho funciona
                    gram_tamanhos_pagina = {}
                    if gram_por_tam:
                        for tam_str in alocacao.tamanhos_na_pagina.keys():
                            tam_int = int(tam_str) if isinstance(tam_str, str) else tam_str
                            gram_val = gram_por_tam.get(tam_int, gram_por_tam.get(str(tam_str), gramatura_real_peca))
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
                    tamanhos_na_pagina=alocacao.tamanhos_na_pagina,
                    eh_distribuicao_dupla=alocacao.tipo_pagina == TipoPagina.DUPLA,
                    quantidade_chapas=alocacao.chapas_alocadas,
                    distribuicao_produzida=alocacao.producao_por_tamanho,
                    kg_utilizado=alocacao.kg_utilizado,
                    gramatura_real=gram_ponderada,
                    gramatura_por_tamanho_pagina=gram_tamanhos_pagina if gram_tamanhos_pagina else None,
                    largura=alocacao.largura or (medida_original.LARGURA if medida_original else None),
                    comprimento=alocacao.comprimento or (medida_original.COMPRIMENTO if medida_original else None)
                ))
            
            total_chapas = plano.total_chapas
            producao_real = plano.producao_real
            kg_gasto_teorico = plano.kg_gasto
            saldo_nao_alocado = plano.saldo_nao_alocado
            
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
        print(f"[DEBUG] Kg gasto: {kg_gasto_teorico:.2f}")
        print(f"[DEBUG] Kg disponível: {kg_disponivel_ajustado:.2f}")
        
        # Retornar resultado com as quotas proporcionais exatas
        plano_corte_aproximado = total_distribuido < total_desejado

        return {
            'riscos_utilizados': riscos_utilizados,
            'distribuicao_final': quotas,  # ← QUOTAS NORMALIZADAS EXATAS
            'kg_gasto': kg_gasto_teorico,  # ← Usar kg TEÓRICO baseado nas peças
            'kg_gasto_plano_corte': kg_gasto_teorico,  # ← Agora é igual ao teórico
            'total_chapas': total_chapas,
            'viavel': total_distribuido >= total_desejado and kg_gasto_teorico <= kg_disponivel_ajustado,
            'plano_corte_aproximado': plano_corte_aproximado,
            'demanda_restante': {t: demanda_original[t] - quotas[t] for t in demanda_original},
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
    def _calcular_media_real_das_paginas(riscos_utilizados: List[RiscoUtilizado]) -> Optional[float]:
        """Calcula a média real final em g/peça a partir do plano de corte produzido."""
        total_kg_real = sum(r.kg_utilizado for r in riscos_utilizados)
        total_pecas_real = sum(sum(r.distribuicao_produzida.values()) for r in riscos_utilizados)

        if total_kg_real <= 0 or total_pecas_real <= 0:
            return None

        return round((total_kg_real / total_pecas_real) * 1000, 2)

    @staticmethod
    def _calcular_media_real_da_distribuicao(
        kg_gasto: float,
        distribuicao_final: Dict[str, int]
    ) -> Optional[float]:
        total_pecas = sum(distribuicao_final.values())
        if kg_gasto <= 0 or total_pecas <= 0:
            return None
        return round((kg_gasto / total_pecas) * 1000, 2)

    @staticmethod
    def _response_para_variante(
        response: DistribuicaoResponse,
        variant_kind: str,
        display_order: int,
        title: str,
        description: Optional[str] = None,
        source_variant_kind: Optional[str] = None,
    ) -> DistribuicaoVariante:
        return DistribuicaoVariante(
            variant_kind=variant_kind,
            display_order=display_order,
            title=title,
            description=description,
            source_variant_kind=source_variant_kind,
            viavel=response.viavel,
            kg_disponivel_inicial=response.kg_disponivel_inicial,
            perda_tecido=response.perda_tecido,
            kg_ajustado=response.kg_ajustado,
            kg_gasto=response.kg_gasto,
            kg_sobrando=response.kg_sobrando,
            distribuicao_final=dict(response.distribuicao_final),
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
    def _somar_producao_variantes(variantes: List[DistribuicaoVariante]) -> Dict[str, int]:
        producao_total: Dict[str, int] = {}
        for variante in variantes:
            for tamanho, quantidade in variante.distribuicao_final.items():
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
    def _buscar_melhor_resultado_pagina_dupla(
        demanda_original: Dict[str, int],
        kg_disponivel_ajustado: float,
        risco_analise: Dict,
        risco_completo: RiscoCorteResponse,
        gramatura_metro: float,
        gramatura_media_peca: float,
    ) -> Dict:
        """
        Para PDFs com página dupla, usa o plano por folha como fonte de verdade.

        1. Tenta atender a demanda original completa.
        2. Se não couber, busca por bisseção a maior quantidade total de peças que
           ainda caiba no tecido disponível.
        """
        demanda_total = sum(demanda_original.values())

        resultado_completo = DistribuicaoService.redistribuir_proporcional(
            demanda_original,
            kg_disponivel_ajustado,
            gramatura_media_peca,
            risco_analise,
            gramatura_metro,
            risco_completo,
            pecas_possiveis_override=demanda_total,
            gramatura_real_por_tamanho=None,
            tem_pagina_dupla=True,
        )

        if resultado_completo['kg_gasto'] <= kg_disponivel_ajustado:
            return resultado_completo

        melhor_resultado = DistribuicaoService.redistribuir_proporcional(
            demanda_original,
            kg_disponivel_ajustado,
            gramatura_media_peca,
            risco_analise,
            gramatura_metro,
            risco_completo,
            pecas_possiveis_override=0,
            gramatura_real_por_tamanho=None,
            tem_pagina_dupla=True,
        )

        minimo = 0
        maximo = demanda_total - 1

        while minimo <= maximo:
            meio = (minimo + maximo) // 2
            candidato = DistribuicaoService.redistribuir_proporcional(
                demanda_original,
                kg_disponivel_ajustado,
                gramatura_media_peca,
                risco_analise,
                gramatura_metro,
                risco_completo,
                pecas_possiveis_override=meio,
                gramatura_real_por_tamanho=None,
                tem_pagina_dupla=True,
            )

            if candidato['kg_gasto'] <= kg_disponivel_ajustado:
                melhor_resultado = candidato
                minimo = meio + 1
            else:
                maximo = meio - 1

        return melhor_resultado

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
        
        mensagens.append(f"[OK] Risco '{risco.nome_arquivo}' carregado com sucesso")
        
        # 2. Calcular perda e kg ajustado
        perda = self.calcular_perda(request.kg_disponivel, risco.gramatura_metro)
        kg_ajustado = self.calcular_kg_disponivel_ajustado(request.kg_disponivel, perda)
        
        mensagens.append(f"[OK] Perda calculada: {perda:.2f} kg")
        mensagens.append(f"[OK] Kg disponivel ajustado: {kg_ajustado:.2f} kg")
        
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
        if tem_pagina_dupla:
            print(f"[DEBUG] PDF tem página dupla → gramatura real por tamanho DESATIVADA")

        print(f"[DEBUG] === DISTRIBUICAO ===")
        print(f"[DEBUG] Demanda total: {demanda_total} pecas")
        print(f"[DEBUG] Kg disponivel: {kg_ajustado:.2f} kg")
        print(f"[DEBUG] Peso medio por peca (media global): {risco.peso_medio_gramas_peca}g")

        # Verificar se temos dados de página para o cálculo real
        tem_dados_para_consumo_real = (
            risco.medidas_por_pagina and len(risco.medidas_por_pagina) > 0
        )

        if tem_dados_para_consumo_real:
            if tem_pagina_dupla:
                # ==============================================================
                # FLUXO ESPECÍFICO PARA PDF COM PÁGINA DUPLA
                # 1. Usa a média apenas como informação inicial
                # 2. Gera o plano de corte usando consumo por folha para TODAS as páginas
                # 3. Calcula a média real final somente ao fim do processo
                # ==============================================================
                metodo_calculo = "consumo_folha"
                pecas_possiveis_media = int((kg_ajustado * 1000) / risco.peso_medio_gramas_peca)

                print(f"[DEBUG] === FLUXO PÁGINA DUPLA ===")
                print(f"[DEBUG] Pecas possiveis pela MEDIA (informativo): {pecas_possiveis_media}")

                mensagens.append(
                    "[INFO] PDF com página dupla detectado: o consumo final será calculado por folha para todas as páginas"
                )

                resultado = DistribuicaoService._buscar_melhor_resultado_pagina_dupla(
                    request.demanda_tamanhos,
                    kg_ajustado,
                    risco_analise,
                    risco,
                    risco.gramatura_metro,
                    risco.peso_medio_gramas_peca,
                )

                consumo_total_real = resultado['kg_gasto']
                gramatura_real = DistribuicaoService._calcular_media_real_das_paginas(
                    resultado['riscos_utilizados']
                )

                total_redistribuido = sum(resultado['distribuicao_final'].values())
                print(f"[DEBUG] Resultado fluxo dupla: {total_redistribuido} pecas, {consumo_total_real:.2f} kg")

                if total_redistribuido < demanda_total:
                    tipo_ajuste = "redistribuicao_proporcional"
                    houve_ajuste = True
                    mensagens.append(
                        f"[ATENCAO] Escassez no plano por folha: {demanda_total} desejadas, {total_redistribuido} possíveis"
                    )
                    mensagens.append(
                        f"[INFO] Consumo total real recalculado por folha: {consumo_total_real:.2f} kg de {kg_ajustado:.2f} kg"
                    )
                else:
                    mensagens.append(
                        f"[OK] Consumo total real por folha: {consumo_total_real:.2f} kg (cabe no tecido disponível)"
                    )
            else:
                # ==============================================================
                # FLUXO PARA PDF SEM PÁGINA DUPLA
                # media → distribui (auxiliar) → calcula gramatura real por tamanho →
                # redistribui usando gramatura real → distribui chapas
                # ==============================================================
                metodo_calculo = "gramatura_real"

                # ------------------------------------------------------------------
                # PASSO 2: DISTRIBUIÇÃO AUXILIAR pela média
                # A distribuição pela média não desaparece — ela vira o
                # "passo intermediário" que gera os números necessários.
                # ------------------------------------------------------------------
                pecas_possiveis_media = int((kg_ajustado * 1000) / risco.peso_medio_gramas_peca)
                print(f"[DEBUG] === PASSO 2: DISTRIBUICAO AUXILIAR (media) ===")
                print(f"[DEBUG] Pecas possiveis pela MEDIA: {pecas_possiveis_media}")

                if pecas_possiveis_media < demanda_total:
                    # Média diz escassez → gera grade reduzida (Hamilton/Hare)
                    grade_auxiliar = DistribuicaoService._aplicar_hamilton_hare(
                        request.demanda_tamanhos, pecas_possiveis_media
                    )
                    print(f"[DEBUG] Media diz ESCASSEZ: {demanda_total} desejadas > {pecas_possiveis_media} possiveis")
                    print(f"[DEBUG] Grade auxiliar (reduzida): {grade_auxiliar}")
                    mensagens.append(
                        f"[INFO] Distribuicao auxiliar (media): {pecas_possiveis_media} pecas "
                        f"(media diz que faltam {demanda_total - pecas_possiveis_media})"
                    )
                else:
                    # Média diz que cabe → grade auxiliar = demanda original
                    grade_auxiliar = dict(request.demanda_tamanhos)
                    print(f"[DEBUG] Media diz SEM ESCASSEZ: demanda {demanda_total} <= possivel {pecas_possiveis_media}")
                    print(f"[DEBUG] Grade auxiliar = demanda original")

                # ------------------------------------------------------------------
                # PASSO 3: CALCULAR CONSUMO REAL a partir da grade auxiliar
                # Fórmula: folhas × comprimento_risco × gramatura_metro
                # ------------------------------------------------------------------
                print(f"[DEBUG] === PASSO 3: CONSUMO REAL (a partir da grade auxiliar) ===")
                consumo_auxiliar, total_auxiliar = (
                    DistribuicaoService.calcular_consumo_real_por_tamanho(
                        grade_auxiliar,
                        risco.medidas_por_pagina,
                        risco.gramatura_metro
                    )
                )
                print(f"[DEBUG] Consumo real da grade auxiliar: {total_auxiliar:.4f} kg")
                mensagens.append(f"[INFO] Consumo real da grade auxiliar: {total_auxiliar:.2f} kg")

                # ------------------------------------------------------------------
                # PASSO 4: VERIFICAR se a demanda ORIGINAL cabe pelo cálculo real
                # ------------------------------------------------------------------
                print(f"[DEBUG] === PASSO 4: VERIFICAR DEMANDA ORIGINAL ===")
                consumo_original, total_original = (
                    DistribuicaoService.calcular_consumo_real_por_tamanho(
                        request.demanda_tamanhos,
                        risco.medidas_por_pagina,
                        risco.gramatura_metro
                    )
                )
                print(f"[DEBUG] Consumo real da demanda ORIGINAL ({demanda_total} pecas): {total_original:.4f} kg")
                print(f"[DEBUG] Kg disponivel: {kg_ajustado:.2f} kg")
                print(f"[DEBUG] Resultado: {'CABE' if total_original <= kg_ajustado else 'NAO CABE'}")

                gram_real = DistribuicaoService._calcular_gramatura_real_por_tamanho(
                    risco.medidas_por_pagina,
                    risco.gramatura_metro
                )
                print(f"[DEBUG] Gramatura real por tamanho para plano de corte: {gram_real}")

                if total_original <= kg_ajustado:
                    # A demanda ORIGINAL cabe pelo cálculo real!
                    print(f"[DEBUG] DEMANDA ORIGINAL CABE (calculo real)!")
                    consumo_por_tamanho = consumo_original
                    consumo_total_real = total_original

                    if pecas_possiveis_media < demanda_total:
                        mensagens.append(
                            f"[OK] A media indicaria escassez ({pecas_possiveis_media} pecas), "
                            f"mas o calculo real mostra que {demanda_total} pecas cabem "
                            f"(consumo: {total_original:.2f} kg de {kg_ajustado:.2f} kg)"
                        )
                    else:
                        mensagens.append(
                            f"[OK] Consumo real: {total_original:.2f} kg (cabe no tecido disponivel)"
                        )

                    # PASSO 5: DISTRIBUIR CHAPAS com demanda original (gramatura real)
                    resultado = DistribuicaoService.redistribuir_proporcional(
                        request.demanda_tamanhos,
                        kg_ajustado,
                        risco.peso_medio_gramas_peca,
                        risco_analise,
                        risco.gramatura_metro,
                        risco,
                        pecas_possiveis_override=demanda_total,
                        gramatura_real_por_tamanho=gram_real,
                        tem_pagina_dupla=False
                    )
                else:
                    # Não cabe nem pelo cálculo real → redistribuir com consumo real
                    print(f"[DEBUG] ESCASSEZ REAL: consumo {total_original:.2f} > disponivel {kg_ajustado:.2f}")

                    fator_reducao = kg_ajustado / total_original
                    pecas_possiveis_real = int(demanda_total * fator_reducao)

                    print(f"[DEBUG] Fator reducao (real): {fator_reducao:.4f}")
                    print(f"[DEBUG] Pecas possiveis (real): {pecas_possiveis_real}")

                    mensagens.append(
                        f"[ATENCAO] Escassez real: consumo de {total_original:.2f} kg "
                        f"excede {kg_ajustado:.2f} kg disponiveis"
                    )
                    mensagens.append("[INFO] Redistribuindo com base no consumo real (Hamilton/Hare)...")

                    tipo_ajuste = "redistribuicao_proporcional"
                    houve_ajuste = True

                    # PASSO 5: DISTRIBUIR CHAPAS com grade redistribuída (gramatura real)
                    resultado = DistribuicaoService.redistribuir_proporcional(
                        request.demanda_tamanhos,
                        kg_ajustado,
                        risco.peso_medio_gramas_peca,
                        risco_analise,
                        risco.gramatura_metro,
                        risco,
                        pecas_possiveis_override=pecas_possiveis_real,
                        gramatura_real_por_tamanho=gram_real,
                        tem_pagina_dupla=False
                    )

                    total_redistribuido = sum(resultado['distribuicao_final'].values())
                    mensagens.append(f"[OK] Redistribuicao aplicada: {total_redistribuido} pecas")
                    print(f"[DEBUG] Apos redistribuicao: {total_redistribuido} pecas")

                    # Recalcular consumo real com a grade redistribuída final
                    consumo_por_tamanho, consumo_total_real = (
                        DistribuicaoService.calcular_consumo_real_por_tamanho(
                            resultado['distribuicao_final'],
                            risco.medidas_por_pagina,
                            risco.gramatura_metro
                        )
                    )
        else:
            # ==================================================================
            # FLUXO LEGADO: SEM DADOS DE PÁGINA (retrocompatibilidade)
            # ==================================================================
            print(f"[DEBUG] Sem dados de pagina, usando fluxo por media global")
            metodo_calculo = "media_global"

            pecas_possiveis_media = int((kg_ajustado * 1000) / risco.peso_medio_gramas_peca)
            houve_escassez = pecas_possiveis_media < demanda_total

            if houve_escassez:
                print(f"[DEBUG] ESCASSEZ (media): demanda {demanda_total} > possivel {pecas_possiveis_media}")
                mensagens.append(f"[ATENCAO] Escassez: {demanda_total} desejadas, {pecas_possiveis_media} possiveis")
                mensagens.append("[INFO] Aplicando redistribuicao proporcional (Hamilton/Hare)...")

                resultado = DistribuicaoService.redistribuir_proporcional(
                    request.demanda_tamanhos,
                    kg_ajustado,
                    risco.peso_medio_gramas_peca,
                    risco_analise,
                    risco.gramatura_metro,
                    risco,
                    pecas_possiveis_override=pecas_possiveis_media,
                    tem_pagina_dupla=tem_pagina_dupla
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
                    kg_ajustado,
                    risco.peso_medio_gramas_peca,
                    risco_analise,
                    risco.gramatura_metro,
                    risco,
                    pecas_possiveis_override=demanda_total,
                    tem_pagina_dupla=tem_pagina_dupla
                )

        # ========================================================================
        # VERIFICAÇÃO FINAL E RESPONSE
        # ========================================================================

        total_produzido_final = sum(resultado['distribuicao_final'].values())
        viavel_final = total_produzido_final >= demanda_total and resultado['kg_gasto'] <= kg_ajustado

        if viavel_final:
            mensagens.append("[SUCESSO] Distribuicao viavel! Producao pode ser realizada.")
        else:
            mensagens.append("[ATENCAO] Tecido insuficiente para atender toda a demanda")

        kg_sobrando = max(0, kg_ajustado - resultado['kg_gasto'])

        if not tem_pagina_dupla and gram_real and total_produzido_final > 0:
            soma_gramatura_ponderada = 0.0
            total_pecas_com_gramatura = 0

            for tamanho, quantidade in resultado['distribuicao_final'].items():
                try:
                    gramatura_tamanho = gram_real.get(int(tamanho))
                except (TypeError, ValueError):
                    gramatura_tamanho = None

                if gramatura_tamanho is None or quantidade <= 0:
                    continue

                soma_gramatura_ponderada += gramatura_tamanho * quantidade
                total_pecas_com_gramatura += quantidade

            if total_pecas_com_gramatura > 0:
                gramatura_real = round(soma_gramatura_ponderada / total_pecas_com_gramatura, 2)

        # Calcular média real quando PDF tem páginas duplas
        media_real_gramatura = None
        if tem_pagina_dupla and resultado.get('riscos_utilizados'):
            media_real_gramatura = DistribuicaoService._calcular_media_real_das_paginas(
                resultado['riscos_utilizados']
            )
            if media_real_gramatura is not None:
                print(f"[DEBUG] Média real gramatura (dupla): {media_real_gramatura} g/peça")
                gramatura_real = media_real_gramatura

        base_response = DistribuicaoResponse(
            viavel=viavel_final,
            kg_disponivel_inicial=request.kg_disponivel,
            perda_tecido=perda,
            kg_ajustado=kg_ajustado,
            kg_gasto=resultado['kg_gasto'],
            kg_sobrando=kg_sobrando,
            distribuicao_final=resultado['distribuicao_final'],
            demanda_original=request.demanda_tamanhos,
            riscos_utilizados=resultado['riscos_utilizados'],
            total_chapas=resultado['total_chapas'],
            risco_corte_id=request.risco_corte_id,
            nome_risco=risco.nome_arquivo,
            gramatura_metro=risco.gramatura_metro,
            houve_ajuste=houve_ajuste,
            tipo_ajuste=tipo_ajuste,
            gramatura_peca_inicial=risco.peso_medio_gramas_peca,
            gramatura_peca_real=gramatura_real,
            mensagens=mensagens,
            plano_corte_aproximado=resultado.get('plano_corte_aproximado', False),
            kg_gasto_plano_corte=resultado.get('kg_gasto_plano_corte'),
            consumo_real_por_tamanho=consumo_por_tamanho,
            consumo_total_real=consumo_total_real,
            metodo_calculo=metodo_calculo,
            pecas_possiveis_media=pecas_possiveis_media,
            gramatura_real_por_tamanho={str(k): v for k, v in gram_real.items()} if gram_real else None,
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

        if not request.incluir_redistribuicao_sobra:
            return base_response

        if not base_response.viavel:
            base_response.mensagens.append(
                '[INFO] Redistribuição da sobra ignorada porque a distribuição base ainda não atende a demanda original.'
            )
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
                base_response.distribuicao_final,
            )
            or risco.peso_medio_gramas_peca
        )

        pecas_extras_estimadas = DistribuicaoService.calcular_pecas_possiveis(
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
            f"[INFO] Redistribuindo {base_response.kg_sobrando:.2f} kg restantes pela média real de {media_referencia_sobra:.2f} g/peça ({total_demanda_sobra} peças estimadas)."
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
                f"Redistribuição proporcional da sobra usando {base_response.kg_sobrando:.2f} kg "
                f"e a média real de {media_referencia_sobra:.2f} g/peça da variante base."
            ),
            source_variant_kind='base',
        )
        surplus_variant.tipo_ajuste = 'redistribuicao_sobra'

        total_surplus_produzido = sum(surplus_variant.distribuicao_final.values())
        if total_surplus_produzido <= 0 or surplus_variant.kg_gasto <= 0:
            base_response.mensagens.append(
                '[INFO] Redistribuição da sobra não gerou produção adicional aproveitável; mantendo somente a distribuição base.'
            )
            return base_response

        variantes = [base_variant, surplus_variant]
        producao_consolidada = DistribuicaoService._somar_producao_variantes(variantes)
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
            producao_consolidada,
        )
        consolidado_final = DistribuicaoResumoConsolidado(
            producao_total=producao_consolidada,
            kg_gasto_total=kg_gasto_total,
            kg_sobrando_total=surplus_variant.kg_sobrando,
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
            viavel=base_response.viavel,
            kg_disponivel_inicial=base_response.kg_disponivel_inicial,
            perda_tecido=base_response.perda_tecido,
            kg_ajustado=base_response.kg_ajustado,
            kg_gasto=kg_gasto_total,
            kg_sobrando=surplus_variant.kg_sobrando,
            distribuicao_final=producao_consolidada,
            demanda_original=request.demanda_tamanhos,
            riscos_utilizados=riscos_consolidados,
            total_chapas=total_chapas_total,
            risco_corte_id=request.risco_corte_id,
            nome_risco=risco.nome_arquivo,
            gramatura_metro=risco.gramatura_metro,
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
