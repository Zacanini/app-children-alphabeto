from pydantic import BaseModel, Field
from typing import Optional


class UserCredentials(BaseModel):
    """Model para credenciais de login"""
    username: str = Field(..., min_length=3, max_length=50)
    password: str = Field(..., min_length=6)


class UserResponse(BaseModel):
    """Model para resposta do usuário (sem senha)"""
    username: str
    id: str


class Token(BaseModel):
    """Model para token de autenticação"""
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class TokenData(BaseModel):
    """Model para dados do token"""
    username: Optional[str] = None
    user_id: Optional[str] = None
