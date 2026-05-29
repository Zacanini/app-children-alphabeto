"""Controller HTTP da home analítica do dashboard."""

from fastapi import APIRouter, Depends, HTTPException, status

from middlewares.auth_middleware import get_current_user
from models.dashboard import DashboardSummaryResponse
from models.user import TokenData
from services.dashboard_service import DashboardService, get_dashboard_service


router = APIRouter(
    prefix="/api/dashboard",
    tags=["Dashboard"],
    dependencies=[Depends(get_current_user)],
)


@router.get("/summary", response_model=DashboardSummaryResponse, status_code=status.HTTP_200_OK)
async def obter_resumo_dashboard(
    _: TokenData = Depends(get_current_user),
    service: DashboardService = Depends(get_dashboard_service),
):
    """Retorna um resumo operacional consolidado para a tela principal."""
    try:
        return service.obter_resumo()
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao carregar resumo do dashboard: {exc}",
        )