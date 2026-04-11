/**
 * Contexto para gerenciar estado do wizard de Distribuição de Tecido.
 * Segue o mesmo padrão do RiscoCorteContext para persistir estado ao trocar de view.
 */

import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react'
import type {
  RiscoCorteOption,
  DistribuicaoResponse,
  DistribuicaoStep
} from '../types/distribuicao.types'

interface DistribuicaoContextType {
  // Estado do wizard
  currentStep: DistribuicaoStep
  setCurrentStep: (step: DistribuicaoStep) => void

  // Dados do formulário
  riscosDisponiveis: RiscoCorteOption[]
  setRiscosDisponiveis: (riscos: RiscoCorteOption[]) => void

  riscoSelecionado: RiscoCorteOption | null
  setRiscoSelecionado: (risco: RiscoCorteOption | null) => void

  kgDisponivel: string
  setKgDisponivel: (kg: string) => void

  rollQuantity: string
  setRollQuantity: (qty: string) => void

  demandaTamanhos: Record<string, string>
  setDemandaTamanhos: React.Dispatch<React.SetStateAction<Record<string, string>>>

  tamanhos: string[]
  setTamanhos: (tamanhos: string[]) => void

  // Resultado e estados de UI
  resultado: DistribuicaoResponse | null
  setResultado: (resultado: DistribuicaoResponse | null) => void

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

  kgTouched: boolean
  setKgTouched: (v: boolean) => void

  rollTouched: boolean
  setRollTouched: (v: boolean) => void

  isRedistributingSurplus: boolean
  setIsRedistributingSurplus: (v: boolean) => void

  activeVariantIndex: number
  setActiveVariantIndex: (idx: number) => void

  taraCalculada: number
  setTaraCalculada: (v: number) => void

  collapsedSections: Record<string, boolean>
  setCollapsedSections: React.Dispatch<React.SetStateAction<Record<string, boolean>>>

  toggleSection: (key: string) => void

  // Reset completo
  resetWizard: () => void
}

const DistribuicaoContext = createContext<DistribuicaoContextType | undefined>(undefined)

export function DistribuicaoProvider({ children }: { children: ReactNode }): React.JSX.Element {
  // Estado do wizard
  const [currentStep, setCurrentStep] = useState<DistribuicaoStep>('selecao-risco')

  // Dados do formulário
  const [riscosDisponiveis, setRiscosDisponiveis] = useState<RiscoCorteOption[]>([])
  const [riscoSelecionado, setRiscoSelecionado] = useState<RiscoCorteOption | null>(null)
  const [kgDisponivel, setKgDisponivel] = useState<string>('')
  const [rollQuantity, setRollQuantity] = useState<string>('1')
  const [demandaTamanhos, setDemandaTamanhos] = useState<Record<string, string>>({})
  const [tamanhos, setTamanhos] = useState<string[]>([])

  // Resultado e estados de UI
  const [resultado, setResultado] = useState<DistribuicaoResponse | null>(null)
  const [isCalculating, setIsCalculating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [showHelp, setShowHelp] = useState(false)
  const [kgTouched, setKgTouched] = useState(false)
  const [rollTouched, setRollTouched] = useState(false)
  const [isRedistributingSurplus, setIsRedistributingSurplus] = useState(false)
  const [activeVariantIndex, setActiveVariantIndex] = useState(0)
  const [taraCalculada, setTaraCalculada] = useState(0)
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({
    consumoDetalhe: true,
    planoCorte: true,
  })

  const toggleSection = useCallback((key: string) => {
    setCollapsedSections(prev => ({ ...prev, [key]: !prev[key] }))
  }, [])

  const resetWizard = (): void => {
    setCurrentStep('selecao-risco')
    setRiscoSelecionado(null)
    setKgDisponivel('')
    setRollQuantity('1')
    setDemandaTamanhos({})
    setTamanhos([])
    setResultado(null)
    setErrorMessage('')
    setSuccessMessage('')
    setKgTouched(false)
    setRollTouched(false)
    setIsRedistributingSurplus(false)
    setActiveVariantIndex(0)
    setTaraCalculada(0)
    setCollapsedSections({ consumoDetalhe: true, planoCorte: true })
  }

  return (
    <DistribuicaoContext.Provider
      value={{
        currentStep, setCurrentStep,
        riscosDisponiveis, setRiscosDisponiveis,
        riscoSelecionado, setRiscoSelecionado,
        kgDisponivel, setKgDisponivel,
        rollQuantity, setRollQuantity,
        demandaTamanhos, setDemandaTamanhos,
        tamanhos, setTamanhos,
        resultado, setResultado,
        isCalculating, setIsCalculating,
        isSaving, setIsSaving,
        errorMessage, setErrorMessage,
        successMessage, setSuccessMessage,
        showHelp, setShowHelp,
        kgTouched, setKgTouched,
        rollTouched, setRollTouched,
        isRedistributingSurplus, setIsRedistributingSurplus,
        activeVariantIndex, setActiveVariantIndex,
        taraCalculada, setTaraCalculada,
        collapsedSections, setCollapsedSections,
        toggleSection,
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
