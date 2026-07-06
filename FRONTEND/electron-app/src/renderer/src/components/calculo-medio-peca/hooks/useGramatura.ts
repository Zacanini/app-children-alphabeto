import { useCallback } from 'react'
import { useRiscoCorte, MedidaPagina } from '../../../contexts/RiscoCorteContext'
import {
  BlocoGramatura,
  CalculationMode,
  GramaturaMode,
  criarBlocoGramaturaVazio
} from '../types'
import type { DebrumBlocoConfig } from '../../../types/debrum.types'

interface UseGramaturaReturn {
  // ====== API multi-cor (nova) ======
  /** Lista de blocos (cores) gerenciados pelo wizard. Sempre tem ≥ 1 item. */
  blocos: BlocoGramatura[]
  adicionarBloco: () => void
  removerBloco: (blocoId: string) => void
  atualizarBloco: (blocoId: string, patch: Partial<BlocoGramatura>) => void
  setNomeDoBloco: (blocoId: string, nome: string) => void
  setGramaturaInputDoBloco: (blocoId: string, valor: string) => void
  setGramaturaModeDoBloco: (blocoId: string, mode: GramaturaMode) => void
  setCalculationModeDoBloco: (blocoId: string, mode: CalculationMode) => void
  setGramaturaDeModeloDoBloco: (blocoId: string, modeloBase: string, valor: string) => void
  setDebrunsDoBloco: (blocoId: string, configs: DebrumBlocoConfig[]) => void
  validarBloco: (bloco: BlocoGramatura) => boolean
  todosBlocosValidos: boolean

  // ====== API compat (consumida por Etapa3Revisao e usePdfUpload) ======
  gramaturaInput: string
  gramaturaMode: GramaturaMode
  setGramaturaMode: (mode: GramaturaMode) => void
  gramaturasPorModelo: Record<string, string>
  setGramaturasPorModelo: React.Dispatch<React.SetStateAction<Record<string, string>>>
  handleGramaturaChange: (event: React.ChangeEvent<HTMLInputElement>) => void
  handleAvancarRevisao: () => void
  resetGramaturaState: () => void
  temMultiplosModelos: boolean
  modelosDetectados: Array<{ modelo_base: string; quantidade_paginas: number }>
  modeloSelecionado: string | null
  setModeloSelecionado: (modelo: string | null) => void
  medidasPorModelo: Record<string, MedidaPagina[]>
  resultadosMultiplos: Array<{
    modelo_base: string
    resultado: {
      peso_medio_gramas_peca: number
      largura_total_cm: number
      peso_total_kg: number
      quantidade_total_pecas: number
    }
  }>
}

export function useGramatura(): UseGramaturaReturn {
  const {
    blocosGramatura,
    setBlocosGramatura,
    adicionarBlocoGramatura,
    removerBlocoGramatura,
    atualizarBlocoGramatura,
    setGramatura,
    goToNextStep,
    modelosInfo,
    modelosAgrupados,
    resultadoMultiplos,
    modeloAtivo,
    setModeloAtivo
  } = useRiscoCorte()

  const temMultiplosModelos = modelosInfo?.tem_multiplos_modelos ?? false

  const modelosDetectados = modelosAgrupados.map(g => ({
    modelo_base: g.modelo_base,
    quantidade_paginas: g.quantidade_paginas
  }))

  const modeloSelecionado = modeloAtivo
  const setModeloSelecionado = setModeloAtivo

  const medidasPorModelo: Record<string, MedidaPagina[]> = {}
  for (const grupo of modelosAgrupados) {
    medidasPorModelo[grupo.modelo_base] = grupo.medidas
  }

  // -----------------------------------------------------------------
  // Validação por bloco
  // -----------------------------------------------------------------
  const validarBloco = useCallback(
    (bloco: BlocoGramatura): boolean => {
      if (bloco.calculationMode === 'length') {
        return true
      }

      if (temMultiplosModelos && bloco.gramaturaMode === 'different') {
        return modelosDetectados.every(m => {
          const val = parseFloat(bloco.gramaturasPorModelo[m.modelo_base] ?? '')
          return !isNaN(val) && val > 0
        })
      }
      const val = parseFloat(bloco.gramaturaInput)
      return !isNaN(val) && val > 0
    },
    [temMultiplosModelos, modelosDetectados]
  )

  const todosBlocosValidos =
    blocosGramatura.length > 0 && blocosGramatura.every(validarBloco)

  // -----------------------------------------------------------------
  // Helpers ergonômicos para o BlocoGramaturaCard
  // -----------------------------------------------------------------
  const setNomeDoBloco = useCallback(
    (blocoId: string, nome: string) => atualizarBlocoGramatura(blocoId, { nome }),
    [atualizarBlocoGramatura]
  )

  const setGramaturaInputDoBloco = useCallback(
    (blocoId: string, valor: string) =>
      atualizarBlocoGramatura(blocoId, { gramaturaInput: valor }),
    [atualizarBlocoGramatura]
  )

  const setGramaturaModeDoBloco = useCallback(
    (blocoId: string, mode: GramaturaMode) =>
      atualizarBlocoGramatura(blocoId, { gramaturaMode: mode }),
    [atualizarBlocoGramatura]
  )

  const setCalculationModeDoBloco = useCallback(
    (blocoId: string, mode: CalculationMode) =>
      atualizarBlocoGramatura(blocoId, {
        calculationMode: mode,
        ...(mode === 'length'
          ? { gramaturaInput: '', gramaturasPorModelo: {}, debruns: [], debrum: undefined }
          : {})
      }),
    [atualizarBlocoGramatura]
  )

  const setGramaturaDeModeloDoBloco = useCallback(
    (blocoId: string, modeloBase: string, valor: string) => {
      setBlocosGramatura(prev =>
        prev.map(b => {
          if (b.id !== blocoId) return b
          return {
            ...b,
            gramaturasPorModelo: { ...b.gramaturasPorModelo, [modeloBase]: valor }
          }
        })
      )
    },
    [setBlocosGramatura]
  )

  const setDebrunsDoBloco = useCallback(
    (blocoId: string, configs: DebrumBlocoConfig[]) => {
      // Limpa o formato antigo singular ao gravar a lista nova
      atualizarBlocoGramatura(blocoId, { debruns: configs, debrum: undefined })
    },
    [atualizarBlocoGramatura]
  )

  // -----------------------------------------------------------------
  // API compat — derivada do primeiro bloco
  // -----------------------------------------------------------------
  const primeiroBloco = blocosGramatura[0]
  const gramaturaInput = primeiroBloco?.gramaturaInput ?? ''
  const gramaturaMode: GramaturaMode = primeiroBloco?.gramaturaMode ?? 'same'
  const gramaturasPorModelo = primeiroBloco?.gramaturasPorModelo ?? {}

  /**
   * Setter compat usado pelo `usePdfUpload` quando o PDF é trocado/removido.
   * Reseta totalmente para 1 bloco vazio com o modo desejado.
   */
  const setGramaturaMode = useCallback(
    (mode: GramaturaMode) => {
      setBlocosGramatura([{ ...criarBlocoGramaturaVazio(), gramaturaMode: mode }])
    },
    [setBlocosGramatura]
  )

  /**
   * Setter compat com a assinatura `React.Dispatch<SetStateAction<...>>`,
   * que aceita tanto um valor quanto uma função updater. Aplica sempre
   * sobre o primeiro bloco (Etapa3Revisao só lê do primeiro).
   */
  const setGramaturasPorModelo: React.Dispatch<
    React.SetStateAction<Record<string, string>>
  > = useCallback(
    (updater) => {
      setBlocosGramatura(prev => {
        if (prev.length === 0) {
          const novo =
            typeof updater === 'function'
              ? (updater as (p: Record<string, string>) => Record<string, string>)({})
              : updater
          return [{ ...criarBlocoGramaturaVazio(), gramaturasPorModelo: novo }]
        }
        const [primeiro, ...resto] = prev
        const atualMap = primeiro.gramaturasPorModelo ?? {}
        const novo =
          typeof updater === 'function'
            ? (updater as (p: Record<string, string>) => Record<string, string>)(atualMap)
            : updater
        return [{ ...primeiro, gramaturasPorModelo: novo }, ...resto]
      })
    },
    [setBlocosGramatura]
  )

  /**
   * Compat: opera sobre o primeiro bloco. Mantém também o setter `gramatura`
   * do Context atualizado (consumido por componentes legados).
   */
  const handleGramaturaChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>): void => {
      const valor = event.target.value
      setBlocosGramatura(prev => {
        if (prev.length === 0) {
          return [{ ...criarBlocoGramaturaVazio(), gramaturaInput: valor }]
        }
        const [primeiro, ...resto] = prev
        return [{ ...primeiro, gramaturaInput: valor }, ...resto]
      })

      const numero = parseFloat(valor)
      setGramatura(!isNaN(numero) && numero > 0 ? numero : null)
    },
    [setBlocosGramatura, setGramatura]
  )

  // -----------------------------------------------------------------
  // Avançar para revisão
  // -----------------------------------------------------------------
  const handleAvancarRevisao = useCallback((): void => {
    if (!todosBlocosValidos) return

    // Compat: define `gramatura` global usando o valor do primeiro bloco,
    // para que a Etapa3Revisao continue exibindo o resumo legacy quando
    // o usuário trabalha com 1 bloco apenas.
    const b = blocosGramatura[0]
    let primeiraGramatura: number | null = null
    if (b) {
      if (b.calculationMode === 'length') {
        primeiraGramatura = 0
      } else if (b.gramaturaMode === 'different') {
        const valores = Object.values(b.gramaturasPorModelo)
          .map(v => parseFloat(v))
          .filter(v => !isNaN(v) && v > 0)
        primeiraGramatura = valores[0] ?? null
      } else {
        const val = parseFloat(b.gramaturaInput)
        primeiraGramatura = !isNaN(val) && val > 0 ? val : null
      }
    }

    setGramatura(primeiraGramatura)
    goToNextStep()
  }, [todosBlocosValidos, blocosGramatura, setGramatura, goToNextStep])

  const resetGramaturaState = useCallback((): void => {
    setBlocosGramatura([criarBlocoGramaturaVazio()])
  }, [setBlocosGramatura])

  // -----------------------------------------------------------------
  // resultadosMultiplos legacy (Etapa4Resultado old path)
  // -----------------------------------------------------------------
  const resultadosMultiplos =
    resultadoMultiplos?.resultados?.map(r => ({
      modelo_base: r.modelo_base,
      resultado: {
        peso_medio_gramas_peca: r.peso_medio_gramas_peca,
        largura_total_cm: r.calculos_intermediarios?.largura_total_cm ?? 0,
        peso_total_kg: r.calculos_intermediarios?.peso_total_kg ?? 0,
        quantidade_total_pecas: r.quantidade_total_pecas
      }
    })) ?? []

  return {
    // multi-cor
    blocos: blocosGramatura,
    adicionarBloco: adicionarBlocoGramatura,
    removerBloco: removerBlocoGramatura,
    atualizarBloco: atualizarBlocoGramatura,
    setNomeDoBloco,
    setGramaturaInputDoBloco,
    setGramaturaModeDoBloco,
    setCalculationModeDoBloco,
    setGramaturaDeModeloDoBloco,
    setDebrunsDoBloco,
    validarBloco,
    todosBlocosValidos,

    // compat
    gramaturaInput,
    gramaturaMode,
    setGramaturaMode,
    gramaturasPorModelo,
    setGramaturasPorModelo,
    handleGramaturaChange,
    handleAvancarRevisao,
    resetGramaturaState,
    temMultiplosModelos,
    modelosDetectados,
    modeloSelecionado,
    setModeloSelecionado,
    medidasPorModelo,
    resultadosMultiplos
  }
}
