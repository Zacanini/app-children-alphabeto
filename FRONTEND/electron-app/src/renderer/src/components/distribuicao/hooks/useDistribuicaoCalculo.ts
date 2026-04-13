import { useCallback } from 'react'
import distribuicaoService from '../../../services/distribuicao.service'
import { useDistribuicao } from '../../../contexts/DistribuicaoContext'
import type {
  DistribuicaoRequest,
  RiscoDetalhadoHistorico,
  DistribuicaoHistoricoCreate
} from '../../../types/distribuicao.types'
import { calcularTaraPorRolo, obterVariantesResultado } from '../utils'

export function useDistribuicaoCalculo() {
  const {
    riscoSelecionado,
    kgDisponivel,
    rollQuantity,
    demandaTamanhos,
    resultado, setResultado,
    isCalculating, setIsCalculating,
    isSaving, setIsSaving,
    isRedistributingSurplus, setIsRedistributingSurplus,
    setActiveVariantIndex,
    setTaraCalculada,
    setCurrentStep,
    setErrorMessage,
    setSuccessMessage,
    resetWizard,
  } = useDistribuicao()

  const montarRequestCalculo = useCallback(
    (incluirRedistribuicaoSobra: boolean = false): DistribuicaoRequest | null => {
      if (!riscoSelecionado) {
        setErrorMessage('Selecione um risco de corte')
        return null
      }

      const demandaNumeros: Record<string, number> = {}
      let temDemanda = false

      for (const [tamanho, qtdStr] of Object.entries(demandaTamanhos)) {
        const qtd = parseInt(qtdStr)
        if (isNaN(qtd) || qtd < 0) {
          setErrorMessage(`Quantidade inválida para tamanho ${tamanho}`)
          return null
        }
        demandaNumeros[tamanho] = qtd
        if (qtd > 0) {
          temDemanda = true
        }
      }

      if (!temDemanda) {
        setErrorMessage('Informe a demanda para pelo menos um tamanho')
        return null
      }

      const kgBase = parseFloat(kgDisponivel)
      const rollQty = parseInt(rollQuantity || '0')
      const taraPorRolo = riscoSelecionado.gramatura_metro
        ? calcularTaraPorRolo(riscoSelecionado.gramatura_metro)
        : 1
      const kgDisponivelAjustado = kgBase - rollQty * taraPorRolo

      if (isNaN(kgDisponivelAjustado) || kgDisponivelAjustado <= 0) {
        setErrorMessage('Kg disponível após tara deve ser maior que zero')
        return null
      }

      return {
        risco_corte_id: riscoSelecionado.id,
        kg_disponivel: kgDisponivelAjustado,
        demanda_tamanhos: demandaNumeros,
        incluir_redistribuicao_sobra: incluirRedistribuicaoSobra
      }
    },
    [demandaTamanhos, kgDisponivel, riscoSelecionado, rollQuantity]
  )

  const handleProximoEtapa2 = async (): Promise<void> => {
    setErrorMessage('')
    setIsCalculating(true)

    try {
      const request = montarRequestCalculo(false)
      if (!request) {
        setIsCalculating(false)
        return
      }

      const resp = await distribuicaoService.calcularDistribuicao(request)
      const rollQtyCalc = parseInt(rollQuantity || '0')
      const taraPorRoloCalc = riscoSelecionado?.gramatura_metro
        ? calcularTaraPorRolo(riscoSelecionado.gramatura_metro)
        : 1
      setTaraCalculada(rollQtyCalc * taraPorRoloCalc)
      setResultado(resp)
      setActiveVariantIndex(0)
      setCurrentStep('resultado')

      if (resp.viavel) {
        setSuccessMessage('✅ Distribuição calculada com sucesso! A produção é viável.')
      } else {
        setSuccessMessage('⚠️ Cálculo concluído. Tecido insuficiente - redistribuição aplicada.')
      }

      setTimeout(() => setSuccessMessage(''), 5000)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Erro ao calcular distribuição')
    } finally {
      setIsCalculating(false)
    }
  }

  const handleSalvarDistribuicao = async (): Promise<void> => {
    if (!resultado || !riscoSelecionado) return

    setIsSaving(true)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      const percentualUtilizado = distribuicaoService.calcularPercentualViabilidade(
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
          eh_distribuicao_dupla: risco.eh_distribuicao_dupla
        })
      )

      const dadosHistorico: DistribuicaoHistoricoCreate = {
        risco_corte_id: riscoSelecionado.id,
        nome_arquivo_risco: riscoSelecionado.nome,
        kg_disponivel_inicial: resultado.kg_disponivel_inicial,
        perda_tecido: resultado.perda_tecido,
        kg_ajustado: resultado.kg_ajustado,
        kg_gasto: resultado.kg_gasto,
        kg_sobrando: resultado.kg_sobrando,
        total_chapas: resultado.total_chapas,
        viabilidade: resultado.viavel,
        percentual_utilizacao: percentualUtilizado,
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
        consolidado_final: resultado.consolidado_final ?? null
      }

      await distribuicaoService.salvarHistorico(dadosHistorico)

      const totalPecas = Object.values(resultado.producao_plano_corte).reduce((s, v) => s + v, 0)
      const estrategia = resultado.has_surplus_variant ? ' (Base + Sobra)' : ''
      setSuccessMessage(`✅ Distribuição salva! ${totalPecas.toLocaleString('pt-BR')} peças${estrategia} — ${resultado.kg_gasto.toFixed(2)} kg gastos`)

      resetWizard()
    } catch (error: any) {
      setErrorMessage(error.message || 'Erro ao salvar distribuição')
    } finally {
      setIsSaving(false)
    }
  }

  const handleRedistribuirSobra = async (): Promise<void> => {
    if (!resultado) return

    setIsRedistributingSurplus(true)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      const request = montarRequestCalculo(true)
      if (!request) {
        return
      }

      const resp = await distribuicaoService.calcularDistribuicao(request)
      setResultado(resp)
      setActiveVariantIndex(resp.has_surplus_variant ? 1 : 0)

      if (resp.has_surplus_variant) {
        setSuccessMessage('✅ Sobra redistribuída com sucesso!')
      } else {
        setSuccessMessage('ℹ️ A sobra não gerou produção adicional aproveitável.')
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
