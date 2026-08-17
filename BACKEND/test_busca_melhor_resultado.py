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
        calculation_mode="weight",
    ):
        alvo = int(pecas_possiveis_override or 0)
        quotas = DistribuicaoService._aplicar_hamilton_hare(demanda_original, alvo)
        # Acima do limite físico, o corte para por falta de recurso.
        limitado = alvo > limite_viavel
        saldo_nao_alocado = {'6': max(1, alvo - limite_viavel)} if limitado else {}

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
            'limitado_por_recurso': limitado,
            'producao_real': quotas if not limitado else {'2': 0, '4': 0, '6': limite_viavel},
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


def test_saldo_por_arredondamento_nao_encolhe_o_alvo(monkeypatch):
    """Saldo que sobra por arredondamento de chapa não é escassez de tecido.

    Regressão: a bisseção antiga usava apenas `saldo_nao_alocado` como condição
    de parada e encolhia o alvo mesmo quando o corte não tinha sido limitado por
    falta de recurso, produzindo bem menos peças do que o tecido comportava.
    """
    demanda = {'2': 40, '4': 50, '6': 70}
    chamadas = []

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
        calculation_mode="weight",
    ):
        alvo = int(pecas_possiveis_override or 0)
        chamadas.append(alvo)
        quotas = DistribuicaoService._aplicar_hamilton_hare(demanda_original, alvo)

        return {
            'riscos_utilizados': [],
            'distribuicao_final': quotas,
            'kg_gasto': 1.0,
            'kg_gasto_plano_corte': 1.0,
            'total_chapas': 0,
            'viavel': True,
            'plano_corte_aproximado': False,
            'demanda_restante': {tamanho: 0 for tamanho in demanda_original},
            # Sobra 1 peça por arredondamento de folha, mas o recurso não acabou.
            'saldo_nao_alocado': {'6': 1},
            'limitado_por_recurso': False,
            'producao_real': quotas,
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

    # Alvo preservado (100 peças possíveis pela média) e uma única passada.
    assert sum(resultado['distribuicao_final'].values()) == 100
    assert chamadas == [100]


def test_quota_publicada_bate_com_o_plano_quando_falta_tecido(monkeypatch):
    """A linha "POSSÍVEL" precisa ser igual ao que o plano de corte produz.

    Caso reportado pelo cliente: o sistema anunciava 1026 peças possíveis mas o
    plano cortava 959, jogando todo o déficit em cima dos tamanhos que dependem
    de páginas simples complementares (2 e 4).
    """
    demanda = {'2': 170, '4': 218, '6': 224, '8': 182, '10': 135, '12': 118}
    limite_fisico = 959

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
        calculation_mode="weight",
    ):
        alvo = int(pecas_possiveis_override or 0)
        quotas = DistribuicaoService._aplicar_hamilton_hare(demanda_original, alvo)
        limitado = alvo > limite_fisico

        return {
            'riscos_utilizados': [],
            'distribuicao_final': quotas,
            'kg_gasto': 1.0,
            'kg_gasto_plano_corte': 1.0,
            'total_chapas': 0,
            'viavel': not limitado,
            'plano_corte_aproximado': True,
            'demanda_restante': {tamanho: demanda_original[tamanho] - quotas[tamanho] for tamanho in demanda_original},
            'saldo_nao_alocado': {'2': alvo - limite_fisico} if limitado else {},
            'limitado_por_recurso': limitado,
            'producao_real': quotas if not limitado else {'2': limite_fisico, '4': 0, '6': 0, '8': 0, '10': 0, '12': 0},
        }

    monkeypatch.setattr(
        DistribuicaoService,
        'redistribuir_proporcional',
        staticmethod(fake_redistribuir),
    )

    resultado = DistribuicaoService._buscar_melhor_resultado(
        demanda_original=demanda,
        kg_disponivel_ajustado=729.0,
        risco_analise={},
        risco_completo=None,
        gramatura_metro=0.0,
        gramatura_media_peca=0.7105,
    )

    total = sum(resultado['distribuicao_final'].values())
    assert total == limite_fisico
    assert not resultado['limitado_por_recurso']

    # E o déficit fica espalhado proporcionalmente, não concentrado num tamanho.
    quotas = resultado['distribuicao_final']
    for tamanho, desejado in demanda.items():
        proporcao = quotas[tamanho] / desejado
        assert 0.85 < proporcao < 1.0, f"tamanho {tamanho} fora da proporção: {proporcao}"


def test_recurso_sem_limite_nao_dispara_bisseccao(monkeypatch):
    """Produção à vontade deve fechar a grade completa numa única tentativa.

    Com `_RECURSO_SEM_LIMITE` o corte nunca é limitado por recurso, então
    `_buscar_melhor_resultado` retorna no primeiro `_tentar` e a bisseção (que
    existe só para caber no tecido) não roda.
    """
    from services.distribuicao_service import _RECURSO_SEM_LIMITE

    demanda = {'2': 40, '4': 50, '6': 70}
    demanda_total = sum(demanda.values())
    chamadas = []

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
        calculation_mode="weight",
    ):
        alvo = int(pecas_possiveis_override or 0)
        chamadas.append(alvo)
        quotas = DistribuicaoService._aplicar_hamilton_hare(demanda_original, alvo)

        return {
            'riscos_utilizados': [],
            'distribuicao_final': quotas,
            'kg_gasto': 123.45,
            'kg_gasto_plano_corte': 123.45,
            'total_chapas': 10,
            'viavel': True,
            'plano_corte_aproximado': False,
            'demanda_restante': {t: 0 for t in demanda_original},
            'saldo_nao_alocado': {},
            'limitado_por_recurso': False,
            'producao_real': quotas,
        }

    monkeypatch.setattr(
        DistribuicaoService,
        'redistribuir_proporcional',
        staticmethod(fake_redistribuir),
    )

    resultado = DistribuicaoService._buscar_melhor_resultado(
        demanda_original=demanda,
        kg_disponivel_ajustado=_RECURSO_SEM_LIMITE,
        risco_analise={},
        risco_completo=None,
        gramatura_metro=200.0,
        gramatura_media_peca=100.0,
    )

    assert chamadas == [demanda_total], f"esperava 1 tentativa com a grade cheia, veio {chamadas}"
    assert sum(resultado['distribuicao_final'].values()) == demanda_total
    assert not resultado['limitado_por_recurso']
