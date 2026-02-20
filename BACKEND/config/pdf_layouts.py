"""
Configurações de Layouts de PDFs
Armazena magic numbers e bounding boxes para evitar hardcode no código.
"""

# Formato das Bounding Boxes: (x0, y0, x1, y1)
DEFAULT_BOUNDING_BOXES = {
    "codigo": (494.89, 20.10, 511.38, 370.96),           # Código original
    "titulo": (550.04, 20.16, 600.34, 340.96),           # Sarja Denver · Renovatex
    "quantidade_metragem": (497.33, 350.44, 547.63, 700.0)  # 121xHortelã 165,77mts (posição 1)
}

# Coordenadas alternativas (fallback) para áreas que podem estar em locais diferentes
DEFAULT_FALLBACK_BOXES = {
    "quantidade_metragem": (381.74, 205.90, 492.04, 500.0)  # Posição alternativa
}
