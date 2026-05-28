import fitz  # PyMuPDF
import io
import base64
from datetime import datetime
from typing import Dict, Any, List, Optional, Tuple

from utils.pdf_processor import PDFProcessor
from utils.text_parser import TextParser
from config.pdf_layouts import DEFAULT_BOUNDING_BOXES, DEFAULT_FALLBACK_BOXES


class PdfExtractionService:
    """
    Serviço responsável por ler o arquivo PDF, extrair textos via Bounding Boxes
    e processar os dados em estruturas tratadas.
    """

    def _normalizar_paginas(
        self,
        page_count: int,
        paginas_excluidas: Optional[List[int]] = None
    ) -> Tuple[List[int], List[int]]:
        paginas_excluidas = paginas_excluidas or []
        paginas_excluidas_unicas = sorted({int(pagina) for pagina in paginas_excluidas})

        invalidas = [pagina for pagina in paginas_excluidas_unicas if pagina < 1 or pagina > page_count]
        if invalidas:
            raise ValueError(
                f"Páginas excluídas fora do intervalo do PDF: {invalidas}. Total de páginas: {page_count}"
            )

        paginas_mantidas = [pagina for pagina in range(1, page_count + 1) if pagina not in paginas_excluidas_unicas]
        if not paginas_mantidas:
            raise ValueError("Ao menos uma página precisa permanecer no PDF")

        return paginas_excluidas_unicas, paginas_mantidas

    def _criar_documento_filtrado(self, pdf_document: fitz.Document, paginas_mantidas: List[int]) -> fitz.Document:
        documento_filtrado = fitz.open()
        for pagina in paginas_mantidas:
            documento_filtrado.insert_pdf(pdf_document, from_page=pagina - 1, to_page=pagina - 1)
        return documento_filtrado

    def contar_paginas(self, file_bytes: bytes, filename: str) -> Dict[str, Any]:
        pdf_document = fitz.open(stream=io.BytesIO(file_bytes), filetype="pdf")

        try:
            page_count = len(pdf_document)
            paginas_mantidas = list(range(1, page_count + 1))

            return {
                "filename": filename,
                "page_count": page_count,
                "total_paginas_original": page_count,
                "paginas_excluidas": [],
                "paginas_originais_mantidas": paginas_mantidas,
            }
        finally:
            pdf_document.close()

    def processar_e_salvar(
        self,
        file_bytes: bytes,
        filename: str,
        user_id: str,
        paginas_excluidas: Optional[List[int]] = None
    ) -> Dict[str, Any]:
        """
        Processa o arquivo PDF em memória e retorna o resultado estruturado.
        """
        pdf_document = fitz.open(stream=io.BytesIO(file_bytes), filetype="pdf")
        documento_para_processar = None
        
        try:
            total_paginas_original = len(pdf_document)
            paginas_excluidas_lista, paginas_mantidas = self._normalizar_paginas(
                total_paginas_original,
                paginas_excluidas
            )
            page_count = len(paginas_mantidas)

            documento_para_processar = self._criar_documento_filtrado(pdf_document, paginas_mantidas)
            pdf_base64_original = base64.b64encode(file_bytes).decode('utf-8')
            pdf_base64_efetivo = (
                PDFProcessor.extract_pages_as_pdf(pdf_base64_original, paginas_mantidas)
                if paginas_excluidas_lista
                else pdf_base64_original
            )
            
            # 1. Extrair texto de todas as bounding boxes em todas as páginas
            pages_data = PDFProcessor.extract_multiple_bboxes_from_all_pages(
                documento_para_processar,
                DEFAULT_BOUNDING_BOXES,
                DEFAULT_FALLBACK_BOXES
            )

            for index, page in enumerate(pages_data):
                page['page_number_original'] = paginas_mantidas[index]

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
                    'page_number_original': page.get('page_number_original', pg),
                    'text': codigo.get('text', ''),
                    'has_content': bool(codigo.get('has_content', False)),
                    'used_fallback': bool(codigo.get('used_fallback', False))
                })

                titulo_array.append({
                    'page_number': pg,
                    'page_number_original': page.get('page_number_original', pg),
                    'text': titulo.get('text', ''),
                    'has_content': bool(titulo.get('has_content', False)),
                    'used_fallback': bool(titulo.get('used_fallback', False))
                })

                quantidade_array.append({
                    'page_number': pg,
                    'page_number_original': page.get('page_number_original', pg),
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
                "total_paginas_original": total_paginas_original,
                "paginas_excluidas": paginas_excluidas_lista,
                "paginas_originais_mantidas": paginas_mantidas,
                "pdf_base64_efetivo": pdf_base64_efetivo,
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
                    },
                    "paginas_originais_por_modelo": {
                        modelo: [
                            paginas_mantidas[pg - 1]
                            for pg, m in modelos_por_pagina.items()
                            if m == modelo and 1 <= pg <= len(paginas_mantidas)
                        ]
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
            if documento_para_processar is not None:
                documento_para_processar.close()
            pdf_document.close()


def get_pdf_extraction_service() -> PdfExtractionService:
    """Provider do serviço para Injeção de Dependências no FastAPI"""
    return PdfExtractionService()
