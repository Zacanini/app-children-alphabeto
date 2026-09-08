/**
 * Tipos TypeScript para o módulo de Distribuição de Tecido
 */

export type CalculationMode = 'weight' | 'length'
export type ResourceUnit = 'kg' | 'm'
export type AverageUnit = 'g/peca' | 'm/peca'

// ============================================
// REQUEST TYPES
// ============================================

export interface DistribuicaoRequest {
  risco_corte_id: number
  /** Omitido quando recurso_ilimitado = true. */
  kg_disponivel?: number
  /** Produção à vontade: ignora limite de material e rolos. */
  recurso_ilimitado?: boolean
  calculation_mode?: CalculationMode
  demanda_tamanhos: Record<string, number> // Ex: { "2": 100, "4": 150, "6": 120 }
  incluir_redistribuicao_sobra?: boolean
}

export interface DistribuicaoMultiplaItemRequest {
  nome: string
  /** Omitido quando recurso_ilimitado = true. */
  kg_disponivel?: number
  /** Produção à vontade: ignora limite de material e rolos. */
  recurso_ilimitado?: boolean
  calculation_mode?: CalculationMode
  demanda_tamanhos: Record<string, number>
}

export interface DistribuicaoMultiplaRequest {
  risco_corte_id: number
  distribuicoes: DistribuicaoMultiplaItemRequest[]
  incluir_redistribuicao_sobra?: boolean
}

// ============================================
// RESPONSE TYPES
// ============================================

export interface RiscoUtilizado {
  calculation_mode?: CalculationMode
  resource_unit?: ResourceUnit
  numero_pagina: number
  tamanhos_na_pagina: Record<string, number> // Ex: { "2": 1, "4": 2 }
  eh_distribuicao_dupla: boolean
  quantidade_chapas: number
  distribuicao_produzida: Record<string, number> // Ex: { "2": 10, "4": 20 }
  kg_utilizado: number
  gramatura_real: number
  gramatura_por_tamanho_pagina?: Record<string, number>
  largura?: number
  comprimento?: number
}

export interface DistribuicaoResumoConsolidado {
  calculation_mode?: CalculationMode
  resource_unit?: ResourceUnit
  producao_total: Record<string, number>
  producao_plano_corte_total: Record<string, number>
  kg_gasto_total: number
  kg_sobrando_total: number
  total_chapas_total: number
  percentual_utilizacao_total: number
}

export interface DistribuicaoVariante {
  calculation_mode?: CalculationMode
  resource_unit?: ResourceUnit
  average_unit?: AverageUnit
  variant_kind: 'base' | 'surplus'
  display_order: number
  title: string
  description?: string | null
  source_variant_kind?: 'base' | 'surplus' | null
  viavel: boolean
  /** Produção à vontade: campos de disponível/sobra/aproveitamento não se aplicam. */
  recurso_ilimitado?: boolean
  kg_disponivel_inicial: number
  perda_tecido: number
  kg_ajustado: number
  kg_gasto: number
  kg_sobrando: number
  distribuicao_final: Record<string, number>
  producao_plano_corte: Record<string, number>
  demanda_original: Record<string, number>
  riscos_utilizados: RiscoUtilizado[]
  total_chapas: number
  houve_ajuste?: boolean
  tipo_ajuste?: string | null
  gramatura_peca_inicial?: number | null
  gramatura_peca_real?: number | null
  mensagens?: string[]
  plano_corte_aproximado?: boolean
  kg_gasto_plano_corte?: number | null
  consumo_real_por_tamanho?: Record<string, number> | null
  pecas_possiveis_media?: number | null
  gramatura_real_por_tamanho?: Record<string, number> | null
  consumo_total_real?: number | null
  metodo_calculo?: 'gramatura_real' | 'media_global' | 'consumo_folha'
  media_real_gramatura?: number | null
  tem_pagina_dupla?: boolean | null
}

export interface DistribuicaoResponse {
  calculation_mode?: CalculationMode
  resource_unit?: ResourceUnit
  average_unit?: AverageUnit
  available_resource_initial?: number
  adjusted_resource?: number
  used_resource?: number
  remaining_resource?: number
  average_piece_consumption?: number
  viavel: boolean
  /** Produção à vontade: campos de disponível/sobra/aproveitamento não se aplicam. */
  recurso_ilimitado?: boolean
  kg_disponivel_inicial: number
  perda_tecido: number
  kg_ajustado: number
  kg_gasto: number
  kg_sobrando: number
  distribuicao_final: Record<string, number>
  producao_plano_corte: Record<string, number>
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
  selected_strategy?: 'base_only' | 'base_plus_surplus'
  has_surplus_variant?: boolean
  variantes?: DistribuicaoVariante[]
  consolidado_final?: DistribuicaoResumoConsolidado | null
}

export interface DistribuicaoMultiplaItemResponse {
  nome: string
  resultado: DistribuicaoResponse
}

export interface DistribuicaoMultiplaResponse {
  risco_corte_id: number
  resultados: DistribuicaoMultiplaItemResponse[]
  quantidade: number
}

// ============================================
// UI STATE TYPES
// ============================================

export interface RiscoCorteOption {
  id: number
  nome: string
  calculation_mode?: CalculationMode
  resource_unit?: ResourceUnit
  average_unit?: AverageUnit
  average_piece_consumption?: number
  gramatura_metro: number
  peso_medio_gramas_peca: number
  paginas_count: number
  tem_distribuicao_dupla: boolean
}

export interface BlocoDistribuicao {
  id: string
  nome: string
  nomeTecido: string
  kgDisponivel: string
  rollQuantity: string
  /**
   * Produção à vontade: o tecido é ilimitado, então metragem/kg e rolos são
   * ignorados e o cálculo só apura o consumo da grade completa.
   */
  recursoIlimitado: boolean
  demandaTamanhos: Record<string, string>
}

export type ResultadosDistribuicaoPorBloco = Record<string, DistribuicaoResponse>

export interface DemandaTamanho {
  tamanho: string
  quantidade: number
}

/** Item da tabela comparativa Demanda vs Produção */
export interface ComparacaoTamanhoItem {
  tamanho: string
  demandado: number
  possivel: number
  planoCorte: number
  percentualMix: number  // % do total demandado
  diferenca: number      // planoCorte - demandado
  possivelAtende: boolean
  planoAtende: boolean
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
  calculation_mode?: CalculationMode
  resource_unit?: ResourceUnit
  numero_pagina: number
  quantidade_chapas: number
  tamanhos_str: string // Ex: "P (2x), M (1x)"
  producao_str: string // Ex: "P: 10, M: 5"
  kg_utilizado: number
  gramatura_real?: number
  eh_distribuicao_dupla: boolean
}

export interface DistribuicaoHistoricoCreate {
  calculation_mode?: CalculationMode
  resource_unit?: ResourceUnit
  average_unit?: AverageUnit
  risco_corte_id: number
  nome_arquivo_risco: string
  kg_disponivel_inicial: number
  perda_tecido: number
  kg_ajustado: number
  kg_gasto: number
  kg_sobrando: number
  total_chapas: number
  viabilidade: boolean
  /** null em produção à vontade: sem limite informado não há aproveitamento. */
  percentual_utilizacao: number | null
  recurso_ilimitado?: boolean
  demanda_tamanhos: Record<string, number>
  producao_tamanhos: Record<string, number>
  producao_plano_corte_tamanhos?: Record<string, number>
  riscos_detalhados: RiscoDetalhadoHistorico[]
  metodo_calculo?: 'gramatura_real' | 'media_global' | 'consumo_folha'
  consumo_total_real?: number
  media_real_gramatura?: number
  tem_pagina_dupla?: boolean
  selected_strategy?: 'base_only' | 'base_plus_surplus'
  has_surplus_variant?: boolean
  variantes?: DistribuicaoVariante[]
  consolidado_final?: DistribuicaoResumoConsolidado | null
  color_name?: string
  fabric_name?: string
  group_id?: string
  /** Preenchido quando a execucao faz parte de um conjunto coordenado. */
  risk_cut_set_id?: number | null
}

export interface DistribuicaoHistoricoResponse {
  calculation_mode?: CalculationMode
  resource_unit?: ResourceUnit
  average_unit?: AverageUnit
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
  /** null em produção à vontade: sem limite informado não há aproveitamento. */
  percentual_utilizacao: number | null
  recurso_ilimitado?: boolean
  demanda_tamanhos: Record<string, number>
  producao_tamanhos: Record<string, number>
  producao_plano_corte_tamanhos?: Record<string, number>
  riscos_detalhados: RiscoDetalhadoHistorico[]
  metodo_calculo?: 'gramatura_real' | 'media_global' | 'consumo_folha'
  consumo_total_real?: number
  media_real_gramatura?: number
  tem_pagina_dupla?: boolean
  selected_strategy?: 'base_only' | 'base_plus_surplus'
  has_surplus_variant?: boolean
  variantes?: DistribuicaoVariante[]
  consolidado_final?: DistribuicaoResumoConsolidado | null
  color_name?: string
  fabric_name?: string
  group_id?: string
  /** Preenchido quando a execucao faz parte de um conjunto coordenado. */
  risk_cut_set_id?: number | null
  data_criacao: string
}

export interface DistribuicaoHistoricoListItem {
  calculation_mode?: CalculationMode
  resource_unit?: ResourceUnit
  id: number
  risco_corte_id: number
  nome_arquivo_risco: string
  kg_disponivel_inicial: number
  kg_gasto: number
  kg_sobrando: number
  total_chapas: number
  viabilidade: boolean
  /** null em produção à vontade: sem limite informado não há aproveitamento. */
  percentual_utilizacao: number | null
  recurso_ilimitado?: boolean
  selected_strategy?: 'base_only' | 'base_plus_surplus'
  has_surplus_variant?: boolean
  color_name?: string
  fabric_name?: string
  group_id?: string
  /** Preenchido quando a execucao faz parte de um conjunto coordenado. */
  risk_cut_set_id?: number | null
  data_criacao: string
}

export function gerarIdDistribuicaoLocal(): string {
  return `d_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

export function criarDemandaTamanhosVazia(tamanhos: string[]): Record<string, string> {
  return Object.fromEntries(tamanhos.map((tamanho) => [tamanho, '0']))
}

export function normalizarDemandaTamanhos(
  tamanhos: string[],
  atual: Record<string, string> = {}
): Record<string, string> {
  return Object.fromEntries(tamanhos.map((tamanho) => [tamanho, atual[tamanho] ?? '0']))
}

export function criarBlocoDistribuicaoVazio(tamanhos: string[] = []): BlocoDistribuicao {
  return {
    id: gerarIdDistribuicaoLocal(),
    nome: '',
    nomeTecido: '',
    kgDisponivel: '',
    rollQuantity: '1',
    recursoIlimitado: false,
    demandaTamanhos: criarDemandaTamanhosVazia(tamanhos)
  }
}

// ============================================
// CONJUNTO COORDENADO
// ============================================
// N referências dividindo o MESMO tecido/malha. Cada referência mantém a média
// dela; o conjunto só amarra quem divide o pool de material.

export interface ConjuntoCoordenadoItem {
  risk_cut_id: number
  display_order: number
  nome_arquivo: string
  quantidade_total_pecas: number
  peso_medio_gramas_peca: number
  average_unit?: AverageUnit
}

export interface ConjuntoCoordenado {
  id: number
  nome: string
  data_criacao: string
  calculation_mode: CalculationMode
  resource_unit: ResourceUnit
  gramatura_metro: number
  quantidade_referencias: number
  referencias: ConjuntoCoordenadoItem[]
}

export interface ConjuntoCoordenadoCreate {
  nome: string
  risk_cut_ids: number[]
}

export interface DistribuicaoCoordenadaRequest {
  risk_cut_set_id: number
  /** Material do conjunto INTEIRO, já líquido de tara (descontada uma vez só). */
  kg_disponivel: number
  /** Grade desejada por referência: { risco_corte_id: { tamanho: qtd } } */
  demandas: Record<number, Record<string, number>>
}

export interface ReferenciaCoordenada {
  risco_corte_id: number
  nome_risco: string
  display_order: number
  fatia_recebida: number
  /** Custo real da grade cheia desta referência — a base do rateio. */
  consumo_grade_cheia: number
  /** Quanto esta referência pesa no consumo total do conjunto (%). */
  percentual_do_conjunto: number
  fechou_grade: boolean
  resultado: DistribuicaoResponse
}

export interface DistribuicaoCoordenadaResponse {
  risk_cut_set_id: number
  nome_conjunto: string
  calculation_mode: CalculationMode
  resource_unit: ResourceUnit
  average_unit: AverageUnit
  disponivel_ajustado: number
  /** Informativo: a conta pela média, que o operador confere na mão. */
  consumo_estimado_pela_media: number
  /** É este que decide se o conjunto cabe. */
  consumo_real_medido: number
  estimativa_divergiu: boolean
  consumo_total: number
  sobrando: number
  coube_direto: boolean
  /** 0 = coube direto (sem rateio); 1 = o material foi rateado. */
  total_rodadas: number
  total_chapas: number
  percentual_utilizacao: number
  referencias: ReferenciaCoordenada[]
  mensagens: string[]
  data_calculo: string
}
