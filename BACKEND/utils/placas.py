"""Regra de arredondamento de placas de debrum.

Definida na reunião com a Alphabeto em 16/07/2026: a placa pode ser cortada
pela metade, então o consumo é fechado em meias placas — nunca menos que a
necessidade exata.
"""

import math

# Tolerância para absorver ruído binário de ponto flutuante (ex.: 6.000000001).
_TOLERANCIA = 1e-9


def arredondar_placas_meia(placas: float) -> float:
    """Arredonda placas necessárias para cima em passos de meia placa.

    Regra: fração ≤ 0,5 sobe para 0,5; fração > 0,5 sobe para o inteiro
    seguinte. Valores inteiros (ou quase, por erro de float) não sobem.

        5.0  -> 5.0
        5.2  -> 5.5
        5.5  -> 5.5
        5.7  -> 6.0
    """
    if placas <= 0:
        return 0.0

    inteiro = math.floor(placas)
    fracao = placas - inteiro

    if fracao <= _TOLERANCIA:
        return float(inteiro)
    if fracao <= 0.5 + _TOLERANCIA:
        return inteiro + 0.5
    return float(inteiro + 1)
