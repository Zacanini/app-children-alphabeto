from fastapi import FastAPI, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
import fitz  # Importa o PyMuPDF
import io      # Usado para ler o arquivo em memória

app = FastAPI()

# --- Configuração de CORS (continua igual) ---
origins = [
    "http://localhost:5173", 
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
# --- Fim da Configuração ---


@app.get("/")
def read_root():
    return {"Hello": "World"}


@app.post("/upload-pdf/")
async def create_upload_file(file: UploadFile = File(...)):
    
    try:
        # 1. Ler o conteúdo do arquivo enviado (em bytes)
        file_bytes = await file.read()
        
        # 2. Criar um "stream" de bytes em memória
        # O PyMuPDF não pode ler o "UploadFile" diretamente, 
        # ele precisa de um caminho de arquivo ou um stream de bytes.
        pdf_document = fitz.open(stream=io.BytesIO(file_bytes), filetype="pdf")
        
        # 3. Processar o PDF
        page_count = len(pdf_document)
        
        # 4. Extrair o texto da primeira página (página 0)
        first_page = pdf_document.load_page(0)
        text_from_first_page = first_page.get_text("text")
        text_as_string = str(text_from_first_page)

        # Fechar o documento
        pdf_document.close()
        
        # 5. Retornar os dados extraídos para o React
        return {
            "filename": file.filename,
            "page_count": page_count,
            "text_from_first_page": text_as_string[:200] + "..." 
        }

    except Exception as e:
        # Se o arquivo não for um PDF ou estiver corrompido
        return {"error": f"Erro ao processar o PDF: {str(e)}"}