import io
from typing import Any, Dict

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

from docx import Document


def export_to_pdf(data: Dict[str, Any]) -> bytes:
    """Gera um PDF resumido com os dados extraídos.

    Retorna os bytes do PDF gerado em memória.
    """
    stream = io.BytesIO()
    width, height = A4
    c = canvas.Canvas(stream, pagesize=A4)

    y = height - 40
    c.setFont("Helvetica-Bold", 14)
    c.drawString(40, y, "Extração de PDF - Children Alphabeto")
    y -= 30

    pages = data.get("pages", [])
    for page in pages:
        c.setFont("Helvetica-Bold", 12)
        c.drawString(40, y, f"Página {page.get('page_number')}")
        y -= 20

        areas = page.get("areas", {})
        for area_name, area in areas.items():
            used_fb = area.get("used_fallback", False)
            text = str(area.get("text", ""))

            c.setFont("Helvetica-Bold", 10)
            label = f"{area_name}{' (fallback)' if used_fb else ''}:"
            c.drawString(50, y, label)
            y -= 14

            c.setFont("Helvetica", 10)
            # Quebrar linhas longas
            lines = text.splitlines() or [""]
            for line in lines:
                # limitar largura aproximada
                c.drawString(60, y, line[:120])
                y -= 12
                if y < 60:
                    c.showPage()
                    y = height - 40

        y -= 10
        if y < 100:
            c.showPage()
            y = height - 40

    c.save()
    stream.seek(0)
    return stream.read()


def export_to_docx(data: Dict[str, Any]) -> bytes:
    """Gera um arquivo DOCX (Word) com os dados extraídos.

    Retorna os bytes do DOCX gerado em memória.
    """
    stream = io.BytesIO()
    doc = Document()
    doc.add_heading('Extração de PDF - Children Alphabeto', level=1)

    pages = data.get("pages", [])
    for page in pages:
        doc.add_heading(f"Página {page.get('page_number')}", level=2)
        areas = page.get("areas", {})
        for area_name, area in areas.items():
            p = doc.add_paragraph()
            run = p.add_run(f"{area_name}: ")
            run.bold = True
            p.add_run(str(area.get("text", "")))
            if area.get("used_fallback", False):
                doc.add_paragraph("(usou posição alternativa)", style='Intense Quote')

    doc.save(stream)
    stream.seek(0)
    return stream.read()
