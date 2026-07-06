"""Serviço de orquestração do resumo operacional da home."""

from datetime import datetime
from typing import Optional

from models.dashboard import (
    DashboardAlert,
    DashboardConsumptionPoint,
    DashboardFabricConsumptionItem,
    DashboardPrecisionPoint,
    DashboardProductionPoint,
    DashboardRecentRisk,
    DashboardSizeMixItem,
    DashboardSummaryResponse,
    DashboardTotalsResponse,
)
from repository.dashboard_repository import DashboardRepository, get_dashboard_repository


class DashboardService:
    def __init__(self, repository: Optional[DashboardRepository] = None) -> None:
        self.repository = repository or get_dashboard_repository()

    def obter_resumo(self) -> DashboardSummaryResponse:
        totals_raw = self.repository.obter_totais()
        production_raw = self.repository.listar_pontos_producao()
        consumption_raw = self.repository.listar_pontos_consumo()
        fabric_consumption_raw = self.repository.listar_consumo_por_tecido()
        risks_raw = self.repository.listar_riscos_recentes()
        alerts_raw = self.repository.listar_alertas()
        precision_raw = self.repository.listar_pontos_precisao()
        size_mix_raw = self.repository.listar_mix_tamanhos()

        return DashboardSummaryResponse(
            generated_at=datetime.utcnow(),
            totals=DashboardTotalsResponse(**totals_raw),
            production_points=[self._map_production(item) for item in production_raw],
            consumption_points=[self._map_consumption(item) for item in consumption_raw],
            fabric_consumption=[self._map_fabric_consumption(item) for item in fabric_consumption_raw],
            recent_risks=[self._map_recent_risk(item) for item in risks_raw],
            alerts=[self._map_alert(item) for item in alerts_raw],
            precision_points=[self._map_precision(item) for item in precision_raw],
            size_mix=[DashboardSizeMixItem(**item) for item in size_mix_raw],
        )

    @staticmethod
    def _map_production(item: dict) -> DashboardProductionPoint:
        return DashboardProductionPoint(
            distribution_run_id=item['distribution_run_id'],
            label=f"#{item['distribution_run_id']} · {item['file_name']}",
            file_name=item['file_name'],
            demanded_qty=item['demanded_qty'],
            base_produced_qty=item['base_produced_qty'],
            surplus_produced_qty=item['surplus_produced_qty'],
            total_produced_qty=item['total_produced_qty'],
            base_excess_qty=item['base_excess_qty'],
            total_excess_qty=item['total_excess_qty'],
            created_at=datetime.fromisoformat(item['created_at']),
        )

    @staticmethod
    def _map_consumption(item: dict) -> DashboardConsumptionPoint:
        return DashboardConsumptionPoint(
            distribution_run_id=item['distribution_run_id'],
            label=f"#{item['distribution_run_id']} · {item['file_name']}",
            file_name=item['file_name'],
            fabric_name=item.get('fabric_name'),
            used_kg=item['used_kg'],
            remaining_kg=item['remaining_kg'],
            utilization_percent=item['utilization_percent'],
            total_sheets=item['total_sheets'],
            created_at=datetime.fromisoformat(item['created_at']),
        )

    @staticmethod
    def _map_fabric_consumption(item: dict) -> DashboardFabricConsumptionItem:
        return DashboardFabricConsumptionItem(
            fabric_name_display=item['fabric_name_display'],
            fabric_name_normalized=item['fabric_name_normalized'],
            used_kg_total=item['used_kg_total'],
            remaining_kg_total=item['remaining_kg_total'],
            distribution_run_count=item['distribution_run_count'],
            last_created_at=datetime.fromisoformat(item['last_created_at']),
        )

    @staticmethod
    def _map_recent_risk(item: dict) -> DashboardRecentRisk:
        return DashboardRecentRisk(
            risk_cut_id=item['risk_cut_id'],
            file_name=item['file_name'],
            average_piece_weight_g=item['average_piece_weight_g'],
            calculation_mode=item['calculation_mode'] if item.get('calculation_mode') in ('weight', 'length') else 'weight',
            total_pages=item['total_pages'],
            multi_size_pages=item['multi_size_pages'],
            has_distribution=bool(item['has_distribution']),
            created_at=datetime.fromisoformat(item['created_at']),
        )

    @staticmethod
    def _map_alert(item: dict) -> DashboardAlert:
        kind = item['kind']
        file_name = item['file_name']

        if kind == 'risk_without_distribution':
            title = 'Risco aguardando distribuição'
            description = (
                f"Risco {file_name} calculado com peso médio de {int(item['value_primary'])} g/peça e ainda sem distribuição."
            )
        elif kind == 'distribution_without_debrum':
            title = 'Distribuição sem debrum vinculado'
            description = (
                f"Distribuição de {file_name} consumiu {item['value_primary']:.2f} kg e ainda não tem debrum associado."
            )
        else:
            total_pecas = int(item['value_secondary'] or 0)
            description = (
                f"Debrum standalone para {file_name} com {total_pecas} peças e consumo de {item['value_primary']:.2f} g/peça."
            )
            title = 'Debrum salvo fora da distribuição'

        return DashboardAlert(
            kind=kind,
            severity=item['severity'],
            title=title,
            description=description,
            file_name=file_name,
            related_id=item['related_id'],
            created_at=datetime.fromisoformat(item['created_at']),
        )

    @staticmethod
    def _map_precision(item: dict) -> DashboardPrecisionPoint:
        return DashboardPrecisionPoint(
            distribution_run_id=item['distribution_run_id'],
            label=f"#{item['distribution_run_id']} · {item['file_name']}",
            file_name=item['file_name'],
            base_piece_weight_g=item['base_piece_weight_g'],
            real_piece_weight_g=item['real_piece_weight_g'],
            delta_g=item['delta_g'],
            delta_pct=item['delta_pct'],
            plan_is_approximate=bool(item['plan_is_approximate']),
            created_at=datetime.fromisoformat(item['created_at']),
        )


def get_dashboard_service() -> DashboardService:
    return DashboardService()