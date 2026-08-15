"""
Modelos Pydantic para o módulo Debrum/Viés.
"""

from typing import Optional
from pydantic import BaseModel, Field


class DebrumRunCreate(BaseModel):
    """Dados de entrada para criação de um cálculo de debrum."""

    tipo_debrum: str = Field(
        default="aberto",
        description="Tipo de debrum: 'aberto' (tecido aberto) ou 'ribana' (tubular sem costura)"
    )
    altura_placa_m: float = Field(..., gt=0, description="Altura da placa em metros")
    altura_placa_real_m: Optional[float] = Field(
        default=None,
        gt=0,
        description=(
            "Altura real da placa usada para consumo/peso em metros. "
            "Se omitido, o servico aplica o padrao por tipo_debrum "
            "(1.35 aberto / 1.30 ribana)."
        )
    )
    largura_placa_m: float = Field(..., gt=0, description="Largura da placa em metros")
    largura_vies_m: float = Field(..., gt=0, description="Largura do viés em metros")
    comprimento_vies_peca_m: float = Field(..., gt=0, description="Comprimento de viés por peça em metros")
    total_pecas: Optional[int] = Field(default=None, gt=0, description="Total de peças a produzir")
    gramatura_linear_g_m: Optional[float] = Field(
        default=None, gt=0,
        description="Gramatura linear do tecido de viés em g/m (opcional)"
    )
    gramatura_vies_g_m2: Optional[float] = Field(
        default=None, gt=0,
        description="Campo legado: use gramatura_linear_g_m"
    )
    risk_cut_id: Optional[int] = Field(default=None, description="ID do risco de corte vinculado")
    distribution_run_id: Optional[int] = Field(
        default=None, description="ID da execução de distribuição vinculada"
    )
    source_context: Optional[str] = Field(
        default=None,
        max_length=64,
        description="Origem do cálculo (ex: standalone, calculo_medio_mesmo_tecido)"
    )
    observacoes: Optional[str] = Field(default=None, max_length=500)
    label: Optional[str] = Field(
        default=None,
        max_length=60,
        description="Nome do debrum quando a peça tem mais de um (ex: gola, punho)"
    )
    display_order: int = Field(
        default=0,
        ge=0,
        description="Ordem de exibição entre os debruns de um mesmo risco"
    )

    # Campos calculados (preenchidos pelo serviço — ignorados se enviados pelo cliente)
    tiras_por_placa: Optional[int] = Field(default=None)
    pecas_por_tira: Optional[int] = Field(default=None, description="None em Ribana (sem peças por tira)")
    pecas_por_placa: Optional[int] = Field(default=None)
    placas_necessarias: Optional[float] = Field(default=None)
    placas_para_consumo: Optional[float] = Field(
        default=None, description="Fechado em meias placas (regra da meia placa)"
    )
    pecas_produzidas_exatas: Optional[float] = Field(default=None)
    pecas_produzidas_sugeridas: Optional[int] = Field(default=None)
    peso_placa_real_g: Optional[float] = Field(default=None)
    peso_unitario_tecnico_g: Optional[float] = Field(default=None)
    peso_total_placas_g: Optional[float] = Field(default=None)
    gramatura_por_peca_g: Optional[float] = Field(default=None)
    metragem_total_vies_m: Optional[float] = Field(
        default=None, description="Metragem total consumida (apenas Viés): placas_para_consumo * 2 + 3"
    )
    metragem_por_peca_vies_m: Optional[float] = Field(
        default=None, description="Metragem rateada por peça (apenas Viés)"
    )


class DebrumRunResponse(BaseModel):
    """Resposta completa de um cálculo de debrum salvo no banco."""

    id: int
    tipo_debrum: str = "aberto"
    altura_placa_m: float
    altura_placa_real_m: float
    largura_placa_m: float
    largura_vies_m: float
    comprimento_vies_peca_m: float
    total_pecas: Optional[int]
    gramatura_linear_g_m: Optional[float]
    gramatura_vies_g_m2: Optional[float]

    # Resultados do cálculo
    tiras_por_placa: int
    pecas_por_tira: Optional[int] = None  # None em Ribana
    pecas_por_placa: int
    placas_necessarias: Optional[float]
    placas_para_consumo: Optional[float]
    pecas_produzidas_exatas: Optional[float]
    pecas_produzidas_sugeridas: Optional[int]
    peso_placa_real_g: Optional[float]
    peso_unitario_tecnico_g: Optional[float]
    peso_total_placas_g: Optional[float]
    gramatura_por_peca_g: Optional[float]
    metragem_total_vies_m: Optional[float] = None
    metragem_por_peca_vies_m: Optional[float] = None

    # Vínculos opcionais
    risk_cut_id: Optional[int]
    distribution_run_id: Optional[int]
    source_context: Optional[str]
    observacoes: Optional[str]
    label: Optional[str] = None
    display_order: int = 0
    created_at: str
