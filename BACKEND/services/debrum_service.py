"""
Serviço de cálculo para o módulo Debrum/Viés.

Toda a lógica matemática fica aqui.  O controller e o repositório chamam
este módulo sem conhecer os detalhes da fórmula.
"""

import math
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from models.debrum import DebrumRunCreate


def arredondar_decimal(valor: float, casas: int = 2) -> float:
    """Arredonda como valor operacional exibido ao operador."""
    quantizador = Decimal("1").scaleb(-casas)
    return float(Decimal(str(valor)).quantize(quantizador, rounding=ROUND_HALF_UP))


def calcular_debrum(dados: DebrumRunCreate) -> dict:
    """
    Executa o cálculo de debrum/viés a partir dos dados de entrada.

    Fórmula:
        tiras_por_placa   = floor(altura_placa_m / largura_vies_m)
        pecas_por_tira    = floor(largura_placa_m / comprimento_vies_peca_m)
        pecas_por_placa   = tiras_por_placa × pecas_por_tira
        placas_necessarias = total_pecas / pecas_por_placa
        pecas_produzidas_exatas = round(placas_necessarias, 2) × pecas_por_placa
        pecas_produzidas_sugeridas = ceil(placas_necessarias) × pecas_por_placa

    Gramatura (opcional):
        gramatura_por_peca_g = gramatura_vies_g_m2 × largura_vies_m × comprimento_vies_peca_m

    Returns:
        Dicionário com os campos calculados.

    Raises:
        ValueError: se os parâmetros levarem a divisão inválida.
    """
    tiras_por_placa = math.floor(dados.altura_placa_m / dados.largura_vies_m)
    pecas_por_tira = math.floor(dados.largura_placa_m / dados.comprimento_vies_peca_m)
    pecas_por_placa = tiras_por_placa * pecas_por_tira

    if pecas_por_placa <= 0:
        raise ValueError(
            "Configuração inválida: nenhuma peça cabe em uma placa com essas dimensões."
        )

    placas_necessarias = dados.total_pecas / pecas_por_placa  # float (ex: 5.71)
    placas_exatas_exibidas = arredondar_decimal(placas_necessarias, 2)
    pecas_produzidas_exatas = arredondar_decimal(
        placas_exatas_exibidas * pecas_por_placa,
        2,
    )
    pecas_produzidas_sugeridas = math.ceil(placas_necessarias) * pecas_por_placa

    gramatura_por_peca_g: Optional[float] = None
    if dados.gramatura_vies_g_m2 is not None:
        gramatura_por_peca_g = round(
            dados.gramatura_vies_g_m2 * dados.largura_vies_m * dados.comprimento_vies_peca_m, 2
        )

    return {
        "tiras_por_placa": tiras_por_placa,
        "pecas_por_tira": pecas_por_tira,
        "pecas_por_placa": pecas_por_placa,
        "placas_necessarias": placas_necessarias,
        "pecas_produzidas_exatas": pecas_produzidas_exatas,
        "pecas_produzidas_sugeridas": pecas_produzidas_sugeridas,
        "gramatura_por_peca_g": gramatura_por_peca_g,
    }
