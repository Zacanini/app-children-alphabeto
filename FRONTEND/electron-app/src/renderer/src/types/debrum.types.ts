/**
 * Tipo de corte: 'aberto' (tecido aberto, costura circular), 'ribana' (tubular
 * sem costura), 'vies' (corte enviesado) ou 'fio_reto' (tiras no sentido do
 * fio). Viés e fio reto não calculam peso — consomem tecido por metro.
 *
 * No viés, `larguraPlacaM`/`largura_placa_m` armazena o COMPRIMENTO DA PLACA
 * ENVIESADA e `comprimentoViesPecaM` o comprimento de viés por peça.
 *
 * No fio reto a semântica dos campos muda: `alturaPlacaM` carrega a LARGURA
 * TOTAL DO TECIDO (o divisor das tiras, ex.: 1,60), `pecasPorTira` é ENTRADA
 * do operador e `larguraPlacaM` é o COMPRIMENTO DA PLACA — derivado dela
 * (peças por tira × comprimento da tira), sem a margem de segurança.
 */
export type TipoDebrum = 'aberto' | 'ribana' | 'vies' | 'fio_reto'

/** Tipos de corte do domínio "Viés" da tela (o modo Debrum cobre os demais). */
export const TIPOS_VIES: readonly TipoDebrum[] = ['vies', 'fio_reto']

/** Campos de entrada para o formulário de cálculo de debrum (valores em metros na UI). */
export interface DebrumInput {
  /** Tipo de debrum selecionado no toggle. */
  tipoDebrum: TipoDebrum
  /**
   * Altura da placa em metros. Fica fixa em 1,15 m, exceto no fio reto, onde o
   * campo vira a largura do tecido (editável, varia por rolo).
   */
  alturaPlacaM: string
  /** Largura da placa em metros. Não usado no fio reto (lá é derivado). */
  larguraPlacaM: string
  /** Largura do viés em metros (no fio reto, a largura da tira) */
  larguraViesM: string
  /** Comprimento de viés por peça em metros (no fio reto, o comprimento da tira) */
  comprimentoViesPecaM: string
  /**
   * Só no fio reto: quantas peças o operador quer tirar de cada tira. É dela
   * que sai o comprimento da placa. Nos demais tipos o valor é calculado.
   */
  pecasPorTira: string
  /** Total de peças a produzir */
  totalPecas: string
  /** Gramatura linear do viés em g/m ou kg/m (opcional) */
  gramaturaLinearGM: string
  /** ID do risco de corte vinculado (opcional) */
  riskCutId: string
  /** ID da execução de distribuição vinculada (opcional) */
  distributionRunId: string
  /** Observações livres */
  observacoes: string
}

/** Resultado calculado do debrum (client-side ou retornado pelo backend). */
export interface DebrumResultado {
  tipoDebrum: TipoDebrum
  alturaPlacaRealM: number
  tirasPorPlaca: number | null
  /** None/null em Ribana (sem peças por tira). */
  pecasPorTira: number | null
  pecasPorPlaca: number | null
  /** Float exato: ex. 5.714285... — exibir fracionado e também inteiro sugerido */
  placasNecessarias: number | null
  /** Placas inteiras usadas para consumo/peso. */
  placasParaConsumo: number | null
  /** Produção calculada com a quantidade fracionada de placas exibida ao operador. */
  pecasProduzidasExatas: number | null
  /** Produção calculada com a programação inteira sugerida. */
  pecasProduzidasSugeridas: number | null
  /** Gramatura linear normalizada em g/m (null se não fornecida). */
  gramaturaLinearGM: number | null
  /** Peso de uma placa real de Debrum. */
  pesoPlacaRealG: number | null
  /** Peso técnico por peça, independente do tamanho do lote. */
  pesoUnitarioTecnicoG: number | null
  /** Peso total das placas arredondadas para consumo. */
  pesoTotalPlacasG: number | null
  /** Consumo rateado por peça em gramas (null se gramatura não fornecida) */
  gramaturaPorPecaG: number | null
  /**
   * Metragem total consumida. Viés: placasParaConsumo × 2 + 3.
   * Fio reto: placasParaConsumo × comprimentoPlacaM + 0,10 (margem uma vez só).
   */
  metragemTotalM: number | null
  /** Metragem técnica por peça (Viés e fio reto). */
  metragemPorPecaM: number | null
  /** Fio reto: comprimento de cada placa (peças por tira × comprimento da tira). */
  comprimentoPlacaM: number | null
}

/** Resposta da API ao salvar/listar um cálculo de debrum. */
export interface DebrumRunResponse {
  id: number
  tipo_debrum: TipoDebrum
  altura_placa_m: number
  altura_placa_real_m: number
  largura_placa_m: number
  largura_vies_m: number
  comprimento_vies_peca_m: number
  total_pecas: number | null
  gramatura_linear_g_m: number | null
  gramatura_vies_g_m2: number | null
  tiras_por_placa: number
  /** null em Ribana (sem peças por tira). */
  pecas_por_tira: number | null
  pecas_por_placa: number
  placas_necessarias: number | null
  placas_para_consumo: number | null
  pecas_produzidas_exatas: number | null
  pecas_produzidas_sugeridas: number | null
  peso_placa_real_g: number | null
  peso_unitario_tecnico_g: number | null
  peso_total_placas_g: number | null
  gramatura_por_peca_g: number | null
  metragem_total_vies_m: number | null
  metragem_por_peca_vies_m: number | null
  risk_cut_id: number | null
  distribution_run_id: number | null
  source_context: string | null
  observacoes: string | null
  /** Nome do debrum quando a peça tem mais de um (ex: gola, punho) */
  label?: string | null
  /** Ordem de exibição entre os debruns de um mesmo risco */
  display_order?: number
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
  /** Filtros resolvidos no backend (busca ao vivo). */
  q: string
  tipoDebrum: string
  dataInicio: string
  dataFim: string
}

/** Configuração de UM debrum integrado dentro de um BlocoGramatura (a peça pode ter vários). */
export interface DebrumBlocoConfig {
  enabled: boolean
  /** Tipo de debrum: 'aberto' (default) ou 'ribana'. */
  tipoDebrum: TipoDebrum
  /** Nome opcional do debrum (ex: gola, punho); vazio = "Debrum N" */
  nome?: string
  /** Largura da placa em metros (string do input) */
  larguraPlacaM: string
  /** Largura do viés em metros (string do input) */
  larguraViesM: string
  /** Comprimento de viés por peça em metros (string do input) */
  comprimentoViesPecaM: string
}
