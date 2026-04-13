import { useState, useCallback } from 'react'
import { useRiscoCorte, MedidaPagina } from '../../../contexts/RiscoCorteContext'

interface UseGramaturaReturn {
  gramaturaInput: string
  gramaturaMode: 'same' | 'different'
  setGramaturaMode: (mode: 'same' | 'different') => void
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
    gramatura,
    setGramatura,
    goToNextStep,
    modelosInfo,
    modelosAgrupados,
    resultadoMultiplos,
    modeloAtivo,
    setModeloAtivo
  } = useRiscoCorte()

  const [gramaturaInput, setGramaturaInput] = useState('')
  const [gramaturaMode, setGramaturaMode] = useState<'same' | 'different'>('same')
  const [gramaturasPorModelo, setGramaturasPorModelo] = useState<Record<string, string>>({})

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

  const resultadosMultiplos = resultadoMultiplos?.resultados?.map(r => ({
    modelo_base: r.modelo_base,
    resultado: {
      peso_medio_gramas_peca: r.peso_medio_gramas_peca,
      largura_total_cm: r.calculos_intermediarios?.largura_total_cm ?? 0,
      peso_total_kg: r.calculos_intermediarios?.peso_total_kg ?? 0,
      quantidade_total_pecas: r.quantidade_total_pecas
    }
  })) ?? []

  const handleGramaturaChange = useCallback((event: React.ChangeEvent<HTMLInputElement>): void => {
    const value = event.target.value
    setGramaturaInput(value)

    const numero = parseFloat(value)
    if (!isNaN(numero) && numero > 0) {
      setGramatura(numero)
    } else {
      setGramatura(null)
    }
  }, [setGramatura])

  const handleAvancarRevisao = useCallback((): void => {
    if (temMultiplosModelos && gramaturaMode === 'different') {
      const todosValidos = modelosDetectados.every(m => {
        const val = parseFloat(gramaturasPorModelo[m.modelo_base] ?? '')
        return !isNaN(val) && val > 0
      })
      if (!todosValidos) return

      const primeiraGramatura = parseFloat(Object.values(gramaturasPorModelo)[0])
      setGramatura(primeiraGramatura)
      setGramaturaInput(Object.values(gramaturasPorModelo)[0])
      goToNextStep()
    } else if (gramatura && gramatura > 0) {
      goToNextStep()
    }
  }, [temMultiplosModelos, gramaturaMode, modelosDetectados, gramaturasPorModelo, gramatura, setGramatura, goToNextStep])

  const resetGramaturaState = useCallback((): void => {
    setGramaturaInput('')
    setGramaturaMode('same')
    setGramaturasPorModelo({})
  }, [])

  return {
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
