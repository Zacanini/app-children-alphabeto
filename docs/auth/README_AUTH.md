# Sistema de Autenticação - Children Alphabeto

Sistema completo de autenticação JWT para aplicação desktop com Electron + React + FastAPI.

## 🏗️ Arquitetura

### Backend (Python/FastAPI)
```
BACKEND/
├── controllers/
│   └── auth_controller.py      # Rotas de autenticação
├── middlewares/
│   └── auth_middleware.py      # Middleware de verificação JWT
├── models/
│   └── user.py                 # Models de dados
├── services/
│   └── auth_service.py         # Lógica de negócio
├── routes/
│   └── routes.py               # Configuração de rotas
├── main.py                     # Ponto de entrada
└── requirements.txt            # Dependências
```

### Frontend (Electron/React/TypeScript)
```
src/renderer/src/
├── components/
│   ├── Login.tsx              # Tela de login
│   ├── Dashboard.tsx          # Dashboard principal
│   └── PdfUpload.tsx          # Upload de PDF (protegido)
├── contexts/
│   └── AuthContext.tsx        # Context API para autenticação
├── services/
│   ├── api.service.ts         # Cliente HTTP com interceptors
│   └── auth.service.ts        # Serviço de autenticação
├── types/
│   └── auth.types.ts          # Tipos TypeScript
├── assets/
│   └── login.css              # Estilos do login
└── App.tsx                    # Componente raiz
```

## 🚀 Instalação

### Backend

1. Entre na pasta do backend:
```powershell
cd BACKEND
```

2. Ative o ambiente virtual (se existir):
```powershell
.\venv\Scripts\Activate.ps1
```

3. Instale as dependências:
```powershell
pip install -r requirements.txt
```

4. Execute o servidor:
```powershell
uvicorn main:app --reload --port 8000
```

### Frontend

1. Entre na pasta do frontend:
```powershell
cd FRONTEND\electron-app
```

2. Instale as dependências:
```powershell
npm install
```

3. Execute em modo desenvolvimento:
```powershell
npm run dev
```

## 🔐 Credenciais Padrão

- **Usuário:** `admin`
- **Senha:** `admin123`

## 📡 Endpoints da API

### Autenticação

#### POST `/auth/login`
Realiza o login do usuário.

**Request:**
```json
{
  "username": "admin",
  "password": "admin123"
}
```

**Response:**
```json
{
  "access_token": "eyJhbGc...",
  "token_type": "bearer",
  "expires_in": 3600
}
```

#### GET `/auth/me`
Retorna informações do usuário autenticado (protegido).

**Headers:**
```
Authorization: Bearer {token}
```

**Response:**
```json
{
  "id": "uuid",
  "username": "admin"
}
```

#### POST `/auth/verify`
Verifica se o token ainda é válido (protegido).

**Response:**
```json
{
  "valid": true,
  "username": "admin",
  "user_id": "uuid"
}
```

### Upload de PDF

#### POST `/upload-pdf/`
Faz upload e processa um arquivo PDF (protegido).

**Headers:**
```
Authorization: Bearer {token}
Content-Type: multipart/form-data
```

**Response:**
```json
{
  "filename": "example.pdf",
  "page_count": 10,
  "text_from_first_page": "..."
}
```

## 🔒 Recursos de Segurança

### Backend
- ✅ **JWT (JSON Web Tokens)** - Autenticação stateless
- ✅ **bcrypt** - Hash de senhas
- ✅ **python-jose** - Geração e verificação de tokens
- ✅ **FastAPI Security** - Middleware de autenticação
- ✅ **CORS** - Configurado para desktop app
- ✅ **Token Expiration** - Tokens expiram em 60 minutos

### Frontend
- ✅ **Axios Interceptors** - Adiciona token automaticamente
- ✅ **LocalStorage** - Armazena token de forma segura
- ✅ **Context API** - Gerenciamento de estado de autenticação
- ✅ **Protected Routes** - Só acessível após login
- ✅ **Auto Logout** - Remove token em caso de erro 401

## 🎯 Princípios Aplicados

### SOLID
- **S** - Single Responsibility: Cada classe tem uma única responsabilidade
- **O** - Open/Closed: Extensível sem modificar código existente
- **L** - Liskov Substitution: Interfaces bem definidas
- **I** - Interface Segregation: Interfaces específicas
- **D** - Dependency Injection: Serviços injetados via dependências

### Clean Code
- ✅ Nomes descritivos e significativos
- ✅ Funções pequenas e focadas
- ✅ Comentários apenas quando necessário
- ✅ Tratamento de erros consistente
- ✅ Código DRY (Don't Repeat Yourself)

### Modularização
- ✅ Separação de responsabilidades
- ✅ Componentes reutilizáveis
- ✅ Services isolados
- ✅ Types centralizados

## 🛠️ Tecnologias

### Backend
- FastAPI 0.115.0
- Python-JOSE 3.3.0
- Passlib 1.7.4
- Bcrypt 4.2.0
- PyMuPDF 1.24.13
- Uvicorn 0.32.0

### Frontend
- Electron
- React 18
- TypeScript
- Axios
- Context API

## 📝 Próximos Passos

- [ ] Adicionar refresh tokens
- [ ] Implementar "Lembrar-me"
- [ ] Adicionar recuperação de senha
- [ ] Implementar roles e permissões
- [ ] Adicionar rate limiting
- [ ] Logs de auditoria
- [ ] Integração com banco de dados

## 🔧 Desenvolvimento

### Estrutura de Pastas Recomendada

Para adicionar novas funcionalidades, siga o padrão:

**Backend:**
1. Crie o model em `models/`
2. Crie o service em `services/`
3. Crie o controller em `controllers/`
4. Registre a rota em `routes/routes.py`

**Frontend:**
1. Crie o tipo em `types/`
2. Crie o service em `services/`
3. Crie o componente em `components/`
4. Use o context quando necessário

## 📄 Licença

Este projeto é parte do sistema Children Alphabeto.
