from pydantic import BaseModel, Field
from typing import Dict, Optional
from datetime import datetime


class TecidoDisponivel(BaseModel):
    """Informações sobre tecido disponível para produção"""
    metragem_total: float = Field(..., gt=0, description="Metragem total de tecido disponível (m)")
    numero_rolos: int = Field(..., gt=0, description="Número de rolos")
    metragem_por_rolo: Optional[float] = Field(None, gt=0, description="Metragem por rolo (m)")
    perda_por_rolo: float = Field(default=1.0, ge=0, description="Perda por rolo em metros (padrão: 1m)")
    
    def calcular_metragem_util(self) -> float:
        """Calcula metragem útil após descontar perdas por rolo"""
        perda_total = self.numero_rolos * self.perda_por_rolo
        return max(0, self.metragem_total - perda_total)


class SimulacaoRequest(BaseModel):
    """Request para simulação de produção"""
    risco_id: str = Field(..., description="ID do risco a ser usado na simulação")
    tecido_disponivel: TecidoDisponivel = Field(..., description="Informações do tecido disponível")
    quantidade_pedida: Optional[int] = Field(None, gt=0, description="Quantidade de peças originalmente pedidas (opcional)")


class DistribuicaoTamanho(BaseModel):
    """Distribuição de peças por tamanho"""
    tamanho: str = Field(..., description="Tamanho da peça")
    proporcao_percentual: float = Field(..., description="Proporção em %")
    quantidade_ideal: float = Field(..., description="Quantidade ideal (proporcional)")
    quantidade_real: int = Field(..., description="Quantidade real após distribuição")
    diferenca: int = Field(..., description="Diferença entre real e ideal")


class SimulacaoResponse(BaseModel):
    """Resposta da simulação de produção"""
    risco_id: str
    nome_modelo: str
    consumo_por_peca_cm: float
    
    # Informações do tecido
    metragem_total: float
    numero_rolos: int
    perda_total: float
    metragem_util: float
    
    # Cálculos de produção
    pecas_possiveis: int
    quantidade_pedida: Optional[int]
    diferenca_pedido: Optional[int]  # Diferença entre possível e pedido
    status_producao: str  # "completo", "deficit" ou "sobra"
    
    # Distribuição por tamanhos
    distribuicao_tamanhos: list[DistribuicaoTamanho]
    
    # Análise de tecido
    metragem_utilizada: float
    metragem_sobra: float
    percentual_aproveitamento: float
    
    # Metadata
    simulado_em: datetime


class CalculoMetragemRequest(BaseModel):
    """Request para cálculo de metragem necessária"""
    consumo_por_peca_cm: float = Field(..., gt=0, description="Consumo por peça em cm")
    quantidade_pecas: int = Field(..., gt=0, description="Quantidade de peças")
    aplicar_variacao: bool = Field(default=True, description="Aplicar variação de ±10% do fornecedor")


class CalculoMetragemResponse(BaseModel):
    """Response do cálculo de metragem"""
    quantidade_pecas: int
    consumo_por_peca_cm: float
    consumo_por_peca_m: float
    metragem_necessaria: float
    metragem_minima: float  # -10%
    metragem_maxima: float  # +10%
    
    # Análise de rolos
    rolos_sugeridos_100m: int  # Quantos rolos de 100m
    rolos_sugeridos_50m: int  # Quantos rolos de 50m
    
    calculado_em: datetime
