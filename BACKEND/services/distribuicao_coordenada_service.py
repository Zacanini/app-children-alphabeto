"""
Serviço de Distribuição Coordenada
==================================

N referências que serão cortadas do MESMO tecido/malha. Cada referência mantém
a média dela — não existe média fundida do conjunto. O que "coordena" é o pool
de material compartilhado.

REGRA ARQUITETURAL: este módulo é uma camada de ORQUESTRAÇÃO sobre
`DistribuicaoService.calcular_distribuicao`. Nenhuma linha de
`_buscar_melhor_resultado`, `redistribuir_proporcional` ou `alocador_riscos.py`
é tocada — o motor por referência já sabe fazer tudo que é preciso.

Fluxo (regra de negócio validada com o cliente):

  0. MEDIR: roda cada referência com a grade cheia contra o pool inteiro e soma
     os consumos REAIS. A soma das estimativas pela média é calculada em
     paralelo, mas só para exibir.
  1. DECIDIR: se o consumo real couber, os planos do passo 0 já são a resposta.
  2. RATEAR: senão, ignora a grade e divide o material em partes IGUAIS.
  3. RODAR: cada referência distribui dentro da sua fatia.
  4. REALOCAR: recolhe a sobra de TODAS as referências e divide igualmente
     entre as que ainda não fecharam. Repete.
"""

from typing import Dict, List, Optional

from fastapi import Depends

from models.distribuicao import (
    DistribuicaoCoordenadaRequest,
    DistribuicaoCoordenadaResponse,
    DistribuicaoRequest,
    DistribuicaoResponse,
    ReferenciaCoordenada,
)
from repository.risk_cut_set_repository import (
    RiskCutSetRepository,
    get_risk_cut_set_repository,
)
from services.consumption_policy import get_consumption_policy
from services.distribuicao_service import (
    DistribuicaoService,
    _saldo_toleravel,
    get_distribuicao_service,
)


# Trava dura de terminação do loop de realocação. Na prática o loop converge em
# 2-3 rodadas; este teto existe para garantir que ele SEMPRE termina, mesmo com
# um risco patológico onde nenhuma fatia consegue fechar uma chapa.
MAX_RODADAS = 10

# Tolerância ao comparar consumo com disponível. Consumo é somatório de floats
# (chapas x comprimento x gramatura), então comparar cru rejeitaria um plano que
# fecha exatamente no limite por um resíduo de 1e-9.
_TOLERANCIA_RECURSO = 1e-6


class DistribuicaoCoordenadaService:
    """Orquestra a distribuição de N referências sobre um pool único de material."""

    def __init__(
        self,
        distribuicao_service: Optional[DistribuicaoService] = None,
        conjunto_repository: Optional[RiskCutSetRepository] = None,
    ):
        self.distribuicao_service = distribuicao_service or DistribuicaoService()
        self.conjunto_repository = conjunto_repository or RiskCutSetRepository()

    # ------------------------------------------------------------------
    # Helpers de leitura do resultado por referência
    # ------------------------------------------------------------------

    @staticmethod
    def _faltou_material(resultado: DistribuicaoResponse) -> bool:
        """
        A referência foi cortada por ESCASSEZ de material?

        É o único critério que o loop de realocação pode usar. Quando a
        redistribuição proporcional NÃO foi acionada, o alvo pedido foi
        atendido e o que faltar é resíduo de chapa inteira — dar mais material
        não produz nem uma peça a mais, e a referência ficaria pedindo material
        para sempre.
        """
        return resultado.tipo_ajuste == "redistribuicao_proporcional"

    @staticmethod
    def _fechou_grade(resultado: DistribuicaoResponse) -> bool:
        """
        A grade foi atendida? (usado só para EXIBIR o status da referência)

        Tolera até 1 peça por tamanho, que é resíduo de chapa inteira — o mesmo
        critério da distribuição normal, e o que o cliente confirmou como
        aceitável. NÃO serve para decidir a realocação: uma referência pode não
        fechar a grade sem que falte material.
        """
        if DistribuicaoCoordenadaService._faltou_material(resultado):
            return False

        saldo = {
            tamanho: max(0, desejado - resultado.producao_plano_corte.get(tamanho, 0))
            for tamanho, desejado in resultado.demanda_original.items()
        }
        return _saldo_toleravel(saldo)

    @staticmethod
    def _total_produzido(resultado: DistribuicaoResponse) -> int:
        return sum(resultado.producao_plano_corte.values())

    @staticmethod
    def _media_real(resultado: DistribuicaoResponse, media_estimada: float) -> float:
        """
        Média real desta referência, para saber se a sobra comporta mais uma peça.

        Cai na média estimada quando o plano não produziu nada — sem produção não
        há média real, e usar a estimada é o comportamento conservador correto.
        """
        return resultado.media_real_gramatura or media_estimada

    # ------------------------------------------------------------------
    # Chamada ao motor por referência
    # ------------------------------------------------------------------

    async def _distribuir_referencia(
        self,
        risco_corte_id: int,
        recurso: float,
        demanda: Dict[str, int],
    ) -> DistribuicaoResponse:
        """
        Uma passada do motor existente para uma referência.

        `incluir_redistribuicao_sobra=False` é INVARIANTE aqui: a redistribuição
        de sobra por referência competiria com a realocação do conjunto. Quem
        administra sobra no coordenado é esta camada.
        """
        return await self.distribuicao_service.calcular_distribuicao(
            DistribuicaoRequest(
                risco_corte_id=risco_corte_id,
                kg_disponivel=recurso,
                recurso_ilimitado=False,
                demanda_tamanhos=demanda,
                incluir_redistribuicao_sobra=False,
            )
        )

    async def _medir_grade_cheia(
        self,
        risco_corte_id: int,
        demanda: Dict[str, int],
    ) -> float:
        """
        Custo real da grade cheia desta referência, sem limite de material.

        Só para MEDIR. O modo sem limite zera os campos de disponível/sobra na
        resposta, mas `kg_gasto` é publicado normalmente — e é só ele que
        interessa aqui.
        """
        plano = await self.distribuicao_service.calcular_distribuicao(
            DistribuicaoRequest(
                risco_corte_id=risco_corte_id,
                recurso_ilimitado=True,
                demanda_tamanhos=demanda,
                incluir_redistribuicao_sobra=False,
            )
        )
        return plano.kg_gasto

    # ------------------------------------------------------------------
    # Método principal
    # ------------------------------------------------------------------

    async def calcular(
        self,
        request: DistribuicaoCoordenadaRequest,
    ) -> DistribuicaoCoordenadaResponse:
        conjunto = self.conjunto_repository.buscar_por_id(request.risk_cut_set_id)
        if not conjunto:
            raise ValueError(
                f"Conjunto coordenado com ID {request.risk_cut_set_id} nao encontrado"
            )

        referencias = conjunto.referencias
        faltando = [
            ref.risk_cut_id for ref in referencias
            if ref.risk_cut_id not in request.demandas
        ]
        if faltando:
            raise ValueError(
                f"Informe a grade de todas as referencias do conjunto. Faltando: {faltando}"
            )

        policy = get_consumption_policy(conjunto.calculation_mode)
        disponivel = request.kg_disponivel
        demandas = {ref.risk_cut_id: request.demandas[ref.risk_cut_id] for ref in referencias}
        mensagens: List[str] = [
            f"[OK] Conjunto '{conjunto.nome}' com {len(referencias)} referencias "
            f"dividindo {disponivel:.2f} {policy.resource_unit}"
        ]

        # ==============================================================
        # PASSO 0 — MEDIR antes de decidir
        # ==============================================================
        # A soma das estimativas pela média erra nos dois sentidos e cada média
        # carrega sua margem de segurança, então N estimativas acumulam N
        # margens. Medir o plano de corte real responde exato.
        #
        # Roda contra o pool INTEIRO (não "sem limite") porque o motor com folga
        # produz o mesmo plano da grade cheia — o alvo é limitado por
        # min(pecas_possiveis, demanda_total) — mas os campos publicados saem
        # coerentes, sem risco de vazar valor de motor para a resposta.
        consumo_estimado = sum(
            policy.resource_for_pieces(
                sum(demandas[ref.risk_cut_id].values()),
                ref.peso_medio_gramas_peca,
            )
            for ref in referencias
        )

        medicao: Dict[int, DistribuicaoResponse] = {}
        for ref in referencias:
            medicao[ref.risk_cut_id] = await self._distribuir_referencia(
                ref.risk_cut_id, disponivel, demandas[ref.risk_cut_id]
            )

        # Criterio de "cabe": nenhuma referencia foi CORTADA POR FALTA DE
        # MATERIAL. Nao serve olhar se a grade fechou — uma referencia pode
        # deixar de fechar so por arredondamento de chapa, e nesse caso ratear
        # o material nao ajuda em nada; so racionaria o conjunto a toa.
        nenhuma_faltou_material = not any(
            self._faltou_material(r) for r in medicao.values()
        )

        # O custo da GRADE CHEIA de cada referência. Quando o pool não comporta
        # nem a grade cheia de uma referência sozinha, o plano acima já volta
        # truncado — e o custo dele não é o custo da grade cheia. Aí medimos essa
        # referência sem limite, só para o número publicado significar o que o
        # rótulo diz. Não muda decisão nenhuma: `coube` exige que todas tenham
        # fechado, e uma referência truncada já reprovou o conjunto.
        consumo_real = 0.0
        for ref in referencias:
            plano = medicao[ref.risk_cut_id]
            if self._fechou_grade(plano):
                consumo_real += plano.kg_gasto
            else:
                consumo_real += (
                    await self._medir_grade_cheia(ref.risk_cut_id, demandas[ref.risk_cut_id])
                )

        mensagens.append(
            f"[INFO] Consumo estimado pela media: {consumo_estimado:.2f} "
            f"{policy.resource_unit} (informativo)"
        )
        mensagens.append(
            f"[INFO] Consumo real das grades cheias: {consumo_real:.2f} "
            f"{policy.resource_unit} (medido no plano de corte)"
        )

        # ==============================================================
        # PASSO 1 — DECIDIR pelo consumo real
        # ==============================================================
        coube = nenhuma_faltou_material and consumo_real <= disponivel + _TOLERANCIA_RECURSO

        cabia_pela_estimativa = consumo_estimado <= disponivel + _TOLERANCIA_RECURSO
        estimativa_divergiu = cabia_pela_estimativa != coube
        if estimativa_divergiu:
            mensagens.append(
                "[ATENCAO] A conta pela media dizia que "
                + ("CABIA" if cabia_pela_estimativa else "NAO CABIA")
                + ", mas o plano de corte real mostra que "
                + ("CABE" if coube else "NAO CABE")
                + ". O resultado segue o plano real."
            )

        if coube:
            mensagens.append(
                "[OK] As grades cheias cabem no material disponivel. "
                "Nenhum rateio necessario."
            )
            return self._montar_response(
                conjunto=conjunto,
                policy=policy,
                disponivel=disponivel,
                consumo_estimado=consumo_estimado,
                consumo_real_medido=consumo_real,
                estimativa_divergiu=estimativa_divergiu,
                coube_direto=True,
                total_rodadas=0,
                resultados=medicao,
                # Sem rateio, "fatia" e o que a referencia efetivamente usou:
                # ela nao foi racionada, pegou o que precisava. Reportar o pool
                # inteiro aqui faria a soma das fatias dar N x o disponivel.
                fatias={
                    ref.risk_cut_id: medicao[ref.risk_cut_id].kg_gasto
                    for ref in referencias
                },
                mensagens=mensagens,
            )

        # ==============================================================
        # PASSO 2 — RATEIO IGUAL
        # ==============================================================
        # Regra explícita do cliente: ignora a grade e divide em partes iguais,
        # independentemente do número de peças. É determinístico e auditável —
        # não existe "a última referência da fila apanhou".
        fatia = disponivel / len(referencias)
        mensagens.append(
            f"[ATENCAO] As grades cheias nao cabem. Rateando "
            f"{disponivel:.2f} {policy.resource_unit} em {len(referencias)} partes "
            f"iguais de {fatia:.2f} {policy.resource_unit}."
        )

        alocado: Dict[int, float] = {ref.risk_cut_id: fatia for ref in referencias}
        resultados: Dict[int, DistribuicaoResponse] = {}
        media_por_ref = {ref.risk_cut_id: ref.peso_medio_gramas_peca for ref in referencias}
        pendentes = [ref.risk_cut_id for ref in referencias]
        producao_anterior: Optional[int] = None
        rodadas = 0

        # ==============================================================
        # PASSOS 3 e 4 — RODADAS
        # ==============================================================
        for _ in range(MAX_RODADAS):
            rodadas += 1

            # Re-roda a referência do zero com o orçamento atual. O alocador é
            # determinístico, então recalcular é mais simples e mais seguro do
            # que remendar o plano da rodada anterior.
            for risco_id in pendentes:
                resultados[risco_id] = await self._distribuir_referencia(
                    risco_id, alocado[risco_id], demandas[risco_id]
                )

            pendentes = [
                ref.risk_cut_id for ref in referencias
                if self._faltou_material(resultados[ref.risk_cut_id])
            ]
            if not pendentes:
                mensagens.append(
                    f"[OK] Todas as referencias fecharam a grade na rodada {rodadas}."
                )
                break

            # Sobra recolhida de TODAS as referências, não só das que fecharam:
            # quem não fechou também deixa resíduo por não caber mais uma chapa
            # inteira, e três resíduos somados podem valer uma chapa em alguém.
            sobra = sum(
                max(0.0, alocado[ref.risk_cut_id] - resultados[ref.risk_cut_id].kg_gasto)
                for ref in referencias
            )

            producao_atual = sum(
                self._total_produzido(resultados[ref.risk_cut_id]) for ref in referencias
            )
            if producao_anterior is not None and producao_atual <= producao_anterior:
                mensagens.append(
                    f"[INFO] Rodada {rodadas} nao aumentou a producao; realocacao encerrada."
                )
                break
            producao_anterior = producao_atual

            menor_media = min(
                self._media_real(resultados[risco_id], media_por_ref[risco_id])
                for risco_id in pendentes
            )
            if policy.possible_pieces(sobra, menor_media) < 1:
                mensagens.append(
                    f"[INFO] Sobra de {sobra:.2f} {policy.resource_unit} nao comporta "
                    "nem uma peca; realocacao encerrada."
                )
                break

            quinhao = sobra / len(pendentes)
            mensagens.append(
                f"[INFO] Rodada {rodadas}: realocando {sobra:.2f} {policy.resource_unit} "
                f"entre {len(pendentes)} referencias ({quinhao:.2f} para cada)."
            )

            # INVARIANTE: a soma das fatias nunca pode passar do disponível.
            # Quem parou de pedir fica só com o que gastou — é assim que o
            # resíduo dela fica livre para ser doado sem contar duas vezes.
            for ref in referencias:
                risco_id = ref.risk_cut_id
                gasto = resultados[risco_id].kg_gasto
                alocado[risco_id] = gasto + quinhao if risco_id in pendentes else gasto
        else:
            mensagens.append(
                f"[INFO] Limite de {MAX_RODADAS} rodadas atingido; "
                "mantendo o melhor resultado alcancado."
            )

        return self._montar_response(
            conjunto=conjunto,
            policy=policy,
            disponivel=disponivel,
            consumo_estimado=consumo_estimado,
            consumo_real_medido=consumo_real,
            estimativa_divergiu=estimativa_divergiu,
            coube_direto=False,
            total_rodadas=rodadas,
            resultados=resultados,
            fatias=alocado,
            mensagens=mensagens,
        )

    # ------------------------------------------------------------------
    # Montagem da resposta
    # ------------------------------------------------------------------

    def _montar_response(
        self,
        conjunto,
        policy,
        disponivel: float,
        consumo_estimado: float,
        consumo_real_medido: float,
        estimativa_divergiu: bool,
        coube_direto: bool,
        total_rodadas: int,
        resultados: Dict[int, DistribuicaoResponse],
        fatias: Dict[int, float],
        mensagens: List[str],
    ) -> DistribuicaoCoordenadaResponse:
        referencias_response = [
            ReferenciaCoordenada(
                risco_corte_id=ref.risk_cut_id,
                nome_risco=ref.nome_arquivo,
                display_order=ref.display_order,
                fatia_recebida=round(fatias[ref.risk_cut_id], 4),
                fechou_grade=self._fechou_grade(resultados[ref.risk_cut_id]),
                resultado=resultados[ref.risk_cut_id],
            )
            for ref in conjunto.referencias
        ]

        consumo_total = round(sum(r.resultado.kg_gasto for r in referencias_response), 4)
        # A sobra do conjunto NAO e a soma das sobras por referencia: no ramo
        # "coube direto" cada referencia enxergou o pool inteiro, entao o
        # kg_sobrando individual dela nao tem significado. So o conjunto sabe.
        sobrando = round(max(0.0, disponivel - consumo_total), 4)

        return DistribuicaoCoordenadaResponse(
            risk_cut_set_id=conjunto.id,
            nome_conjunto=conjunto.nome,
            calculation_mode=policy.calculation_mode,
            resource_unit=policy.resource_unit,
            average_unit=policy.average_unit,
            disponivel_ajustado=round(disponivel, 4),
            consumo_estimado_pela_media=round(consumo_estimado, 4),
            consumo_real_medido=round(consumo_real_medido, 4),
            estimativa_divergiu=estimativa_divergiu,
            consumo_total=consumo_total,
            sobrando=sobrando,
            coube_direto=coube_direto,
            total_rodadas=total_rodadas,
            total_chapas=sum(r.resultado.total_chapas for r in referencias_response),
            percentual_utilizacao=(
                round((consumo_total / disponivel) * 100, 2) if disponivel > 0 else 0.0
            ),
            referencias=referencias_response,
            mensagens=mensagens,
        )


def get_distribuicao_coordenada_service(
    distribuicao_service: DistribuicaoService = Depends(get_distribuicao_service),
    conjunto_repository: RiskCutSetRepository = Depends(get_risk_cut_set_repository),
) -> DistribuicaoCoordenadaService:
    """Dependency provider para DistribuicaoCoordenadaService."""
    return DistribuicaoCoordenadaService(distribuicao_service, conjunto_repository)
