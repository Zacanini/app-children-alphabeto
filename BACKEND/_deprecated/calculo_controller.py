"""
Controller para operações de cálculos de produção têxtil
Endpoints para estimativas, simulações e relatórios
"""

from fastapi import APIRouter, HTTPException, status, Depends, Body
from typing import List

from models.risco import RiscoCreate, RiscoResponse, RiscoUpdate
from models.calculo import (
    SimulacaoRequest,
    SimulacaoResponse,
    CalculoMetragemRequest,
    CalculoMetragemResponse
)
from services.calculo_service import CalculoService
from repository.risco_repository import RiscoRepository
from middlewares.auth_middleware import get_current_user
from models.user import TokenData


router = APIRouter(prefix="/calculos", tags=["Cálculos de Produção"])

# Instâncias dos serviços
calculo_service = CalculoService()
risco_repo = RiscoRepository()


# ============================================
# ENDPOINTS DE RISCOS
# ============================================

@router.post("/riscos", response_model=RiscoResponse, status_code=status.HTTP_201_CREATED)
async def criar_risco(
    risco: RiscoCreate = Body(...),
    current_user: TokenData = Depends(get_current_user)
):
    """
    Cria um novo risco com estimativa inicial de consumo.
    
    Este é o primeiro passo no fluxo de produção, onde o responsável
    faz uma estimativa mental do consumo por peça.
    """
    try:
        return risco_repo.criar(risco)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao criar risco: {str(e)}"
        )


@router.get("/riscos", response_model=List[RiscoResponse])
async def listar_riscos(
    limite: int = 100,
    offset: int = 0,
    current_user: TokenData = Depends(get_current_user)
):
    """
    Lista todos os riscos cadastrados com paginação.
    """
    try:
        return risco_repo.listar_todos(limite=limite, offset=offset)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao listar riscos: {str(e)}"
        )


@router.get("/riscos/{risco_id}", response_model=RiscoResponse)
async def buscar_risco(
    risco_id: str,
    current_user: TokenData = Depends(get_current_user)
):
    """
    Busca um risco específico por ID.
    """
    risco = risco_repo.buscar_por_id(risco_id)
    
    if not risco:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Risco com ID {risco_id} não encontrado"
        )
    
    return risco


@router.put("/riscos/{risco_id}", response_model=RiscoResponse)
async def atualizar_risco(
    risco_id: str,
    risco_update: RiscoUpdate = Body(...),
    current_user: TokenData = Depends(get_current_user)
):
    """
    Atualiza um risco existente.
    
    Usado para:
    - Registrar consumo validado pelo catálogo
    - Registrar consumo final após risco oficial
    - Atualizar status no fluxo de produção
    """
    risco = risco_repo.atualizar(risco_id, risco_update)
    
    if not risco:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Risco com ID {risco_id} não encontrado"
        )
    
    return risco


@router.delete("/riscos/{risco_id}", status_code=status.HTTP_204_NO_CONTENT)
async def deletar_risco(
    risco_id: str,
    current_user: TokenData = Depends(get_current_user)
):
    """
    Deleta um risco.
    """
    sucesso = risco_repo.deletar(risco_id)
    
    if not sucesso:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Risco com ID {risco_id} não encontrado"
        )
    
    return None


@router.get("/riscos/buscar/nome/{nome}")
async def buscar_risco_por_nome(
    nome: str,
    current_user: TokenData = Depends(get_current_user)
):
    """
    Busca riscos por nome do modelo (busca parcial).
    """
    try:
        return risco_repo.buscar_por_nome(nome)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao buscar riscos: {str(e)}"
        )


# ============================================
# ENDPOINTS DE CÁLCULOS
# ============================================

@router.post("/metragem", response_model=CalculoMetragemResponse)
async def calcular_metragem(
    request: CalculoMetragemRequest = Body(...),
    current_user: TokenData = Depends(get_current_user)
):
    """
    Calcula a metragem necessária para produzir uma quantidade de peças.
    
    Aplica variação de ±10% do fornecedor e sugere quantidade de rolos.
    """
    try:
        return calculo_service.calcular_metragem_necessaria(
            consumo_por_peca_cm=request.consumo_por_peca_cm,
            quantidade_pecas=request.quantidade_pecas,
            aplicar_variacao=request.aplicar_variacao
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao calcular metragem: {str(e)}"
        )


@router.post("/simulacao", response_model=SimulacaoResponse)
async def simular_producao(
    request: SimulacaoRequest = Body(...),
    current_user: TokenData = Depends(get_current_user)
):
    """
    Simula a produção completa com base no risco e tecido disponível.
    
    Retorna:
    - Quantas peças podem ser produzidas
    - Distribuição por tamanhos
    - Análise de aproveitamento de tecido
    - Déficit ou sobra em relação ao pedido
    """
    try:
        # Buscar dados do risco
        risco = risco_repo.buscar_por_id(request.risco_id)
        
        if not risco:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Risco com ID {request.risco_id} não encontrado"
            )
        
        # Converter RiscoResponse para dict para passar ao serviço
        risco_dict = {
            'consumo_ativo_cm': risco.consumo_ativo_cm,
            'nome_modelo': risco.nome_modelo,
            'grade_tamanhos': [g.dict() for g in risco.grade_tamanhos]
        }
        
        return calculo_service.simular_producao(request, risco_dict)
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao simular produção: {str(e)}"
        )


@router.get("/conversao/kg-para-metros")
async def converter_kg_para_metros(
    peso_kg: float,
    gramatura: float,
    largura_m: float = 1.5,
    current_user: TokenData = Depends(get_current_user)
):
    """
    Converte peso de tecido (kg) para metragem usando gramatura.
    
    Query Parameters:
    - peso_kg: Peso do tecido em kg
    - gramatura: Gramatura do tecido (g/m²)
    - largura_m: Largura do tecido em metros (padrão: 1.5m)
    """
    try:
        metragem = calculo_service.converter_kg_para_metros(
            peso_kg=peso_kg,
            gramatura=gramatura,
            largura_tecido_m=largura_m
        )
        
        return {
            "peso_kg": peso_kg,
            "gramatura": gramatura,
            "largura_m": largura_m,
            "metragem": metragem
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao converter: {str(e)}"
        )


@router.get("/conversao/metros-para-kg")
async def converter_metros_para_kg(
    metragem: float,
    gramatura: float,
    largura_m: float = 1.5,
    current_user: TokenData = Depends(get_current_user)
):
    """
    Converte metragem de tecido para peso (kg) usando gramatura.
    
    Query Parameters:
    - metragem: Metragem do tecido em metros
    - gramatura: Gramatura do tecido (g/m²)
    - largura_m: Largura do tecido em metros (padrão: 1.5m)
    """
    try:
        peso_kg = calculo_service.converter_metros_para_kg(
            metragem=metragem,
            gramatura=gramatura,
            largura_tecido_m=largura_m
        )
        
        return {
            "metragem": metragem,
            "gramatura": gramatura,
            "largura_m": largura_m,
            "peso_kg": peso_kg
        }
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao converter: {str(e)}"
        )
