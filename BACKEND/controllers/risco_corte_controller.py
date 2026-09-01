"""
Controller para Riscos de Corte
Gerencia endpoints relacionados ao cálculo de peso médio por peça
"""

from fastapi import APIRouter, HTTPException, Depends, status
from typing import Dict, List, Optional

from models.risco_corte import (
    RiscoCorteResponse,
    RiscoCorteListItem,
    MedidaPagina,
    ModeloGrupo,
    RiscoCorteMultiplosResponse,
    DebrumIntegradoConfig,
    RiscoCorteConjuntoCreate,
    RiscoCorteConjuntoResponse,
)
from repository.risk_cut_set_repository import (
    RiskCutSetRepository,
    get_risk_cut_set_repository,
)
from services.risco_corte_service import RiscoCorteService, get_risco_corte_service
from middlewares.auth_middleware import get_current_user
from models.user import TokenData
from pydantic import BaseModel, Field
from typing import Literal


# Request models
class CalcularPesoMedioRequest(BaseModel):
    """Request para cálculo de peso médio"""
    nome_arquivo: str = Field(..., min_length=1, max_length=255, description="Nome do arquivo PDF")
    gramatura_metro: float = Field(default=0.0, ge=0, description="Gramatura do tecido em g/m")
    calculation_mode: Literal["weight", "length"] = Field(default="weight", description="weight = Malha, length = Tecido")
    medidas_por_pagina: List[MedidaPagina] = Field(..., min_length=1, description="Medidas extraídas do PDF")
    pdf_base64: str | None = Field(
        default=None,
        description="PDF original em base64 para ser salvo junto ao cálculo"
    )
    gramatura_adicional_g_peca: Optional[float] = Field(
        default=0.0, ge=0,
        description="Gramatura adicional por peça em gramas (ex: debrum integrado)"
    )
    debrum_integrado: Optional[DebrumIntegradoConfig] = Field(
        default=None,
        description="DEPRECATED: use debruns_integrados (mantido por retrocompatibilidade)"
    )
    debruns_integrados: Optional[List[DebrumIntegradoConfig]] = Field(
        default=None,
        description="Lista de debruns integrados (mesmo tecido) quando a peça tem 1 ou mais debruns"
    )
    paginas_excluidas_lista: List[int] = Field(
        default_factory=list,
        description="Páginas originais removidas antes do cálculo"
    )
    paginas_originais_mantidas: List[int] = Field(
        default_factory=list,
        description="Páginas originais mantidas no PDF efetivo"
    )
    total_paginas_original: Optional[int] = Field(
        default=None,
        ge=1,
        description="Total de páginas do PDF original"
    )


class CalcularPesoMedioMultiplosRequest(BaseModel):
    """Request para cálculo de peso médio de múltiplos modelos"""
    nome_arquivo: str = Field(..., min_length=1, max_length=255, description="Nome do arquivo PDF original")
    gramatura_metro: float = Field(default=0.0, ge=0, description="Gramatura do tecido em g/m (fallback global)")
    calculation_mode: Literal["weight", "length"] = Field(default="weight", description="weight = Malha, length = Tecido")
    modelos: List[ModeloGrupo] = Field(..., min_length=1, description="Lista de grupos de modelos com suas medidas")
    pdf_base64: str | None = Field(
        default=None,
        description="PDF original em base64 para ser salvo junto a cada modelo"
    )
    gramaturas_por_modelo: Optional[Dict[str, float]] = Field(
        default=None,
        description="Gramatura por modelo. Se fornecido, sobrepõe gramatura_metro. Chave = modelo_base"
    )
    gramatura_adicional_g_peca: Optional[float] = Field(
        default=0.0, ge=0,
        description="Gramatura adicional por peça em gramas (ex: debrum integrado)"
    )
    debrum_integrado: Optional[DebrumIntegradoConfig] = Field(
        default=None,
        description="DEPRECATED: use debruns_integrados (mantido por retrocompatibilidade)"
    )
    debruns_integrados: Optional[List[DebrumIntegradoConfig]] = Field(
        default=None,
        description="Lista de debruns integrados (mesmo tecido) quando a peça tem 1 ou mais debruns"
    )
    paginas_excluidas_lista: List[int] = Field(
        default_factory=list,
        description="Páginas originais removidas antes do cálculo"
    )
    paginas_originais_mantidas: List[int] = Field(
        default_factory=list,
        description="Páginas originais mantidas no PDF efetivo"
    )
    total_paginas_original: Optional[int] = Field(
        default=None,
        ge=1,
        description="Total de páginas do PDF original"
    )


# Router
router = APIRouter(
    prefix="/api/riscos-corte",
    tags=["Riscos de Corte"],
    dependencies=[Depends(get_current_user)]  # Todas as rotas requerem autenticação
)

# Instância do serviço removida em favor de Injeção de Dependências


@router.post("/calcular", response_model=RiscoCorteResponse, status_code=status.HTTP_201_CREATED)
async def calcular_peso_medio(
    request: CalcularPesoMedioRequest,
    current_user: TokenData = Depends(get_current_user),
    risco_corte_service: RiscoCorteService = Depends(get_risco_corte_service)
):
    """
    Calcula o peso médio por peça a partir das medidas extraídas do PDF.
    
    **Fórmula:**
    1. Para cada página: comprimento_arredondado = ceil(COMPRIMENTO) + 3cm
    2. comprimento_total = Σ(comprimento_arredondado)
    3. peso_total_kg = comprimento_total / gramatura
    4. peso_medio = (peso_total_kg × 1000) / quantidade_total_peças
    5. peso_final = round(peso_medio, 2) + 1g
    
    **Retorna:**
    - Dados completos do cálculo incluindo intermediários
    - Distribuição de tamanhos agregada
    - Registro salvo no banco de dados
    """
    try:
        resultado = risco_corte_service.calcular_peso_medio(
            nome_arquivo=request.nome_arquivo,
            gramatura_metro=request.gramatura_metro,
            medidas_por_pagina=request.medidas_por_pagina,
            pdf_base64=request.pdf_base64,
            debrum_integrado=request.debrum_integrado,
            debruns_integrados=request.debruns_integrados,
            gramatura_adicional_g_peca=request.gramatura_adicional_g_peca or 0.0,
            paginas_excluidas_lista=request.paginas_excluidas_lista,
            paginas_originais_mantidas=request.paginas_originais_mantidas,
            total_paginas_original=request.total_paginas_original,
            calculation_mode=request.calculation_mode,
        )
        return resultado

    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao calcular peso médio: {str(e)}"
        )


@router.post("/calcular-multiplos", response_model=RiscoCorteMultiplosResponse, status_code=status.HTTP_201_CREATED)
async def calcular_peso_medio_multiplos_modelos(
    request: CalcularPesoMedioMultiplosRequest,
    current_user: TokenData = Depends(get_current_user),
    risco_corte_service: RiscoCorteService = Depends(get_risco_corte_service)
):
    """
    Calcula o peso médio por peça para múltiplos modelos em um único PDF.
    Cada modelo gera um registro separado no banco de dados.
    
    **Uso:**
    Quando um PDF contém múltiplos modelos (identificados pelo código antes do ponto),
    este endpoint processa cada modelo separadamente e retorna os resultados agrupados.
    
    **Fórmula (aplicada para cada modelo):**
    1. Para cada página do modelo: comprimento_arredondado = ceil(COMPRIMENTO) + 3cm
    2. comprimento_total = Σ(comprimento_arredondado)
    3. peso_total_kg = comprimento_total / gramatura
    4. peso_medio = (peso_total_kg × 1000) / quantidade_total_peças
    5. peso_final = round(peso_medio, 2) + 1g
    
    **Retorna:**
    - Resultados individuais para cada modelo
    - Cada modelo é salvo como um registro separado com nome: "{arquivo} - {modelo}"
    - Resumo geral do processamento
    """
    try:
        resultado = risco_corte_service.calcular_peso_medio_multiplos_modelos(
            nome_arquivo=request.nome_arquivo,
            gramatura_metro=request.gramatura_metro,
            modelos=request.modelos,
            pdf_base64=request.pdf_base64,
            gramaturas_por_modelo=request.gramaturas_por_modelo,
            debrum_integrado=request.debrum_integrado,
            debruns_integrados=request.debruns_integrados,
            gramatura_adicional_g_peca=request.gramatura_adicional_g_peca or 0.0,
            paginas_excluidas_lista=request.paginas_excluidas_lista,
            paginas_originais_mantidas=request.paginas_originais_mantidas,
            total_paginas_original=request.total_paginas_original,
            calculation_mode=request.calculation_mode,
        )
        return resultado
    
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
    
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao calcular peso médio para múltiplos modelos: {str(e)}"
        )


@router.get("/historico", response_model=List[RiscoCorteListItem])
async def listar_historico(
    limite: int = 100,
    offset: int = 0,
    q: Optional[str] = None,
    mode: Optional[str] = None,
    data_inicio: Optional[str] = None,
    data_fim: Optional[str] = None,
    current_user: TokenData = Depends(get_current_user),
    risco_corte_service: RiscoCorteService = Depends(get_risco_corte_service)
):
    """
    Lista o histórico de riscos de corte calculados.

    **Parâmetros:**
    - limite: Número máximo de registros (default: 100)
    - offset: Offset para paginação (default: 0)
    - q: Busca livre pelo nome do arquivo (case-insensitive)
    - mode: 'weight' (malha) ou 'length' (tecido)
    - data_inicio/data_fim: intervalo inclusivo (YYYY-MM-DD)

    **Retorna:**
    - Lista simplificada com informações principais de cada risco
    - Ordenada por data de criação (mais recente primeiro)
    """
    try:
        historico = risco_corte_service.buscar_historico(
            limite, offset, q=q, mode=mode, data_inicio=data_inicio, data_fim=data_fim
        )
        return historico
    
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao buscar histórico: {str(e)}"
        )


@router.get("/", response_model=List[RiscoCorteListItem])
async def listar_riscos(
    limite: int = 100,
    offset: int = 0,
    current_user: TokenData = Depends(get_current_user),
    risco_corte_service: RiscoCorteService = Depends(get_risco_corte_service)
):
    """
    Lista todos os riscos de corte disponíveis (alias para /historico).
    
    **Parâmetros:**
    - limite: Número máximo de registros (default: 100)
    - offset: Offset para paginação (default: 0)
    
    **Retorna:**
    - Lista simplificada com informações principais de cada risco
    - Ordenada por data de criação (mais recente primeiro)
    """
    return await listar_historico(
        limite=limite,
        offset=offset,
        current_user=current_user,
        risco_corte_service=risco_corte_service,
    )


# ============================================================
# CONJUNTO COORDENADO
# ============================================================
# ATENCAO: estas rotas precisam ficar ANTES de "/{risco_id}".
# O FastAPI casa na ordem de registro e "/{risco_id}" engoliria "/conjunto".


@router.post(
    "/conjunto",
    response_model=RiscoCorteConjuntoResponse,
    status_code=status.HTTP_201_CREATED,
)
async def criar_conjunto_coordenado(
    request: RiscoCorteConjuntoCreate,
    current_user: TokenData = Depends(get_current_user),
    repository: RiskCutSetRepository = Depends(get_risk_cut_set_repository),
):
    """
    Agrupa N riscos já calculados num conjunto coordenado.

    As referências de um conjunto dividem o MESMO tecido/malha, então precisam
    ter o mesmo modo de cálculo e a mesma gramatura — validado aqui.
    """
    try:
        return repository.criar(request.nome, request.risk_cut_ids)

    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        )

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao criar conjunto coordenado: {str(e)}",
        )


@router.get("/conjunto", response_model=List[RiscoCorteConjuntoResponse])
async def listar_conjuntos_coordenados(
    limite: int = 100,
    offset: int = 0,
    current_user: TokenData = Depends(get_current_user),
    repository: RiskCutSetRepository = Depends(get_risk_cut_set_repository),
):
    """Lista os conjuntos coordenados salvos, mais recentes primeiro."""
    try:
        return repository.listar_todos(limite=limite, offset=offset)

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao listar conjuntos coordenados: {str(e)}",
        )


@router.get("/conjunto/{conjunto_id}", response_model=RiscoCorteConjuntoResponse)
async def buscar_conjunto_coordenado(
    conjunto_id: int,
    current_user: TokenData = Depends(get_current_user),
    repository: RiskCutSetRepository = Depends(get_risk_cut_set_repository),
):
    """Detalha um conjunto coordenado e suas referências."""
    conjunto = repository.buscar_por_id(conjunto_id)

    if not conjunto:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Conjunto coordenado com ID {conjunto_id} nao encontrado",
        )

    return conjunto


@router.delete("/conjunto/{conjunto_id}", status_code=status.HTTP_204_NO_CONTENT)
async def deletar_conjunto_coordenado(
    conjunto_id: int,
    current_user: TokenData = Depends(get_current_user),
    repository: RiskCutSetRepository = Depends(get_risk_cut_set_repository),
):
    """
    Remove o agrupamento. Os riscos em si continuam cadastrados —
    o conjunto é só o vínculo entre eles.
    """
    if not repository.deletar(conjunto_id):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Conjunto coordenado com ID {conjunto_id} nao encontrado",
        )


@router.get("/{risco_id}", response_model=RiscoCorteResponse)
async def buscar_risco_por_id(
    risco_id: int,
    current_user: TokenData = Depends(get_current_user),
    risco_corte_service: RiscoCorteService = Depends(get_risco_corte_service)
):
    """
    Busca um risco de corte específico por ID.
    
    **Retorna:**
    - Dados completos do risco incluindo todas as medidas e cálculos
    - 404 se o risco não for encontrado
    """
    try:
        risco = risco_corte_service.buscar_por_id(risco_id)
        
        if not risco:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Risco de corte com ID {risco_id} não encontrado"
            )
        
        return risco
    
    except HTTPException:
        raise
    
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao buscar risco: {str(e)}"
        )


@router.get("/{risco_id}/pdf")
async def obter_pdf_risco(
    risco_id: int,
    current_user: TokenData = Depends(get_current_user),
    risco_corte_service: RiscoCorteService = Depends(get_risco_corte_service)
):
    """Retorna o PDF em base64 para um risco específico"""
    try:
        pdf_base64 = risco_corte_service.buscar_pdf_por_id(risco_id)
        if pdf_base64 is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="PDF não encontrado para este risco"
            )
        return {"id": risco_id, "pdf_base64": pdf_base64}
    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao buscar PDF: {str(e)}"
        )


@router.delete("/{risco_id}", status_code=status.HTTP_204_NO_CONTENT)
async def deletar_risco(
    risco_id: int,
    current_user: TokenData = Depends(get_current_user),
    risco_corte_service: RiscoCorteService = Depends(get_risco_corte_service)
):
    """
    Deleta um risco de corte do histórico.
    
    **Retorna:**
    - 204 No Content se deletado com sucesso
    - 404 se o risco não for encontrado
    """
    try:
        deletado = risco_corte_service.deletar(risco_id)
        
        if not deletado:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Risco de corte com ID {risco_id} não encontrado"
            )
        
        return None
    
    except HTTPException:
        raise
    
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao deletar risco: {str(e)}"
        )


@router.get("/estatisticas/total", response_model=dict)
async def obter_estatisticas(
    current_user: TokenData = Depends(get_current_user),
    risco_corte_service: RiscoCorteService = Depends(get_risco_corte_service)
):
    """
    Retorna estatísticas básicas sobre os riscos de corte.
    
    **Retorna:**
    - total: Número total de riscos salvos
    """
    try:
        total = risco_corte_service.contar_total()
        return {"total": total}
    
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao obter estatísticas: {str(e)}"
        )
