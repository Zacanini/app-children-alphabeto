/**
 * Contexto para gerenciar estado do wizard de Cálculo de Peso Médio por Peça
 */

/* eslint-disable react-refresh/only-export-components */

import React, { createContext, useContext, useState, ReactNode } from 'react'
import type {
  BlocoGramatura,
  CalculationMode,
  ResultadosPorBloco
} from '../components/calculo-medio-peca/types'
import { criarBlocoGramaturaVazio } from '../components/calculo-medio-peca/types'

// Tipos baseados nos models do backend

/** Representa um par Tamanho/Quantidade em um risco multi-grade */
export interface GradeItem {
  tamanho: string  // Ex: "2", "4", "6", "P", "M", "G", "GG"
  quantidade: number
}

export interface MedidaPagina {
  pagina: number
  pagina_original?: number
  M: string
  modelo_base?: string
  COMPRIMENTO: number
  LARGURA: number
  N: number
  // NOVO: Lista de grades para multi-grade support
  grades?: GradeItem[]
  // Campos legacy para retrocompatibilidade (primeiro item de grades)
  T: string
  P: number
  comprimento_arredondado?: number
  // Flags de distribuição dupla
  tem_distribuicao_dupla?: boolean
  tamanhos_na_pagina?: Record<string, number>
  ntp_original?: string
}

export interface DistribuicaoTamanho {
  tamanho: string
  quantidade: number
  percentual: number
  gramatura_peca?: number  // Gramatura real em g/peça deste tamanho
  comprimento_peca_m?: number
}

export interface DebrumIntegradoCalculo {
  tipo_debrum: 'aberto' | 'ribana' | 'vies'
  altura_placa_m: number
  altura_placa_real_m: number
  largura_placa_m: number
  largura_vies_m: number
  comprimento_vies_peca_m: number
  /** Ausentes para tipo_debrum='vies' (sem gramatura/peso). */
  gramatura_tecido_g_m?: number | null
  gramatura_linear_g_m?: number | null
  gramatura_vies_g_m2?: number | null
  tiras_por_placa: number
  /** null em Ribana (sem peças por tira). */
  pecas_por_tira: number | null
  pecas_por_placa: number
  placas_necessarias: number | null
  placas_para_consumo: number | null
  pecas_produzidas_exatas: number | null
  pecas_produzidas_sugeridas: number | null
  peso_placa_real_g?: number | null
  peso_unitario_tecnico_g?: number | null
  peso_total_placas_g?: number | null
  gramatura_por_peca_g?: number | null
  /** Apenas para tipo_debrum='vies': placas_para_consumo × 2 + 3. */
  metragem_total_vies_m?: number | null
  metragem_por_peca_vies_m?: number | null
  debrum_run_id?: number | null
  /** Nome do debrum (ex: gola, punho); backend envia "Debrum N" como fallback */
  nome?: string | null
  /** Ordem de exibição entre os debruns do mesmo risco */
  display_order?: number
}

export interface CalculoIntermediario {
  calculation_mode?: CalculationMode
  resource_unit?: 'kg' | 'm'
  average_unit?: 'g/peca' | 'm/peca'
  average_piece_consumption?: number
  total_resource_consumption?: number
  margem_final_por_peca?: number
  largura_total_cm: number
  peso_total_kg: number
  quantidade_total_pecas: number
  peso_medio_sem_seguranca: number
  peso_roupa_g_peca?: number
  peso_debrum_g_peca?: number
  peso_medio_final: number
  gramatura_por_tamanho?: Record<string, number>  // {tamanho: g/peça}
  /** @deprecated primeiro item de debruns_integrados (retrocompatibilidade) */
  debrum_integrado?: DebrumIntegradoCalculo | null
  /** Todos os debruns integrados da peça, em ordem de exibição */
  debruns_integrados?: DebrumIntegradoCalculo[]
  paginas_excluidas_lista?: number[]
  paginas_originais_mantidas?: number[]
  total_paginas_original?: number | null
}

export interface RiscoCorteResponse {
  id: number
  nome_arquivo: string
  gramatura_metro: number
  calculation_mode?: CalculationMode
  resource_unit?: 'kg' | 'm'
  average_unit?: 'g/peca' | 'm/peca'
  average_piece_consumption?: number
  total_resource_consumption?: number
  data_criacao: string
  largura_total_cm: number
  peso_total_kg: number
  quantidade_total_pecas: number
  peso_medio_gramas_peca: number
  gramatura_por_tamanho?: Record<string, number>  // {tamanho: g/peça}
  medidas_por_pagina: MedidaPagina[]
  distribuicao_tamanhos: DistribuicaoTamanho[]
  calculos_intermediarios: CalculoIntermediario
  pdf_base64?: string | null
  has_pdf?: boolean
}

export interface RiscoCorteListItem {
  id: number
  nome_arquivo: string
  data_criacao: string
  gramatura_metro: number
  calculation_mode?: CalculationMode
  resource_unit?: 'kg' | 'm'
  average_unit?: 'g/peca' | 'm/peca'
  average_piece_consumption?: number
  quantidade_total_pecas: number
  peso_medio_gramas_peca: number
  has_pdf?: boolean
  /** Preenchidos quando o risco pertence a um conjunto coordenado. */
  risk_cut_set_id?: number | null
  risk_cut_set_name?: string | null
}

// Tipos para múltiplos modelos
export interface ModeloGrupo {
  modelo_base: string
  paginas: number[]
  medidas: MedidaPagina[]
  quantidade_paginas: number
}

export interface ModelosInfo {
  modelos_unicos: string[]
  tem_multiplos_modelos: boolean
  quantidade_modelos: number
  paginas_por_modelo: Record<string, number[]>
  paginas_originais_por_modelo?: Record<string, number[]>
}

export interface RiscoCorteMultiplosItem {
  modelo_base: string
  nome_arquivo_completo: string
  id: number
  calculation_mode?: CalculationMode
  resource_unit?: 'kg' | 'm'
  average_unit?: 'g/peca' | 'm/peca'
  average_piece_consumption?: number
  total_resource_consumption?: number
  peso_medio_gramas_peca: number
  quantidade_total_pecas: number
  quantidade_paginas: number
  distribuicao_tamanhos: DistribuicaoTamanho[]
  calculos_intermediarios: CalculoIntermediario
}

export interface RiscoCorteMultiplosResponse {
  nome_arquivo_original: string
  quantidade_modelos: number
  modelos_processados: string[]
  resultados: RiscoCorteMultiplosItem[]
  resumo: Record<string, unknown>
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

  // NOVOS: Suporte a múltiplos modelos
  modelosInfo: ModelosInfo | null
  setModelosInfo: (info: ModelosInfo | null) => void

  modelosAgrupados: ModeloGrupo[]
  setModelosAgrupados: (grupos: ModeloGrupo[]) => void

  resultadoMultiplos: RiscoCorteMultiplosResponse | null
  setResultadoMultiplos: (resultado: RiscoCorteMultiplosResponse | null) => void

  modeloAtivo: string | null
  setModeloAtivo: (modelo: string | null) => void

  // NOVOS: Suporte a múltiplas cores (Etapa 2 com botão "+ Adicionar Média")
  // Cada bloco vira 1 registro independente em risk_cut.
  blocosGramatura: BlocoGramatura[]
  setBlocosGramatura: React.Dispatch<React.SetStateAction<BlocoGramatura[]>>
  adicionarBlocoGramatura: () => void
  removerBlocoGramatura: (blocoId: string) => void
  atualizarBlocoGramatura: (blocoId: string, patch: Partial<BlocoGramatura>) => void

  resultadosPorBloco: ResultadosPorBloco
  setResultadosPorBloco: React.Dispatch<React.SetStateAction<ResultadosPorBloco>>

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

  // NOVOS: Estados para múltiplos modelos
  const [modelosInfo, setModelosInfo] = useState<ModelosInfo | null>(null)
  const [modelosAgrupados, setModelosAgrupados] = useState<ModeloGrupo[]>([])
  const [resultadoMultiplos, setResultadoMultiplos] = useState<RiscoCorteMultiplosResponse | null>(null)
  const [modeloAtivo, setModeloAtivo] = useState<string | null>(null)

  // NOVOS: Estados para múltiplas cores (blocos de gramatura)
  const [blocosGramatura, setBlocosGramatura] = useState<BlocoGramatura[]>(
    () => [criarBlocoGramaturaVazio()]
  )
  const [resultadosPorBloco, setResultadosPorBloco] = useState<ResultadosPorBloco>({})

  const adicionarBlocoGramatura = (): void => {
    setBlocosGramatura(prev => [...prev, criarBlocoGramaturaVazio()])
  }

  const removerBlocoGramatura = (blocoId: string): void => {
    setBlocosGramatura(prev => {
      // Garante que sempre existe ao menos 1 bloco — UI esconde lixeira se length===1.
      if (prev.length <= 1) return prev
      return prev.filter(b => b.id !== blocoId)
    })
    setResultadosPorBloco(prev => {
      if (!(blocoId in prev)) return prev
      const next = { ...prev }
      delete next[blocoId]
      return next
    })
  }

  const atualizarBlocoGramatura = (
    blocoId: string,
    patch: Partial<BlocoGramatura>
  ): void => {
    setBlocosGramatura(prev =>
      prev.map(b => (b.id === blocoId ? { ...b, ...patch } : b))
    )
  }

  // Reset completo do wizard
  const resetWizard = (): void => {
    setCurrentStep('upload')
    setNomeArquivo('')
    setMedidasPorPagina([])
    setGramatura(null)
    setDistribuicaoTamanhos([])
    setResultado(null)
    // Reset de múltiplos modelos
    setModelosInfo(null)
    setModelosAgrupados([])
    setResultadoMultiplos(null)
    setModeloAtivo(null)
    // Reset de múltiplas cores
    setBlocosGramatura([criarBlocoGramaturaVazio()])
    setResultadosPorBloco({})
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
        // Novos estados para múltiplos modelos
        modelosInfo,
        setModelosInfo,
        modelosAgrupados,
        setModelosAgrupados,
        resultadoMultiplos,
        setResultadoMultiplos,
        modeloAtivo,
        setModeloAtivo,
        // Múltiplas cores
        blocosGramatura,
        setBlocosGramatura,
        adicionarBlocoGramatura,
        removerBlocoGramatura,
        atualizarBlocoGramatura,
        resultadosPorBloco,
        setResultadosPorBloco,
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
