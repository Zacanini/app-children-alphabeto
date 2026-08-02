"""Serviço de orquestração do módulo de Relatórios."""

from datetime import datetime
from typing import Optional

from models.relatorios import (
    RelatorioConsumoPeriodoResponse,
    RelatorioConsumoTecidoItem,
    RelatorioLancamento,
    RelatorioTotaisPeriodo,
)
from repository.relatorios_repository import RelatoriosRepository, get_relatorios_repository


class RelatoriosService:
    def __init__(self, repository: Optional[RelatoriosRepository] = None) -> None:
        self.repository = repository or get_relatorios_repository()

    def obter_relatorio_consumo_periodo(
        self, data_inicio: Optional[str] = None, data_fim: Optional[str] = None
    ) -> RelatorioConsumoPeriodoResponse:
        totais_raw = self.repository.obter_totais_periodo(data_inicio, data_fim)
        tecido_raw = self.repository.listar_consumo_por_tecido_periodo(data_inicio, data_fim)
        lancamentos_raw = self.repository.listar_lancamentos_periodo(data_inicio, data_fim)

        return RelatorioConsumoPeriodoResponse(
            data_inicio=data_inicio,
            data_fim=data_fim,
            totais=RelatorioTotaisPeriodo(**totais_raw),
            consumo_por_tecido=[self._map_consumo_tecido(item) for item in tecido_raw],
            lancamentos=[self._map_lancamento(item) for item in lancamentos_raw],
        )

    @staticmethod
    def _map_consumo_tecido(item: dict) -> RelatorioConsumoTecidoItem:
        return RelatorioConsumoTecidoItem(
            fabric_name_display=item['fabric_name_display'],
            fabric_name_normalized=item['fabric_name_normalized'],
            calculation_mode=item['calculation_mode'] if item.get('calculation_mode') in ('weight', 'length') else 'weight',
            used_total=item['used_total'],
            distribution_run_count=item['distribution_run_count'],
            last_created_at=datetime.fromisoformat(item['last_created_at']),
        )

    @staticmethod
    def _map_lancamento(item: dict) -> RelatorioLancamento:
        return RelatorioLancamento(
            origem=item['origem'],
            origem_id=item['origem_id'],
            file_name=item['file_name'],
            fabric_name=item.get('fabric_name'),
            calculation_mode=item['calculation_mode'],
            quantidade=item['quantidade'],
            created_at=datetime.fromisoformat(item['created_at']),
        )


def get_relatorios_service() -> RelatoriosService:
    return RelatoriosService()
