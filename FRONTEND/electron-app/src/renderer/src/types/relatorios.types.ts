export interface RelatorioTotaisPeriodo {
  kg_gasto_total: number
  m_gasto_total: number
  debrum_kg_total: number
  distribution_run_kg_count: number
  distribution_run_m_count: number
  debrum_run_count: number
}

export interface RelatorioConsumoTecidoItem {
  fabric_name_display: string
  fabric_name_normalized: string
  calculation_mode: 'weight' | 'length'
  used_total: number
  distribution_run_count: number
  last_created_at: string
}

export interface RelatorioLancamento {
  origem: 'distribuicao' | 'debrum'
  origem_id: number
  file_name: string
  fabric_name: string | null
  calculation_mode: string
  quantidade: number
  created_at: string
}

export interface RelatorioConsumoPeriodoResponse {
  data_inicio: string | null
  data_fim: string | null
  totais: RelatorioTotaisPeriodo
  consumo_por_tecido: RelatorioConsumoTecidoItem[]
  lancamentos: RelatorioLancamento[]
}
