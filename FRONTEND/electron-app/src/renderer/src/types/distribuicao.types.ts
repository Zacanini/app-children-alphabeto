/**
 * Tipos TypeScript para o módulo de Distribuição de Tecido
 */

// ============================================
// REQUEST TYPES
// ============================================

export interface DistribuicaoRequest {
  risco_corte_id: number
  kg_disponivel: number
  demanda_tamanhos: Record<string, number> // Ex: { "2": 100, "4": 150, "6": 120 }
}

// ============================================
// RESPONSE TYPES
// ============================================

export interface RiscoUtilizado {
  numero_pagina: number
  tamanhos_na_pagina: Record<string, number> // Ex: { "2": 1, "4": 2 }
  eh_distribuicao_dupla: boolean
  quantidade_chapas: number
  distribuicao_produzida: Record<string, number> // Ex: { "2": 10, "4": 20 }
  kg_utilizado: number
  gramatura_real: number
}

export interface DistribuicaoResponse {
  viavel: boolean
  kg_disponivel_inicial: number
  perda_tecido: number
  kg_ajustado: number
  kg_gasto: number
  kg_sobrando: number
  distribuicao_final: Record<string, number>
  riscos_utilizados: RiscoUtilizado[]
  demanda_original: Record<string, number>
  total_chapas: number
  risco_corte_id: number
  nome_risco?: string
  gramatura_metro?: number
}

// ============================================
// UI STATE TYPES
// ============================================

export interface RiscoCorteOption {
  id: number
  nome: string
  gramatura_metro: number
  paginas_count: number
  tem_distribuicao_dupla: boolean
}

export interface DemandaTamanho {
  tamanho: string
  quantidade: number
}

// ============================================
// WIZARD STEP TYPES
// ============================================

export type DistribuicaoStep = 'selecao-risco' | 'entrada-dados' | 'resultado'

export interface DistribuicaoWizardState {
  currentStep: DistribuicaoStep
  riscoSelecionado: RiscoCorteOption | null
  kgDisponivel: number
  demandaTamanhos: Record<string, number>
  resultado: DistribuicaoResponse | null
  isCalculating: boolean
  errorMessage: string
}
