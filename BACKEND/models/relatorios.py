"""Modelos Pydantic do módulo de Relatórios."""

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class RelatorioTotaisPeriodo(BaseModel):
    kg_gasto_total: float = Field(..., ge=0, description="Kg gastos no período (modo Malha)")
    m_gasto_total: float = Field(..., ge=0, description="Metros gastos no período (modo Tecido)")
    debrum_kg_total: float = Field(..., ge=0, description="Kg de debrum/ribana gastos no período")
    distribution_run_kg_count: int = Field(..., ge=0)
    distribution_run_m_count: int = Field(..., ge=0)
    debrum_run_count: int = Field(..., ge=0)


class RelatorioConsumoTecidoItem(BaseModel):
    fabric_name_display: str
    fabric_name_normalized: str
    calculation_mode: Literal['weight', 'length'] = 'weight'
    used_total: float = Field(..., ge=0, description="Kg (weight) ou metros (length), nunca somados entre si")
    distribution_run_count: int = Field(..., ge=0)
    last_created_at: datetime


class RelatorioLancamento(BaseModel):
    origem: Literal['distribuicao', 'debrum']
    origem_id: int
    file_name: str
    fabric_name: Optional[str] = None
    calculation_mode: str
    quantidade: float = Field(..., description="Kg, metros ou kg de debrum, conforme calculation_mode")
    created_at: datetime


class RelatorioConsumoPeriodoResponse(BaseModel):
    data_inicio: Optional[str] = None
    data_fim: Optional[str] = None
    totais: RelatorioTotaisPeriodo
    consumo_por_tecido: list[RelatorioConsumoTecidoItem]
    lancamentos: list[RelatorioLancamento]
