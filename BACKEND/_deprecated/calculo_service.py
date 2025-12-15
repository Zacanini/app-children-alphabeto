"""
Serviço de Cálculos para Produção Têxtil
Implementa todas as regras de negócio para cálculos de consumo, simulações e distribuições
"""

from typing import Dict, List, Tuple
import math
from datetime import datetime

from models.calculo import (
    TecidoDisponivel,
    SimulacaoRequest,
    SimulacaoResponse,
    DistribuicaoTamanho,
    CalculoMetragemRequest,
    CalculoMetragemResponse
)
from models.risco import GradeTamanho


class CalculoService:
    """Serviço centralizado para todos os cálculos de produção"""
    
    # Constantes
    VARIACAO_FORNECEDOR = 0.10  # ±10%
    PERDA_PADRAO_POR_ROLO = 1.0  # 1 metro por rolo
    
    @staticmethod
    def calcular_metragem_necessaria(
        consumo_por_peca_cm: float,
        quantidade_pecas: int,
        aplicar_variacao: bool = True
    ) -> CalculoMetragemResponse:
        """
        Calcula a metragem necessária de tecido para produzir as peças.
        
        Args:
            consumo_por_peca_cm: Consumo por peça em centímetros
            quantidade_pecas: Quantidade de peças a produzir
            aplicar_variacao: Se deve calcular variação de ±10%
        
        Returns:
            CalculoMetragemResponse com todos os cálculos
        """
        # Converter cm para metros
        consumo_por_peca_m = consumo_por_peca_cm / 100
        
        # Calcular metragem necessária
        metragem_necessaria = quantidade_pecas * consumo_por_peca_m
        
        # Calcular variações do fornecedor
        if aplicar_variacao:
            metragem_minima = metragem_necessaria * (1 - CalculoService.VARIACAO_FORNECEDOR)
            metragem_maxima = metragem_necessaria * (1 + CalculoService.VARIACAO_FORNECEDOR)
        else:
            metragem_minima = metragem_necessaria
            metragem_maxima = metragem_necessaria
        
        # Sugerir quantidade de rolos
        rolos_100m = math.ceil(metragem_necessaria / 100)
        rolos_50m = math.ceil(metragem_necessaria / 50)
        
        return CalculoMetragemResponse(
            quantidade_pecas=quantidade_pecas,
            consumo_por_peca_cm=consumo_por_peca_cm,
            consumo_por_peca_m=round(consumo_por_peca_m, 4),
            metragem_necessaria=round(metragem_necessaria, 2),
            metragem_minima=round(metragem_minima, 2),
            metragem_maxima=round(metragem_maxima, 2),
            rolos_sugeridos_100m=rolos_100m,
            rolos_sugeridos_50m=rolos_50m,
            calculado_em=datetime.now()
        )
    
    @staticmethod
    def calcular_pecas_possiveis(
        metragem_disponivel: float,
        consumo_por_peca_cm: float,
        numero_rolos: int = 1,
        perda_por_rolo: float = PERDA_PADRAO_POR_ROLO
    ) -> Tuple[int, float, float]:
        """
        Calcula quantas peças podem ser produzidas com a metragem disponível.
        
        Args:
            metragem_disponivel: Metragem total disponível (m)
            consumo_por_peca_cm: Consumo por peça em cm
            numero_rolos: Número de rolos
            perda_por_rolo: Perda por rolo em metros
        
        Returns:
            Tupla (pecas_possiveis, metragem_util, perda_total)
        """
        # Calcular perda total
        perda_total = numero_rolos * perda_por_rolo
        
        # Metragem útil após perdas
        metragem_util = max(0, metragem_disponivel - perda_total)
        
        # Converter consumo para metros
        consumo_por_peca_m = consumo_por_peca_cm / 100
        
        # Calcular peças possíveis (arredondar para baixo)
        pecas_possiveis = int(metragem_util / consumo_por_peca_m)
        
        return pecas_possiveis, metragem_util, perda_total
    
    @staticmethod
    def distribuir_por_tamanhos(
        quantidade_total_disponivel: int,
        grade_tamanhos: List[GradeTamanho]
    ) -> List[DistribuicaoTamanho]:
        """
        Distribui as peças disponíveis pelos tamanhos de forma proporcional.
        Implementa o algoritmo de distribuição do escopo:
        1. Calcula proporção ideal de cada tamanho
        2. Distribui arredondando para baixo
        3. Distribui sobra para tamanhos com maior resto
        
        Args:
            quantidade_total_disponivel: Total de peças disponíveis
            grade_tamanhos: Lista com tamanhos e proporções
        
        Returns:
            Lista de DistribuicaoTamanho com a distribuição final
        """
        distribuicao = []
        restos = []  # Para guardar os restos do arredondamento
        
        # Fase 1: Distribuição inicial (arredondamento para baixo)
        total_distribuido = 0
        for grade in grade_tamanhos:
            # Calcular quantidade ideal (proporcional)
            proporcao = grade.proporcao_percentual / 100
            quantidade_ideal = quantidade_total_disponivel * proporcao
            
            # Arredondar para baixo
            quantidade_real = int(quantidade_ideal)
            total_distribuido += quantidade_real
            
            # Guardar resto para distribuição posterior
            resto = quantidade_ideal - quantidade_real
            
            distribuicao.append({
                'tamanho': grade.tamanho,
                'proporcao_percentual': grade.proporcao_percentual,
                'quantidade_ideal': quantidade_ideal,
                'quantidade_real': quantidade_real,
                'resto': resto
            })
            
            restos.append((resto, len(distribuicao) - 1))
        
        # Fase 2: Distribuir sobra pelos tamanhos com maior resto
        sobra = quantidade_total_disponivel - total_distribuido
        
        # Ordenar por resto (maior primeiro)
        restos.sort(reverse=True, key=lambda x: x[0])
        
        # Distribuir sobra
        for i in range(sobra):
            if i < len(restos):
                _, idx = restos[i]
                distribuicao[idx]['quantidade_real'] += 1
        
        # Fase 3: Criar objetos de resposta
        resultado = []
        for dist in distribuicao:
            resultado.append(DistribuicaoTamanho(
                tamanho=dist['tamanho'],
                proporcao_percentual=dist['proporcao_percentual'],
                quantidade_ideal=round(dist['quantidade_ideal'], 2),
                quantidade_real=dist['quantidade_real'],
                diferenca=dist['quantidade_real'] - int(dist['quantidade_ideal'])
            ))
        
        return resultado
    
    @staticmethod
    def simular_producao(
        request: SimulacaoRequest,
        risco_data: Dict
    ) -> SimulacaoResponse:
        """
        Simula a produção completa com base no risco e tecido disponível.
        
        Args:
            request: Dados da simulação
            risco_data: Dados do risco (do repositório)
        
        Returns:
            SimulacaoResponse com análise completa
        """
        tecido = request.tecido_disponivel
        consumo_cm = risco_data.get('consumo_ativo_cm', 0)
        grade_tamanhos = risco_data.get('grade_tamanhos', [])
        
        # Calcular peças possíveis
        pecas_possiveis, metragem_util, perda_total = CalculoService.calcular_pecas_possiveis(
            metragem_disponivel=tecido.metragem_total,
            consumo_por_peca_cm=consumo_cm,
            numero_rolos=tecido.numero_rolos,
            perda_por_rolo=tecido.perda_por_rolo
        )
        
        # Determinar status da produção
        status_producao = "completo"
        diferenca_pedido = None
        
        if request.quantidade_pedida:
            diferenca_pedido = pecas_possiveis - request.quantidade_pedida
            if diferenca_pedido < 0:
                status_producao = "deficit"
            elif diferenca_pedido > 0:
                status_producao = "sobra"
        
        # Distribuir por tamanhos
        distribuicao = CalculoService.distribuir_por_tamanhos(
            quantidade_total_disponivel=pecas_possiveis,
            grade_tamanhos=[GradeTamanho(**g) for g in grade_tamanhos]
        )
        
        # Calcular métricas de tecido
        consumo_m = consumo_cm / 100
        metragem_utilizada = pecas_possiveis * consumo_m
        metragem_sobra = metragem_util - metragem_utilizada
        percentual_aproveitamento = (metragem_utilizada / metragem_util * 100) if metragem_util > 0 else 0
        
        return SimulacaoResponse(
            risco_id=request.risco_id,
            nome_modelo=risco_data.get('nome_modelo', ''),
            consumo_por_peca_cm=consumo_cm,
            metragem_total=tecido.metragem_total,
            numero_rolos=tecido.numero_rolos,
            perda_total=round(perda_total, 2),
            metragem_util=round(metragem_util, 2),
            pecas_possiveis=pecas_possiveis,
            quantidade_pedida=request.quantidade_pedida,
            diferenca_pedido=diferenca_pedido,
            status_producao=status_producao,
            distribuicao_tamanhos=distribuicao,
            metragem_utilizada=round(metragem_utilizada, 2),
            metragem_sobra=round(metragem_sobra, 2),
            percentual_aproveitamento=round(percentual_aproveitamento, 2),
            simulado_em=datetime.now()
        )
    
    @staticmethod
    def converter_kg_para_metros(
        peso_kg: float,
        gramatura: float,
        largura_tecido_m: float = 1.5
    ) -> float:
        """
        Converte peso de tecido (kg) para metragem usando gramatura.
        
        Args:
            peso_kg: Peso do tecido em kg
            gramatura: Gramatura do tecido (g/m²)
            largura_tecido_m: Largura do tecido em metros (padrão: 1.5m)
        
        Returns:
            Metragem em metros
        """
        # Gramatura = g/m²
        # peso_kg * 1000 = peso_g
        # metros = peso_g / (gramatura * largura)
        
        peso_g = peso_kg * 1000
        metragem = peso_g / (gramatura * largura_tecido_m)
        
        return round(metragem, 2)
    
    @staticmethod
    def converter_metros_para_kg(
        metragem: float,
        gramatura: float,
        largura_tecido_m: float = 1.5
    ) -> float:
        """
        Converte metragem de tecido para peso (kg) usando gramatura.
        
        Args:
            metragem: Metragem do tecido em metros
            gramatura: Gramatura do tecido (g/m²)
            largura_tecido_m: Largura do tecido em metros (padrão: 1.5m)
        
        Returns:
            Peso em kg
        """
        peso_g = metragem * gramatura * largura_tecido_m
        peso_kg = peso_g / 1000
        
        return round(peso_kg, 2)
