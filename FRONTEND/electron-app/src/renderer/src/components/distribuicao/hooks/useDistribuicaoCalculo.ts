import { useCallback } from 'react'
import distribuicaoService from '../../../services/distribuicao.service'
import { useDistribuicao } from '../../../contexts/DistribuicaoContext'
import type {
  BlocoDistribuicao,
  RiscoDetalhadoHistorico,
  DistribuicaoHistoricoCreate
} from '../../../types/distribuicao.types'
import { calcularTaraMeiaMalhaPorRolo, calcularTaraPorRolo, obterVariantesResultado } from '../utils'
import { montarNomeFinal } from '../../../utils/nome-arquivo'

export function useDistribuicaoCalculo() {
  const {
    riscoSelecionado,
    blocosDistribuicao,
    resultadosDistribuicaoPorBloco,
    setResultadosDistribuicaoPorBloco,
    isCalculating, setIsCalculating,
    isSaving, setIsSaving,
    isRedistributingSurplus, setIsRedistributingSurplus,
    activeBlocoId,
    setActiveBlocoId,
    setTaraCalculadaPorBloco,
    setCurrentStep,
    setErrorMessage,
    setSuccessMessage,
    resetWizard,
  } = useDistribuicao()

  const calcularTaraDoBloco = useCallback((bloco: BlocoDistribuicao): number => {
    // Produção à vontade não tem rolos, logo não tem tara.
    if (bloco.recursoIlimitado) {
      return 0
    }

    if (riscoSelecionado?.calculation_mode === 'length') {
      const rollQty = parseInt(bloco.rollQuantity || '0')
      return (Number.isNaN(rollQty) ? 0 : rollQty) * calcularTaraMeiaMalhaPorRolo()
    }

    if (!riscoSelecionado?.gramatura_metro) {
      return 0
    }

    const rollQty = parseInt(bloco.rollQuantity || '0')
    return (Number.isNaN(rollQty) ? 0 : rollQty) * calcularTaraPorRolo(riscoSelecionado.gramatura_metro)
  }, [riscoSelecionado])

  const montarDemandaNumeros = useCallback((bloco: BlocoDistribuicao): Record<string, number> | null => {
    const demandaNumeros: Record<string, number> = {}
    let temDemanda = false

    for (const [tamanho, qtdStr] of Object.entries(bloco.demandaTamanhos)) {
      const qtd = parseInt(qtdStr)
      if (Number.isNaN(qtd) || qtd < 0) {
        setErrorMessage(`Quantidade inválida para tamanho ${tamanho}`)
        return null
      }
      demandaNumeros[tamanho] = qtd
      if (qtd > 0) {
        temDemanda = true
      }
    }

    if (!temDemanda) {
      const nomeBloco = bloco.nome.trim() || 'sem nome'
      setErrorMessage(`Informe a demanda para pelo menos um tamanho na distribuição '${nomeBloco}'`)
      return null
    }

    return demandaNumeros
  }, [setErrorMessage])

  const montarRequestCalculoBloco = useCallback(
    (bloco: BlocoDistribuicao, incluirRedistribuicaoSobra: boolean = false) => {
      if (!riscoSelecionado) {
        setErrorMessage('Selecione um risco de corte')
        return null
      }

      const demandaNumeros = montarDemandaNumeros(bloco)
      if (!demandaNumeros) {
        return null
      }

      // À vontade: sem material informado, o guard abaixo bloquearia o envio.
      if (bloco.recursoIlimitado) {
        return {
          risco_corte_id: riscoSelecionado.id,
          recurso_ilimitado: true,
          calculation_mode: riscoSelecionado.calculation_mode ?? 'weight',
          demanda_tamanhos: demandaNumeros,
          incluir_redistribuicao_sobra: false
        }
      }

      const kgBase = parseFloat(bloco.kgDisponivel)
      const kgDisponivelAjustado = kgBase - calcularTaraDoBloco(bloco)

      if (Number.isNaN(kgDisponivelAjustado) || kgDisponivelAjustado <= 0) {
        setErrorMessage(
          riscoSelecionado.calculation_mode === 'length'
            ? 'Metragem disponível após tara deve ser maior que zero'
            : 'Kg disponível após tara deve ser maior que zero'
        )
        return null
      }

      return {
        risco_corte_id: riscoSelecionado.id,
        kg_disponivel: kgDisponivelAjustado,
        recurso_ilimitado: false,
        calculation_mode: riscoSelecionado.calculation_mode ?? 'weight',
        demanda_tamanhos: demandaNumeros,
        incluir_redistribuicao_sobra: incluirRedistribuicaoSobra
      }
    },
    [calcularTaraDoBloco, montarDemandaNumeros, riscoSelecionado, setErrorMessage]
  )

  const handleProximoEtapa2 = async (): Promise<void> => {
    setErrorMessage('')
    setIsCalculating(true)

    try {
      if (!riscoSelecionado) {
        setErrorMessage('Selecione um risco de corte')
        setIsCalculating(false)
        return
      }

      const distribuicoes = blocosDistribuicao.map((bloco) => {
        const request = montarRequestCalculoBloco(bloco, false)
        if (!request) return null

        return {
          nome: montarNomeFinal(bloco.nome, riscoSelecionado.nome),
          kg_disponivel: request.kg_disponivel,
          recurso_ilimitado: request.recurso_ilimitado,
          calculation_mode: request.calculation_mode,
          demanda_tamanhos: request.demanda_tamanhos
        }
      })

      if (distribuicoes.some((item) => item === null)) {
        setIsCalculating(false)
        return
      }

      const resp = await distribuicaoService.calcularMultiplas({
        risco_corte_id: riscoSelecionado.id,
        distribuicoes: distribuicoes.filter((item) => item !== null),
      })

      const novosResultados = resp.resultados.reduce<Record<string, (typeof resp.resultados)[number]['resultado']>>((acc, item, index) => {
        const bloco = blocosDistribuicao[index]
        if (bloco) {
          acc[bloco.id] = item.resultado
        }
        return acc
      }, {})
      const novasTaras = blocosDistribuicao.reduce<Record<string, number>>((acc, bloco) => {
        acc[bloco.id] = calcularTaraDoBloco(bloco)
        return acc
      }, {})

      setResultadosDistribuicaoPorBloco(novosResultados)
      setTaraCalculadaPorBloco(novasTaras)
      setActiveBlocoId(blocosDistribuicao[0]?.id ?? '')
      setCurrentStep('resultado')

      const quantidadeViavel = resp.resultados.filter((item) => item.resultado.viavel).length
      setSuccessMessage(
        quantidadeViavel === resp.resultados.length
          ? `✅ ${resp.quantidade} distribuições calculadas com sucesso!`
          : `⚠️ ${resp.quantidade} distribuições calculadas. ${quantidadeViavel} viáveis e ${resp.quantidade - quantidadeViavel} ajustadas.`
      )

      setTimeout(() => setSuccessMessage(''), 5000)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Erro ao calcular distribuição')
    } finally {
      setIsCalculating(false)
    }
  }

  const handleSalvarDistribuicao = async (): Promise<void> => {
    if (!riscoSelecionado) return

    const blocosComResultado = blocosDistribuicao.filter((bloco) => resultadosDistribuicaoPorBloco[bloco.id])
    if (blocosComResultado.length === 0) return

    setIsSaving(true)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      let totalPecas = 0

      const groupId = crypto.randomUUID()

      for (const bloco of blocosComResultado) {
        const colorName = bloco.nome.trim()
        const fabricName = bloco.nomeTecido.trim()
        const resultado = resultadosDistribuicaoPorBloco[bloco.id]
        // À vontade: kg_ajustado é 0, então o cálculo daria NaN/Infinity (JSON inválido).
        const percentualUtilizado = resultado.recurso_ilimitado
          ? null
          : distribuicaoService.calcularPercentualViabilidade(
              resultado.kg_gasto,
              resultado.kg_ajustado
            )

        const riscosDetalhados: RiscoDetalhadoHistorico[] = resultado.riscos_utilizados.map(
          (risco) => ({
            numero_pagina: risco.numero_pagina,
            quantidade_chapas: risco.quantidade_chapas,
            tamanhos_str: Object.entries(risco.tamanhos_na_pagina)
              .map(([t, q]) => `${t} (${q}x)`)
              .join(', '),
            producao_str: Object.entries(risco.distribuicao_produzida)
              .map(([t, q]) => `${t}: ${q}`)
              .join(', '),
            kg_utilizado: risco.kg_utilizado,
            gramatura_real: risco.gramatura_real,
            calculation_mode: risco.calculation_mode ?? resultado.calculation_mode,
            resource_unit: risco.resource_unit ?? resultado.resource_unit,
            eh_distribuicao_dupla: risco.eh_distribuicao_dupla
          })
        )

        const dadosHistorico: DistribuicaoHistoricoCreate = {
          calculation_mode: resultado.calculation_mode ?? riscoSelecionado.calculation_mode ?? 'weight',
          resource_unit: resultado.resource_unit ?? (riscoSelecionado.calculation_mode === 'length' ? 'm' : 'kg'),
          average_unit: resultado.average_unit ?? (riscoSelecionado.calculation_mode === 'length' ? 'm/peca' : 'g/peca'),
          risco_corte_id: riscoSelecionado.id,
          nome_arquivo_risco: montarNomeFinal(bloco.nome, riscoSelecionado.nome),
          kg_disponivel_inicial: resultado.kg_disponivel_inicial,
          perda_tecido: resultado.perda_tecido,
          kg_ajustado: resultado.kg_ajustado,
          kg_gasto: resultado.kg_gasto,
          kg_sobrando: resultado.kg_sobrando,
          total_chapas: resultado.total_chapas,
          viabilidade: resultado.viavel,
          percentual_utilizacao: percentualUtilizado,
          recurso_ilimitado: resultado.recurso_ilimitado ?? false,
          demanda_tamanhos: resultado.demanda_original,
          producao_tamanhos: resultado.distribuicao_final,
          producao_plano_corte_tamanhos: resultado.producao_plano_corte,
          riscos_detalhados: riscosDetalhados,
          metodo_calculo: resultado.metodo_calculo,
          consumo_total_real: resultado.consumo_total_real,
          media_real_gramatura: resultado.media_real_gramatura,
          tem_pagina_dupla: resultado.tem_pagina_dupla,
          selected_strategy: resultado.selected_strategy,
          has_surplus_variant: resultado.has_surplus_variant,
          variantes: obterVariantesResultado(resultado),
          consolidado_final: resultado.consolidado_final ?? null,
          color_name: colorName,
          fabric_name: fabricName,
          group_id: groupId,
        }

        await distribuicaoService.salvarHistorico(dadosHistorico)
        totalPecas += Object.values(resultado.producao_plano_corte).reduce((soma, valor) => soma + valor, 0)
      }

      setSuccessMessage(
        `✅ ${blocosComResultado.length} distribuições salvas! ${totalPecas.toLocaleString('pt-BR')} peças no total.`
      )

      resetWizard()
    } catch (error: any) {
      setErrorMessage(error.message || 'Erro ao salvar distribuição')
    } finally {
      setIsSaving(false)
    }
  }

  const handleRedistribuirSobra = async (blocoId?: string): Promise<void> => {
    const alvoId = blocoId || activeBlocoId
    const bloco = blocosDistribuicao.find((item) => item.id === alvoId)
    const resultadoAtual = alvoId ? resultadosDistribuicaoPorBloco[alvoId] : null
    if (!bloco || !resultadoAtual) return

    setIsRedistributingSurplus(true)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      const request = montarRequestCalculoBloco(bloco, true)
      if (!request) {
        return
      }

      const resp = await distribuicaoService.calcularDistribuicao(request)
      setResultadosDistribuicaoPorBloco((prev) => ({
        ...prev,
        [bloco.id]: resp,
      }))
      setActiveBlocoId(bloco.id)

      if (resp.has_surplus_variant) {
        setSuccessMessage(`✅ Sobra redistribuída com sucesso para ${montarNomeFinal(bloco.nome, riscoSelecionado?.nome || '')}!`)
      } else {
        setSuccessMessage(`ℹ️ A sobra de ${montarNomeFinal(bloco.nome, riscoSelecionado?.nome || '')} não gerou produção adicional aproveitável.`)
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Erro ao redistribuir sobra')
    } finally {
      setIsRedistributingSurplus(false)
    }
  }

  const handleNovoCalculo = (): void => {
    resetWizard()
  }

  return {
    isCalculating,
    isSaving,
    isRedistributingSurplus,
    handleProximoEtapa2,
    handleSalvarDistribuicao,
    handleRedistribuirSobra,
    handleNovoCalculo,
  }
}
