"""
Controller para operações de distribuição de tecido
Endpoints para cálculo de viabilidade e otimização de distribuição
"""

import logging

from fastapi import APIRouter, HTTPException, status, Depends, Body
from fastapi.responses import JSONResponse
from typing import Dict, List, Optional
from pydantic import BaseModel

from models.distribuicao import (
    DistribuicaoCoordenadaRequest,
    DistribuicaoCoordenadaResponse,
    DistribuicaoMultiplaRequest,
    DistribuicaoMultiplaResponse,
    DistribuicaoRequest,
    DistribuicaoResponse,
)
from models.distribuicao_historico import (
    DistribuicaoHistoricoCreate,
    DistribuicaoHistoricoResponse,
    DistribuicaoHistoricoListItem,
    RiscoDetalhadoHistorico
)
from services.distribuicao_service import DistribuicaoService, get_distribuicao_service
from services.distribuicao_coordenada_service import (
    DistribuicaoCoordenadaService,
    get_distribuicao_coordenada_service,
)
from services.debrum_fechamento_service import fechar_debruns_integrados_pos_distribuicao
from services.pdf_annotator_service import (
    PdfAnnotatorService,
    PdfAnnotatorError,
    AnotacaoMultiCor,
    criar_anotacoes_de_riscos_detalhados,
    criar_anotacao_multi_cor_de_historico,
    get_pdf_annotator_service
)
from repository.risk_cut_repository import RiskCutRepository, get_risk_cut_repository
from repository.debrum_repository import DebrumRepository, get_debrum_repository
from repository.distribution_run_repository import DistributionRunRepository, get_distribution_run_repository
from middlewares.auth_middleware import get_current_user
from models.user import TokenData


router = APIRouter(prefix="/distribuicao", tags=["Distribuição de Tecido"])
logger = logging.getLogger(__name__)

# Instâncias dos serviços removidas a favor da Injeção de Dependência


def _validar_demanda_positiva(demanda_tamanhos: Dict[str, int]) -> None:
    if not demanda_tamanhos or all(qtd <= 0 for qtd in demanda_tamanhos.values()):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A demanda deve conter pelo menos um tamanho com quantidade maior que zero"
        )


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
    current_user: TokenData = Depends(get_current_user),
    distribuicao_service: DistribuicaoService = Depends(get_distribuicao_service)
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
        # Validar kg disponível (producao a vontade nao informa material)
        if not request.recurso_ilimitado and (request.kg_disponivel or 0) <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A quantidade de kg disponível deve ser maior que zero"
            )

        _validar_demanda_positiva(request.demanda_tamanhos)
        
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


@router.post("/calcular-multiplas", response_model=DistribuicaoMultiplaResponse, status_code=status.HTTP_200_OK)
async def calcular_distribuicao_multiplas(
    request: DistribuicaoMultiplaRequest = Body(
        ...,
        example={
            "risco_corte_id": 1,
            "distribuicoes": [
                {
                    "nome": "amarelo_63737_2ref",
                    "kg_disponivel": 30.0,
                    "demanda_tamanhos": {"2": 20, "4": 30}
                },
                {
                    "nome": "azul_63737_2ref",
                    "kg_disponivel": 20.0,
                    "demanda_tamanhos": {"2": 10, "6": 15}
                }
            ]
        }
    ),
    current_user: TokenData = Depends(get_current_user),
    distribuicao_service: DistribuicaoService = Depends(get_distribuicao_service)
):
    """Calcula múltiplas distribuições independentes sobre o mesmo risco de corte."""
    try:
        if not request.distribuicoes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Informe ao menos uma distribuição para cálculo"
            )

        for distribuicao in request.distribuicoes:
            # Producao a vontade nao informa material: kg_disponivel vem None.
            if not distribuicao.recurso_ilimitado and (distribuicao.kg_disponivel or 0) <= 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"A quantidade de kg disponível deve ser maior que zero para '{distribuicao.nome}'"
                )

            _validar_demanda_positiva(distribuicao.demanda_tamanhos)

        return await distribuicao_service.calcular_multiplas(request)

    except HTTPException:
        raise

    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao calcular distribuições: {str(e)}"
        )


@router.post(
    "/calcular-coordenada",
    response_model=DistribuicaoCoordenadaResponse,
    status_code=status.HTTP_200_OK,
)
async def calcular_distribuicao_coordenada(
    request: DistribuicaoCoordenadaRequest = Body(
        ...,
        example={
            "risk_cut_set_id": 1,
            "kg_disponivel": 100.0,
            "demandas": {
                "12": {"2": 120, "4": 150, "6": 130},
                "13": {"2": 110, "4": 140, "6": 120},
            },
        },
    ),
    current_user: TokenData = Depends(get_current_user),
    servico: DistribuicaoCoordenadaService = Depends(get_distribuicao_coordenada_service),
):
    """
    Calcula a distribuição de um conjunto coordenado: N referências dividindo
    o MESMO tecido/malha.

    O material informado já deve vir líquido de tara — o conjunto tem um bloco
    de material só, então a tara é descontada uma vez.
    """
    try:
        for grade in request.demandas.values():
            _validar_demanda_positiva(grade)

        return await servico.calcular(request)

    except HTTPException:
        raise

    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e),
        )

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao calcular distribuicao coordenada: {str(e)}",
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
        "formula_perda": "Sem perda fixa: usamos o kg informado (já com tara)",
        "regras_arredondamento": {},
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
    current_user: TokenData = Depends(get_current_user),
    risco_corte_repo: RiskCutRepository = Depends(get_risk_cut_repository),
    distribuicao_historico_repo: DistributionRunRepository = Depends(get_distribution_run_repository),
    debrum_repo: DebrumRepository = Depends(get_debrum_repository)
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

        # Vale para os dois modos: peso fecha Debrum aberto/ribana, comprimento
        # fecha Viés. Sem debruns integrados no risco, o servico retorna [] sem custo.
        try:
            fechados = fechar_debruns_integrados_pos_distribuicao(resultado, debrum_repo)
            if fechados:
                logger.info(
                    "Debruns integrados fechados para distribuicao %s: %s",
                    resultado.id,
                    len(fechados),
                )
        except Exception:
            logger.warning(
                "Falha ao fechar Debrum integrado para distribuicao %s",
                resultado.id,
                exc_info=True,
            )
        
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
    q: Optional[str] = None,
    mode: Optional[str] = None,
    data_inicio: Optional[str] = None,
    data_fim: Optional[str] = None,
    current_user: TokenData = Depends(get_current_user),
    distribuicao_historico_repo: DistributionRunRepository = Depends(get_distribution_run_repository)
):
    """
    Lista o histórico de distribuições ordenado por data (mais recente primeiro).

    **Parâmetros:**
    - `limit`: Quantidade máxima de registros (padrão: 100)
    - `offset`: Offset para paginação (padrão: 0)
    - `q`: Busca livre por nome do risco, tecido ou cor (case-insensitive)
    - `mode`: 'weight' (malha) ou 'length' (tecido)
    - `data_inicio`/`data_fim`: intervalo inclusivo (YYYY-MM-DD)

    **Retorno:**
    - Lista resumida de distribuições
    """
    try:
        historico = distribuicao_historico_repo.listar(
            limit=limit,
            offset=offset,
            q=q,
            mode=mode,
            data_inicio=data_inicio,
            data_fim=data_fim,
        )
        return historico
        
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao listar histórico: {str(e)}"
        )


@router.get("/historico/{id}", response_model=DistribuicaoHistoricoResponse, status_code=status.HTTP_200_OK)
async def buscar_historico_por_id(
    id: int,
    current_user: TokenData = Depends(get_current_user),
    distribuicao_historico_repo: DistributionRunRepository = Depends(get_distribution_run_repository)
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
    current_user: TokenData = Depends(get_current_user),
    distribuicao_historico_repo: DistributionRunRepository = Depends(get_distribution_run_repository)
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


# ============================================
# ENDPOINT DE DOWNLOAD DE PDF ANOTADO
# ============================================

@router.get("/historico/{id}/baixar-corte", status_code=status.HTTP_200_OK)
async def baixar_corte_pdf(
    id: int,
    current_user: TokenData = Depends(get_current_user),
    distribuicao_historico_repo: DistributionRunRepository = Depends(get_distribution_run_repository),
    risco_corte_repo: RiskCutRepository = Depends(get_risk_cut_repository),
    pdf_annotator_service: PdfAnnotatorService = Depends(get_pdf_annotator_service)
):
    """
    Gera e retorna o PDF do risco de corte com anotações de Kg e Chapas.
    
    Para cada página utilizada na distribuição, adiciona na parte inferior:
    - Kg Utilizado
    - Quantidade de Chapas
    - Produção por tamanho
    
    **Parâmetros:**
    - `id`: ID do registro de histórico de distribuição
    
    **Retorno:**
    - `pdf_base64`: PDF anotado codificado em base64
    - `nome_arquivo`: Nome sugerido para o arquivo
    
    **Códigos de Erro:**
    - 404: Registro não encontrado ou PDF não disponível
    - 422: PDF corrompido ou inválido
    - 500: Erro interno no processamento
    """
    try:
        # 1. Buscar registro do histórico
        historico = distribuicao_historico_repo.buscar_por_id(id)
        
        if not historico:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Registro de distribuição com ID {id} não encontrado"
            )
        
        # 2. Buscar PDF do risco de corte associado
        pdf_base64 = risco_corte_repo.buscar_pdf_por_id(historico.risco_corte_id)
        
        if not pdf_base64:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"PDF do risco de corte não encontrado. O arquivo pode ter sido removido ou não foi salvo originalmente."
            )
        
        # 3. Criar anotações a partir dos riscos detalhados
        anotacoes = criar_anotacoes_de_riscos_detalhados(
            [r.dict() if hasattr(r, 'dict') else r for r in historico.riscos_detalhados]
        )
        
        if not anotacoes:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Nenhum risco detalhado encontrado para anotar no PDF"
            )
        
        # 4. Anotar PDF
        try:
            pdf_anotado = pdf_annotator_service.anotar_pdf(pdf_base64, anotacoes)
        except PdfAnnotatorError as e:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Não foi possível processar o PDF: {str(e)}. O arquivo pode estar corrompido."
            )
        
        # 5. Gerar nome do arquivo
        nome_base = historico.nome_arquivo_risco.replace('.pdf', '')
        nome_arquivo = f"{nome_base}_CORTE_{id}.pdf"
        
        return JSONResponse(
            content={
                "pdf_base64": pdf_anotado,
                "nome_arquivo": nome_arquivo,
                "paginas_anotadas": len(anotacoes)
            }
        )
        
    except HTTPException:
        raise
        
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao gerar PDF anotado: {str(e)}"
        )


# ============================================
# ENDPOINT DE DOWNLOAD DE PDF CONSOLIDADO (MULTI-COR)
# ============================================

class BaixarCorteConsolidadoRequest(BaseModel):
    ids: List[int]


@router.post("/historico/baixar-corte-consolidado", status_code=status.HTTP_200_OK)
async def baixar_corte_consolidado(
    request: BaixarCorteConsolidadoRequest,
    current_user: TokenData = Depends(get_current_user),
    distribuicao_historico_repo: DistributionRunRepository = Depends(get_distribution_run_repository),
    risco_corte_repo: RiskCutRepository = Depends(get_risk_cut_repository),
    pdf_annotator_service: PdfAnnotatorService = Depends(get_pdf_annotator_service),
):
    """
    Gera PDFs consolidados com anotações de todas as cores lado a lado.

    Agrupa os históricos pelos IDs fornecidos por risco de corte.
    Para cada grupo gera 1 PDF onde cada página exibe as informações
    de todas as cores em colunas horizontais.

    **Retorno:**
    - Lista de `{ pdf_base64, nome_arquivo }` — um item por risco de corte distinto.
    """
    if not request.ids:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Informe ao menos um ID de histórico"
        )

    try:
        historicos = distribuicao_historico_repo.buscar_por_ids(request.ids)

        if not historicos:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Nenhum registro encontrado para os IDs informados"
            )

        # Agrupar por risco_corte_id
        grupos: Dict[int, list] = {}
        for h in historicos:
            grupos.setdefault(h.risco_corte_id, []).append(h)

        resultados = []

        for risco_id, runs in grupos.items():
            pdf_base64 = risco_corte_repo.buscar_pdf_por_id(risco_id)
            if not pdf_base64:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"PDF do risco de corte {risco_id} não encontrado"
                )

            # Montar uma AnotacaoMultiCor por run
            cores: List[AnotacaoMultiCor] = []
            for run in runs:
                titulo = run.color_name or _extrair_prefixo_cor(run.nome_arquivo_risco)
                riscos = [r.dict() if hasattr(r, 'dict') else r for r in run.riscos_detalhados]
                cores.append(criar_anotacao_multi_cor_de_historico(titulo, riscos))

            try:
                pdf_anotado = pdf_annotator_service.anotar_pdf_consolidado(pdf_base64, cores)
            except PdfAnnotatorError as e:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Não foi possível processar o PDF do risco {risco_id}: {str(e)}"
                )

            # Nome baseado no primeiro run do grupo
            nome_base = runs[0].nome_arquivo_risco.replace('.pdf', '')
            # Remove prefixo de cor se presente (ex: "branco_M_A637" → "M_A637")
            partes = nome_base.split('_', 1)
            nome_sem_cor = partes[1] if len(partes) > 1 and runs[0].color_name else nome_base
            nome_arquivo = f"{nome_sem_cor}_CONSOLIDADO.pdf"

            resultados.append({
                "pdf_base64": pdf_anotado,
                "nome_arquivo": nome_arquivo,
            })

        return JSONResponse(content={"pdfs": resultados})

    except HTTPException:
        raise

    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Erro ao gerar PDFs consolidados: {str(e)}"
        )


def _extrair_prefixo_cor(nome_arquivo_risco: str) -> str:
    """Extrai o prefixo de cor de um nome_arquivo_risco como 'branco_M_A6373_R02'."""
    sem_ext = nome_arquivo_risco.replace('.pdf', '').replace('.PDF', '')
    partes = sem_ext.split('_')
    if len(partes) > 1:
        return partes[0]
    return sem_ext
