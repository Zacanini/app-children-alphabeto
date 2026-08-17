"""
Serviço de cálculo para o módulo Debrum/Viés.

Toda a lógica matemática fica aqui.  O controller e o repositório chamam
este módulo sem conhecer os detalhes da fórmula.
"""

import math
from decimal import Decimal, ROUND_HALF_UP
from typing import Optional

from models.debrum import DebrumRunCreate
from utils.placas import arredondar_placas_meia


ALTURA_PLACA_OPERACIONAL_PADRAO_M = 1.15
ALTURA_PLACA_REAL_CONSUMO_PADRAO_M = 1.35  # Aberto
ALTURA_PLACA_REAL_CONSUMO_RIBANA_M = 1.30  # Ribana (aprovado com Felipe/Alphabeto, reuniao 29/07/2026)
LIMITE_GRAMATURA_LINEAR_EM_KG_M = 10
DIVISAO_OPERACIONAL_TOLERANCIA = 1e-9

# Metragem real consumida por placa de Vies e margem fixa por calculo (validado
# com Felipe/Alphabeto): metragem_total_m = placas_para_consumo * 2 + 3.
METRAGEM_VIES_POR_PLACA_M = 2.0
METRAGEM_VIES_MARGEM_FIXA_M = 3.0


def resolver_altura_real_consumo_padrao(tipo_debrum: Optional[str]) -> float:
    """Altura real para consumo quando o cliente nao informa o valor explicitamente."""
    tipo = (tipo_debrum or "aberto").strip().lower()
    return ALTURA_PLACA_REAL_CONSUMO_RIBANA_M if tipo == "ribana" else ALTURA_PLACA_REAL_CONSUMO_PADRAO_M


def arredondar_decimal(valor: float, casas: int = 2) -> float:
    """Arredonda como valor operacional exibido ao operador."""
    quantizador = Decimal("1").scaleb(-casas)
    return float(Decimal(str(valor)).quantize(quantizador, rounding=ROUND_HALF_UP))


def normalizar_gramatura_linear_g_m(valor: Optional[float]) -> Optional[float]:
    if valor is None:
        return None

    if valor < LIMITE_GRAMATURA_LINEAR_EM_KG_M:
        return arredondar_decimal(valor * 1000, 2)

    return valor


def floor_divisao_operacional(dividendo: float, divisor: float) -> int:
    quociente = dividendo / divisor
    quociente_arredondado = round(quociente)

    if math.isclose(
        quociente,
        quociente_arredondado,
        rel_tol=0.0,
        abs_tol=DIVISAO_OPERACIONAL_TOLERANCIA,
    ):
        return int(quociente_arredondado)

    return math.floor(quociente)


def _rendimento_aberto(dados: DebrumRunCreate) -> tuple[int, Optional[int], int]:
    """Rendimento do Debrum Aberto (tecido aberto, costura circular).

    Returns (tiras_por_placa, pecas_por_tira, pecas_por_placa).
    Cada fator é arredondado para baixo (corte discreto de tiras e peças).
    """
    tiras_por_placa = floor_divisao_operacional(dados.altura_placa_m, dados.largura_vies_m)
    pecas_por_tira = floor_divisao_operacional(
        dados.largura_placa_m,
        dados.comprimento_vies_peca_m,
    )
    pecas_por_placa = tiras_por_placa * pecas_por_tira
    return tiras_por_placa, pecas_por_tira, pecas_por_placa


def _rendimento_ribana(dados: DebrumRunCreate) -> tuple[int, Optional[int], int]:
    """Rendimento do Debrum Ribana (tecido tubular sem costura).

    Não existe o conceito de "peças por tira" (pecas_por_tira = None).
    Regra de arredondamento (provisória, a validar com a Alphabeto — ver
    docs/debrum): tiras arredondadas para baixo e produto final truncado.

        tiras_por_placa = floor(altura_placa / largura_vies)        # 1,15/0,042 -> 27
        pecas_por_placa = floor(tiras × largura_placa / comprimento_vies_peca)

    Returns (tiras_por_placa, None, pecas_por_placa).
    """
    tiras_por_placa = math.floor(dados.altura_placa_m / dados.largura_vies_m)
    pecas_por_placa = math.floor(
        tiras_por_placa * dados.largura_placa_m / dados.comprimento_vies_peca_m
    )
    return tiras_por_placa, None, pecas_por_placa


def _rendimento_vies(dados: DebrumRunCreate) -> tuple[int, Optional[int], int]:
    """Rendimento do Viés (corte enviesado a 45°).

    Domínio próprio, matematicamente análogo ao Aberto mas com semântica
    distinta: `largura_placa_m` armazena o COMPRIMENTO DA PLACA ENVIESADA e
    `comprimento_vies_peca_m` o comprimento de viés necessário por peça.

        tiras_por_placa = floor(altura_placa / largura_vies)
        pecas_por_tira  = floor(comprimento_placa_enviesada / comprimento_vies_por_peca)
        pecas_por_placa = tiras_por_placa × pecas_por_tira

    Só tiras e peças completas contam (floor com tolerância operacional).
    Returns (tiras_por_placa, pecas_por_tira, pecas_por_placa).
    """
    tiras_por_placa = floor_divisao_operacional(dados.altura_placa_m, dados.largura_vies_m)
    pecas_por_tira = floor_divisao_operacional(
        dados.largura_placa_m,
        dados.comprimento_vies_peca_m,
    )
    pecas_por_placa = tiras_por_placa * pecas_por_tira
    return tiras_por_placa, pecas_por_tira, pecas_por_placa


def calcular_debrum(dados: DebrumRunCreate) -> dict:
    """
    Executa o cálculo de debrum/viés a partir dos dados de entrada.

    O cálculo do rendimento (tiras/peças por placa) é despachado pelo
    `tipo_debrum` ('aberto' | 'ribana' | 'vies'); tipos desconhecidos são
    rejeitados com ValueError. A partir de `pecas_por_placa`, o cálculo de
    placas/produção é idêntico para todos os tipos; o bloco de peso é pulado
    para o Viés.

    Rendimento Aberto (tecido aberto, costura circular):
        tiras_por_placa   = floor(altura_placa_m / largura_vies_m)
        pecas_por_tira    = floor(largura_placa_m / comprimento_vies_peca_m)
        pecas_por_placa   = tiras_por_placa × pecas_por_tira

    Rendimento Ribana (tecido tubular sem costura — sem peças por tira):
        tiras_por_placa   = floor(altura_placa_m / largura_vies_m)
        pecas_por_tira    = None
        pecas_por_placa   = floor(tiras × largura_placa_m / comprimento_vies_peca_m)

    Rendimento Viés (corte enviesado; largura_placa_m = comprimento da placa
    enviesada — ver _rendimento_vies):
        tiras_por_placa   = floor(altura_placa_m / largura_vies_m)
        pecas_por_tira    = floor(largura_placa_m / comprimento_vies_peca_m)
        pecas_por_placa   = tiras_por_placa × pecas_por_tira
        (sem peso/gramatura; altura_placa_real_m = altura_placa_m)

    Comum aos dois tipos:
        placas_necessarias = total_pecas / pecas_por_placa
        pecas_produzidas_exatas = round(placas_necessarias, 2) × pecas_por_placa
        pecas_produzidas_sugeridas = floor(placas_para_consumo × pecas_por_placa)

    Peso técnico e consumo/peso (opcional):
        peso_placa_real_g = altura_placa_real_m × gramatura_linear_g_m
        peso_unitario_tecnico_g = peso_placa_real_g / pecas_por_placa
        placas_para_consumo = arredondar_placas_meia(placas_necessarias)
            # regra da meia placa (reunião 16/07/2026):
            # fração ≤ 0,5 sobe para 0,5; fração > 0,5 sobe para o inteiro seguinte
        peso_total_placas_g = placas_para_consumo × altura_placa_real_m × gramatura_linear_g_m
        gramatura_por_peca_g = peso_total_placas_g / total_pecas

    Metragem do Viés (validado com Felipe/Alphabeto; sem exceção):
        metragem_total_vies_m = placas_para_consumo × 2 + 3
        metragem_por_peca_vies_m = 2 / pecas_por_placa
            # comprimento da placa ÷ rendimento; é um valor técnico, constante
            # para a configuração de corte e independente do tamanho do lote

    Returns:
        Dicionário com os campos calculados.

    Raises:
        ValueError: se os parâmetros levarem a divisão inválida.
    """
    tipo_debrum = (dados.tipo_debrum or "aberto").strip().lower()
    rendimentos = {
        "aberto": _rendimento_aberto,
        "ribana": _rendimento_ribana,
        "vies": _rendimento_vies,
    }
    if tipo_debrum not in rendimentos:
        raise ValueError(f"Tipo de debrum desconhecido: '{tipo_debrum}'")
    tiras_por_placa, pecas_por_tira, pecas_por_placa = rendimentos[tipo_debrum](dados)

    if pecas_por_placa <= 0:
        raise ValueError(
            "Configuração inválida: nenhuma peça cabe em uma placa com essas dimensões."
        )

    if dados.total_pecas is None or dados.total_pecas <= 0:
        raise ValueError("Total de peças deve ser informado para calcular consumo de Debrum.")

    placas_necessarias = dados.total_pecas / pecas_por_placa  # float (ex: 5.71)
    placas_exatas_exibidas = arredondar_decimal(placas_necessarias, 2)
    pecas_produzidas_exatas = arredondar_decimal(
        placas_exatas_exibidas * pecas_por_placa,
        2,
    )
    placas_para_consumo = arredondar_placas_meia(placas_necessarias)
    # Meia placa produz metade das peças; trunca para não sugerir peça fracionária.
    pecas_produzidas_sugeridas = math.floor(
        placas_para_consumo * pecas_por_placa + DIVISAO_OPERACIONAL_TOLERANCIA
    )
    if tipo_debrum == "vies":
        # Viés não tem "altura real de consumo": a coluna (NOT NULL) recebe a
        # própria altura operacional da placa.
        altura_placa_real_m = dados.altura_placa_real_m or dados.altura_placa_m
    else:
        altura_placa_real_m = dados.altura_placa_real_m or resolver_altura_real_consumo_padrao(tipo_debrum)

    gramatura_por_peca_g: Optional[float] = None
    peso_total_placas_g: Optional[float] = None
    peso_placa_real_g: Optional[float] = None
    peso_unitario_tecnico_g: Optional[float] = None
    # Viés não calcula peso: gramatura enviada por engano é ignorada.
    gramatura_linear_g_m = None if tipo_debrum == "vies" else normalizar_gramatura_linear_g_m(
        dados.gramatura_linear_g_m
        if dados.gramatura_linear_g_m is not None
        else dados.gramatura_vies_g_m2
    )
    if gramatura_linear_g_m is not None:
        peso_placa_real_g = arredondar_decimal(
            altura_placa_real_m * gramatura_linear_g_m,
            2,
        )
        peso_unitario_tecnico_g = arredondar_decimal(
            peso_placa_real_g / pecas_por_placa,
            2,
        )
        peso_total_placas_g = arredondar_decimal(
            placas_para_consumo * peso_placa_real_g,
            2,
        )
        gramatura_por_peca_g = arredondar_decimal(
            peso_total_placas_g / dados.total_pecas,
            2,
        )

    metragem_total_vies_m: Optional[float] = None
    metragem_por_peca_vies_m: Optional[float] = None
    if tipo_debrum == "vies":
        metragem_total_vies_m = arredondar_decimal(
            placas_para_consumo * METRAGEM_VIES_POR_PLACA_M + METRAGEM_VIES_MARGEM_FIXA_M,
            2,
        )
        # Valor TECNICO: depende so do rendimento do corte, nao do tamanho do lote
        # (analogo ao peso_unitario_tecnico_g do Debrum em peso). 4 casas porque
        # este valor e somado a uma media em metros (ver LengthConsumptionPolicy).
        metragem_por_peca_vies_m = arredondar_decimal(
            METRAGEM_VIES_POR_PLACA_M / pecas_por_placa,
            4,
        )

    return {
        "tipo_debrum": tipo_debrum,
        "altura_placa_real_m": altura_placa_real_m,
        "tiras_por_placa": tiras_por_placa,
        "pecas_por_tira": pecas_por_tira,
        "pecas_por_placa": pecas_por_placa,
        "placas_necessarias": placas_necessarias,
        "placas_para_consumo": placas_para_consumo,
        "pecas_produzidas_exatas": pecas_produzidas_exatas,
        "pecas_produzidas_sugeridas": pecas_produzidas_sugeridas,
        "gramatura_linear_g_m": gramatura_linear_g_m,
        "peso_placa_real_g": peso_placa_real_g,
        "peso_unitario_tecnico_g": peso_unitario_tecnico_g,
        "peso_total_placas_g": peso_total_placas_g,
        "gramatura_por_peca_g": gramatura_por_peca_g,
        "metragem_total_vies_m": metragem_total_vies_m,
        "metragem_por_peca_vies_m": metragem_por_peca_vies_m,
    }
