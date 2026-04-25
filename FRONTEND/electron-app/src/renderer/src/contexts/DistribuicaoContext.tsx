/**
 * Contexto para gerenciar estado do wizard de Distribuição de Tecido.
 * A Etapa 1 agora trabalha com múltiplos blocos independentes por cor.
 */

import React, { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import type {
  BlocoDistribuicao,
  DistribuicaoStep,
  ResultadosDistribuicaoPorBloco,
  RiscoCorteOption,
} from '../types/distribuicao.types'
import {
  criarBlocoDistribuicaoVazio,
  normalizarDemandaTamanhos,
} from '../types/distribuicao.types'

interface DistribuicaoContextType {
  currentStep: DistribuicaoStep
  setCurrentStep: (step: DistribuicaoStep) => void

  riscosDisponiveis: RiscoCorteOption[]
  setRiscosDisponiveis: (riscos: RiscoCorteOption[]) => void

  riscoSelecionado: RiscoCorteOption | null
  setRiscoSelecionado: (risco: RiscoCorteOption | null) => void

  tamanhos: string[]
  setTamanhos: (tamanhos: string[]) => void

  blocosDistribuicao: BlocoDistribuicao[]
  setBlocosDistribuicao: React.Dispatch<React.SetStateAction<BlocoDistribuicao[]>>
  adicionarBlocoDistribuicao: () => void
  removerBlocoDistribuicao: (id: string) => void
  atualizarBlocoDistribuicao: (id: string, patch: Partial<BlocoDistribuicao>) => void

  resultadosDistribuicaoPorBloco: ResultadosDistribuicaoPorBloco
  setResultadosDistribuicaoPorBloco: React.Dispatch<React.SetStateAction<ResultadosDistribuicaoPorBloco>>

  activeBlocoId: string
  setActiveBlocoId: (id: string) => void

  taraCalculadaPorBloco: Record<string, number>
  setTaraCalculadaPorBloco: React.Dispatch<React.SetStateAction<Record<string, number>>>

  isCalculating: boolean
  setIsCalculating: (v: boolean) => void

  isSaving: boolean
  setIsSaving: (v: boolean) => void

  errorMessage: string
  setErrorMessage: (msg: string) => void

  successMessage: string
  setSuccessMessage: (msg: string) => void

  showHelp: boolean
  setShowHelp: (v: boolean) => void

  isRedistributingSurplus: boolean
  setIsRedistributingSurplus: (v: boolean) => void

  resetWizard: () => void
}

const DistribuicaoContext = createContext<DistribuicaoContextType | undefined>(undefined)

export function DistribuicaoProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [currentStep, setCurrentStep] = useState<DistribuicaoStep>('selecao-risco')
  const [riscosDisponiveis, setRiscosDisponiveis] = useState<RiscoCorteOption[]>([])
  const [riscoSelecionado, setRiscoSelecionado] = useState<RiscoCorteOption | null>(null)
  const [tamanhos, setTamanhos] = useState<string[]>([])
  const [blocosDistribuicao, setBlocosDistribuicao] = useState<BlocoDistribuicao[]>([
    criarBlocoDistribuicaoVazio([])
  ])
  const [resultadosDistribuicaoPorBloco, setResultadosDistribuicaoPorBloco] = useState<ResultadosDistribuicaoPorBloco>({})
  const [activeBlocoId, setActiveBlocoId] = useState('')
  const [taraCalculadaPorBloco, setTaraCalculadaPorBloco] = useState<Record<string, number>>({})
  const [isCalculating, setIsCalculating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [showHelp, setShowHelp] = useState(false)
  const [isRedistributingSurplus, setIsRedistributingSurplus] = useState(false)

  useEffect(() => {
    if (tamanhos.length === 0) {
      return
    }

    setBlocosDistribuicao((prev) => prev.map((bloco) => ({
      ...bloco,
      demandaTamanhos: normalizarDemandaTamanhos(tamanhos, bloco.demandaTamanhos)
    })))
  }, [tamanhos])

  useEffect(() => {
    if (blocosDistribuicao.length === 0) {
      return
    }

    if (!activeBlocoId || !blocosDistribuicao.some((bloco) => bloco.id === activeBlocoId)) {
      setActiveBlocoId(blocosDistribuicao[0].id)
    }
  }, [activeBlocoId, blocosDistribuicao])

  const adicionarBlocoDistribuicao = useCallback(() => {
    const novoBloco = criarBlocoDistribuicaoVazio(tamanhos)
    setBlocosDistribuicao((prev) => [...prev, novoBloco])
  }, [tamanhos])

  const removerBlocoDistribuicao = useCallback((id: string) => {
    setBlocosDistribuicao((prev) => {
      if (prev.length <= 1) {
        return prev
      }

      return prev.filter((bloco) => bloco.id !== id)
    })

    setResultadosDistribuicaoPorBloco((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })

    setTaraCalculadaPorBloco((prev) => {
      const next = { ...prev }
      delete next[id]
      return next
    })
  }, [])

  const atualizarBlocoDistribuicao = useCallback((id: string, patch: Partial<BlocoDistribuicao>) => {
    setBlocosDistribuicao((prev) => prev.map((bloco) => (
      bloco.id === id
        ? { ...bloco, ...patch }
        : bloco
    )))
  }, [])

  const resetWizard = (): void => {
    setCurrentStep('selecao-risco')
    setRiscoSelecionado(null)
    setTamanhos([])
    setBlocosDistribuicao([criarBlocoDistribuicaoVazio([])])
    setResultadosDistribuicaoPorBloco({})
    setActiveBlocoId('')
    setTaraCalculadaPorBloco({})
    setErrorMessage('')
    setSuccessMessage('')
    setIsRedistributingSurplus(false)
  }

  return (
    <DistribuicaoContext.Provider
      value={{
        currentStep,
        setCurrentStep,
        riscosDisponiveis,
        setRiscosDisponiveis,
        riscoSelecionado,
        setRiscoSelecionado,
        tamanhos,
        setTamanhos,
        blocosDistribuicao,
        setBlocosDistribuicao,
        adicionarBlocoDistribuicao,
        removerBlocoDistribuicao,
        atualizarBlocoDistribuicao,
        resultadosDistribuicaoPorBloco,
        setResultadosDistribuicaoPorBloco,
        activeBlocoId,
        setActiveBlocoId,
        taraCalculadaPorBloco,
        setTaraCalculadaPorBloco,
        isCalculating,
        setIsCalculating,
        isSaving,
        setIsSaving,
        errorMessage,
        setErrorMessage,
        successMessage,
        setSuccessMessage,
        showHelp,
        setShowHelp,
        isRedistributingSurplus,
        setIsRedistributingSurplus,
        resetWizard,
      }}
    >
      {children}
    </DistribuicaoContext.Provider>
  )
}

export function useDistribuicao(): DistribuicaoContextType {
  const context = useContext(DistribuicaoContext)
  if (!context) {
    throw new Error('useDistribuicao deve ser usado dentro de um DistribuicaoProvider')
  }
  return context
}
