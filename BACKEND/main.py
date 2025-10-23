from fastapi import FastAPI, UploadFile, File, Depends
from fastapi.middleware.cors import CORSMiddleware
import fitz  # Importa o PyMuPDF
import io      # Usado para ler o arquivo em memória

from routes.routes import setup_routes
from middlewares.auth_middleware import get_current_user
from models.user import TokenData
from utils.pdf_processor import PDFProcessor

app = FastAPI(
    title="Children Alphabeto API",
    description="API para aplicação de alfabetização infantil",
    version="1.0.0"
)

# --- Configuração de CORS (continua igual) ---
origins = [
    "http://localhost:5173",
    "http://localhost:5174",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
# --- Fim da Configuração ---

# Configurar todas as rotas
setup_routes(app)


@app.get("/")
def read_root():
    return {"Hello": "World"}


@app.post("/upload-pdf/")
async def create_upload_file(
    file: UploadFile = File(...),
    current_user: TokenData = Depends(get_current_user)
):
    """
    Endpoint protegido - Requer autenticação
    Upload e processamento de PDF com extração via Bounding Box
    """
    
    try:
        # 1. Ler o conteúdo do arquivo enviado (em bytes)
        file_bytes = await file.read()
        
        # 2. Criar um "stream" de bytes em memória
        pdf_document = fitz.open(stream=io.BytesIO(file_bytes), filetype="pdf")
        
        # 3. Contar páginas do PDF
        page_count = len(pdf_document)
        
        # 4. Definir a Bounding Box (área de interesse no PDF)
        # Formato: (x0, y0, x1, y1)
        bounding_box = (494.89, 20.10, 511.38, 340.96)
        
        # 5. Extrair texto da bounding box de TODAS as páginas
        pages_data = PDFProcessor.extract_from_all_pages(pdf_document, bounding_box)

        # 6. Fechar o documento
        pdf_document.close()
        
        # 7. Retornar os dados extraídos de todas as páginas
        return {
            "filename": file.filename,
            "page_count": page_count,
            "bounding_box": {
                "x0": bounding_box[0],
                "y0": bounding_box[1],
                "x1": bounding_box[2],
                "y1": bounding_box[3]
            },
            "pages": pages_data
        }

    except Exception as e:
        # Se o arquivo não for um PDF ou estiver corrompido
        return {"error": f"Erro ao processar o PDF: {str(e)}"}