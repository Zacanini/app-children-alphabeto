"""
Modelos para o módulo de Distribuição de Produção Têxtil
Gerencia cálculos de otimização de recursos e distribuição de tamanhos
"""

from pydantic import BaseModel, Field, model_validator
from typing import Dict, List, Literal, Optional
from datetime import datetime

CalculationMode = Literal["weight", "length"]

_ERRO_SEM_RECURSO = (
    "kg_disponivel e obrigatorio quando recurso_ilimitado e falso"
)
_ERRO_SOBRA_ILIMITADA = (
    "Nao existe sobra para redistribuir quando recurso_ilimitado e verdadeiro"
)

_DESC_RECURSO_ILIMITADO = (
    "Producao a vontade: ignora o limite de material e rolos e calcula so o "
    "consumo da grade completa. Quando True, kg_disponivel e ignorado."
)


class DistribuicaoRequest(BaseModel):
    """Request para calcular distribuição de produção"""
    risco_corte_id: int = Field(..., description="ID do risco de corte cadastrado")
    kg_disponivel: Optional[float] = Field(
        default=None, gt=0, description="Kg de tecido disponível (obrigatório se recurso_ilimitado=False)"
    )
    recurso_ilimitado: bool = Field(default=False, description=_DESC_RECURSO_ILIMITADO)
    calculation_mode: Optional[CalculationMode] = Field(
        default=None,
        description="Opcional; quando omitido, o backend deriva do risco selecionado"
    )
    demanda_tamanhos: Dict[str, int] = Field(
        ...,
        description="Demanda de peças por tamanho. Ex: {'2': 15, '4': 20, '6': 10}"
    )
    incluir_redistribuicao_sobra: bool = Field(
        default=False,
        description="Se True, calcula também uma segunda distribuição completa para a sobra de tecido"
    )

    @model_validator(mode="after")
    def validar_modo_de_recurso(self):
        if not self.recurso_ilimitado and self.kg_disponivel is None:
            raise ValueError(_ERRO_SEM_RECURSO)
        if self.recurso_ilimitado and self.incluir_redistribuicao_sobra:
            raise ValueError(_ERRO_SOBRA_ILIMITADA)
        return self


class DistribuicaoItemRequest(BaseModel):
    """Item individual de uma operação multi-cor de distribuição."""
    nome: str = Field(..., min_length=1, description="Nome final composto da distribuição")
    kg_disponivel: Optional[float] = Field(
        default=None, gt=0, description="Kg disponível para esta distribuição (obrigatório se recurso_ilimitado=False)"
    )
    recurso_ilimitado: bool = Field(default=False, description=_DESC_RECURSO_ILIMITADO)
    calculation_mode: Optional[CalculationMode] = None
    demanda_tamanhos: Dict[str, int] = Field(
        ...,
        description="Demanda desta distribuição por tamanho. Ex: {'2': 15, '4': 20, '6': 10}"
    )

    @model_validator(mode="after")
    def validar_modo_de_recurso(self):
        if not self.recurso_ilimitado and self.kg_disponivel is None:
            raise ValueError(_ERRO_SEM_RECURSO)
        return self


class DistribuicaoMultiplaRequest(BaseModel):
    """Request para calcular múltiplas distribuições sobre o mesmo risco."""
    risco_corte_id: int = Field(..., description="ID do risco de corte compartilhado entre as distribuições")
    distribuicoes: List[DistribuicaoItemRequest] = Field(
        ...,
        min_length=1,
        description="Lista de distribuições independentes a calcular"
    )
    incluir_redistribuicao_sobra: bool = Field(
        default=False,
        description="Se True, calcula também redistribuição de sobra para cada distribuição"
    )


class RiscoUtilizado(BaseModel):
    """Detalhes de um risco utilizado na distribuição"""
    numero_pagina: int = Field(..., description="Número da página do PDF")
    tamanhos_na_pagina: Dict[str, int] = Field(
        ...,
        description="Quantos de cada tamanho por chapa. Ex: {'6': 2, '2': 1}"
    )
    eh_distribuicao_dupla: bool = Field(
        ..., 
        description="Se esta página tem 2 ou mais tamanhos riscados"
    )
    quantidade_chapas: int = Field(..., ge=0, description="Quantas vezes usar este risco")
    distribuicao_produzida: Dict[str, int] = Field(
        ..., 
        description="Quantos de cada tamanho serão produzidos. Ex: {'6': 10, '2': 5}"
    )
    kg_utilizado: float = Field(..., ge=0, description="Kg de tecido gasto neste risco")
    calculation_mode: CalculationMode = "weight"
    resource_unit: Literal["kg", "m"] = "kg"
    gramatura_real: float = Field(
        ...,
        gt=0,
        description="Média real da página em g/peça. Em PDFs com página dupla, não representa gramatura por tamanho."
    )
    gramatura_por_tamanho_pagina: Optional[Dict[str, float]] = Field(
        None,
        description="Gramatura real (g/peça) por tamanho nesta página. Nulo em PDFs com página dupla."
    )

    # Campos adicionais para compatibilidade interna
    largura: Optional[float] = Field(None, gt=0, description="Largura do risco em metros")
    comprimento: Optional[float] = Field(None, gt=0, description="Comprimento do risco em metros")


class DistribuicaoResumoConsolidado(BaseModel):
    """Resumo consolidado do resultado oficial quando há base + sobra."""
    producao_total: Dict[str, int] = Field(
        default_factory=dict,
        description="Produção possível consolidada por tamanho somando a variante base e a variante sobra"
    )
    producao_plano_corte_total: Dict[str, int] = Field(
        default_factory=dict,
        description="Produção real consolidada do plano de corte somando a variante base e a variante sobra"
    )
    kg_gasto_total: float = Field(..., ge=0, description="Kg total gasto considerando todas as variantes salvas")
    kg_sobrando_total: float = Field(..., ge=0, description="Kg restante após aplicar a estratégia oficial")
    calculation_mode: CalculationMode = "weight"
    resource_unit: Literal["kg", "m"] = "kg"
    total_chapas_total: int = Field(..., ge=0, description="Total consolidado de chapas")
    percentual_utilizacao_total: float = Field(..., ge=0, description="Percentual consolidado de utilização")


class DistribuicaoVariante(BaseModel):
    """Representa uma distribuição completa individual dentro de uma execução."""
    variant_kind: Literal['base', 'surplus'] = Field(
        ...,
        description="Identificador da variante: base para a distribuição inicial, surplus para a redistribuição da sobra"
    )
    display_order: int = Field(..., ge=1, description="Ordem de exibição da variante no carrossel")
    title: str = Field(..., description="Título curto da variante para UI e histórico")
    description: Optional[str] = Field(None, description="Descrição auxiliar da variante")
    source_variant_kind: Optional[Literal['base', 'surplus']] = Field(
        None,
        description="Variante de origem da qual esta distribuição deriva"
    )
    viavel: bool = Field(..., description="Se esta variante atende a própria demanda informada")
    recurso_ilimitado: bool = Field(default=False, description=_DESC_RECURSO_ILIMITADO)
    # ge=0 (nao gt=0): producao a vontade grava 0 aqui, pois nao ha limite informado.
    kg_disponivel_inicial: float = Field(..., ge=0, description="Kg disponíveis no início desta variante")
    perda_tecido: float = Field(..., ge=0, description="Perda aplicada nesta variante")
    kg_ajustado: float = Field(..., ge=0, description="Kg ajustado desta variante")
    kg_gasto: float = Field(..., ge=0, description="Kg efetivamente gastos nesta variante")
    kg_sobrando: float = Field(..., ge=0, description="Kg restantes ao final desta variante")
    calculation_mode: CalculationMode = "weight"
    resource_unit: Literal["kg", "m"] = "kg"
    average_unit: Literal["g/peca", "m/peca"] = "g/peca"
    distribuicao_final: Dict[str, int] = Field(
        default_factory=dict,
        description="Produção possível desta variante por tamanho após o ajuste proporcional"
    )
    producao_plano_corte: Dict[str, int] = Field(
        default_factory=dict,
        description="Produção real desta variante por tamanho conforme o plano de corte"
    )
    demanda_original: Dict[str, int] = Field(
        default_factory=dict,
        description="Demanda usada para calcular esta variante"
    )
    riscos_utilizados: List[RiscoUtilizado] = Field(
        default_factory=list,
        description="Plano de corte completo desta variante"
    )
    total_chapas: int = Field(..., ge=0, description="Total de chapas cortadas nesta variante")
    houve_ajuste: bool = Field(default=False, description="Se esta variante precisou de ajuste interno")
    tipo_ajuste: Optional[str] = Field(
        None,
        description="Tipo de ajuste da variante: 'gramatura_real', 'redistribuicao_proporcional', 'redistribuicao_sobra' ou 'nenhum'"
    )
    gramatura_peca_inicial: Optional[float] = Field(
        None,
        gt=0,
        description="Gramatura base por peça usada como referência nesta variante"
    )
    gramatura_peca_real: Optional[float] = Field(
        None,
        gt=0,
        description="Gramatura real média calculada para esta variante"
    )
    mensagens: List[str] = Field(default_factory=list, description="Mensagens do cálculo desta variante")
    plano_corte_aproximado: bool = Field(
        default=False,
        description="Indica se o plano desta variante foi aproximado por redistribuição proporcional"
    )
    kg_gasto_plano_corte: Optional[float] = Field(
        None,
        ge=0,
        description="Kg do plano de corte desta variante"
    )
    consumo_real_por_tamanho: Optional[Dict[str, float]] = Field(
        None,
        description="Consumo real por tamanho desta variante"
    )
    consumo_total_real: Optional[float] = Field(
        None,
        ge=0,
        description="Consumo total real desta variante"
    )
    metodo_calculo: Optional[str] = Field(
        None,
        description="Método usado nesta variante: 'gramatura_real', 'consumo_folha' ou 'media_global'"
    )
    pecas_possiveis_media: Optional[int] = Field(
        None,
        ge=0,
        description="Peças possíveis pela média nesta variante"
    )
    gramatura_real_por_tamanho: Optional[Dict[str, float]] = Field(
        None,
        description="Gramatura real por tamanho desta variante"
    )
    media_real_gramatura: Optional[float] = Field(
        None,
        description="Média real final desta variante em g/peça"
    )
    tem_pagina_dupla: Optional[bool] = Field(
        None,
        description="Se o risco desta variante possui ao menos uma página dupla"
    )


class DistribuicaoResponse(BaseModel):
    """Response com resultado completo da distribuição"""
    viavel: bool = Field(..., description="Se é possível produzir com tecido disponível")
    recurso_ilimitado: bool = Field(default=False, description=_DESC_RECURSO_ILIMITADO)
    # ge=0 (nao gt=0): producao a vontade grava 0 aqui, pois nao ha limite informado.
    kg_disponivel_inicial: float = Field(..., ge=0, description="Kg informado inicialmente")
    perda_tecido: float = Field(..., ge=0, description="Perda de tecido calculada")
    kg_ajustado: float = Field(..., ge=0, description="Kg após descontar perda")
    kg_gasto: float = Field(..., ge=0, description="Kg total gasto na produção")
    kg_sobrando: float = Field(..., ge=0, description="Kg restante após produção")
    calculation_mode: CalculationMode = "weight"
    resource_unit: Literal["kg", "m"] = "kg"
    average_unit: Literal["g/peca", "m/peca"] = "g/peca"
    available_resource_initial: Optional[float] = None
    adjusted_resource: Optional[float] = None
    used_resource: Optional[float] = None
    remaining_resource: Optional[float] = None
    average_piece_consumption: Optional[float] = None
    distribuicao_final: Dict[str, int] = Field(
        ..., 
        description="Distribuição possível por tamanho após o ajuste proporcional"
    )
    producao_plano_corte: Dict[str, int] = Field(
        default_factory=dict,
        description="Produção real por tamanho conforme o plano de corte"
    )
    demanda_original: Dict[str, int] = Field(
        ..., 
        description="Distribuição solicitada originalmente"
    )
    riscos_utilizados: List[RiscoUtilizado] = Field(
        ..., 
        description="Lista de riscos utilizados na produção"
    )
    total_chapas: int = Field(
        ..., 
        ge=0, 
        description="Total de chapas de risco necessárias"
    )
    risco_corte_id: int = Field(..., description="ID do risco de corte usado")
    nome_risco: Optional[str] = Field(None, description="Nome do modelo do risco")
    gramatura_metro: Optional[float] = Field(None, gt=0, description="Gramatura por metro do tecido (g/m)")
    
    # Campos adicionais (opcionais para compatibilidade)
    houve_ajuste: bool = Field(default=False, description="Se foi necessário ajustar a distribuição")
    tipo_ajuste: Optional[str] = Field(
        None,
        description="Tipo de ajuste: 'gramatura_real', 'redistribuicao_proporcional', 'nenhum'"
    )
    gramatura_peca_inicial: Optional[float] = Field(
        None, 
        gt=0, 
        description="Gramatura inicial por peça (do cadastro do risco)"
    )
    gramatura_peca_real: Optional[float] = Field(
        None,
        description="Gramatura real calculada após otimização"
    )
    mensagens: List[str] = Field(
        default_factory=list,
        description="Mensagens informativas sobre o processo"
    )
    data_calculo: datetime = Field(
        default_factory=datetime.now,
        description="Data e hora do cálculo"
    )
    plano_corte_aproximado: bool = Field(
        default=False,
        description="Indica se o plano de corte é aproximado (redistribuição proporcional foi aplicada)"
    )
    kg_gasto_plano_corte: Optional[float] = Field(
        None,
        ge=0,
        description="Kg estimado pelo plano de corte (pode ultrapassar disponível, apenas informativo)"
    )

    # Campos do cálculo de consumo real por tamanho
    consumo_real_por_tamanho: Optional[Dict[str, float]] = Field(
        None,
        description="Consumo real em kg por tamanho, calculado via folhas × comprimento × gramatura. Nulo em PDFs com página dupla."
    )
    consumo_total_real: Optional[float] = Field(
        None,
        ge=0,
        description="Consumo total real em kg (soma do consumo por tamanho)"
    )
    metodo_calculo: Optional[str] = Field(
        None,
        description="Método usado para viabilidade: 'gramatura_real', 'consumo_folha' ou 'media_global'"
    )
    pecas_possiveis_media: Optional[int] = Field(
        None,
        ge=0,
        description="Máximo de peças possíveis com o tecido disponível, calculado pela gramatura média"
    )
    gramatura_real_por_tamanho: Optional[Dict[str, float]] = Field(
        None,
        description="Gramatura real em g/peça por tamanho"
    )
    media_real_gramatura: Optional[float] = Field(
        None,
        description="Média real final em g/peça baseada no consumo real das folhas do plano produzido"
    )
    tem_pagina_dupla: Optional[bool] = Field(
        None,
        description="Indica se o PDF tem alguma página dupla"
    )
    selected_strategy: Literal['base_only', 'base_plus_surplus'] = Field(
        default='base_only',
        description="Estratégia oficial do resultado atual: apenas base ou base mais sobra"
    )
    has_surplus_variant: bool = Field(
        default=False,
        description="Indica se a resposta contém uma segunda distribuição para a sobra"
    )
    variantes: List[DistribuicaoVariante] = Field(
        default_factory=list,
        description="Lista ordenada de variantes completas desta execução"
    )
    consolidado_final: Optional[DistribuicaoResumoConsolidado] = Field(
        None,
        description="Resumo consolidado final quando há variante de sobra"
    )


class DistribuicaoMultiplaItemResponse(BaseModel):
    """Resultado individual de uma operação multi-cor de distribuição."""
    nome: str = Field(..., description="Nome final composto da distribuição")
    resultado: DistribuicaoResponse = Field(..., description="Resultado completo desta distribuição")


class DistribuicaoMultiplaResponse(BaseModel):
    """Response agregada de múltiplas distribuições calculadas sobre o mesmo risco."""
    risco_corte_id: int = Field(..., description="ID do risco de corte compartilhado")
    resultados: List[DistribuicaoMultiplaItemResponse] = Field(
        default_factory=list,
        description="Resultados individuais por distribuição"
    )
    quantidade: int = Field(..., ge=0, description="Quantidade total de distribuições processadas")


class SimulacaoCenarioRequest(BaseModel):
    """Request para simular diferentes cenários de distribuição"""
    risco_id: str = Field(..., description="ID do risco cadastrado")
    kg_disponivel: float = Field(..., gt=0, description="Kg de tecido disponível")
    cenarios: List[Dict[str, int]] = Field(
        ...,
        description="Lista de cenários de demanda para simular"
    )


class SimulacaoCenarioResponse(BaseModel):
    """Response com múltiplos cenários simulados"""
    risco_id: str
    risco_nome: str
    kg_disponivel: float
    resultados: List[DistribuicaoResponse] = Field(
        ...,
        description="Resultado de cada cenário simulado"
    )
    melhor_cenario_index: Optional[int] = Field(
        None,
        description="Índice do cenário mais otimizado (se aplicável)"
    )


# ============================================================
# DISTRIBUICAO COORDENADA
# ============================================================
# N referencias dividindo o MESMO tecido/malha. Cada referencia mantem a media
# dela; o conjunto so amarra quem divide o pool de material.


class DistribuicaoCoordenadaRequest(BaseModel):
    """Request para calcular a distribuicao de um conjunto coordenado."""
    risk_cut_set_id: int = Field(..., description="ID do conjunto coordenado")
    kg_disponivel: float = Field(
        ..., gt=0,
        description=(
            "Material disponivel para o conjunto INTEIRO, ja liquido de tara. "
            "A tara e descontada uma vez so (o conjunto tem um bloco de material)."
        )
    )
    demandas: Dict[int, Dict[str, int]] = Field(
        ...,
        description="Grade desejada por referencia: {risco_corte_id: {tamanho: qtd}}"
    )

    @model_validator(mode="after")
    def validar_demandas(self):
        if not self.demandas:
            raise ValueError("Informe a grade de pelo menos uma referencia")
        for risco_id, grade in self.demandas.items():
            if not grade or sum(grade.values()) <= 0:
                raise ValueError(
                    f"A grade da referencia {risco_id} nao pode estar vazia"
                )
        return self


class ReferenciaCoordenada(BaseModel):
    """Resultado de uma referencia dentro do conjunto."""
    risco_corte_id: int = Field(..., description="ID do risco desta referencia")
    nome_risco: str = Field(..., description="Nome do arquivo do risco")
    display_order: int = Field(..., ge=1, description="Ordem de exibicao no conjunto")
    fatia_recebida: float = Field(
        ..., ge=0,
        description="Material que coube a esta referencia no rateio"
    )
    consumo_grade_cheia: float = Field(
        default=0.0, ge=0,
        description=(
            "Custo real da grade cheia desta referencia, medido no plano de corte. "
            "E a base do rateio proporcional."
        )
    )
    percentual_do_conjunto: float = Field(
        default=0.0, ge=0,
        description=(
            "Quanto esta referencia representa do consumo total do conjunto (%). "
            "E a proporcao aplicada ao material disponivel quando ha rateio."
        )
    )
    fechou_grade: bool = Field(
        ...,
        description="True quando a grade foi atendida sem acionar redistribuicao proporcional"
    )
    resultado: DistribuicaoResponse = Field(
        ..., description="Resultado completo da distribuicao desta referencia"
    )


class DistribuicaoCoordenadaResponse(BaseModel):
    """Resultado do calculo coordenado."""
    risk_cut_set_id: int = Field(..., description="ID do conjunto coordenado")
    nome_conjunto: str = Field(..., description="Nome do conjunto")
    calculation_mode: CalculationMode = "weight"
    resource_unit: Literal["kg", "m"] = "kg"
    average_unit: Literal["g/peca", "m/peca"] = "g/peca"

    disponivel_ajustado: float = Field(
        ..., ge=0, description="Material disponivel para o conjunto (liquido de tara)"
    )
    consumo_estimado_pela_media: float = Field(
        ..., ge=0,
        description=(
            "INFORMATIVO: soma de (pecas x media propria) de cada referencia. "
            "E a conta que o operador confere na mao — NAO decide nada."
        )
    )
    consumo_real_medido: float = Field(
        ..., ge=0,
        description=(
            "Consumo real das grades cheias, medido pelo plano de corte. "
            "E ESTE valor que decide se o conjunto cabe."
        )
    )
    estimativa_divergiu: bool = Field(
        default=False,
        description="True quando estimativa e consumo real discordam sobre caber ou nao"
    )
    consumo_total: float = Field(
        ..., ge=0, description="Material efetivamente gasto pelo resultado final"
    )
    sobrando: float = Field(
        ..., ge=0, description="Material restante ao final (disponivel - consumo_total)"
    )

    coube_direto: bool = Field(
        ...,
        description="True quando as N grades cheias couberam e nao houve rateio"
    )
    total_rodadas: int = Field(
        ..., ge=0, description="Rodadas de rateio executadas (0 quando coube direto)"
    )
    total_chapas: int = Field(..., ge=0, description="Total de chapas do conjunto")
    percentual_utilizacao: float = Field(
        ..., ge=0, description="(consumo_total / disponivel) x 100"
    )

    referencias: List[ReferenciaCoordenada] = Field(
        default_factory=list, description="Resultado por referencia, na ordem do conjunto"
    )
    mensagens: List[str] = Field(
        default_factory=list, description="Mensagens do calculo coordenado"
    )
    data_calculo: datetime = Field(
        default_factory=datetime.now, description="Data e hora do calculo"
    )
