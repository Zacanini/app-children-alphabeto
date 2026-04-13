import { useState, useCallback } from 'react'
import { isAxiosError } from 'axios'
import api from '../../../services/api.service'
import { useRiscoCorte, RiscoCorteMultiplosResponse } from '../../../contexts/RiscoCorteContext'

interface UseCalculoReturn {
  isCalculating: boolean
  handleConfirmarRevisao: () => Promise<void>
  handleSalvarResultado: () => void
  handleDescartarResultado: () => Promise<void>
}

export function useCalculo(
  pdfBase64: string | null,
  gramaturaMode: 'same' | 'different',
  gramaturasPorModelo: Record<string, string>,
  setErrorMessage: (msg: string) => void,
  setSuccessMessage: (msg: string) => void,
  resetUploadState: () => void,
  resetGramaturaState: () => void
): UseCalculoReturn {
  const {
    nomeArquivo,
    gramatura,
    medidasPorPagina,
    resultado,
    setResultado,
    setResultadoMultiplos,
    setCurrentStep,
    resetWizard,
    modelosInfo,
    modelosAgrupados,
    resultadoMultiplos
  } = useRiscoCorte()

  const [isCalculating, setIsCalculating] = useState(false)

  const handleConfirmarRevisao = useCallback(async (): Promise<void> => {
    if (!gramatura || medidasPorPagina.length === 0) {
      setErrorMessage('Dados incompletos para cálculo')
      return
    }

    setIsCalculating(true)
    setErrorMessage('')

    try {
      const temMultiplosModelos = modelosInfo?.tem_multiplos_modelos && modelosAgrupados.length > 1

      if (temMultiplosModelos) {
        console.log('📊 [Cálculo] Processando MÚLTIPLOS modelos:', modelosAgrupados.length)

        const gruposComLargura = modelosAgrupados.map(grupo => ({
          modelo_base: grupo.modelo_base,
          paginas: grupo.paginas,
          quantidade_paginas: grupo.quantidade_paginas,
          medidas: grupo.medidas.map(medida => ({
            ...medida,
            comprimento_arredondado: Math.ceil(medida.COMPRIMENTO) + 3
          }))
        }))

        const payloadMultiplos: Record<string, unknown> = {
          nome_arquivo: nomeArquivo,
          gramatura_metro: gramatura,
          modelos: gruposComLargura,
          pdf_base64: pdfBase64
        }

        if (gramaturaMode === 'different' && Object.keys(gramaturasPorModelo).length > 0) {
          payloadMultiplos.gramaturas_por_modelo = Object.fromEntries(
            Object.entries(gramaturasPorModelo)
              .map(([k, v]) => [k, parseFloat(v)])
              .filter(([, v]) => typeof v === 'number' && v > 0)
          )
        }

        console.log('📊 [Cálculo] Enviando para calcular-multiplos:', payloadMultiplos)

        const response = await api.post<RiscoCorteMultiplosResponse>(
          '/api/riscos-corte/calcular-multiplos',
          payloadMultiplos
        )

        console.log('✅ [Cálculo] Resultados múltiplos recebidos:', response.data)
        setResultadoMultiplos(response.data)
        setResultado(null)
        setCurrentStep('resultado')

      } else {
        console.log('📊 [Cálculo] Processando modelo ÚNICO')

        const medidasComComprimentoArredondado = medidasPorPagina.map(medida => ({
          ...medida,
          comprimento_arredondado: Math.ceil(medida.COMPRIMENTO) + 3
        }))

        const payload = {
          nome_arquivo: nomeArquivo,
          gramatura_metro: gramatura,
          medidas_por_pagina: medidasComComprimentoArredondado,
          pdf_base64: pdfBase64
        }

        const response = await api.post('/api/riscos-corte/calcular', payload)

        console.log('✅ [Cálculo] Resultado recebido:', response.data)
        setResultado(response.data)
        setResultadoMultiplos(null)
        setCurrentStep('resultado')
      }

    } catch (error) {
      console.error('❌ [Cálculo] Erro ao calcular:', error)
      if (isAxiosError(error)) {
        const errorDetail = error.response?.data?.detail
        if (Array.isArray(errorDetail)) {
          const errorMessages = errorDetail.map((err: any) =>
            `${err.loc?.join('.')} - ${err.msg}`
          ).join(', ')
          setErrorMessage(`Erro de validação: ${errorMessages}`)
        } else {
          setErrorMessage(errorDetail || 'Erro ao calcular peso médio')
        }
        console.error('❌ [Cálculo] Detalhes do erro:', error.response?.data)
      } else {
        setErrorMessage('Erro desconhecido ao realizar cálculo')
      }
    } finally {
      setIsCalculating(false)
    }
  }, [gramatura, medidasPorPagina, modelosInfo, modelosAgrupados, nomeArquivo, pdfBase64, gramaturaMode, gramaturasPorModelo, setErrorMessage, setResultadoMultiplos, setResultado, setCurrentStep])

  const handleSalvarResultado = useCallback((): void => {
    const qtdModelos = resultadoMultiplos ? resultadoMultiplos.quantidade_modelos : 1
    setSuccessMessage(`✅ ${qtdModelos} registro(s) salvo(s) com sucesso!`)
    resetWizard()
    resetUploadState()
    resetGramaturaState()
  }, [resultadoMultiplos, setSuccessMessage, resetWizard, resetUploadState, resetGramaturaState])

  const handleDescartarResultado = useCallback(async (): Promise<void> => {
    try {
      if (resultadoMultiplos) {
        for (const item of resultadoMultiplos.resultados) {
          await api.delete(`/api/riscos-corte/${item.id}`)
        }
        setSuccessMessage(`✅ ${resultadoMultiplos.quantidade_modelos} registro(s) descartado(s)`)
      } else if (resultado?.id) {
        await api.delete(`/api/riscos-corte/${resultado.id}`)
        setSuccessMessage('✅ Resultado descartado')
      }

      resetWizard()
      resetUploadState()
      resetGramaturaState()
    } catch (error) {
      console.error('Erro ao descartar resultado:', error)
      setErrorMessage('Erro ao descartar resultado')
    }
  }, [resultadoMultiplos, resultado, setSuccessMessage, setErrorMessage, resetWizard, resetUploadState, resetGramaturaState])

  return {
    isCalculating,
    handleConfirmarRevisao,
    handleSalvarResultado,
    handleDescartarResultado
  }
}
