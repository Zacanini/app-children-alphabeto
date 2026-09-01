"""Models para o historico de distribuicoes."""

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field

from models.distribuicao import (
    CalculationMode,
    DistribuicaoResumoConsolidado,
    DistribuicaoVariante,
)


class RiscoDetalhadoHistorico(BaseModel):
    """Detalhes de cada risco utilizado na distribuicao."""

    numero_pagina: int = Field(..., description="Numero da pagina do risco")
    quantidade_chapas: int = Field(..., description="Quantidade de chapas utilizadas")
    tamanhos_str: str = Field(..., description="Tamanhos e quantidades por chapa")
    producao_str: str = Field(..., description="Producao por tamanho")
    kg_utilizado: float = Field(..., description="Recurso utilizado neste risco")
    calculation_mode: CalculationMode = "weight"
    resource_unit: Literal["kg", "m"] = "kg"
    gramatura_real: Optional[float] = Field(None, description="Media real por peca")
    eh_distribuicao_dupla: bool = Field(default=False, description="Se e distribuicao dupla")


class DistribuicaoHistoricoCreate(BaseModel):
    """Modelo para criar um novo registro de historico de distribuicao."""

    risco_corte_id: int = Field(..., description="ID do risco de corte utilizado")
    nome_arquivo_risco: str = Field(..., description="Nome do arquivo do risco de corte")

    kg_disponivel_inicial: float = Field(..., description="Recurso disponivel inicialmente")
    perda_tecido: float = Field(..., description="Perda/tara descontada")
    kg_ajustado: float = Field(..., description="Recurso ajustado apos desconto")
    kg_gasto: float = Field(..., description="Recurso efetivamente gasto")
    kg_sobrando: float = Field(..., description="Recurso sobrando")
    calculation_mode: CalculationMode = "weight"
    resource_unit: Literal["kg", "m"] = "kg"
    average_unit: Literal["g/peca", "m/peca"] = "g/peca"

    total_chapas: int = Field(..., description="Total de chapas utilizadas")
    viabilidade: bool = Field(..., description="Se a producao e viavel")
    # None em producao a vontade: sem limite informado nao existe aproveitamento.
    percentual_utilizacao: Optional[float] = Field(default=None, description="Percentual de utilizacao")
    recurso_ilimitado: bool = Field(
        default=False, description="Producao a vontade: sem limite de material e rolos"
    )

    demanda_tamanhos: dict[str, int] = Field(..., description="Demanda por tamanho")
    producao_tamanhos: dict[str, int] = Field(..., description="Producao possivel por tamanho")
    producao_plano_corte_tamanhos: Optional[dict[str, int]] = None
    riscos_detalhados: list[RiscoDetalhadoHistorico] = Field(..., description="Riscos utilizados")
    metodo_calculo: Optional[str] = None
    consumo_total_real: Optional[float] = None
    media_real_gramatura: Optional[float] = None
    tem_pagina_dupla: Optional[bool] = None
    selected_strategy: Literal["base_only", "base_plus_surplus"] = "base_only"
    has_surplus_variant: bool = False
    variantes: list[DistribuicaoVariante] = Field(default_factory=list)
    consolidado_final: Optional[DistribuicaoResumoConsolidado] = None
    color_name: Optional[str] = None
    fabric_name: Optional[str] = None
    group_id: Optional[str] = None
    risk_cut_set_id: Optional[int] = Field(
        default=None,
        description="ID do conjunto coordenado quando a execucao faz parte de um"
    )


class DistribuicaoHistoricoResponse(BaseModel):
    """Resposta completa de um registro de historico."""

    id: int
    risco_corte_id: int
    nome_arquivo_risco: str

    kg_disponivel_inicial: float
    perda_tecido: float
    kg_ajustado: float
    kg_gasto: float
    kg_sobrando: float
    calculation_mode: CalculationMode = "weight"
    resource_unit: Literal["kg", "m"] = "kg"
    average_unit: Literal["g/peca", "m/peca"] = "g/peca"

    total_chapas: int
    viabilidade: bool
    percentual_utilizacao: Optional[float] = None
    recurso_ilimitado: bool = False

    demanda_tamanhos: dict[str, int]
    producao_tamanhos: dict[str, int]
    producao_plano_corte_tamanhos: Optional[dict[str, int]] = None
    riscos_detalhados: list[RiscoDetalhadoHistorico]
    metodo_calculo: Optional[str] = None
    consumo_total_real: Optional[float] = None
    media_real_gramatura: Optional[float] = None
    tem_pagina_dupla: Optional[bool] = None
    selected_strategy: Literal["base_only", "base_plus_surplus"] = "base_only"
    has_surplus_variant: bool = False
    variantes: list[DistribuicaoVariante] = Field(default_factory=list)
    consolidado_final: Optional[DistribuicaoResumoConsolidado] = None
    color_name: Optional[str] = None
    fabric_name: Optional[str] = None
    group_id: Optional[str] = None
    risk_cut_set_id: Optional[int] = Field(
        default=None,
        description="ID do conjunto coordenado quando a execucao faz parte de um"
    )

    data_criacao: datetime


class DistribuicaoHistoricoListItem(BaseModel):
    """Resumo de historico para listagem."""

    id: int
    risco_corte_id: int
    nome_arquivo_risco: str
    kg_disponivel_inicial: float
    kg_gasto: float
    kg_sobrando: float
    calculation_mode: CalculationMode = "weight"
    resource_unit: Literal["kg", "m"] = "kg"
    total_chapas: int
    viabilidade: bool
    percentual_utilizacao: Optional[float] = None
    recurso_ilimitado: bool = False
    selected_strategy: Literal["base_only", "base_plus_surplus"] = "base_only"
    has_surplus_variant: bool = False
    color_name: Optional[str] = None
    fabric_name: Optional[str] = None
    group_id: Optional[str] = None
    risk_cut_set_id: Optional[int] = Field(
        default=None,
        description="ID do conjunto coordenado quando a execucao faz parte de um"
    )
    data_criacao: datetime
