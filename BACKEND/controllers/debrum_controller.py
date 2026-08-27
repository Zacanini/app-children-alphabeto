"""
Controller para o módulo Debrum/Viés.
Gerencia o cálculo e persistência de debrum.
"""

from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status

from middlewares.auth_middleware import get_current_user
from models.debrum import DebrumRunCreate, DebrumRunResponse
from models.user import TokenData
from repository.debrum_repository import DebrumRepository, get_debrum_repository
from services.debrum_service import TIPOS_SEM_PESO, calcular_debrum

router = APIRouter(
    prefix="/api/debrum",
    tags=["Debrum / Viés"],
    dependencies=[Depends(get_current_user)],
)


@router.post("/", response_model=DebrumRunResponse, status_code=status.HTTP_201_CREATED)
async def salvar_debrum(
    dados: DebrumRunCreate,
    _: TokenData = Depends(get_current_user),
    repo: DebrumRepository = Depends(get_debrum_repository),
):
    """
    Calcula e salva um cálculo de debrum/viés.

    O cálculo é executado no servidor e o resultado é persistido no banco.
    """
    try:
        if not dados.source_context:
            dados.source_context = "standalone"
        resultado = calcular_debrum(dados)
        dados.tipo_debrum = resultado["tipo_debrum"]
        dados.altura_placa_real_m = resultado["altura_placa_real_m"]
        # No Fio Reto o comprimento a cortar é derivado pelo serviço; nos demais
        # tipos o serviço devolve o próprio valor informado.
        dados.largura_placa_m = resultado["largura_placa_m"]
        dados.tiras_por_placa = resultado["tiras_por_placa"]
        dados.pecas_por_tira = resultado["pecas_por_tira"]
        dados.pecas_por_placa = resultado["pecas_por_placa"]
        dados.placas_necessarias = resultado["placas_necessarias"]
        dados.placas_para_consumo = resultado["placas_para_consumo"]
        dados.pecas_produzidas_exatas = resultado["pecas_produzidas_exatas"]
        dados.pecas_produzidas_sugeridas = resultado["pecas_produzidas_sugeridas"]
        dados.gramatura_linear_g_m = resultado["gramatura_linear_g_m"]
        if dados.tipo_debrum in TIPOS_SEM_PESO:
            # Viés e Fio Reto não calculam peso: nenhuma gramatura é persistida.
            dados.gramatura_vies_g_m2 = None
        elif dados.gramatura_vies_g_m2 is None:
            dados.gramatura_vies_g_m2 = resultado["gramatura_linear_g_m"]
        dados.peso_placa_real_g = resultado["peso_placa_real_g"]
        dados.peso_unitario_tecnico_g = resultado["peso_unitario_tecnico_g"]
        dados.peso_total_placas_g = resultado["peso_total_placas_g"]
        dados.gramatura_por_peca_g = resultado["gramatura_por_peca_g"]
        # Sem estas duas linhas o registro entra no banco com a metragem NULL e
        # o histórico mostra "--" até um backfill posterior recalcular.
        dados.metragem_total_vies_m = resultado["metragem_total_vies_m"]
        dados.metragem_por_peca_vies_m = resultado["metragem_por_peca_vies_m"]
        return repo.criar(dados)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao salvar debrum: {exc}",
        )


@router.get("/", response_model=List[DebrumRunResponse])
async def listar_debrum(
    risk_cut_id: Optional[int] = Query(default=None),
    distribution_run_id: Optional[int] = Query(default=None),
    source_context: Optional[str] = Query(default=None),
    q: Optional[str] = Query(default=None, description="Busca por label, observações ou nome do risco"),
    tipo_debrum: Optional[str] = Query(
        default=None,
        description=(
            "'aberto', 'ribana', 'vies' ou 'fio_reto'. Aceita varios separados por "
            "virgula (ex: 'vies,fio_reto') para trazer um dominio inteiro."
        ),
    ),
    data_inicio: Optional[str] = Query(default=None, description="YYYY-MM-DD inclusivo"),
    data_fim: Optional[str] = Query(default=None, description="YYYY-MM-DD inclusivo"),
    limite: int = Query(default=100, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    _: TokenData = Depends(get_current_user),
    repo: DebrumRepository = Depends(get_debrum_repository),
):
    """Lista histórico de cálculos de debrum, com filtros opcionais."""
    return repo.listar(
        risk_cut_id=risk_cut_id,
        distribution_run_id=distribution_run_id,
        source_context=source_context,
        q=q,
        tipo_debrum=tipo_debrum,
        data_inicio=data_inicio,
        data_fim=data_fim,
        limite=limite,
        offset=offset,
    )


@router.get("/{debrum_id}", response_model=DebrumRunResponse)
async def buscar_debrum(
    debrum_id: int,
    _: TokenData = Depends(get_current_user),
    repo: DebrumRepository = Depends(get_debrum_repository),
):
    """Busca um cálculo de debrum pelo ID."""
    item = repo.buscar_por_id(debrum_id)
    if item is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Debrum não encontrado.")
    return item


@router.delete("/{debrum_id}", status_code=status.HTTP_204_NO_CONTENT)
async def deletar_debrum(
    debrum_id: int,
    _: TokenData = Depends(get_current_user),
    repo: DebrumRepository = Depends(get_debrum_repository),
):
    """Remove um cálculo de debrum pelo ID."""
    removido = repo.deletar(debrum_id)
    if not removido:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Debrum não encontrado.")
