from fastapi import APIRouter
from controllers.auth_controller import router as auth_router
from controllers.calculo_controller import router as calculo_router
from controllers.risco_corte_controller import router as risco_corte_router
from controllers.distribuicao_controller import router as distribuicao_router


def setup_routes(app):
    """Configura todas as rotas da aplicação"""
    # Rotas de autenticação
    app.include_router(auth_router)
    
    # Rotas de cálculos de produção
    app.include_router(calculo_router)
    
    # Rotas de riscos de corte (cálculo de peso médio)
    app.include_router(risco_corte_router)
    
    # Rotas de distribuição de tecido (otimização de produção)
    app.include_router(distribuicao_router)
