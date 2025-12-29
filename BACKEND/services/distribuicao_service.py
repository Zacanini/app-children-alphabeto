"""
Serviço de Distribuição de Produção Têxtil
Implementa lógica de otimização de recursos e distribuição de tamanhos
"""

import math
from typing import Dict, List, Tuple, Optional
from models.distribuicao import (
    DistribuicaoRequest,
    DistribuicaoResponse,
    RiscoUtilizado
)
from models.risco_corte import RiscoCorteResponse, MedidaPagina
from repository.risco_corte_repository import RiscoCorteRepository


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
    
    def __init__(self, repository: Optional[RiscoCorteRepository] = None):
        """
        Inicializa o serviço
        
        Args:
            repository: Instância do repositório (se None, cria uma nova)
        """
        self.repository = repository or RiscoCorteRepository()
    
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
        pecas_possiveis_override: Optional[int] = None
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
        # GERAR PLANO DE CORTE REAL BASEADO NAS QUOTAS
        # Agrupa tamanhos por página, suportando distribuição dupla
        # ========================================================================
        
        print(f"[DEBUG] === REDISTRIBUIÇÃO PROPORCIONAL FINALIZADA ===")
        print(f"[DEBUG] Quotas calculadas: {quotas}")
        print(f"[DEBUG] Gerando plano de corte real para cada página/tamanho")
        
        # Gerar riscos_utilizados reais - cada página com suas chapas
        riscos_utilizados = []
        kg_gasto_total = 0.0
        total_chapas = 0
        
        if risco_completo and risco_completo.medidas_por_pagina:
            # Primeiro, mapear cada página para seus tamanhos
            # Agrupar por número de página para detectar páginas duplas
            paginas_mapeadas = {}  # {num_pagina: medida}
            tamanho_para_pagina = {}  # {tamanho: medida}
            
            for medida in risco_completo.medidas_por_pagina:
                paginas_mapeadas[medida.pagina] = medida
                
                # Verificar se é página dupla (múltiplos tamanhos)
                if medida.tem_distribuicao_dupla and medida.tamanhos_na_pagina:
                    for tam in medida.tamanhos_na_pagina.keys():
                        tamanho_para_pagina[tam] = medida
                else:
                    # Página simples - um tamanho só
                    tamanho_para_pagina[medida.T] = medida
            
            # Agrupar quotas por página para processar páginas duplas juntas
            quotas_por_pagina = {}  # {num_pagina: {tamanho: qtd}}
            
            for tamanho, qtd_necessaria in quotas.items():
                if qtd_necessaria <= 0:
                    continue
                    
                medida = tamanho_para_pagina.get(tamanho)
                if not medida:
                    print(f"[DEBUG] AVISO: Página para tamanho {tamanho} não encontrada")
                    continue
                
                num_pagina = medida.pagina
                if num_pagina not in quotas_por_pagina:
                    quotas_por_pagina[num_pagina] = {}
                quotas_por_pagina[num_pagina][tamanho] = qtd_necessaria
            
            print(f"[DEBUG] Quotas agrupadas por página: {quotas_por_pagina}")
            
            # Agora processar cada página
            for num_pagina, quotas_pagina in quotas_por_pagina.items():
                medida = paginas_mapeadas[num_pagina]
                eh_dupla = len(quotas_pagina) > 1 or medida.tem_distribuicao_dupla
                
                # Para páginas duplas, precisamos calcular chapas baseado em TODOS os tamanhos
                if eh_dupla and medida.tamanhos_na_pagina:
                    # Cada chapa produz múltiplos tamanhos
                    # Calcular chapas necessárias para atender todas as quotas
                    chapas_necessarias = 0
                    
                    for tam, qtd_quota in quotas_pagina.items():
                        pecas_por_chapa_tam = medida.tamanhos_na_pagina.get(tam, 1)
                        chapas_para_este_tam = math.ceil(qtd_quota / pecas_por_chapa_tam)
                        chapas_necessarias = max(chapas_necessarias, chapas_para_este_tam)
                    
                    # Calcular produção real com base nas chapas
                    distribuicao_produzida = {}
                    for tam, pecas_chapa in medida.tamanhos_na_pagina.items():
                        if tam in quotas_pagina:
                            # Limitar ao que foi pedido na quota
                            produzido = chapas_necessarias * pecas_chapa
                            distribuicao_produzida[tam] = min(produzido, quotas_pagina[tam])
                    
                    tamanhos_info = medida.tamanhos_na_pagina
                    
                else:
                    # Página simples - um tamanho só
                    tamanho = list(quotas_pagina.keys())[0]
                    qtd_necessaria = quotas_pagina[tamanho]
                    pecas_por_chapa = medida.P
                    chapas_necessarias = math.ceil(qtd_necessaria / pecas_por_chapa)
                    pecas_produzidas = chapas_necessarias * pecas_por_chapa
                    
                    distribuicao_produzida = {tamanho: min(qtd_necessaria, pecas_produzidas)}
                    tamanhos_info = {tamanho: pecas_por_chapa}
                
                # Calcular kg utilizado para esta página
                kg_pagina = DistribuicaoService.calcular_kg_risco(
                    chapas_necessarias,
                    medida.LARGURA,
                    gramatura_metro
                )
                
                print(f"[DEBUG] Página {num_pagina} ({'dupla' if eh_dupla else 'simples'}): {quotas_pagina} → {chapas_necessarias} chapas, produz: {distribuicao_produzida}")
                
                riscos_utilizados.append(RiscoUtilizado(
                    numero_pagina=num_pagina,
                    tamanhos_na_pagina=tamanhos_info,
                    eh_distribuicao_dupla=eh_dupla,
                    quantidade_chapas=chapas_necessarias,
                    distribuicao_produzida=distribuicao_produzida,
                    kg_utilizado=kg_pagina,
                    gramatura_real=gramatura_real_peca,
                    largura=medida.LARGURA,
                    comprimento=medida.COMPRIMENTO
                ))
                
                kg_gasto_total += kg_pagina
                total_chapas += chapas_necessarias
        
        # Fallback se nenhum risco foi gerado
        if kg_gasto_total == 0:
            kg_gasto_total = (total_distribuido * gramatura_real_peca) / 1000
        
        print(f"[DEBUG] Riscos gerados: {len(riscos_utilizados)}")
        print(f"[DEBUG] Total de chapas: {total_chapas}, Kg gasto: {kg_gasto_total:.2f}")
        
        # Retornar resultado com as quotas proporcionais exatas
        return {
            'riscos_utilizados': riscos_utilizados,
            'distribuicao_final': quotas,  # ← QUOTAS NORMALIZADAS EXATAS
            'kg_gasto': kg_gasto_total,  # ← Usar o kg calculado das páginas reais
            'total_chapas': total_chapas,  # ← Usar total de chapas real
            'viavel': False,  # Não atende 100% da demanda
            'demanda_restante': {t: demanda_original[t] - quotas[t] for t in demanda_original}
        }
    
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
        
        mensagens.append(f"✓ Risco '{risco.nome_arquivo}' carregado com sucesso")
        
        # 2. Calcular perda e kg ajustado
        perda = self.calcular_perda(request.kg_disponivel, risco.gramatura_metro)
        kg_ajustado = self.calcular_kg_disponivel_ajustado(request.kg_disponivel, perda)
        
        mensagens.append(f"✓ Perda calculada: {perda:.2f} kg")
        mensagens.append(f"✓ Kg disponível ajustado: {kg_ajustado:.2f} kg")
        
        # 3. Analisar risco
        risco_analise = self.analisar_risco(risco)
        mensagens.append(f"✓ Risco analisado: {len(risco_analise['paginas_duplas'])} páginas duplas, "
                        f"{len(risco_analise['paginas_simples'])} páginas simples")
        
        tipo_ajuste = "nenhum"
        gramatura_real = None
        houve_ajuste = False
        
        # ========================================================================
        # FLUXO CORRIGIDO: SEMPRE OTIMIZAR PRIMEIRO, DEPOIS VERIFICAR VIABILIDADE
        # ========================================================================
        
        demanda_total = sum(request.demanda_tamanhos.values())
        
        print(f"[DEBUG] === OTIMIZAÇÃO INICIAL ===")
        print(f"[DEBUG] Demanda total: {demanda_total} peças")
        print(f"[DEBUG] Kg disponível: {kg_ajustado:.2f} kg")
        
        # 4. SEMPRE otimizar primeiro para ver o resultado real
        resultado = self.otimizar_distribuicao(
            request.demanda_tamanhos,
            risco_analise,
            kg_ajustado,
            risco.gramatura_metro,
            risco
        )
        
        total_produzido = sum(resultado['distribuicao_final'].values())
        print(f"[DEBUG] Resultado inicial: {total_produzido} peças produzidas (viável: {resultado['viavel']})")
        
        # 5. VERIFICAR SE É INVIÁVEL (ESCASSEZ)
        # Se não conseguiu atender toda a demanda OU gastou mais que o disponível
        if not resultado['viavel'] or resultado['kg_gasto'] > kg_ajustado or total_produzido < demanda_total:
            print(f"[DEBUG] ⚠ ESCASSEZ DETECTADA!")
            print(f"[DEBUG] - Viável: {resultado['viavel']}")
            print(f"[DEBUG] - Kg gasto: {resultado['kg_gasto']:.2f} / {kg_ajustado:.2f}")
            print(f"[DEBUG] - Produzido: {total_produzido} / {demanda_total}")
            
            mensagens.append(f"⚠ Escassez detectada: {demanda_total} desejadas, apenas {total_produzido} possíveis com otimização inicial")
            mensagens.append("📊 Aplicando redistribuição proporcional (Hamilton/Hare) para todas as páginas...")
            
            # RECALCULAR com redistribuição proporcional
            resultado = DistribuicaoService.redistribuir_proporcional(
                request.demanda_tamanhos,
                kg_ajustado,
                risco.peso_medio_gramas_peca,
                risco_analise,
                risco.gramatura_metro,
                risco,
                pecas_possiveis_override=total_produzido
            )
            
            tipo_ajuste = "redistribuicao_proporcional"
            houve_ajuste = True
            gramatura_real = risco.peso_medio_gramas_peca
            
            total_redistribuido = sum(resultado['distribuicao_final'].values())
            mensagens.append(f"✓ Redistribuição aplicada: {total_redistribuido} peças distribuídas proporcionalmente")
            print(f"[DEBUG] Após redistribuição: {total_redistribuido} peças")
        
        # 6. Se ainda não viável, apenas informar
        if not resultado['viavel'] and resultado['kg_gasto'] > kg_ajustado:
            mensagens.append("⚠ Tecido insuficiente para atender toda a demanda")
            mensagens.append("ℹ️ A distribuição mostra o máximo possível com o tecido disponível")
        
        # 8. Construir response
        viavel_final = resultado['viavel'] and resultado['kg_gasto'] <= kg_ajustado
        
        if viavel_final:
            mensagens.append("✅ Distribuição viável! Produção pode ser realizada.")
        else:
            mensagens.append("❌ Distribuição inviável com tecido disponível.")
        
        kg_sobrando = max(0, kg_ajustado - resultado['kg_gasto'])
        
        return DistribuicaoResponse(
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
            mensagens=mensagens
        )
