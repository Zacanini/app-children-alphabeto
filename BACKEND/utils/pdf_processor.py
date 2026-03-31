import fitz
import io
import base64
from typing import Tuple, Dict, List, Any, Optional


class PDFProcessor:
    """Classe para processar PDFs e extrair dados usando Bounding Box"""
    
    @staticmethod
    def extract_text_from_bbox(
        page: fitz.Page, 
        bbox: Tuple[float, float, float, float]
    ) -> str:
        """
        Extrai texto de uma área específica da página (Bounding Box)
        
        Args:
            page: Objeto Page do PyMuPDF
            bbox: Tupla com coordenadas (x0, y0, x1, y1)
        
        Returns:
            str: Texto extraído da área, limpo
        """
        rect = fitz.Rect(bbox)
        text = page.get_text("text", clip=rect)
        # Garante que o resultado seja uma string antes de usar .strip()
        return str(text).strip()
    
    @staticmethod
    def extract_from_all_pages(
        pdf_document: fitz.Document,
        bbox: Tuple[float, float, float, float]
    ) -> List[Dict[str, Any]]:
        """
        Extrai texto da mesma bounding box em todas as páginas do PDF
        
        Args:
            pdf_document: Documento PDF aberto
            bbox: Tupla com coordenadas (x0, y0, x1, y1)
        
        Returns:
            List[Dict]: Lista com dados de cada página
        """
        results = []
        
        for page_num in range(len(pdf_document)):
            page = pdf_document.load_page(page_num)
            text = PDFProcessor.extract_text_from_bbox(page, bbox)
            
            results.append({
                "page_number": page_num + 1,
                "text": text,
                "has_content": bool(text)
            })
        
        return results
    
    @staticmethod
    def extract_multiple_bboxes_from_all_pages(
        pdf_document: fitz.Document,
        bboxes: Dict[str, Tuple[float, float, float, float]],
        fallback_bboxes: Optional[Dict[str, Tuple[float, float, float, float]]] = None
    ) -> List[Dict[str, Any]]:
        """
        Extrai texto de múltiplas bounding boxes em todas as páginas do PDF
        Com suporte a coordenadas alternativas (fallback) para áreas específicas
        
        Args:
            pdf_document: Documento PDF aberto
            bboxes: Dicionário com nome da área e suas coordenadas primárias
                   Ex: {"codigo": (x0, y0, x1, y1), "titulo": (x0, y0, x1, y1)}
            fallback_bboxes: Dicionário opcional com coordenadas alternativas
                            Será usado se a coordenada primária não retornar conteúdo
        
        Returns:
            List[Dict]: Lista com dados de cada página contendo todas as áreas
        """
        results = []
        
        for page_num in range(len(pdf_document)):
            page = pdf_document.load_page(page_num)
            
            page_data = {
                "page_number": page_num + 1,
                "areas": {}
            }
            
            # Extrair texto de cada bounding box
            for area_name, bbox in bboxes.items():
                text = PDFProcessor.extract_text_from_bbox(page, bbox)
                
                # Se não encontrou conteúdo E existe fallback para esta área
                if not text and fallback_bboxes and area_name in fallback_bboxes:
                    # Tentar coordenada alternativa
                    fallback_bbox = fallback_bboxes[area_name]
                    text = PDFProcessor.extract_text_from_bbox(page, fallback_bbox)
                    
                    page_data["areas"][area_name] = {
                        "text": text,
                        "has_content": bool(text),
                        "used_fallback": bool(text)  # Indica que usou coordenada alternativa
                    }
                else:
                    page_data["areas"][area_name] = {
                        "text": text,
                        "has_content": bool(text),
                        "used_fallback": False
                    }
            
            results.append(page_data)
        
        return results
    
    @staticmethod
    def validate_bbox(bbox: Tuple[float, float, float, float]) -> bool:
        """
        Valida se a bounding box tem coordenadas válidas
        
        Args:
            bbox: Tupla com coordenadas (x0, y0, x1, y1)
        
        Returns:
            bool: True se válida, False caso contrário
        """
        if len(bbox) != 4:
            return False
        
        x0, y0, x1, y1 = bbox
        
        # x1 deve ser maior que x0, y1 deve ser maior que y0
        if x1 <= x0 or y1 <= y0:
            return False
        
        # Coordenadas não podem ser negativas
        if any(coord < 0 for coord in bbox):
            return False

        return True

    @staticmethod
    def extract_pages_as_pdf(pdf_base64: str, page_numbers: List[int]) -> str:
        """
        Extrai páginas específicas de um PDF e retorna um novo PDF como base64.

        Args:
            pdf_base64: PDF original codificado em base64
            page_numbers: Números das páginas a extrair (1-based)

        Returns:
            Novo PDF contendo apenas as páginas solicitadas, em base64
        """
        pdf_bytes = base64.b64decode(pdf_base64)
        src_doc = fitz.open(stream=io.BytesIO(pdf_bytes), filetype="pdf")

        new_doc = fitz.open()
        for page_num in sorted(page_numbers):
            # fitz usa indexação 0-based
            new_doc.insert_pdf(src_doc, from_page=page_num - 1, to_page=page_num - 1)

        output = io.BytesIO()
        new_doc.save(output)
        new_doc.close()
        src_doc.close()

        return base64.b64encode(output.getvalue()).decode('utf-8')
