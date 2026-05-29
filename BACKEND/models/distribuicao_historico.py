"""
Models para o histórico de distribuições de tecido.
Permite salvar e recuperar distribuições calculadas anteriormente.
"""

from pydantic import BaseModel, Field
from typing import Literal, Optional
from datetime import datetime

from models.distribuicao import DistribuicaoResumoConsolidado, DistribuicaoVariante


class RiscoDetalhadoHistorico(BaseModel):
    """Modelo para os detalhes de cada risco utilizado na distribuição (para armazenamento)"""
    numero_pagina: int = Field(..., description="Número da página do risco")
    quantidade_chapas: int = Field(..., description="Quantidade de chapas utilizadas")
    tamanhos_str: str = Field(..., description="String com os tamanhos e quantidades, ex: 'P (2x), M (1x)'")
    producao_str: str = Field(..., description="String com a produção, ex: 'P: 10, M: 5'")
    kg_utilizado: float = Field(..., description="Kg de tecido utilizado neste risco")
    gramatura_real: Optional[float] = Field(None, description="Média real da página em g/peça")
    eh_distribuicao_dupla: bool = Field(default=False, description="Se é distribuição dupla")


class DistribuicaoHistoricoCreate(BaseModel):
    """Modelo para criar um novo registro de histórico de distribuição"""
    risco_corte_id: int = Field(..., description="ID do risco de corte utilizado")
    nome_arquivo_risco: str = Field(..., description="Nome do arquivo do risco de corte")
    
    # Dados de tecido
    kg_disponivel_inicial: float = Field(..., description="Kg disponível inicialmente")
    perda_tecido: float = Field(..., description="Perda de tecido (kg)")
    kg_ajustado: float = Field(..., description="Kg ajustado após perda")
    kg_gasto: float = Field(..., description="Kg efetivamente gasto")
    kg_sobrando: float = Field(..., description="Kg sobrando")
    
    # Resultados
    total_chapas: int = Field(..., description="Total de chapas utilizadas")
    viabilidade: bool = Field(..., description="Se a produção é viável")
    percentual_utilizacao: float = Field(..., description="Percentual de utilização do tecido")
    
    # Dados JSON
    demanda_tamanhos: dict[str, int] = Field(..., description="Demanda por tamanho {tamanho: quantidade}")
    producao_tamanhos: dict[str, int] = Field(..., description="Produção possível por tamanho {tamanho: quantidade}")
    producao_plano_corte_tamanhos: Optional[dict[str, int]] = Field(
        None,
        description="Produção real do plano de corte por tamanho {tamanho: quantidade}"
    )
    riscos_detalhados: list[RiscoDetalhadoHistorico] = Field(..., description="Lista de riscos utilizados com detalhes")
    metodo_calculo: Optional[str] = Field(None, description="Método de cálculo usado no resultado salvo")
    consumo_total_real: Optional[float] = Field(None, description="Consumo total real em kg")
    media_real_gramatura: Optional[float] = Field(None, description="Média real final em g/peça")
    tem_pagina_dupla: Optional[bool] = Field(None, description="Se o PDF possuía ao menos uma página dupla")
    selected_strategy: Literal['base_only', 'base_plus_surplus'] = Field(
        default='base_only',
        description="Estratégia oficial escolhida pelo usuário para salvar a execução"
    )
    has_surplus_variant: bool = Field(
        default=False,
        description="Se a execução salva possui uma variante de sobra além da variante base"
    )
    variantes: list[DistribuicaoVariante] = Field(
        default_factory=list,
        description="Lista de variantes completas da execução salva"
    )
    consolidado_final: Optional[DistribuicaoResumoConsolidado] = Field(
        None,
        description="Resumo consolidado final quando a sobra foi aplicada"
    )
    color_name: Optional[str] = Field(None, description="Nome da cor distribuída (ex: 'branco', 'azul')")
    fabric_name: Optional[str] = Field(None, description="Nome do tecido informado para a distribuição")
    group_id: Optional[str] = Field(None, description="UUID da sessão de salvar, igual para todas as cores do mesmo lote")


class DistribuicaoHistoricoResponse(BaseModel):
    """Modelo de resposta completa para um registro de histórico"""
    id: int
    risco_corte_id: int
    nome_arquivo_risco: str
    
    # Dados de tecido
    kg_disponivel_inicial: float
    perda_tecido: float
    kg_ajustado: float
    kg_gasto: float
    kg_sobrando: float
    
    # Resultados
    total_chapas: int
    viabilidade: bool
    percentual_utilizacao: float
    
    # Dados JSON
    demanda_tamanhos: dict[str, int]
    producao_tamanhos: dict[str, int]
    producao_plano_corte_tamanhos: Optional[dict[str, int]] = None
    riscos_detalhados: list[RiscoDetalhadoHistorico]
    metodo_calculo: Optional[str] = None
    consumo_total_real: Optional[float] = None
    media_real_gramatura: Optional[float] = None
    tem_pagina_dupla: Optional[bool] = None
    selected_strategy: Literal['base_only', 'base_plus_surplus'] = 'base_only'
    has_surplus_variant: bool = False
    variantes: list[DistribuicaoVariante] = Field(default_factory=list)
    consolidado_final: Optional[DistribuicaoResumoConsolidado] = None
    color_name: Optional[str] = None
    fabric_name: Optional[str] = None
    group_id: Optional[str] = None

    # Metadata
    data_criacao: datetime


class DistribuicaoHistoricoListItem(BaseModel):
    """Modelo resumido para listagem de histórico"""
    id: int
    risco_corte_id: int
    nome_arquivo_risco: str
    kg_disponivel_inicial: float
    kg_gasto: float
    kg_sobrando: float
    total_chapas: int
    viabilidade: bool
    percentual_utilizacao: float
    selected_strategy: Literal['base_only', 'base_plus_surplus'] = 'base_only'
    has_surplus_variant: bool = False
    color_name: Optional[str] = None
    fabric_name: Optional[str] = None
    group_id: Optional[str] = None
    data_criacao: datetime
