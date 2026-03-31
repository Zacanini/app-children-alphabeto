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
  gramatura_por_tamanho_pagina?: Record<string, number>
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
  // Campos de ajuste
  houve_ajuste?: boolean
  tipo_ajuste?: string
  gramatura_peca_inicial?: number
  gramatura_peca_real?: number
  mensagens?: string[]
  // Novos campos para indicar aproximação
  plano_corte_aproximado?: boolean
  kg_gasto_plano_corte?: number
  // Consumo real por tamanho (calculado via folhas × comprimento × gramatura)
  consumo_real_por_tamanho?: Record<string, number>
  pecas_possiveis_media?: number
  gramatura_real_por_tamanho?: Record<string, number>
  consumo_total_real?: number
  metodo_calculo?: 'gramatura_real' | 'media_global' | 'consumo_folha'
  media_real_gramatura?: number
  tem_pagina_dupla?: boolean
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

/** Item da tabela comparativa Demanda vs Produção */
export interface ComparacaoTamanhoItem {
  tamanho: string
  demandado: number
  produzido: number
  percentualMix: number  // % do total demandado
  diferenca: number      // produzido - demandado
  atendido: boolean      // true se produzido >= demandado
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

// ============================================
// HISTÓRICO TYPES
// ============================================

export interface RiscoDetalhadoHistorico {
  numero_pagina: number
  quantidade_chapas: number
  tamanhos_str: string // Ex: "P (2x), M (1x)"
  producao_str: string // Ex: "P: 10, M: 5"
  kg_utilizado: number
  gramatura_real?: number
  eh_distribuicao_dupla: boolean
}

export interface DistribuicaoHistoricoCreate {
  risco_corte_id: number
  nome_arquivo_risco: string
  kg_disponivel_inicial: number
  perda_tecido: number
  kg_ajustado: number
  kg_gasto: number
  kg_sobrando: number
  total_chapas: number
  viabilidade: boolean
  percentual_utilizacao: number
  demanda_tamanhos: Record<string, number>
  producao_tamanhos: Record<string, number>
  riscos_detalhados: RiscoDetalhadoHistorico[]
  metodo_calculo?: 'gramatura_real' | 'media_global' | 'consumo_folha'
  consumo_total_real?: number
  media_real_gramatura?: number
  tem_pagina_dupla?: boolean
}

export interface DistribuicaoHistoricoResponse {
  id: number
  risco_corte_id: number
  nome_arquivo_risco: string
  kg_disponivel_inicial: number
  perda_tecido: number
  kg_ajustado: number
  kg_gasto: number
  kg_sobrando: number
  total_chapas: number
  viabilidade: boolean
  percentual_utilizacao: number
  demanda_tamanhos: Record<string, number>
  producao_tamanhos: Record<string, number>
  riscos_detalhados: RiscoDetalhadoHistorico[]
  metodo_calculo?: 'gramatura_real' | 'media_global' | 'consumo_folha'
  consumo_total_real?: number
  media_real_gramatura?: number
  tem_pagina_dupla?: boolean
  data_criacao: string
}

export interface DistribuicaoHistoricoListItem {
  id: number
  risco_corte_id: number
  nome_arquivo_risco: string
  kg_disponivel_inicial: number
  kg_gasto: number
  kg_sobrando: number
  total_chapas: number
  viabilidade: boolean
  percentual_utilizacao: number
  data_criacao: string
}
