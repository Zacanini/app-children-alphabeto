from fastapi import APIRouter
from controllers.auth_controller import router as auth_router
from controllers.dashboard_controller import router as dashboard_router
from controllers.risco_corte_controller import router as risco_corte_router
from controllers.distribuicao_controller import router as distribuicao_router
from controllers.debrum_controller import router as debrum_router
from controllers.relatorios_controller import router as relatorios_router


def setup_routes(app):
    """Configura todas as rotas da aplicação"""
    # Rotas de autenticação
    app.include_router(auth_router)
    
    # Rotas de riscos de corte (cálculo de peso médio)
    app.include_router(risco_corte_router)

    # Resumo analítico da home principal
    app.include_router(dashboard_router)
    
    # Rotas de distribuição de tecido (otimização de produção)
    app.include_router(distribuicao_router)

    # Rotas de debrum/viés
    app.include_router(debrum_router)

    # Rotas de relatórios
    app.include_router(relatorios_router)
