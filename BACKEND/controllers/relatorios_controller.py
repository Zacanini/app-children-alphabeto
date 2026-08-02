"""Controller HTTP do módulo de Relatórios."""

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status

from middlewares.auth_middleware import get_current_user
from models.relatorios import RelatorioConsumoPeriodoResponse
from models.user import TokenData
from services.relatorios_service import RelatoriosService, get_relatorios_service


router = APIRouter(
    prefix="/api/relatorios",
    tags=["Relatórios"],
    dependencies=[Depends(get_current_user)],
)


@router.get(
    "/consumo-periodo",
    response_model=RelatorioConsumoPeriodoResponse,
    status_code=status.HTTP_200_OK,
)
async def obter_relatorio_consumo_periodo(
    data_inicio: Optional[str] = Query(default=None, description="Data inicial (YYYY-MM-DD), inclusiva"),
    data_fim: Optional[str] = Query(default=None, description="Data final (YYYY-MM-DD), inclusiva"),
    _: TokenData = Depends(get_current_user),
    service: RelatoriosService = Depends(get_relatorios_service),
):
    """Retorna kg/metros de tecido e kg de debrum gastos no período informado."""
    try:
        return service.obter_relatorio_consumo_periodo(data_inicio=data_inicio, data_fim=data_fim)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao carregar relatório de consumo: {exc}",
        )
