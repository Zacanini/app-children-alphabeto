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
        Calcula a perda de tecido baseada na fórmula fornecida.
        
        Fórmula: (kg_disponivel / 18) * gramatura_metro
        Resultado em gramas, converter para kg depois
        
        Regra de arredondamento:
        - Se perda < 0.5 kg → arredonda para 0.5 kg
        - Se perda >= 0.5 kg → arredonda para 1.0 kg
        
        Args:
            kg_disponivel: Kg de tecido disponível
            gramatura_metro: Gramatura do tecido em g/m
        
        Returns:
            Perda calculada em kg (0.5 ou 1.0)
        
        Exemplos:
            kg_disponivel=7.0, gramatura_metro=180
            perda_gramas = (7.0 / 18) * 180 = 70.0 gramas = 0.07 kg
            resultado = 0.5 kg (< 0.5, então 0.5)
            
            kg_disponivel=50.0, gramatura_metro=180
            perda_gramas = (50.0 / 18) * 180 = 500 gramas = 0.5 kg
            resultado = 1.0 kg (>= 0.5, então 1.0)
            
            kg_disponivel=100.0, gramatura_metro=200
            perda_gramas = (100.0 / 18) * 200 = 1111 gramas = 1.111 kg
            resultado = 1.0 kg (>= 0.5, então 1.0)
        """
        if kg_disponivel <= 0 or gramatura_metro <= 0:
            return 0.0
        
        # Calcular perda em gramas primeiro (fórmula original)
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
            # Classificar página
            if medida.tem_distribuicao_dupla:
                paginas_duplas.append((medida.pagina, medida, medida.tamanhos_na_pagina))
            else:
                paginas_simples.append((medida.pagina, medida))
            
            # Mapear tamanhos para páginas
            if medida.tem_distribuicao_dupla:
                # Múltiplos tamanhos
                for tamanho in medida.tamanhos_na_pagina.keys():
                    if tamanho not in mapa_tamanhos:
                        mapa_tamanhos[tamanho] = []
                    mapa_tamanhos[tamanho].append(medida)
            else:
                # Um tamanho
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
        
        # Criar lista de prioridades
        # 1. Páginas duplas, ordenadas por maior tamanho
        # 2. Páginas simples, ordenadas por maior tamanho
        
        paginas_duplas = risco_analise['paginas_duplas']
        paginas_simples = risco_analise['paginas_simples']
        
        # Ordenar páginas duplas por maior tamanho
        paginas_duplas_ordenadas = sorted(
            paginas_duplas,
            key=lambda x: max(int(t) for t in x[2].keys() if t.isdigit()),
            reverse=True
        )
        
        # Ordenar páginas simples por tamanho
        paginas_simples_ordenadas = sorted(
            paginas_simples,
            key=lambda x: int(x[1].T) if x[1].T.isdigit() else 0,
            reverse=True
        )
        
        # Processar páginas duplas primeiro
        for pagina_num, medida, tamanhos_dict in paginas_duplas_ordenadas:
            # Verificar se ainda precisa de algum tamanho desta página
            tamanhos_necessarios = {t: q for t, q in tamanhos_dict.items() if demanda_restante.get(t, 0) > 0}
            
            if not tamanhos_necessarios:
                continue  # Esta página não ajuda mais
            
            # Calcular quantas chapas precisamos desta página
            # Basear no tamanho que precisa de mais chapas
            chapas_necessarias = 0
            for tamanho, qtd_por_chapa in tamanhos_necessarios.items():
                demanda_tamanho = demanda_restante.get(tamanho, 0)
                if demanda_tamanho > 0:
                    chapas_para_tamanho = math.ceil(demanda_tamanho / qtd_por_chapa)
                    chapas_necessarias = max(chapas_necessarias, chapas_para_tamanho)
            
            if chapas_necessarias == 0:
                continue
            
            # Calcular kg gasto
            kg_risco = DistribuicaoService.calcular_kg_risco(
                chapas_necessarias,
                medida.LARGURA,
                gramatura_metro
            )
            
            # Verificar se não ultrapassa o disponível
            if kg_gasto_total + kg_risco > kg_disponivel_ajustado:
                # Não cabe mais, parar aqui
                break
            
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
            
            # Verificar se não ultrapassa o disponível
            if kg_gasto_total + kg_risco > kg_disponivel_ajustado:
                # Não cabe mais, parar
                break
            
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
        Recalcula a distribuição usando a gramatura real calculada.
        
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
        # Calcular gramatura real
        kg_gasto = resultado_inicial['kg_gasto']
        pecas_total = sum(resultado_inicial['distribuicao_final'].values())
        
        if pecas_total == 0:
            return resultado_inicial
        
        gramatura_real_peca = (kg_gasto * 1000) / pecas_total  # Em gramas
        
        # Recalcular quantidade possível com gramatura real
        pecas_possiveis = DistribuicaoService.calcular_pecas_possiveis(
            kg_disponivel_ajustado,
            gramatura_real_peca
        )
        
        # Se a quantidade possível é menor que a demanda, redistribuir
        demanda_total = sum(demanda_original.values())
        if pecas_possiveis < demanda_total:
            # Redistribuir proporcionalmente
            return DistribuicaoService.redistribuir_proporcional(
                demanda_original,
                kg_disponivel_ajustado,
                gramatura_real_peca,
                risco_analise,
                gramatura_metro,
                risco_completo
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
        risco_completo: RiscoCorteResponse
    ) -> Dict:
        """
        Redistribui a demanda proporcionalmente quando não há tecido suficiente.
        
        Mantém as proporções originais entre tamanhos.
        
        Args:
            demanda_original: Demanda original
            kg_disponivel_ajustado: Kg disponível
            gramatura_real_peca: Gramatura real por peça
            risco_analise: Análise do risco
            gramatura_metro: Gramatura do tecido
            risco_completo: Risco completo
        
        Returns:
            Dict com distribuição ajustada
        """
        # Calcular total de peças possível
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
        
        # Calcular demanda total e proporções
        demanda_total = sum(demanda_original.values())
        proporcoes = {t: q / demanda_total for t, q in demanda_original.items()}
        
        # Redistribuir mantendo proporções
        demanda_ajustada = {}
        for tamanho, proporcao in proporcoes.items():
            demanda_ajustada[tamanho] = max(1, int(pecas_possiveis * proporcao))
        
        # Ajustar para não ultrapassar peças possíveis
        total_ajustado = sum(demanda_ajustada.values())
        if total_ajustado > pecas_possiveis:
            # Reduzir o maior tamanho
            maior_tamanho = max(demanda_ajustada.keys(), key=lambda t: demanda_ajustada[t])
            demanda_ajustada[maior_tamanho] -= (total_ajustado - pecas_possiveis)
        
        # Recalcular com nova demanda
        return DistribuicaoService.otimizar_distribuicao(
            demanda_ajustada,
            risco_analise,
            kg_disponivel_ajustado,
            gramatura_metro,
            risco_completo
        )
    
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
        
        # 4. Otimizar distribuição (primeira tentativa)
        resultado = self.otimizar_distribuicao(
            request.demanda_tamanhos,
            risco_analise,
            kg_ajustado,
            risco.gramatura_metro,
            risco
        )
        
        tipo_ajuste = "nenhum"
        gramatura_real = None
        houve_ajuste = False
        
        # 5. Verificar se kg gasto ultrapassa disponível
        if resultado['kg_gasto'] > kg_ajustado:
            mensagens.append("⚠ Kg gasto ultrapassa disponível, recalculando com gramatura real...")
            
            # 6. Recalcular com gramatura real
            resultado = self.recalcular_com_gramatura_real(
                resultado,
                kg_ajustado,
                risco_analise,
                risco.gramatura_metro,
                risco,
                request.demanda_tamanhos
            )
            
            tipo_ajuste = "gramatura_real"
            houve_ajuste = True
            
            # Calcular gramatura real
            pecas_total = sum(resultado['distribuicao_final'].values())
            if pecas_total > 0:
                gramatura_real = (resultado['kg_gasto'] * 1000) / pecas_total
                mensagens.append(f"✓ Gramatura real calculada: {gramatura_real:.2f} g/peça")
        
        # 7. Se ainda não viável, redistribuir proporcionalmente
        if not resultado['viavel'] and resultado['kg_gasto'] > kg_ajustado:
            mensagens.append("⚠ Ainda inviável, redistribuindo proporcionalmente...")
            
            pecas_total = sum(resultado['distribuicao_final'].values())
            if pecas_total > 0:
                gramatura_real = (resultado['kg_gasto'] * 1000) / pecas_total
            else:
                gramatura_real = risco.peso_medio_gramas_peca
            
            resultado = self.redistribuir_proporcional(
                request.demanda_tamanhos,
                kg_ajustado,
                gramatura_real,
                risco_analise,
                risco.gramatura_metro,
                risco
            )
            
            tipo_ajuste = "redistribuicao_proporcional"
            houve_ajuste = True
            mensagens.append("✓ Distribuição ajustada proporcionalmente")
        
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
