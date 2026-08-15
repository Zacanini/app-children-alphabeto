"""Fechamento do Debrum integrado usando a producao real da distribuicao."""

import logging
from typing import List, Optional

from models.debrum import DebrumRunCreate, DebrumRunResponse
from models.distribuicao_historico import DistribuicaoHistoricoResponse
from repository.debrum_repository import DebrumRepository
from services.debrum_service import calcular_debrum


DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO = "calculo_medio_mesmo_tecido"

logger = logging.getLogger(__name__)


def _somar_quantidades(producao: Optional[dict[str, int]]) -> int:
    if not producao:
        return 0
    return sum(int(quantidade or 0) for quantidade in producao.values())


def resolver_total_producao_real_distribuicao(
    distribuicao: DistribuicaoHistoricoResponse,
) -> tuple[int, str]:
    if (
        distribuicao.selected_strategy == "base_plus_surplus"
        and distribuicao.consolidado_final
        and distribuicao.consolidado_final.producao_plano_corte_total
    ):
        return (
            _somar_quantidades(distribuicao.consolidado_final.producao_plano_corte_total),
            "consolidado_final.producao_plano_corte_total",
        )

    if distribuicao.variantes:
        variantes = distribuicao.variantes
        if distribuicao.selected_strategy == "base_plus_surplus":
            total_variantes = sum(
                _somar_quantidades(variante.producao_plano_corte)
                for variante in variantes
            )
            if total_variantes > 0:
                return total_variantes, "variantes.producao_plano_corte"

        variante_base = next(
            (variante for variante in variantes if variante.variant_kind == "base"),
            variantes[0],
        )
        total_base = _somar_quantidades(variante_base.producao_plano_corte)
        if total_base > 0:
            return total_base, "variante_base.producao_plano_corte"

    total_plano = _somar_quantidades(distribuicao.producao_plano_corte_tamanhos)
    if total_plano > 0:
        return total_plano, "producao_plano_corte_tamanhos"

    return _somar_quantidades(distribuicao.producao_tamanhos), "producao_tamanhos"


def _fechar_debrum_individual(
    debrum_integrado: DebrumRunResponse,
    distribuicao: DistribuicaoHistoricoResponse,
    total_producao_real: int,
    origem_total: str,
    debrum_repository: DebrumRepository,
) -> DebrumRunResponse:
    dados = DebrumRunCreate(
        tipo_debrum=debrum_integrado.tipo_debrum,
        altura_placa_m=debrum_integrado.altura_placa_m,
        altura_placa_real_m=debrum_integrado.altura_placa_real_m,
        largura_placa_m=debrum_integrado.largura_placa_m,
        largura_vies_m=debrum_integrado.largura_vies_m,
        comprimento_vies_peca_m=debrum_integrado.comprimento_vies_peca_m,
        total_pecas=total_producao_real,
        gramatura_linear_g_m=debrum_integrado.gramatura_linear_g_m,
        gramatura_vies_g_m2=debrum_integrado.gramatura_vies_g_m2,
        risk_cut_id=distribuicao.risco_corte_id,
        distribution_run_id=distribuicao.id,
        source_context=DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
        observacoes=f"Fechamento automatico pela distribuicao #{distribuicao.id}; total por {origem_total}.",
        label=debrum_integrado.label,
        display_order=debrum_integrado.display_order,
    )
    resultado = calcular_debrum(dados)

    dados.tipo_debrum = resultado["tipo_debrum"]
    dados.altura_placa_real_m = resultado["altura_placa_real_m"]
    dados.tiras_por_placa = resultado["tiras_por_placa"]
    dados.pecas_por_tira = resultado["pecas_por_tira"]
    dados.pecas_por_placa = resultado["pecas_por_placa"]
    dados.placas_necessarias = resultado["placas_necessarias"]
    dados.placas_para_consumo = resultado["placas_para_consumo"]
    dados.pecas_produzidas_exatas = resultado["pecas_produzidas_exatas"]
    dados.pecas_produzidas_sugeridas = resultado["pecas_produzidas_sugeridas"]
    dados.gramatura_linear_g_m = resultado["gramatura_linear_g_m"]
    if dados.gramatura_vies_g_m2 is None:
        dados.gramatura_vies_g_m2 = resultado["gramatura_linear_g_m"]
    dados.peso_placa_real_g = resultado["peso_placa_real_g"]
    dados.peso_unitario_tecnico_g = resultado["peso_unitario_tecnico_g"]
    dados.peso_total_placas_g = resultado["peso_total_placas_g"]
    dados.gramatura_por_peca_g = resultado["gramatura_por_peca_g"]
    dados.metragem_total_vies_m = resultado["metragem_total_vies_m"]
    dados.metragem_por_peca_vies_m = resultado["metragem_por_peca_vies_m"]

    return debrum_repository.atualizar_fechamento_calculo_medio(
        debrum_integrado.id,
        dados,
    )


def fechar_debruns_integrados_pos_distribuicao(
    distribuicao: DistribuicaoHistoricoResponse,
    debrum_repository: DebrumRepository,
) -> List[DebrumRunResponse]:
    """Fecha TODOS os debruns integrados do risco com a producao real da distribuicao.

    Cada debrum_run mantem suas proprias dimensoes (e portanto seu proprio rateio);
    o total de pecas aplicado e o mesmo para todos. Falha em um debrum nao impede
    o fechamento dos demais.
    """
    if not distribuicao.id:
        raise ValueError("Fechamento de Debrum exige uma distribuicao salva com ID")

    debruns_integrados = debrum_repository.listar_por_risk_cut_id(
        distribuicao.risco_corte_id,
        source_context=DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
    )
    if not debruns_integrados:
        return []

    total_producao_real, origem_total = resolver_total_producao_real_distribuicao(distribuicao)
    if total_producao_real <= 0:
        return []

    fechados: List[DebrumRunResponse] = []
    for debrum_integrado in debruns_integrados:
        try:
            fechados.append(_fechar_debrum_individual(
                debrum_integrado=debrum_integrado,
                distribuicao=distribuicao,
                total_producao_real=total_producao_real,
                origem_total=origem_total,
                debrum_repository=debrum_repository,
            ))
        except Exception:
            logger.warning(
                "Falha ao fechar Debrum #%s da distribuicao %s",
                debrum_integrado.id,
                distribuicao.id,
                exc_info=True,
            )
    return fechados


def fechar_debrum_integrado_pos_distribuicao(
    distribuicao: DistribuicaoHistoricoResponse,
    debrum_repository: DebrumRepository,
) -> Optional[DebrumRunResponse]:
    """Compatibilidade: fecha todos os debruns e retorna o primeiro fechado."""
    fechados = fechar_debruns_integrados_pos_distribuicao(distribuicao, debrum_repository)
    return fechados[0] if fechados else None
