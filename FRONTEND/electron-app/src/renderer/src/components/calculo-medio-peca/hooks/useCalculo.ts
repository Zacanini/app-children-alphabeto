import { useState, useCallback, useMemo } from 'react'
import { isAxiosError } from 'axios'
import api from '../../../services/api.service'
import {
  useRiscoCorte,
  RiscoCorteResponse,
  RiscoCorteMultiplosResponse
} from '../../../contexts/RiscoCorteContext'
import { montarNomeFinal } from '../../../utils/nome-arquivo'
import {
  montarPayloadCalculo,
  montarPayloadCalculoMultiplos
} from '../../../utils/risco-calculo-payload'
import {
  BlocoGramatura,
  ResultadoBloco,
  ResultadosPorBloco,
  normalizarDebrunsDoBloco
} from '../types'

interface UseCalculoReturn {
  isCalculating: boolean
  handleConfirmarRevisao: () => Promise<void>
  handleSalvarResultado: () => void
  handleDescartarResultado: () => Promise<void>
}

interface PdfAuditMetadata {
  paginasExcluidas: number[]
  paginasOriginaisMantidas: number[]
  totalPaginasOriginal: number
}

/**
 * Hook responsável por orquestrar o cálculo dos blocos (uma "média" por cor).
 *
 * Fluxo:
 *  - Para cada bloco em `blocosGramatura`, monta UM payload independente.
 *  - Se o risco tem múltiplos modelos, escolhe `/calcular-multiplos` e envia
 *    `gramaturas_por_modelo` quando o bloco está em modo `different`. Caso
 *    contrário envia `gramatura_metro` único.
 *  - Se o risco tem um modelo só, sempre usa `/calcular` (modo `same` é o
 *    único disponível para esse bloco).
 *  - Os resultados são acumulados em `resultadosPorBloco` (Context) com chave
 *    `bloco.id`. A Etapa 4 itera sobre esse mapa.
 *
 * Cada bloco vira N registros independentes em `risk_cut` (1 por modelo no
 * caso multi-modelo; 1 por bloco no caso single-modelo).
 */
export function useCalculo(
  pdfBase64: string | null,
  // Os parâmetros antigos são mantidos por compat — não são mais usados na
  // montagem do payload, que agora vem de cada bloco. Os hooks `usePdfUpload`
  // e a composição em `index.tsx` continuam passando os mesmos valores.
  _gramaturaMode: 'same' | 'different',
  _gramaturasPorModelo: Record<string, string>,
  setErrorMessage: (msg: string) => void,
  setSuccessMessage: (msg: string) => void,
  resetUploadState: () => void,
  resetGramaturaState: () => void,
  pdfAuditMetadata: PdfAuditMetadata
): UseCalculoReturn {
  const {
    nomeArquivo,
    medidasPorPagina,
    setResultado,
    setResultadoMultiplos,
    setCurrentStep,
    resetWizard,
    modelosInfo,
    modelosAgrupados,
    blocosGramatura,
    resultadosPorBloco,
    setResultadosPorBloco
  } = useRiscoCorte()

  const [isCalculating, setIsCalculating] = useState(false)

  // ---------------------------------------------------------------
  // Helpers de montagem de payload (1 por bloco)
  // ---------------------------------------------------------------
  const temMultiplosModelos =
    !!modelosInfo?.tem_multiplos_modelos && modelosAgrupados.length > 1

  const auditoria = useMemo(
    () => ({
      paginasExcluidas: pdfAuditMetadata.paginasExcluidas,
      paginasOriginaisMantidas: pdfAuditMetadata.paginasOriginaisMantidas,
      totalPaginasOriginal: pdfAuditMetadata.totalPaginasOriginal
    }),
    [pdfAuditMetadata]
  )

  const calcularBloco = useCallback(
    async (bloco: BlocoGramatura): Promise<ResultadoBloco> => {
      const nomeFinal = montarNomeFinal(bloco.nome, nomeArquivo)
      const calculationMode = bloco.calculationMode
      const debruns = normalizarDebrunsDoBloco(bloco)

      const base = {
        nomeArquivo: nomeFinal,
        calculationMode,
        pdfBase64,
        debruns,
        auditoria
      }

      // Caso 1: risco com múltiplos modelos
      if (temMultiplosModelos) {
        // O backend ainda exige um `gramatura_metro` numérico, então usamos a
        // primeira gramatura disponível do bloco (modo same -> input direto;
        // modo different -> primeiro valor preenchido).
        let gramaturaPrincipal: number | null = null
        const gramaturasPorModeloNum: Record<string, number> = {}

        if (calculationMode === 'length') {
          gramaturaPrincipal = 0
        } else if (bloco.gramaturaMode === 'different') {
          for (const [modelo, val] of Object.entries(bloco.gramaturasPorModelo)) {
            const num = parseFloat(val)
            if (!isNaN(num) && num > 0) {
              gramaturasPorModeloNum[modelo] = num
              if (gramaturaPrincipal == null) gramaturaPrincipal = num
            }
          }
        } else {
          const num = parseFloat(bloco.gramaturaInput)
          if (!isNaN(num) && num > 0) gramaturaPrincipal = num
        }

        if (calculationMode === 'weight' && gramaturaPrincipal == null) {
          throw new Error(`Bloco "${nomeFinal}" sem gramatura válida.`)
        }

        const response = await api.post<RiscoCorteMultiplosResponse>(
          '/api/riscos-corte/calcular-multiplos',
          montarPayloadCalculoMultiplos({
            ...base,
            gramatura: gramaturaPrincipal ?? 0,
            modelosAgrupados,
            gramaturasPorModelo:
              bloco.gramaturaMode === 'different' ? gramaturasPorModeloNum : undefined
          })
        )
        return { kind: 'multiplos', data: response.data }
      }

      // Caso 2: risco com modelo único
      const num = parseFloat(bloco.gramaturaInput)
      if (calculationMode === 'weight' && (isNaN(num) || num <= 0)) {
        throw new Error(`Bloco "${nomeFinal}" sem gramatura válida.`)
      }

      const response = await api.post<RiscoCorteResponse>(
        '/api/riscos-corte/calcular',
        montarPayloadCalculo({
          ...base,
          gramatura: calculationMode === 'length' ? 0 : num,
          medidas: medidasPorPagina
        })
      )
      return { kind: 'single', data: response.data }
    },
    [
      temMultiplosModelos,
      nomeArquivo,
      modelosAgrupados,
      medidasPorPagina,
      pdfBase64,
      auditoria
    ]
  )

  // ---------------------------------------------------------------
  // Calcular todos os blocos (1 round-trip por bloco, em paralelo)
  // ---------------------------------------------------------------
  const handleConfirmarRevisao = useCallback(async (): Promise<void> => {
    if (medidasPorPagina.length === 0) {
      setErrorMessage('Dados incompletos para cálculo')
      return
    }
    if (blocosGramatura.length === 0) {
      setErrorMessage('Adicione ao menos uma média.')
      return
    }

    setIsCalculating(true)
    setErrorMessage('')

    try {
      console.log(
        `📊 [Cálculo] Processando ${blocosGramatura.length} bloco(s) em paralelo`
      )

      const resultados = await Promise.all(
        blocosGramatura.map(async bloco => {
          const r = await calcularBloco(bloco)
          return [bloco.id, r] as const
        })
      )

      const novoMapa: ResultadosPorBloco = {}
      for (const [id, r] of resultados) {
        novoMapa[id] = r
      }
      setResultadosPorBloco(novoMapa)

      // Compat: também atualiza os campos antigos a partir do PRIMEIRO bloco
      // para que telas legacy que ainda olham para `resultado` /
      // `resultadoMultiplos` continuem funcionando.
      const primeiro = resultados[0]?.[1]
      if (primeiro) {
        if (primeiro.kind === 'multiplos') {
          setResultadoMultiplos(primeiro.data)
          setResultado(null)
        } else {
          setResultado(primeiro.data)
          setResultadoMultiplos(null)
        }
      }

      setCurrentStep('resultado')
    } catch (error) {
      console.error('❌ [Cálculo] Erro ao calcular:', error)
      if (isAxiosError(error)) {
        const errorDetail = error.response?.data?.detail
        if (Array.isArray(errorDetail)) {
          type ValidationErrorDetail = {
            loc?: Array<string | number>
            msg?: string
          }

          const errorMessages = errorDetail
            .map((err: ValidationErrorDetail) => `${err.loc?.join('.')} - ${err.msg}`)
            .join(', ')
          setErrorMessage(`Erro de validação: ${errorMessages}`)
        } else {
          setErrorMessage(errorDetail || 'Erro ao calcular peso médio')
        }
      } else if (error instanceof Error) {
        setErrorMessage(error.message)
      } else {
        setErrorMessage('Erro desconhecido ao realizar cálculo')
      }
    } finally {
      setIsCalculating(false)
    }
  }, [
    blocosGramatura,
    medidasPorPagina,
    calcularBloco,
    setErrorMessage,
    setResultado,
    setResultadoMultiplos,
    setResultadosPorBloco,
    setCurrentStep
  ])

  // ---------------------------------------------------------------
  // Salvar resultado (já persistido pelo backend; só reseta UI)
  // ---------------------------------------------------------------
  const handleSalvarResultado = useCallback((): void => {
    const total = Object.values(resultadosPorBloco).reduce((acc, r) => {
      if (r.kind === 'multiplos') return acc + r.data.quantidade_modelos
      return acc + 1
    }, 0)

    setSuccessMessage(`✅ ${total} registro(s) salvo(s) com sucesso!`)
    resetWizard()
    resetUploadState()
    resetGramaturaState()
  }, [
    resultadosPorBloco,
    setSuccessMessage,
    resetWizard,
    resetUploadState,
    resetGramaturaState
  ])

  // ---------------------------------------------------------------
  // Descartar — apaga TODOS os registros criados nesta operação
  // ---------------------------------------------------------------
  const handleDescartarResultado = useCallback(async (): Promise<void> => {
    try {
      const idsParaApagar: number[] = []
      for (const r of Object.values(resultadosPorBloco)) {
        if (r.kind === 'multiplos') {
          for (const item of r.data.resultados) idsParaApagar.push(item.id)
        } else {
          if (r.data.id) idsParaApagar.push(r.data.id)
        }
      }

      await Promise.all(
        idsParaApagar.map(id => api.delete(`/api/riscos-corte/${id}`))
      )

      setSuccessMessage(
        `✅ ${idsParaApagar.length} registro(s) descartado(s)`
      )
      resetWizard()
      resetUploadState()
      resetGramaturaState()
    } catch (error) {
      console.error('Erro ao descartar resultado:', error)
      setErrorMessage('Erro ao descartar resultado')
    }
  }, [
    resultadosPorBloco,
    setSuccessMessage,
    setErrorMessage,
    resetWizard,
    resetUploadState,
    resetGramaturaState
  ])

  return {
    isCalculating,
    handleConfirmarRevisao,
    handleSalvarResultado,
    handleDescartarResultado
  }
}

