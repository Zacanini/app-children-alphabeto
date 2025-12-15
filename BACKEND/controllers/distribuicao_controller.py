"""
Controller para operações de distribuição de tecido
Endpoints para cálculo de viabilidade e otimização de distribuição
"""

from fastapi import APIRouter, HTTPException, status, Depends, Body
from typing import Dict, List

from models.distribuicao import DistribuicaoRequest, DistribuicaoResponse
from models.distribuicao_historico import (
    DistribuicaoHistoricoCreate,
    DistribuicaoHistoricoResponse,
    DistribuicaoHistoricoListItem,
    RiscoDetalhadoHistorico
)
from services.distribuicao_service import DistribuicaoService
from repository.risco_corte_repository import RiscoCorteRepository
from repository.distribuicao_historico_repository import DistribuicaoHistoricoRepository
from middlewares.auth_middleware import get_current_user
from models.user import TokenData


router = APIRouter(prefix="/distribuicao", tags=["Distribuição de Tecido"])

# Instâncias dos serviços
distribuicao_service = DistribuicaoService()
risco_corte_repo = RiscoCorteRepository()
distribuicao_historico_repo = DistribuicaoHistoricoRepository()


# ============================================
# ENDPOINT DE CÁLCULO DE DISTRIBUIÇÃO
# ============================================

@router.post("/calcular", response_model=DistribuicaoResponse, status_code=status.HTTP_200_OK)
async def calcular_distribuicao(
    request: DistribuicaoRequest = Body(
        ...,
        example={
            "risco_corte_id": 1,
            "kg_disponivel": 50.0,
            "demanda_tamanhos": {
                "2": 100,
                "4": 150,
                "6": 120,
                "8": 80
            }
        }
    ),
    current_user: TokenData = Depends(get_current_user)
):
    """
    Calcula a distribuição otimizada de tecido para produção.
    
    **Fluxo de Cálculo:**
    1. Valida se o risco de corte existe
    2. Calcula perda de tecido (fórmula: kg/18 × gramatura)
    3. Analisa páginas do risco (simples vs duplas)
    4. Otimiza distribuição priorizando páginas duplas
    5. Verifica se há tecido suficiente
    6. Se insuficiente, redistribui proporcionalmente
    
    **Regras de Arredondamento da Perda:**
    - Perda < 0.5 kg → arredonda para 0.5 kg
    - Perda ≥ 0.5 kg → arredonda para 1.0 kg
    
    **Estratégia de Otimização:**
    - Prioriza páginas com distribuição dupla (múltiplos tamanhos por chapa)
    - Ordena por tamanho (maior primeiro)
    - Maximiza aproveitamento do tecido
    
    **Parâmetros:**
    - `risco_corte_id`: ID do risco de corte validado
    - `kg_disponivel`: Quantidade de tecido disponível em kg
    - `demanda_tamanhos`: Dicionário com demanda por tamanho (ex: {"2": 100, "4": 150})
    
    **Retorno:**
    - `viavel`: Se há tecido suficiente para a demanda
    - `kg_disponivel_inicial`: Tecido informado
    - `perda_tecido`: Perda calculada
    - `kg_ajustado`: Tecido após descontar perda
    - `kg_gasto`: Tecido efetivamente utilizado
    - `kg_sobrando`: Tecido restante
    - `distribuicao_final`: Quantidade produzida por tamanho
    - `riscos_utilizados`: Detalhes de cada página usada
    - `demanda_original`: Demanda solicitada inicialmente
    - `total_chapas`: Número total de chapas cortadas
    
    **Códigos de Erro:**
    - 404: Risco de corte não encontrado
    - 400: Dados inválidos (kg negativo, demanda vazia, etc)
    - 500: Erro interno no processamento
    """
    try:
        # Validar kg disponível
        if request.kg_disponivel <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A quantidade de kg disponível deve ser maior que zero"
            )
        
        # Validar demanda
        if not request.demanda_tamanhos or all(qtd <= 0 for qtd in request.demanda_tamanhos.values()):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A demanda deve conter pelo menos um tamanho com quantidade maior que zero"
            )
        
        # Executar cálculo de distribuição (serviço valida se risco existe)
        resultado = await distribuicao_service.calcular_distribuicao(request)
        
        return resultado
        
    except HTTPException:
        # Re-lançar HTTPExceptions (já tratadas)
        raise
        
    except ValueError as e:
        # Erros de validação do serviço
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
        
    except Exception as e:
        # Erro genérico
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao calcular distribuição: {str(e)}"
        )


@router.get("/info", status_code=status.HTTP_200_OK)
async def obter_informacoes(
    current_user: TokenData = Depends(get_current_user)
):
    """
    Retorna informações sobre o módulo de distribuição.
    
    Útil para entender as regras de negócio e fórmulas utilizadas.
    """
    return {
        "modulo": "Distribuição de Tecido",
        "versao": "1.0.0",
        "descricao": "Calcula viabilidade e otimiza distribuição de tecido para produção",
        "formula_perda": "(kg_disponivel / 18) × gramatura_metro / 1000",
        "regras_arredondamento": {
            "descricao": "Perda sempre arredondada para 0.5 kg ou 1.0 kg",
            "regra_1": "Se perda < 0.5 kg → 0.5 kg",
            "regra_2": "Se perda ≥ 0.5 kg → 1.0 kg"
        },
        "estrategia_otimizacao": {
            "prioridade_1": "Páginas com distribuição dupla (múltiplos tamanhos)",
            "prioridade_2": "Ordenação por tamanho (maior primeiro)",
            "prioridade_3": "Maximizar aproveitamento do tecido"
        },
        "fluxo": [
            "1. Validar risco de corte",
            "2. Calcular perda de tecido",
            "3. Analisar páginas do risco",
            "4. Otimizar distribuição",
            "5. Verificar viabilidade",
            "6. Redistribuir se necessário"
        ]
    }


# ============================================
# ENDPOINTS DE HISTÓRICO DE DISTRIBUIÇÃO
# ============================================

@router.post("/historico/salvar", response_model=DistribuicaoHistoricoResponse, status_code=status.HTTP_201_CREATED)
async def salvar_distribuicao(
    dados: DistribuicaoHistoricoCreate = Body(...),
    current_user: TokenData = Depends(get_current_user)
):
    """
    Salva uma distribuição calculada no histórico.
    
    **Parâmetros:**
    - Todos os dados da distribuição calculada
    
    **Retorno:**
    - Registro criado com ID e data de criação
    """
    try:
        # Verificar se o risco de corte existe
        risco = risco_corte_repo.buscar_por_id(dados.risco_corte_id)
        if not risco:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Risco de corte com ID {dados.risco_corte_id} não encontrado"
            )
        
        # Salvar no repositório
        resultado = distribuicao_historico_repo.criar(dados)
        
        return resultado
        
    except HTTPException:
        raise
        
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao salvar distribuição: {str(e)}"
        )


@router.get("/historico", response_model=List[DistribuicaoHistoricoListItem], status_code=status.HTTP_200_OK)
async def listar_historico(
    limit: int = 100,
    offset: int = 0,
    current_user: TokenData = Depends(get_current_user)
):
    """
    Lista o histórico de distribuições ordenado por data (mais recente primeiro).
    
    **Parâmetros:**
    - `limit`: Quantidade máxima de registros (padrão: 100)
    - `offset`: Offset para paginação (padrão: 0)
    
    **Retorno:**
    - Lista resumida de distribuições
    """
    try:
        historico = distribuicao_historico_repo.listar(limit=limit, offset=offset)
        return historico
        
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao listar histórico: {str(e)}"
        )


@router.get("/historico/{id}", response_model=DistribuicaoHistoricoResponse, status_code=status.HTTP_200_OK)
async def buscar_historico_por_id(
    id: int,
    current_user: TokenData = Depends(get_current_user)
):
    """
    Busca um registro de histórico pelo ID.
    
    **Parâmetros:**
    - `id`: ID do registro
    
    **Retorno:**
    - Registro completo com todos os detalhes
    """
    try:
        registro = distribuicao_historico_repo.buscar_por_id(id)
        
        if not registro:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Registro de distribuição com ID {id} não encontrado"
            )
        
        return registro
        
    except HTTPException:
        raise
        
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao buscar registro: {str(e)}"
        )


@router.delete("/historico/{id}", status_code=status.HTTP_200_OK)
async def deletar_historico(
    id: int,
    current_user: TokenData = Depends(get_current_user)
):
    """
    Deleta um registro de histórico pelo ID.
    
    **Parâmetros:**
    - `id`: ID do registro a ser deletado
    
    **Retorno:**
    - Mensagem de confirmação
    """
    try:
        deletado = distribuicao_historico_repo.deletar(id)
        
        if not deletado:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Registro de distribuição com ID {id} não encontrado"
            )
        
        return {"message": f"Registro {id} deletado com sucesso"}
        
    except HTTPException:
        raise
        
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao deletar registro: {str(e)}"
        )
