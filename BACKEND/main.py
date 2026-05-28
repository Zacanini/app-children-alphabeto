from contextlib import asynccontextmanager

import json

from fastapi import FastAPI, UploadFile, File, Depends, Form
from fastapi.middleware.cors import CORSMiddleware
import sys

# Forcar encoding UTF-8 no stdout/stderr para evitar erros no Windows
if sys.platform == 'win32':
    import codecs
    sys.stdout = codecs.getwriter('utf-8')(sys.stdout.buffer, 'replace')
    sys.stderr = codecs.getwriter('utf-8')(sys.stderr.buffer, 'replace')

from routes.routes import setup_routes
from middlewares.auth_middleware import get_current_user
from models.user import TokenData
# from repository.pdf_repository import PdfExtractionRepository  # TODO: Implementar repositório
from services.pdf_extraction_service import PdfExtractionService, get_pdf_extraction_service
from utils.database_bootstrap import initialize_database


@asynccontextmanager
async def lifespan(_: FastAPI):
    initialize_database()
    yield

app = FastAPI(
    title="Children Alphabeto API",
    description="API para aplicação de alfabetização infantil",
    version="1.0.0",
    lifespan=lifespan
)

# --- Configuração de CORS ---
# Permitir origens do Vite (dev) e Electron (file:// protocol)
origins = [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:8000",  # Backend próprio
    "http://127.0.0.1:8000",  # Backend em 127.0.0.1
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_origin_regex=r"^(http://localhost:\d+|file://.*|capacitor://localhost|ionic://localhost)$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
# --- Fim da Configuração ---

# Configurar todas as rotas
setup_routes(app)

# pdf_repository = PdfExtractionRepository()  # TODO: Implementar repositório


@app.get("/")
def read_root():
    return {"Hello": "World"}


@app.get("/health")
def healthcheck():
    return {"status": "ok"}


@app.post("/upload-pdf/")
async def create_upload_file(
    file: UploadFile = File(...),
    paginas_excluidas_json: str | None = Form(None),
    apenas_contar_paginas: bool = Form(False),
    current_user: TokenData = Depends(get_current_user),
    pdf_service: PdfExtractionService = Depends(get_pdf_extraction_service)
):
    """
    Endpoint protegido - Requer autenticação
    Upload e processamento de PDF com extração via Bounding Box
    """
    try:
        file_bytes = await file.read()

        if apenas_contar_paginas:
            return pdf_service.contar_paginas(
                file_bytes=file_bytes,
                filename=file.filename
            )

        paginas_excluidas = []

        if paginas_excluidas_json:
            try:
                paginas_excluidas = json.loads(paginas_excluidas_json)
            except json.JSONDecodeError as exc:
                return {"error": f"Lista de páginas excluídas inválida: {str(exc)}"}

            if not isinstance(paginas_excluidas, list):
                return {"error": "Lista de páginas excluídas deve ser um array"}
        
        resultado = pdf_service.processar_e_salvar(
            file_bytes=file_bytes,
            filename=file.filename,
            user_id=current_user.user_id,
            paginas_excluidas=paginas_excluidas
        )
        
        return resultado
    except Exception as e:
        # Se o arquivo não for um PDF ou estiver corrompido
        return {"error": f"Erro ao processar o PDF: {str(e)}"}


# Inicializar servidor Uvicorn quando executado diretamente
if __name__ == "__main__":
    import uvicorn
    import os
    from dotenv import load_dotenv
    from utils.paths import get_env_file_path
    
    # Carregar variáveis de ambiente do .env
    env_file_path = get_env_file_path()
    if env_file_path:
        load_dotenv(dotenv_path=env_file_path)
        print(f"[Backend] .env carregado de: {env_file_path}")
    else:
        load_dotenv()
    
    # Pegar configurações do .env ou usar padrões
    host = os.getenv("HOST", "127.0.0.1")
    port = int(os.getenv("PORT", "8000"))
    
    print(f"[Backend] Iniciando servidor em {host}:{port}")
    
    uvicorn.run(
        app,
        host=host,
        port=port,
        log_level="info"
    )