from pydantic import BaseModel, Field, validator
from typing import Optional, Dict
from datetime import datetime
from enum import Enum


class StatusPedido(str, Enum):
    """Status do pedido no fluxo de produção"""
    VENDIDO = "vendido"  # Pedido vendido pelo comercial
    CALCULADO = "calculado"  # Metragem calculada
    COMPRADO = "comprado"  # Tecido comprado
    EM_PRODUCAO = "em_producao"  # Em produção
    FINALIZADO = "finalizado"  # Produção finalizada


class PedidoCreate(BaseModel):
    """Model para criação de novo pedido"""
    risco_id: str = Field(..., description="ID do risco associado ao pedido")
    quantidade_pecas_vendidas: int = Field(..., gt=0, description="Quantidade de peças vendidas")
    observacoes: Optional[str] = Field(None, max_length=500, description="Observações do pedido")


class PedidoResponse(BaseModel):
    """Model para resposta de pedido"""
    id: str
    risco_id: str
    quantidade_pecas_vendidas: int
    metragem_necessaria: float  # Calculada automaticamente
    metragem_com_margem_min: float  # -10% (variação fornecedor)
    metragem_com_margem_max: float  # +10% (variação fornecedor)
    status: StatusPedido
    observacoes: Optional[str]
    criado_em: datetime
    atualizado_em: datetime


class PedidoUpdate(BaseModel):
    """Model para atualização de pedido"""
    quantidade_pecas_vendidas: Optional[int] = Field(None, gt=0)
    status: Optional[StatusPedido] = None
    observacoes: Optional[str] = Field(None, max_length=500)
