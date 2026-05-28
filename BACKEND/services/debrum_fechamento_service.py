"""Fechamento do Debrum integrado usando a producao real da distribuicao."""

from typing import Optional

from models.debrum import DebrumRunCreate, DebrumRunResponse
from models.distribuicao_historico import DistribuicaoHistoricoResponse
from repository.debrum_repository import DebrumRepository
from services.debrum_service import calcular_debrum


DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO = "calculo_medio_mesmo_tecido"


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


def fechar_debrum_integrado_pos_distribuicao(
    distribuicao: DistribuicaoHistoricoResponse,
    debrum_repository: DebrumRepository,
) -> Optional[DebrumRunResponse]:
    if not distribuicao.id:
        raise ValueError("Fechamento de Debrum exige uma distribuicao salva com ID")

    debrum_integrado = debrum_repository.buscar_por_risk_cut_id(
        distribuicao.risco_corte_id,
        source_context=DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
    )
    if not debrum_integrado:
        return None

    total_producao_real, origem_total = resolver_total_producao_real_distribuicao(distribuicao)
    if total_producao_real <= 0:
        return None

    dados = DebrumRunCreate(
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
    )
    resultado = calcular_debrum(dados)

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

    return debrum_repository.atualizar_fechamento_calculo_medio(
        debrum_integrado.id,
        dados,
    )
