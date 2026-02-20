import fitz  # PyMuPDF
import io
from datetime import datetime
from typing import Dict, Any

from utils.pdf_processor import PDFProcessor
from utils.text_parser import TextParser
from config.pdf_layouts import DEFAULT_BOUNDING_BOXES, DEFAULT_FALLBACK_BOXES


class PdfExtractionService:
    """
    Serviço responsável por ler o arquivo PDF, extrair textos via Bounding Boxes
    e processar os dados em estruturas tratadas.
    """

    def processar_e_salvar(self, file_bytes: bytes, filename: str, user_id: str) -> Dict[str, Any]:
        """
        Processa o arquivo PDF em memória e retorna o resultado estruturado.
        """
        pdf_document = fitz.open(stream=io.BytesIO(file_bytes), filetype="pdf")
        
        try:
            page_count = len(pdf_document)
            
            # 1. Extrair texto de todas as bounding boxes em todas as páginas
            pages_data = PDFProcessor.extract_multiple_bboxes_from_all_pages(
                pdf_document,
                DEFAULT_BOUNDING_BOXES,
                DEFAULT_FALLBACK_BOXES
            )

            # 2. Agrupar em arrays separados por área (um array por bounding box)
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
            
            # 3. Parsear array de código para extrair estrutura M/L/A/NTP
            codigo_array = TextParser.parse_codigo_array(codigo_array)
            
            # 4. Analisar modelos únicos (baseado na parte antes do ponto)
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

            # 5. Persistir os dados estruturados (TODO: Usar repository aqui quando implementado)
            extraction_id = "temp_id"
            saved_at = datetime.now().isoformat()

            # 6. Construir dicionário de resposta
            return {
                "filename": filename,
                "page_count": page_count,
                "bounding_boxes": {
                    "codigo": {
                        "x0": DEFAULT_BOUNDING_BOXES["codigo"][0],
                        "y0": DEFAULT_BOUNDING_BOXES["codigo"][1],
                        "x1": DEFAULT_BOUNDING_BOXES["codigo"][2],
                        "y1": DEFAULT_BOUNDING_BOXES["codigo"][3]
                    },
                    "titulo": {
                        "x0": DEFAULT_BOUNDING_BOXES["titulo"][0],
                        "y0": DEFAULT_BOUNDING_BOXES["titulo"][1],
                        "x1": DEFAULT_BOUNDING_BOXES["titulo"][2],
                        "y1": DEFAULT_BOUNDING_BOXES["titulo"][3]
                    },
                    "quantidade_metragem": {
                        "x0": DEFAULT_BOUNDING_BOXES["quantidade_metragem"][0],
                        "y0": DEFAULT_BOUNDING_BOXES["quantidade_metragem"][1],
                        "x1": DEFAULT_BOUNDING_BOXES["quantidade_metragem"][2],
                        "y1": DEFAULT_BOUNDING_BOXES["quantidade_metragem"][3]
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
                    "filename": filename,
                    "created_at": saved_at
                }
            }
        finally:
            pdf_document.close()


def get_pdf_extraction_service() -> PdfExtractionService:
    """Provider do serviço para Injeção de Dependências no FastAPI"""
    return PdfExtractionService()
