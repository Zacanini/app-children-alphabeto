from fastapi import APIRouter, HTTPException, status, Depends
from models.user import UserCredentials, Token, UserResponse
from services.auth_service import AuthService
from middlewares.auth_middleware import get_current_user
from models.user import TokenData


router = APIRouter(prefix="/auth", tags=["Authentication"])

# Instância do serviço de autenticação
auth_service = AuthService()


@router.post("/login", response_model=Token)
async def login(credentials: UserCredentials):
    """
    Endpoint de login
    
    Credenciais padrão:
    - username: admin
    - password: admin123
    """
    token = auth_service.login(credentials)
    
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuário ou senha incorretos",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    return token


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(current_user: TokenData = Depends(get_current_user)):
    """
    Endpoint protegido - Retorna informações do usuário autenticado
    Requer token JWT válido no header Authorization
    """
    # Garantir que os campos não sejam None (evita warnings do Pylance)
    if not current_user or not current_user.user_id or not current_user.username:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido ou dados do usuário incompletos",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Tipos agora são garantidos como str
    return UserResponse(
        id=current_user.user_id,
        username=current_user.username
    )


@router.post("/verify")
async def verify_token(current_user: TokenData = Depends(get_current_user)):
    """
    Endpoint para verificar se o token ainda é válido
    Retorna 200 se válido, 401 se inválido/expirado
    """
    # Mesma verificação de segurança para evitar valores None
    if not current_user or not current_user.user_id or not current_user.username:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token inválido ou dados do usuário incompletos",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return {
        "valid": True,
        "username": current_user.username,
        "user_id": current_user.user_id
    }
