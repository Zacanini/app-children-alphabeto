"""
Serviço de Anotação de PDFs
===========================
Responsável por adicionar anotações visuais em PDFs de riscos de corte.

Princípios SOLID aplicados:
- SRP: Apenas responsável por anotar PDFs
- OCP: Pode ser estendido para novos tipos de anotação
- DIP: Depende de abstrações (base64 in/out)

Biblioteca: PyMuPDF (fitz) - leve e eficiente para anotações simples
"""

import fitz  # PyMuPDF
import base64
from dataclasses import dataclass, field
from typing import Dict, List, Optional
from io import BytesIO


@dataclass
class AnotacaoPagina:
    """
    DTO para informações de anotação de uma página.
    
    Attributes:
        numero_pagina: Número da página (1-indexed)
        kg_utilizado: Kg de tecido utilizado
        quantidade_chapas: Quantidade de chapas cortadas
        tamanhos_str: String descritiva dos tamanhos (ex: "2 (1x), 12 (3x)")
        producao_str: String descritiva da produção (ex: "2: 15, 12: 45")
    """
    numero_pagina: int
    kg_utilizado: float
    quantidade_chapas: int
    tamanhos_str: Optional[str] = None
    producao_str: Optional[str] = None
    resource_unit: str = "kg"


@dataclass
class AnotacaoMultiCor:
    """
    DTO para anotação de uma cor distribuída.

    Attributes:
        titulo: Nome da cor (ex: 'branco', 'azul')
        anotacoes_por_pagina: Mapa de numero_pagina → AnotacaoPagina
    """
    titulo: str
    anotacoes_por_pagina: Dict[int, AnotacaoPagina] = field(default_factory=dict)


class PdfAnnotatorError(Exception):
    """Exceção específica para erros de anotação de PDF."""
    pass


class PdfAnnotatorService:
    """
    Serviço para adicionar anotações visuais em PDFs de riscos de corte.
    
    Responsabilidade: Anotar PDFs com informações de corte (Kg, Chapas)
    de forma visível e não destrutiva.
    """
    
    # Configurações padrão de estilo
    FONT_SIZE = 24  # Tamanho da fonte
    FONT_COLOR = (1, 0, 0)  # Vermelho (RGB normalizado 0-1)
    FONT_NAME = "helv"  # Helvetica (built-in do PDF)
    MARGIN_BOTTOM = 30  # Margem inferior em pontos
    LINE_SPACING = 28  # Espaçamento entre linhas
    
    def __init__(
        self,
        font_size: int = FONT_SIZE,
        font_color: tuple = FONT_COLOR,
        margin_bottom: int = MARGIN_BOTTOM
    ):
        """
        Inicializa o serviço com configurações customizáveis.
        
        Args:
            font_size: Tamanho da fonte em pontos
            font_color: Cor da fonte em RGB (0-1)
            margin_bottom: Margem inferior em pontos
        """
        self.font_size = font_size
        self.font_color = font_color
        self.margin_bottom = margin_bottom
    
    def anotar_pdf(
        self,
        pdf_base64: str,
        anotacoes: List[AnotacaoPagina]
    ) -> str:
        """
        Adiciona anotações visuais em um PDF.
        
        Adiciona na parte inferior de cada página especificada:
        - Kg Utilizado: X.XX kg
        - Chapas: XX
        
        Args:
            pdf_base64: PDF original codificado em base64
            anotacoes: Lista de anotações por página
            
        Returns:
            PDF anotado codificado em base64
            
        Raises:
            PdfAnnotatorError: Se o PDF estiver corrompido ou inválido
        """
        try:
            # Decodificar PDF
            pdf_bytes = base64.b64decode(pdf_base64)
        except Exception as e:
            raise PdfAnnotatorError(f"Erro ao decodificar PDF base64: {str(e)}")
        
        try:
            # Abrir PDF com PyMuPDF
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        except Exception as e:
            raise PdfAnnotatorError(
                f"PDF corrompido ou formato inválido. Não foi possível abrir o documento: {str(e)}"
            )
        
        try:
            # Criar mapa de anotações por número de página
            anotacoes_map: Dict[int, AnotacaoPagina] = {
                a.numero_pagina: a for a in anotacoes
            }
            
            # Processar cada página que tem anotação
            for anotacao in anotacoes:
                # PyMuPDF usa índice 0-based, mas numero_pagina é 1-based
                page_index = anotacao.numero_pagina - 1
                
                if page_index < 0 or page_index >= len(doc):
                    print(f"[PdfAnnotator] Aviso: Página {anotacao.numero_pagina} não existe no PDF")
                    continue
                
                page = doc[page_index]
                self._adicionar_anotacao_pagina(page, anotacao)
            
            # Salvar PDF anotado em memória
            output_buffer = BytesIO()
            doc.save(output_buffer, garbage=4, deflate=True)  # Otimizar tamanho
            doc.close()
            
            # Retornar como base64
            output_buffer.seek(0)
            pdf_anotado_bytes = output_buffer.read()
            return base64.b64encode(pdf_anotado_bytes).decode('utf-8')
            
        except PdfAnnotatorError:
            raise
        except Exception as e:
            doc.close()
            raise PdfAnnotatorError(f"Erro ao processar PDF: {str(e)}")
    
    def _adicionar_anotacao_pagina(
        self,
        page: fitz.Page,
        anotacao: AnotacaoPagina
    ) -> None:
        """
        Adiciona anotação visual em uma página específica.
        
        Posiciona o texto na parte inferior da página, centralizado.
        
        Args:
            page: Página do PyMuPDF
            anotacao: Dados da anotação
        """
        # Obter dimensões da página
        rect = page.rect
        page_width = rect.width
        page_height = rect.height
        
        # Preparar textos
        unidade = "m" if anotacao.resource_unit == "m" else "kg"
        rotulo_recurso = "Metros Utilizados" if unidade == "m" else "Kg Utilizado"
        linha1 = f"{rotulo_recurso}: {anotacao.kg_utilizado:.2f} {unidade}"
        linha2 = f"Chapas: {anotacao.quantidade_chapas}"
        
        # Opcional: adicionar produção se disponível
        if anotacao.producao_str:
            linha3 = f"Produção: {anotacao.producao_str}"
        else:
            linha3 = None
        
        # Calcular posições Y (de baixo para cima)
        y_base = page_height - self.margin_bottom
        
        # Inserir textos (de baixo para cima)
        linhas = [linha1, linha2]
        if linha3:
            linhas.append(linha3)
        
        # Inverter para inserir de baixo para cima
        linhas.reverse()
        
        for i, texto in enumerate(linhas):
            # Calcular posição Y
            y_pos = y_base - (i * self.LINE_SPACING)
            
            # Calcular largura do texto para centralizar
            text_width = fitz.get_text_length(
                texto,
                fontname=self.FONT_NAME,
                fontsize=self.font_size
            )
            x_pos = (page_width - text_width) / 2
            
            # Criar ponto de inserção
            point = fitz.Point(x_pos, y_pos)
            
            # Adicionar texto (type: ignore para tipagem incompleta do PyMuPDF)
            page.insert_text(  # type: ignore
                point,
                texto,
                fontname=self.FONT_NAME,
                fontsize=self.font_size,
                color=self.font_color,
                overlay=True  # Sobrepor ao conteúdo existente
            )
        
        # Adicionar uma linha separadora acima das anotações
        linha_y = y_base - (len(linhas) * self.LINE_SPACING) - 10
        margin_x = 50
        
        # Desenhar linha horizontal (type: ignore para tipagem incompleta do PyMuPDF)
        page.draw_line(  # type: ignore
            fitz.Point(margin_x, linha_y),
            fitz.Point(page_width - margin_x, linha_y),
            color=self.font_color,
            width=1.5
        )

    # ------------------------------------------------------------------
    # LAYOUT MULTI-COR CONSOLIDADO
    # ------------------------------------------------------------------

    # Configurações do bloco multi-cor
    MULTI_FONT_SIZE = 10        # Fonte das linhas de dados
    MULTI_TITLE_FONT_SIZE = 10  # Fonte do título da coluna
    MULTI_LINE_SPACING = 14     # Espaçamento vertical entre linhas (pt)
    MULTI_BLOCK_HEIGHT = 80     # Altura total do bloco de anotação (pt)
    MULTI_HEADER_HEIGHT = 16    # Altura do cabeçalho de cor (pt)
    MULTI_MARGIN_X = 30         # Margem lateral (pt)
    MULTI_MARGIN_BOTTOM = 10    # Margem inferior (pt)

    def anotar_pdf_consolidado(
        self,
        pdf_base64: str,
        cores: List[AnotacaoMultiCor],
    ) -> str:
        """
        Anota o PDF com informações de múltiplas cores distribuídas em colunas.

        Para cada página que possui dados em ao menos uma cor, adiciona na
        parte inferior um bloco dividido em N colunas — uma por cor — com:
          - Cabeçalho: nome da cor (fundo cinza)
          - Kg utilizado
          - Chapas
          - Produção resumida

        Args:
            pdf_base64: PDF original em base64
            cores: Lista de AnotacaoMultiCor, uma por cor distribuída

        Returns:
            PDF anotado em base64
        """
        if not cores:
            return pdf_base64

        try:
            pdf_bytes = base64.b64decode(pdf_base64)
        except Exception as e:
            raise PdfAnnotatorError(f"Erro ao decodificar PDF base64: {str(e)}")

        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        except Exception as e:
            raise PdfAnnotatorError(f"PDF corrompido ou formato inválido: {str(e)}")

        try:
            # Determinar quais páginas têm dados em ao menos uma cor
            paginas_com_dados: set = set()
            for cor in cores:
                paginas_com_dados.update(cor.anotacoes_por_pagina.keys())

            for numero_pagina in sorted(paginas_com_dados):
                page_index = numero_pagina - 1
                if page_index < 0 or page_index >= len(doc):
                    continue
                page = doc[page_index]
                self._adicionar_anotacao_multi_cor(page, numero_pagina, cores)

            output_buffer = BytesIO()
            doc.save(output_buffer, garbage=4, deflate=True)
            doc.close()

            output_buffer.seek(0)
            return base64.b64encode(output_buffer.read()).decode('utf-8')

        except PdfAnnotatorError:
            raise
        except Exception as e:
            doc.close()
            raise PdfAnnotatorError(f"Erro ao processar PDF consolidado: {str(e)}")

    def _adicionar_anotacao_multi_cor(
        self,
        page: fitz.Page,
        numero_pagina: int,
        cores: List[AnotacaoMultiCor],
    ) -> None:
        """Renderiza o bloco multi-coluna de anotações no rodapé da página."""
        rect = page.rect
        page_width = rect.width
        page_height = rect.height

        n = len(cores)
        margin_x = self.MULTI_MARGIN_X
        area_width = page_width - 2 * margin_x
        col_width = area_width / n

        bloco_height = self.MULTI_BLOCK_HEIGHT
        sep_y = page_height - self.MULTI_MARGIN_BOTTOM - bloco_height  # Y da linha separadora

        # Linha horizontal separadora
        page.draw_line(  # type: ignore
            fitz.Point(margin_x, sep_y),
            fitz.Point(page_width - margin_x, sep_y),
            color=self.font_color,
            width=1.5,
        )

        for i, cor in enumerate(cores):
            x_col_start = margin_x + i * col_width
            x_col_end = x_col_start + col_width

            # Linha vertical separando colunas (exceto a primeira)
            if i > 0:
                page.draw_line(  # type: ignore
                    fitz.Point(x_col_start, sep_y),
                    fitz.Point(x_col_start, page_height - self.MULTI_MARGIN_BOTTOM),
                    color=(0.7, 0.7, 0.7),
                    width=0.8,
                )

            # Cabeçalho com fundo cinza
            header_rect = fitz.Rect(
                x_col_start,
                sep_y,
                x_col_end,
                sep_y + self.MULTI_HEADER_HEIGHT,
            )
            page.draw_rect(header_rect, color=None, fill=(0.88, 0.88, 0.88))  # type: ignore

            titulo = cor.titulo.upper() if cor.titulo else f"COR {i + 1}"
            titulo_width = fitz.get_text_length(
                titulo, fontname=self.FONT_NAME, fontsize=self.MULTI_TITLE_FONT_SIZE
            )
            titulo_x = x_col_start + (col_width - titulo_width) / 2
            titulo_y = sep_y + self.MULTI_HEADER_HEIGHT - 3  # Alinhado ao fundo do header
            page.insert_text(  # type: ignore
                fitz.Point(titulo_x, titulo_y),
                titulo,
                fontname=self.FONT_NAME,
                fontsize=self.MULTI_TITLE_FONT_SIZE,
                color=(0.1, 0.1, 0.1),
                overlay=True,
            )

            # Dados da cor nesta página
            anotacao = cor.anotacoes_por_pagina.get(numero_pagina)
            y_data_start = sep_y + self.MULTI_HEADER_HEIGHT + self.MULTI_LINE_SPACING

            if anotacao is None:
                # Página não tem dados para esta cor
                self._inserir_texto_centrado_coluna(
                    page, "—", x_col_start, col_width, y_data_start,
                    fontsize=self.MULTI_FONT_SIZE, color=(0.5, 0.5, 0.5)
                )
            else:
                unidade = "m" if anotacao.resource_unit == "m" else "kg"
                rotulo_recurso = "Metros" if unidade == "m" else "Kg"
                linhas_dados = [
                    f"{rotulo_recurso}: {anotacao.kg_utilizado:.2f} {unidade}",
                    f"Chapas: {anotacao.quantidade_chapas}",
                ]
                if anotacao.producao_str:
                    linhas_dados.append(anotacao.producao_str)

                for j, linha in enumerate(linhas_dados):
                    y_pos = y_data_start + j * self.MULTI_LINE_SPACING
                    self._inserir_texto_centrado_coluna(
                        page, linha, x_col_start, col_width, y_pos,
                        fontsize=self.MULTI_FONT_SIZE, color=self.font_color
                    )

    def _inserir_texto_centrado_coluna(
        self,
        page: fitz.Page,
        texto: str,
        x_col_start: float,
        col_width: float,
        y: float,
        fontsize: int,
        color: tuple,
    ) -> None:
        """Insere texto centralizado horizontalmente dentro de uma coluna."""
        text_width = fitz.get_text_length(texto, fontname=self.FONT_NAME, fontsize=fontsize)
        x = x_col_start + (col_width - text_width) / 2
        page.insert_text(  # type: ignore
            fitz.Point(x, y),
            texto,
            fontname=self.FONT_NAME,
            fontsize=fontsize,
            color=color,
            overlay=True,
        )

    def validar_pdf(self, pdf_base64: str) -> bool:
        """
        Valida se um PDF base64 é válido e pode ser processado.
        
        Args:
            pdf_base64: PDF codificado em base64
            
        Returns:
            True se válido, False caso contrário
        """
        try:
            pdf_bytes = base64.b64decode(pdf_base64)
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
            is_valid = doc.page_count > 0
            doc.close()
            return is_valid
        except Exception:
            return False


def criar_anotacoes_de_riscos_detalhados(riscos_detalhados: list) -> List[AnotacaoPagina]:
    """
    Função utilitária para converter riscos_detalhados do histórico
    para lista de AnotacaoPagina.
    
    Args:
        riscos_detalhados: Lista de RiscoDetalhadoHistorico
        
    Returns:
        Lista de AnotacaoPagina
    """
    anotacoes = []
    
    for risco in riscos_detalhados:
        # Suportar tanto dict quanto objeto
        if isinstance(risco, dict):
            anotacoes.append(AnotacaoPagina(
                numero_pagina=risco.get('numero_pagina', 0),
                kg_utilizado=risco.get('kg_utilizado', 0.0),
                quantidade_chapas=risco.get('quantidade_chapas', 0),
                tamanhos_str=risco.get('tamanhos_str'),
                producao_str=risco.get('producao_str'),
                resource_unit=risco.get('resource_unit', 'kg')
            ))
        else:
            anotacoes.append(AnotacaoPagina(
                numero_pagina=risco.numero_pagina,
                kg_utilizado=risco.kg_utilizado,
                quantidade_chapas=risco.quantidade_chapas,
                tamanhos_str=getattr(risco, 'tamanhos_str', None),
                producao_str=getattr(risco, 'producao_str', None),
                resource_unit=getattr(risco, 'resource_unit', 'kg')
            ))
    
    return anotacoes


def get_pdf_annotator_service() -> PdfAnnotatorService:
    """Dependency provider para PdfAnnotatorService"""
    return PdfAnnotatorService()


def criar_anotacao_multi_cor_de_historico(
    titulo: str,
    riscos_detalhados: list,
) -> AnotacaoMultiCor:
    """
    Constrói um AnotacaoMultiCor a partir dos riscos_detalhados de um histórico.

    Args:
        titulo: Nome da cor (color_name do registro)
        riscos_detalhados: Lista de RiscoDetalhadoHistorico (ou dicts)

    Returns:
        AnotacaoMultiCor pronto para uso em anotar_pdf_consolidado
    """
    anotacoes_por_pagina: Dict[int, AnotacaoPagina] = {}
    for risco in riscos_detalhados:
        if isinstance(risco, dict):
            num = risco.get('numero_pagina', 0)
            anotacoes_por_pagina[num] = AnotacaoPagina(
                numero_pagina=num,
                kg_utilizado=risco.get('kg_utilizado', 0.0),
                quantidade_chapas=risco.get('quantidade_chapas', 0),
                tamanhos_str=risco.get('tamanhos_str'),
                producao_str=risco.get('producao_str'),
                resource_unit=risco.get('resource_unit', 'kg'),
            )
        else:
            num = risco.numero_pagina
            anotacoes_por_pagina[num] = AnotacaoPagina(
                numero_pagina=num,
                kg_utilizado=risco.kg_utilizado,
                quantidade_chapas=risco.quantidade_chapas,
                tamanhos_str=getattr(risco, 'tamanhos_str', None),
                producao_str=getattr(risco, 'producao_str', None),
                resource_unit=getattr(risco, 'resource_unit', 'kg'),
            )
    return AnotacaoMultiCor(titulo=titulo, anotacoes_por_pagina=anotacoes_por_pagina)
