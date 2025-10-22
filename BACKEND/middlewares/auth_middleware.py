from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from typing import Optional

from services.auth_service import AuthService
from models.user import TokenData


security = HTTPBearer()


class AuthMiddleware:
    """Middleware para verificar a autenticação"""
    
    def __init__(self):
        self.auth_service = AuthService()
    
    async def verify_token(
        self,
        credentials: HTTPAuthorizationCredentials = Depends(security)
    ) -> TokenData:
        """Verifica se o token é válido"""
        token = credentials.credentials
        
        token_data = self.auth_service.verify_token(token)
        
        if token_data is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token inválido ou expirado",
                headers={"WWW-Authenticate": "Bearer"},
            )
        
        return token_data


# Instância global do middleware
auth_middleware = AuthMiddleware()


# Dependency para rotas protegidas
async def get_current_user(token_data: TokenData = Depends(auth_middleware.verify_token)) -> TokenData:
    """Dependency que retorna o usuário atual autenticado"""
    return token_data
