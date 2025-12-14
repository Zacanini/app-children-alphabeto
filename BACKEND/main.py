from fastapi import FastAPI, UploadFile, File, Depends, Body, Query
from fastapi.middleware.cors import CORSMiddleware
import fitz  # Importa o PyMuPDF
import io      # Usado para ler o arquivo em memória
from fastapi.responses import StreamingResponse
from datetime import datetime

from services.export_service import export_to_pdf, export_to_docx

from routes.routes import setup_routes
from middlewares.auth_middleware import get_current_user
from models.user import TokenData
# from repository.pdf_repository import PdfExtractionRepository  # TODO: Implementar repositório
from utils.pdf_processor import PDFProcessor
from utils.text_parser import TextParser

app = FastAPI(
    title="Children Alphabeto API",
    description="API para aplicação de alfabetização infantil",
    version="1.0.0"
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
        
        # 4. Definir as Bounding Boxes (áreas de interesse no PDF)
        # Formato: (x0, y0, x1, y1)
        bounding_boxes = {
            "codigo": (494.89, 20.10, 511.38, 340.96),           # Código original
            "titulo": (550.04, 20.16, 600.34, 340.96),           # Sarja Denver · Renovatex
            "quantidade_metragem": (497.33, 350.44, 547.63, 700.0)  # 121xHortelã 165,77mts (posição 1)
        }
        
        # Coordenadas alternativas (fallback) para áreas que podem estar em locais diferentes
        fallback_boxes = {
            "quantidade_metragem": (381.74, 205.90, 492.04, 500.0)  # Posição alternativa
        }
        
        # 5. Extrair texto de todas as bounding boxes em todas as páginas
        pages_data = PDFProcessor.extract_multiple_bboxes_from_all_pages(
            pdf_document,
            bounding_boxes,
            fallback_boxes
        )

        # 5.1. Agrupar em arrays separados por área (um array por bounding box)
        codigo_array = []
        titulo_array = []
        quantidade_array = []

        for page in pages_data:
            pg = page.get('page_number')
            areas = page.get('areas', {})

            codigo = areas.get('codigo', {})
            titulo = areas.get('titulo', {})
            quantidade = areas.get('quantidade_metragem', {})

            codigo_array.append({
                'page_number': pg,
                'text': codigo.get('text', ''),
                'has_content': bool(codigo.get('has_content', False)),
                'used_fallback': bool(codigo.get('used_fallback', False))
            })

            titulo_array.append({
                'page_number': pg,
                'text': titulo.get('text', ''),
                'has_content': bool(titulo.get('has_content', False)),
                'used_fallback': bool(titulo.get('used_fallback', False))
            })

            quantidade_array.append({
                'page_number': pg,
                'text': quantidade.get('text', ''),
                'has_content': bool(quantidade.get('has_content', False)),
                'used_fallback': bool(quantidade.get('used_fallback', False))
            })
        
        # 5.2. Parsear array de código para extrair estrutura M/L/A/NTP
        codigo_array = TextParser.parse_codigo_array(codigo_array)
        
        # 5.3. Analisar modelos únicos (baseado na parte antes do ponto)
        modelos_unicos = set()
        modelos_por_pagina = {}  # {pagina: modelo_base}
        
        for item in codigo_array:
            if item.get('parsed') and item['parsed'].get('modelo_base'):
                modelo_base = item['parsed']['modelo_base']
                pagina = item.get('page_number')
                modelos_unicos.add(modelo_base)
                modelos_por_pagina[pagina] = modelo_base
        
        modelos_unicos_lista = sorted(list(modelos_unicos))
        tem_multiplos_modelos = len(modelos_unicos_lista) > 1

        # 6. Persistir os dados estruturados
        # TODO: Implementar persistência quando pdf_repository estiver disponível
        # extraction_summary = pdf_repository.salvar_extracao(
        #     filename=file.filename,
        #     page_count=page_count,
        #     codigo_array=codigo_array,
        #     titulo_array=titulo_array,
        #     quantidade_array=quantidade_array,
        #     created_by=current_user.user_id,
        # )
        extraction_id = "temp_id"
        saved_at = datetime.now().isoformat()

        # 7. Fechar o documento
        pdf_document.close()
        
        # 8. Retornar os dados extraídos de todas as páginas
        return {
            "filename": file.filename,
            "page_count": page_count,
            "bounding_boxes": {
                "codigo": {
                    "x0": bounding_boxes["codigo"][0],
                    "y0": bounding_boxes["codigo"][1],
                    "x1": bounding_boxes["codigo"][2],
                    "y1": bounding_boxes["codigo"][3]
                },
                "titulo": {
                    "x0": bounding_boxes["titulo"][0],
                    "y0": bounding_boxes["titulo"][1],
                    "x1": bounding_boxes["titulo"][2],
                    "y1": bounding_boxes["titulo"][3]
                },
                "quantidade_metragem": {
                    "x0": bounding_boxes["quantidade_metragem"][0],
                    "y0": bounding_boxes["quantidade_metragem"][1],
                    "x1": bounding_boxes["quantidade_metragem"][2],
                    "y1": bounding_boxes["quantidade_metragem"][3]
                }
            },
            "pages": pages_data,
            "arrays": {
                "codigo": codigo_array,
                "titulo": titulo_array,
                "quantidade_metragem": quantidade_array
            },
            "modelos_info": {
                "modelos_unicos": modelos_unicos_lista,
                "tem_multiplos_modelos": tem_multiplos_modelos,
                "quantidade_modelos": len(modelos_unicos_lista),
                "paginas_por_modelo": {
                    modelo: [pg for pg, m in modelos_por_pagina.items() if m == modelo]
                    for modelo in modelos_unicos_lista
                }
            },
            "extraction_id": extraction_id,
            "saved_at": saved_at,
            "extraction_metadata": {
                "id": extraction_id,
                "filename": file.filename,
                "created_at": saved_at
            }
        }

    except Exception as e:
        # Se o arquivo não for um PDF ou estiver corrompido
        return {"error": f"Erro ao processar o PDF: {str(e)}"}


@app.post("/export-extraction/")
async def export_extraction(
    payload: dict = Body(...),
    format: str = Query('pdf', description='Formato de saída: pdf ou docs'),
    current_user: TokenData = Depends(get_current_user)
):
    """
    Endpoint para exportar os dados extraídos em PDF ou DOCX (docs).
    Recebe o JSON com a estrutura de extração (mesmo retorno de /upload-pdf/) e o formato.
    Retorna um arquivo para download.
    """
    try:
        fmt = (format or 'pdf').lower()
        if fmt == 'docs':
            fmt = 'docx'

        if fmt not in ('pdf', 'docx'):
            return {"error": "Formato inválido. Use 'pdf' ou 'docs' (docx)."}

        if fmt == 'pdf':
            file_bytes = export_to_pdf(payload)
            media_type = 'application/pdf'
            ext = 'pdf'
        else:
            file_bytes = export_to_docx(payload)
            media_type = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            ext = 'docx'

        return StreamingResponse(io.BytesIO(file_bytes), media_type=media_type,
                                 headers={"Content-Disposition": f"attachment; filename=extraction.{ext}"})
    except Exception as e:
        return {"error": f"Erro ao gerar arquivo: {str(e)}"}


# Inicializar servidor Uvicorn quando executado diretamente
if __name__ == "__main__":
    import uvicorn
    import os
    from dotenv import load_dotenv
    
    # Carregar variáveis de ambiente do .env
    load_dotenv()
    
    # Pegar configurações do .env ou usar padrões
    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", "8000"))
    
    print(f"[Backend] Iniciando servidor em {host}:{port}")
    
    uvicorn.run(
        app,
        host=host,
        port=port,
        log_level="info"
    )