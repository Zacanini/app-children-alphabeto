"""Modelos Pydantic do resumo operacional do dashboard."""

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field


class DashboardTotalsResponse(BaseModel):
    risk_cut_total: int = Field(..., ge=0)
    distribution_run_total: int = Field(..., ge=0)
    debrum_run_total: int = Field(..., ge=0)
    used_kg_total: float = Field(..., ge=0)
    remaining_kg_total: float = Field(..., ge=0)
    used_m_total: float = Field(0, ge=0)
    remaining_m_total: float = Field(0, ge=0)
    average_utilization_percent: float = Field(..., ge=0)
    pending_risks_without_distribution: int = Field(..., ge=0)
    pending_distributions_without_debrum: int = Field(..., ge=0)
    standalone_debrum_total: int = Field(..., ge=0)
    distinct_fabric_count: int = Field(..., ge=0)
    missing_fabric_name_count: int = Field(..., ge=0)


class DashboardProductionPoint(BaseModel):
    distribution_run_id: int
    label: str
    file_name: str
    demanded_qty: int = Field(..., ge=0)
    base_produced_qty: int = Field(..., ge=0)
    surplus_produced_qty: int = Field(..., ge=0)
    total_produced_qty: int = Field(..., ge=0)
    base_excess_qty: int
    total_excess_qty: int
    created_at: datetime


class DashboardConsumptionPoint(BaseModel):
    distribution_run_id: int
    label: str
    file_name: str
    fabric_name: Optional[str] = None
    used_kg: float = Field(..., ge=0)
    remaining_kg: float = Field(..., ge=0)
    utilization_percent: float = Field(..., ge=0)
    total_sheets: int = Field(..., ge=0)
    created_at: datetime


class DashboardFabricConsumptionItem(BaseModel):
    fabric_name_display: str
    fabric_name_normalized: str
    used_kg_total: float = Field(..., ge=0)
    remaining_kg_total: float = Field(..., ge=0)
    distribution_run_count: int = Field(..., ge=0)
    last_created_at: datetime


class DashboardRecentRisk(BaseModel):
    risk_cut_id: int
    file_name: str
    average_piece_weight_g: float = Field(..., ge=0)
    calculation_mode: Literal['weight', 'length'] = 'weight'
    total_pages: int = Field(..., ge=0)
    multi_size_pages: int = Field(..., ge=0)
    has_distribution: bool
    created_at: datetime


class DashboardAlert(BaseModel):
    kind: Literal[
        'risk_without_distribution',
        'distribution_without_debrum',
        'standalone_debrum',
    ]
    severity: Literal['warning', 'info']
    title: str
    description: str
    file_name: str
    related_id: int
    created_at: datetime


class DashboardPrecisionPoint(BaseModel):
    distribution_run_id: int
    label: str
    file_name: str
    base_piece_weight_g: Optional[float] = None
    real_piece_weight_g: Optional[float] = None
    delta_g: Optional[float] = None
    delta_pct: Optional[float] = None
    plan_is_approximate: bool
    created_at: datetime


class DashboardSizeMixItem(BaseModel):
    size_code: str
    total_quantity: int = Field(..., ge=0)
    average_share_percent: float = Field(..., ge=0)


class DashboardSummaryResponse(BaseModel):
    generated_at: datetime
    totals: DashboardTotalsResponse
    production_points: list[DashboardProductionPoint]
    consumption_points: list[DashboardConsumptionPoint]
    fabric_consumption: list[DashboardFabricConsumptionItem]
    recent_risks: list[DashboardRecentRisk]
    alerts: list[DashboardAlert]
    precision_points: list[DashboardPrecisionPoint]
    size_mix: list[DashboardSizeMixItem]
