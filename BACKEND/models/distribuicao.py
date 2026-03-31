"""
Modelos para o módulo de Distribuição de Produção Têxtil
Gerencia cálculos de otimização de recursos e distribuição de tamanhos
"""

from pydantic import BaseModel, Field
from typing import Dict, List, Optional
from datetime import datetime


class DistribuicaoRequest(BaseModel):
    """Request para calcular distribuição de produção"""
    risco_corte_id: int = Field(..., description="ID do risco de corte cadastrado")
    kg_disponivel: float = Field(..., gt=0, description="Kg de tecido disponível")
    demanda_tamanhos: Dict[str, int] = Field(
        ..., 
        description="Demanda de peças por tamanho. Ex: {'2': 15, '4': 20, '6': 10}"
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


class DistribuicaoResponse(BaseModel):
    """Response com resultado completo da distribuição"""
    viavel: bool = Field(..., description="Se é possível produzir com tecido disponível")
    kg_disponivel_inicial: float = Field(..., gt=0, description="Kg informado inicialmente")
    perda_tecido: float = Field(..., ge=0, description="Perda de tecido calculada")
    kg_ajustado: float = Field(..., ge=0, description="Kg após descontar perda")
    kg_gasto: float = Field(..., ge=0, description="Kg total gasto na produção")
    kg_sobrando: float = Field(..., ge=0, description="Kg restante após produção")
    distribuicao_final: Dict[str, int] = Field(
        ..., 
        description="Distribuição final por tamanho (pode ser ajustada)"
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
