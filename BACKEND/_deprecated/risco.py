from pydantic import BaseModel, Field, validator
from typing import Optional, Dict
from datetime import datetime
from enum import Enum


class StatusRisco(str, Enum):
    """Status do risco no fluxo de produção"""
    ESTIMATIVA = "estimativa"  # Estimativa inicial (pré-catálogo)
    VALIDACAO_CATALOGO = "validacao_catalogo"  # Validado no catálogo
    APROVADO_DIRETORIA = "aprovado_diretoria"  # Aprovado pela diretoria
    EM_PRODUCAO = "em_producao"  # Em produção
    FINALIZADO = "finalizado"  # Produção finalizada


class GradeTamanho(BaseModel):
    """Representação de uma grade de tamanhos com proporções"""
    tamanho: str = Field(..., description="Tamanho da peça (ex: P, M, G, GG ou 2, 4, 6, 8)")
    proporcao_percentual: float = Field(..., ge=0, le=100, description="Porcentagem deste tamanho no total")
    
    @validator('proporcao_percentual')
    def validar_proporcao(cls, v):
        if v < 0 or v > 100:
            raise ValueError('A proporção deve estar entre 0 e 100')
        return v


class RiscoCreate(BaseModel):
    """Model para criação de novo risco"""
    nome_modelo: str = Field(..., min_length=3, max_length=100, description="Nome do modelo da peça")
    estimativa_consumo_cm: float = Field(..., gt=0, description="Estimativa inicial de consumo por peça (cm)")
    consumo_validado_cm: Optional[float] = Field(None, gt=0, description="Consumo validado pelo catálogo (cm)")
    consumo_final_cm: Optional[float] = Field(None, gt=0, description="Consumo final após risco oficial (cm)")
    unidade_consumo: str = Field(default="cm", description="Unidade de medida (cm ou m)")
    gramatura_tecido: Optional[float] = Field(None, gt=0, description="Gramatura do tecido (g/m²)")
    grade_tamanhos: list[GradeTamanho] = Field(..., description="Distribuição de tamanhos com proporções")
    observacoes: Optional[str] = Field(None, max_length=500, description="Observações adicionais")
    
    @validator('grade_tamanhos')
    def validar_soma_proporcoes(cls, v):
        """Valida se a soma das proporções é 100%"""
        total = sum(grade.proporcao_percentual for grade in v)
        if abs(total - 100.0) > 0.01:  # Tolerância de 0.01% para erros de arredondamento
            raise ValueError(f'A soma das proporções deve ser 100%, mas é {total}%')
        return v
    
    @validator('consumo_validado_cm', 'consumo_final_cm')
    def validar_diferenca_consumo(cls, v, values):
        """Valida se a diferença entre estimativa e validação não é muito grande (>10cm)"""
        if v is not None and 'estimativa_consumo_cm' in values:
            diferenca = abs(v - values['estimativa_consumo_cm'])
            if diferenca > 10:
                # Apenas warning, não bloqueia (pode ser revisado pela diretoria)
                print(f"⚠️ Diferença de {diferenca:.2f}cm detectada entre estimativa e validação")
        return v


class RiscoResponse(BaseModel):
    """Model para resposta de risco"""
    id: str
    nome_modelo: str
    estimativa_consumo_cm: float
    consumo_validado_cm: Optional[float]
    consumo_final_cm: Optional[float]
    consumo_ativo_cm: float  # Consumo atual a ser usado (final > validado > estimativa)
    unidade_consumo: str
    gramatura_tecido: Optional[float]
    grade_tamanhos: list[GradeTamanho]
    status: StatusRisco
    observacoes: Optional[str]
    criado_em: datetime
    atualizado_em: datetime


class RiscoUpdate(BaseModel):
    """Model para atualização de risco"""
    nome_modelo: Optional[str] = Field(None, min_length=3, max_length=100)
    consumo_validado_cm: Optional[float] = Field(None, gt=0)
    consumo_final_cm: Optional[float] = Field(None, gt=0)
    gramatura_tecido: Optional[float] = Field(None, gt=0)
    grade_tamanhos: Optional[list[GradeTamanho]] = None
    status: Optional[StatusRisco] = None
    observacoes: Optional[str] = Field(None, max_length=500)
