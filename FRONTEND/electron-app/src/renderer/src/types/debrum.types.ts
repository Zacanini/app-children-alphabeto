/** Campos de entrada para o formulário de cálculo de debrum (valores em metros na UI). */
export interface DebrumInput {
  /** Altura da placa em metros. No standalone, fica fixa em 1,15 m. */
  alturaPlacaM: string
  /** Largura da placa em metros */
  larguraPlacaM: string
  /** Largura do viés em metros */
  larguraViesM: string
  /** Comprimento de viés por peça em metros */
  comprimentoViesPecaM: string
  /** Total de peças a produzir */
  totalPecas: string
  /** Gramatura do viés em g/m² (opcional) */
  gramaturaViesGm2: string
  /** ID do risco de corte vinculado (opcional) */
  riskCutId: string
  /** ID da execução de distribuição vinculada (opcional) */
  distributionRunId: string
  /** Observações livres */
  observacoes: string
}

/** Resultado calculado do debrum (client-side ou retornado pelo backend). */
export interface DebrumResultado {
  tirasPorPlaca: number | null
  pecasPorTira: number | null
  pecasPorPlaca: number | null
  /** Float exato: ex. 5.714285... — exibir fracionado e também inteiro sugerido */
  placasNecessarias: number | null
  /** Produção calculada com a quantidade fracionada de placas exibida ao operador. */
  pecasProduzidasExatas: number | null
  /** Produção calculada com a programação inteira sugerida. */
  pecasProduzidasSugeridas: number | null
  /** Gramatura por peça em gramas (null se gramatura não fornecida) */
  gramaturaPorPecaG: number | null
}

/** Resposta da API ao salvar/listar um cálculo de debrum. */
export interface DebrumRunResponse {
  id: number
  altura_placa_m: number
  largura_placa_m: number
  largura_vies_m: number
  comprimento_vies_peca_m: number
  total_pecas: number
  gramatura_vies_g_m2: number | null
  tiras_por_placa: number
  pecas_por_tira: number
  pecas_por_placa: number
  placas_necessarias: number
  pecas_produzidas_exatas: number
  pecas_produzidas_sugeridas: number
  gramatura_por_peca_g: number | null
  risk_cut_id: number | null
  distribution_run_id: number | null
  source_context: string | null
  observacoes: string | null
  created_at: string
}

export interface DebrumHistoricoFiltros {
  riskCutId: string
  distributionRunId: string
  sourceContext: string
  larguraViesMin: string
  larguraViesMax: string
  totalPecasMin: string
  totalPecasMax: string
}

/** Configuração de debrum integrado dentro de um BlocoGramatura. */
export interface DebrumBlocoConfig {
  enabled: boolean
  /** Largura da placa em metros (string do input) */
  larguraPlacaM: string
  /** Largura do viés em metros (string do input) */
  larguraViesM: string
  /** Comprimento de viés por peça em metros (string do input) */
  comprimentoViesPecaM: string
}
