"""
Modelos Pydantic para o módulo Debrum/Viés.
"""

from typing import Optional
from pydantic import BaseModel, Field


class DebrumRunCreate(BaseModel):
    """Dados de entrada para criação de um cálculo de debrum."""

    tipo_debrum: str = Field(
        default="aberto",
        description=(
            "Tipo de corte: 'aberto' (tecido aberto), 'ribana' (tubular sem costura), "
            "'vies' (enviesado a 45 graus) ou 'fio_reto' (tiras no sentido do fio)"
        )
    )
    altura_placa_m: float = Field(
        ..., gt=0,
        description=(
            "Altura da placa em metros. No Fio Reto este campo carrega a "
            "LARGURA TOTAL DO TECIDO (ex: 1.60), que e o divisor das tiras."
        )
    )
    altura_placa_real_m: Optional[float] = Field(
        default=None,
        gt=0,
        description=(
            "Altura real da placa usada para consumo/peso em metros. "
            "Se omitido, o servico aplica o padrao por tipo_debrum "
            "(1.35 aberto / 1.30 ribana)."
        )
    )
    largura_placa_m: Optional[float] = Field(
        default=None, gt=0,
        description=(
            "Largura da placa em metros (no Vies, o comprimento da placa enviesada). "
            "Obrigatorio para 'aberto'/'ribana'/'vies'; no Fio Reto e DERIVADO pelo "
            "servico (fileiras x comprimento da tira + margem) e pode ser omitido."
        )
    )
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
    pecas_por_tira: Optional[int] = Field(
        default=None,
        description=(
            "None em Ribana (sem peças por tira). ENTRADA obrigatória no Fio Reto: "
            "quantas peças o operador quer tirar de cada tira — é dela que sai o "
            "comprimento da placa. Nos demais tipos é calculado pelo serviço."
        )
    )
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
        default=None,
        description=(
            "Metragem total consumida. Viés: placas_para_consumo * 2 + 3. "
            "Fio Reto: o próprio comprimento a cortar (já com a margem de 0,10)."
        )
    )
    metragem_por_peca_vies_m: Optional[float] = Field(
        default=None,
        description=(
            "Metragem técnica por peça (Viés e Fio Reto). Viés: 2 / pecas_por_placa. "
            "Fio Reto: comprimento da tira / tiras por fileira."
        )
    )


class DebrumRunResponse(BaseModel):
    """Resposta completa de um cálculo de debrum salvo no banco."""

    id: int
    tipo_debrum: str = "aberto"
    altura_placa_m: float
    altura_placa_real_m: float
    # No Fio Reto: comprimento a cortar, derivado da demanda pelo serviço.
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
