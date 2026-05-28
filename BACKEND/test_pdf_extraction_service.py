import base64
import io

import fitz

from services.pdf_extraction_service import PdfExtractionService
from utils.pdf_processor import PDFProcessor


def _criar_pdf_teste(total_paginas: int) -> bytes:
    documento = fitz.open()
    for pagina in range(1, total_paginas + 1):
        page = documento.new_page()
        page.insert_text((72, 72), f"pagina original {pagina}")

    output = io.BytesIO()
    documento.save(output)
    documento.close()
    return output.getvalue()


def test_processar_e_salvar_exclui_paginas_antes_da_extracao(monkeypatch):
    def fake_extract_multiple_bboxes_from_all_pages(pdf_document, _bboxes, _fallback_bboxes):
        assert len(pdf_document) == 2

        return [
            {
                "page_number": page_index + 1,
                "areas": {
                    "codigo": {
                        "text": f"M: MOD{page_index + 1}.R01 L:100.00 A:50.00 NTP: 10 {page_index + 2}* 1",
                        "has_content": True,
                        "used_fallback": False,
                    },
                    "titulo": {"text": "", "has_content": False, "used_fallback": False},
                    "quantidade_metragem": {"text": "", "has_content": False, "used_fallback": False},
                },
            }
            for page_index in range(len(pdf_document))
        ]

    monkeypatch.setattr(
        PDFProcessor,
        "extract_multiple_bboxes_from_all_pages",
        staticmethod(fake_extract_multiple_bboxes_from_all_pages),
    )

    pdf_bytes = _criar_pdf_teste(3)
    resultado = PdfExtractionService().processar_e_salvar(
        file_bytes=pdf_bytes,
        filename="risco.pdf",
        user_id="user-1",
        paginas_excluidas=[2],
    )

    assert resultado["page_count"] == 2
    assert resultado["total_paginas_original"] == 3
    assert resultado["paginas_excluidas"] == [2]
    assert resultado["paginas_originais_mantidas"] == [1, 3]
    assert [item["page_number"] for item in resultado["arrays"]["codigo"]] == [1, 2]
    assert [item["page_number_original"] for item in resultado["arrays"]["codigo"]] == [1, 3]

    pdf_efetivo_bytes = base64.b64decode(resultado["pdf_base64_efetivo"])
    pdf_efetivo = fitz.open(stream=io.BytesIO(pdf_efetivo_bytes), filetype="pdf")
    try:
        assert len(pdf_efetivo) == 2
        texto = "\n".join(page.get_text() for page in pdf_efetivo)
        assert "pagina original 1" in texto
        assert "pagina original 2" not in texto
        assert "pagina original 3" in texto
    finally:
        pdf_efetivo.close()