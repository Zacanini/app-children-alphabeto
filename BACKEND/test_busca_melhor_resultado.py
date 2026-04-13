from services.distribuicao_service import DistribuicaoService


def test_busca_melhor_resultado_exige_plano_totalmente_alocado(monkeypatch):
    demanda = {'2': 40, '4': 50, '6': 70}
    demanda_total = sum(demanda.values())
    limite_viavel = 80

    def fake_redistribuir(
        demanda_original,
        kg_disponivel_ajustado,
        gramatura_real_peca,
        risco_analise,
        gramatura_metro,
        risco_completo,
        pecas_possiveis_override=None,
        gramatura_real_por_tamanho=None,
        tem_pagina_dupla=False,
    ):
        alvo = int(pecas_possiveis_override or 0)
        quotas = DistribuicaoService._aplicar_hamilton_hare(demanda_original, alvo)
        saldo_nao_alocado = {} if alvo <= limite_viavel else {'6': max(1, alvo - limite_viavel)}

        return {
            'riscos_utilizados': [],
            'distribuicao_final': quotas,
            'kg_gasto': 1.0,
            'kg_gasto_plano_corte': 1.0,
            'total_chapas': 0,
            'viavel': not saldo_nao_alocado,
            'plano_corte_aproximado': alvo < demanda_total,
            'demanda_restante': {tamanho: demanda_original[tamanho] - quotas[tamanho] for tamanho in demanda_original},
            'saldo_nao_alocado': saldo_nao_alocado,
            'producao_real': quotas if not saldo_nao_alocado else {'2': 0, '4': 0, '6': limite_viavel},
        }

    monkeypatch.setattr(
        DistribuicaoService,
        'redistribuir_proporcional',
        staticmethod(fake_redistribuir),
    )

    resultado = DistribuicaoService._buscar_melhor_resultado(
        demanda_original=demanda,
        kg_disponivel_ajustado=10.0,
        risco_analise={},
        risco_completo=None,
        gramatura_metro=200.0,
        gramatura_media_peca=100.0,
    )

    assert sum(resultado['distribuicao_final'].values()) == limite_viavel
    assert resultado['saldo_nao_alocado'] == {}