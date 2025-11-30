/**
 * Contexto para gerenciar estado do wizard de Cálculo de Peso Médio por Peça
 */

import React, { createContext, useContext, useState, ReactNode } from 'react'

// Tipos baseados nos models do backend
export interface MedidaPagina {
  pagina: number
  M: string
  COMPRIMENTO: number
  LARGURA: number
  N: number
  T: string
  P: number
  largura_arredondada?: number
}

export interface DistribuicaoTamanho {
  tamanho: string
  quantidade: number
  percentual: number
}

export interface CalculoIntermediario {
  largura_total_cm: number
  peso_total_kg: number
  quantidade_total_pecas: number
  peso_medio_sem_seguranca: number
  peso_medio_final: number
}

export interface RiscoCorteResponse {
  id: number
  nome_arquivo: string
  gramatura_metro: number
  data_criacao: string
  largura_total_cm: number
  peso_total_kg: number
  quantidade_total_pecas: number
  peso_medio_gramas_peca: number
  medidas_por_pagina: MedidaPagina[]
  distribuicao_tamanhos: DistribuicaoTamanho[]
  calculos_intermediarios: CalculoIntermediario
}

export interface RiscoCorteListItem {
  id: number
  nome_arquivo: string
  data_criacao: string
  gramatura_metro: number
  quantidade_total_pecas: number
  peso_medio_gramas_peca: number
}

// Estados do wizard (4 etapas)
export type WizardStep = 'upload' | 'gramatura' | 'revisao' | 'resultado'

interface RiscoCorteContextType {
  // Estado do wizard
  currentStep: WizardStep
  setCurrentStep: (step: WizardStep) => void
  
  // Dados coletados durante o wizard
  nomeArquivo: string
  setNomeArquivo: (nome: string) => void
  
  medidasPorPagina: MedidaPagina[]
  setMedidasPorPagina: (medidas: MedidaPagina[]) => void
  
  gramatura: number | null
  setGramatura: (gramatura: number | null) => void
  
  distribuicaoTamanhos: DistribuicaoTamanho[]
  setDistribuicaoTamanhos: (distribuicao: DistribuicaoTamanho[]) => void
  
  // Resultado do cálculo
  resultado: RiscoCorteResponse | null
  setResultado: (resultado: RiscoCorteResponse | null) => void
  
  // Histórico
  historico: RiscoCorteListItem[]
  setHistorico: (historico: RiscoCorteListItem[]) => void
  
  // Reset completo
  resetWizard: () => void
  
  // Navegação entre etapas
  goToNextStep: () => void
  goToPreviousStep: () => void
  canGoNext: boolean
  canGoPrevious: boolean
}

const RiscoCorteContext = createContext<RiscoCorteContextType | undefined>(undefined)

const STEP_ORDER: WizardStep[] = ['upload', 'gramatura', 'revisao', 'resultado']

export function RiscoCorteProvider({ children }: { children: ReactNode }): React.JSX.Element {
  // Estado do wizard
  const [currentStep, setCurrentStep] = useState<WizardStep>('upload')
  
  // Dados do wizard
  const [nomeArquivo, setNomeArquivo] = useState<string>('')
  const [medidasPorPagina, setMedidasPorPagina] = useState<MedidaPagina[]>([])
  const [gramatura, setGramatura] = useState<number | null>(null)
  const [distribuicaoTamanhos, setDistribuicaoTamanhos] = useState<DistribuicaoTamanho[]>([])
  const [resultado, setResultado] = useState<RiscoCorteResponse | null>(null)
  const [historico, setHistorico] = useState<RiscoCorteListItem[]>([])
  
  // Reset completo do wizard
  const resetWizard = (): void => {
    setCurrentStep('upload')
    setNomeArquivo('')
    setMedidasPorPagina([])
    setGramatura(null)
    setDistribuicaoTamanhos([])
    setResultado(null)
  }
  
  // Navegação
  const goToNextStep = (): void => {
    const currentIndex = STEP_ORDER.indexOf(currentStep)
    if (currentIndex < STEP_ORDER.length - 1) {
      setCurrentStep(STEP_ORDER[currentIndex + 1])
    }
  }
  
  const goToPreviousStep = (): void => {
    const currentIndex = STEP_ORDER.indexOf(currentStep)
    if (currentIndex > 0) {
      setCurrentStep(STEP_ORDER[currentIndex - 1])
    }
  }
  
  // Validação de navegação
  const canGoNext = (): boolean => {
    switch (currentStep) {
      case 'upload':
        return medidasPorPagina.length > 0 && nomeArquivo.length > 0
      case 'gramatura':
        return gramatura !== null && gramatura > 0
      case 'revisao':
        return true // Sempre pode avançar para resultado após revisão
      case 'resultado':
        return false // Última etapa
      default:
        return false
    }
  }
  
  const canGoPrevious = (): boolean => {
    return currentStep !== 'upload' && currentStep !== 'resultado'
  }
  
  return (
    <RiscoCorteContext.Provider
      value={{
        currentStep,
        setCurrentStep,
        nomeArquivo,
        setNomeArquivo,
        medidasPorPagina,
        setMedidasPorPagina,
        gramatura,
        setGramatura,
        distribuicaoTamanhos,
        setDistribuicaoTamanhos,
        resultado,
        setResultado,
        historico,
        setHistorico,
        resetWizard,
        goToNextStep,
        goToPreviousStep,
        canGoNext: canGoNext(),
        canGoPrevious: canGoPrevious()
      }}
    >
      {children}
    </RiscoCorteContext.Provider>
  )
}

export function useRiscoCorte(): RiscoCorteContextType {
  const context = useContext(RiscoCorteContext)
  if (!context) {
    throw new Error('useRiscoCorte deve ser usado dentro de um RiscoCorteProvider')
  }
  return context
}
