from fastapi import APIRouter
from controllers.auth_controller import router as auth_router


def setup_routes(app):
    """Configura todas as rotas da aplicação"""
    # Rotas de autenticação
    app.include_router(auth_router)
