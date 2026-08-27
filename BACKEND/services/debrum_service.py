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

# Margem de seguranca somada ao comprimento a cortar no Fio Reto: absorve erro
# de corte/alinhamento sem perder uma fileira inteira. Nao produz tiras, entao
# entra so no total e nunca no valor por peca.
FIO_RETO_MARGEM_SEGURANCA_M = 0.10

# Tipos que nao calculam peso: consomem tecido por metro, nao por grama.
TIPOS_SEM_PESO = ("vies", "fio_reto")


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


def _rendimento_fio_reto(dados: DebrumRunCreate) -> tuple[int, Optional[int], int]:
    """Rendimento do Fio Reto (tiras cortadas no sentido do fio, sem enviesar).

    Inverte a premissa dos outros tipos: nao ha placa de altura fixa: o divisor
    e a LARGURA TOTAL DO TECIDO (`altura_placa_m`) e o comprimento a cortar nao
    e informado, e derivado da demanda.

        tiras_por_fileira = floor(largura_tecido / largura_tira)   # 1,60/0,032 -> 50
        fileiras          = ceil(total_pecas / tiras_por_fileira)  # ceil(150/50) -> 3
        total_de_tiras    = tiras_por_fileira x fileiras           # 150

    Diferente dos outros rendimentos, este depende de `total_pecas`; como
    `calcular_debrum` so valida esse campo depois do despacho, a validacao e
    repetida aqui com a mesma mensagem.

    Returns (tiras_por_fileira, fileiras, total_de_tiras) - mapeados nas colunas
    (tiras_por_placa, pecas_por_tira, pecas_por_placa).
    """
    if dados.total_pecas is None or dados.total_pecas <= 0:
        raise ValueError("Total de peças deve ser informado para calcular consumo de Debrum.")

    tiras_por_fileira = floor_divisao_operacional(dados.altura_placa_m, dados.largura_vies_m)
    if tiras_por_fileira <= 0:
        return tiras_por_fileira, None, 0

    fileiras = math.ceil(dados.total_pecas / tiras_por_fileira)
    return tiras_por_fileira, fileiras, tiras_por_fileira * fileiras


def calcular_debrum(dados: DebrumRunCreate) -> dict:
    """
    Executa o cálculo de debrum/viés a partir dos dados de entrada.

    O cálculo do rendimento (tiras/peças por placa) é despachado pelo
    `tipo_debrum` ('aberto' | 'ribana' | 'vies' | 'fio_reto'); tipos
    desconhecidos são rejeitados com ValueError. A partir de `pecas_por_placa`, o cálculo de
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

    Rendimento Fio Reto (tiras no sentido do fio; `altura_placa_m` = LARGURA DO
    TECIDO e `largura_placa_m` é DERIVADO, não informado — ver
    _rendimento_fio_reto):
        tiras_por_placa   = floor(largura_tecido / largura_tira)     # tiras por fileira
        pecas_por_tira    = ceil(total_pecas / tiras_por_placa)      # nº de fileiras
        pecas_por_placa   = tiras_por_placa × pecas_por_tira         # total de tiras
        largura_placa_m   = pecas_por_tira × comprimento_tira + 0,10 # comprimento a cortar
        placas_necessarias = placas_para_consumo = 1  (peça de tecido contínua;
            o arredondamento já ocorreu no ceil das fileiras, então a regra da
            meia placa não se aplica)
        (sem peso/gramatura; altura_placa_real_m = altura_placa_m)

    Comum a aberto/ribana/viés:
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

    Metragem do Fio Reto (mesmo padrão técnico do Viés):
        metragem_total_vies_m = largura_placa_m  # já inclui a margem de 0,10
        metragem_por_peca_vies_m = comprimento_tira / tiras_por_placa
            # ex.: 0,50 / 50 = 0,0100 m por peça. A margem de segurança fica de
            # fora: ela facilita o manuseio, não produz tiras.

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
        "fio_reto": _rendimento_fio_reto,
    }
    if tipo_debrum not in rendimentos:
        raise ValueError(f"Tipo de debrum desconhecido: '{tipo_debrum}'")
    # No Fio Reto o comprimento é derivado; nos demais é entrada obrigatória
    # (o model deixou o campo opcional justamente por causa do Fio Reto).
    if tipo_debrum != "fio_reto" and (dados.largura_placa_m is None or dados.largura_placa_m <= 0):
        raise ValueError("Largura/comprimento da placa deve ser informado para este tipo de debrum.")
    tiras_por_placa, pecas_por_tira, pecas_por_placa = rendimentos[tipo_debrum](dados)

    if pecas_por_placa <= 0:
        raise ValueError(
            "Configuração inválida: nenhuma peça cabe em uma placa com essas dimensões."
        )

    if dados.total_pecas is None or dados.total_pecas <= 0:
        raise ValueError("Total de peças deve ser informado para calcular consumo de Debrum.")

    if tipo_debrum == "fio_reto":
        # Comprimento contínuo: o corte é uma peça só de tecido, e o
        # arredondamento já aconteceu no ceil das fileiras — a regra da meia
        # placa não tem o que arredondar aqui.
        largura_placa_m = arredondar_decimal(
            pecas_por_tira * dados.comprimento_vies_peca_m + FIO_RETO_MARGEM_SEGURANCA_M,
            2,
        )
        placas_necessarias = 1.0
        placas_para_consumo = 1.0
        pecas_produzidas_exatas = float(pecas_por_placa)
        pecas_produzidas_sugeridas = pecas_por_placa
    else:
        largura_placa_m = dados.largura_placa_m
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

    if tipo_debrum in TIPOS_SEM_PESO:
        # Viés e Fio Reto não têm "altura real de consumo": a coluna (NOT NULL)
        # recebe a própria altura/largura operacional informada.
        altura_placa_real_m = dados.altura_placa_real_m or dados.altura_placa_m
    else:
        altura_placa_real_m = dados.altura_placa_real_m or resolver_altura_real_consumo_padrao(tipo_debrum)

    gramatura_por_peca_g: Optional[float] = None
    peso_total_placas_g: Optional[float] = None
    peso_placa_real_g: Optional[float] = None
    peso_unitario_tecnico_g: Optional[float] = None
    # Viés e Fio Reto não calculam peso: gramatura enviada por engano é ignorada.
    gramatura_linear_g_m = None if tipo_debrum in TIPOS_SEM_PESO else normalizar_gramatura_linear_g_m(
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
    elif tipo_debrum == "fio_reto":
        # O comprimento a cortar JÁ é a metragem consumida (a margem está nele).
        metragem_total_vies_m = largura_placa_m
        # Valor TECNICO: quanto de tecido cada peça consome no sentido do
        # comprimento. Não depende do lote e não inclui a margem de segurança.
        metragem_por_peca_vies_m = arredondar_decimal(
            dados.comprimento_vies_peca_m / tiras_por_placa,
            4,
        )

    return {
        "tipo_debrum": tipo_debrum,
        "altura_placa_real_m": altura_placa_real_m,
        "largura_placa_m": largura_placa_m,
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
