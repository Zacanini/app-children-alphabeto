from datetime import datetime, timedelta
from typing import Optional
from jose import JWTError, jwt
from passlib.context import CryptContext
import uuid

from models.user import UserCredentials, Token, TokenData, UserResponse


class AuthService:
    """Serviço responsável pela autenticação e geração de tokens"""
    
    # Configurações de segurança
    SECRET_KEY = "your-secret-key-here-change-in-production-min-32-chars-long"
    ALGORITHM = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES = 60
    
    # Usuário fixo (simulação de banco de dados)
    FIXED_USER = {
        "id": str(uuid.uuid4()),
        "username": "admin",
        "password_hash": None  # Será preenchido no __init__
    }
    
    def __init__(self):
        """Inicializa o serviço de autenticação"""
        self.pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
        # Hash da senha fixa "admin123"
        self.FIXED_USER["password_hash"] = self.pwd_context.hash("admin123")
    
    def verify_password(self, plain_password: str, hashed_password: str) -> bool:
        """Verifica se a senha está correta"""
        return self.pwd_context.verify(plain_password, hashed_password)
    
    def authenticate_user(self, credentials: UserCredentials) -> Optional[UserResponse]:
        """Autentica o usuário com username e password"""
        # Verifica se o username corresponde
        if credentials.username != self.FIXED_USER["username"]:
            return None
        
        # Verifica se a senha está correta
        if not self.verify_password(credentials.password, self.FIXED_USER["password_hash"]):
            return None
        
        # Retorna os dados do usuário (sem a senha)
        return UserResponse(
            id=self.FIXED_USER["id"],
            username=self.FIXED_USER["username"]
        )
    
    def create_access_token(self, data: dict) -> str:
        """Cria um token JWT"""
        to_encode = data.copy()
        expire = datetime.utcnow() + timedelta(minutes=self.ACCESS_TOKEN_EXPIRE_MINUTES)
        to_encode.update({"exp": expire})
        
        encoded_jwt = jwt.encode(to_encode, self.SECRET_KEY, algorithm=self.ALGORITHM)
        return encoded_jwt
    
    def verify_token(self, token: str) -> Optional[TokenData]:
        """Verifica e decodifica um token JWT"""
        try:
            payload = jwt.decode(token, self.SECRET_KEY, algorithms=[self.ALGORITHM])
            username: Optional[str] = payload.get("sub")
            user_id: Optional[str] = payload.get("user_id")
            
            if username is None:
                return None
            
            return TokenData(username=username, user_id=user_id)
        except JWTError:
            return None
    
    def login(self, credentials: UserCredentials) -> Optional[Token]:
        """Realiza o login e retorna o token"""
        user = self.authenticate_user(credentials)
        
        if not user:
            return None
        
        # Cria o token com os dados do usuário
        access_token = self.create_access_token(
            data={
                "sub": user.username,
                "user_id": user.id
            }
        )
        
        return Token(
            access_token=access_token,
            token_type="bearer",
            expires_in=self.ACCESS_TOKEN_EXPIRE_MINUTES * 60
        )
