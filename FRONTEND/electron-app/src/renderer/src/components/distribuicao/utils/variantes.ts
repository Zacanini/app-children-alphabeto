import type { DistribuicaoResponse, DistribuicaoVariante } from '../../../types/distribuicao.types'

export const criarVarianteBase = (resultado: DistribuicaoResponse): DistribuicaoVariante => ({
  variant_kind: 'base',
  display_order: 1,
  title: 'Distribuição Inicial',
  description: 'Variante base sintetizada no frontend para compatibilidade.',
  viavel: resultado.viavel,
  kg_disponivel_inicial: resultado.kg_disponivel_inicial,
  perda_tecido: resultado.perda_tecido,
  kg_ajustado: resultado.kg_ajustado,
  kg_gasto: resultado.kg_gasto,
  kg_sobrando: resultado.kg_sobrando,
  distribuicao_final: resultado.distribuicao_final,
  producao_plano_corte: resultado.producao_plano_corte,
  demanda_original: resultado.demanda_original,
  riscos_utilizados: resultado.riscos_utilizados,
  total_chapas: resultado.total_chapas,
  houve_ajuste: resultado.houve_ajuste,
  tipo_ajuste: resultado.tipo_ajuste,
  gramatura_peca_inicial: resultado.gramatura_peca_inicial,
  gramatura_peca_real: resultado.gramatura_peca_real,
  mensagens: resultado.mensagens,
  plano_corte_aproximado: resultado.plano_corte_aproximado,
  kg_gasto_plano_corte: resultado.kg_gasto_plano_corte,
  consumo_real_por_tamanho: resultado.consumo_real_por_tamanho,
  pecas_possiveis_media: resultado.pecas_possiveis_media,
  gramatura_real_por_tamanho: resultado.gramatura_real_por_tamanho,
  consumo_total_real: resultado.consumo_total_real,
  metodo_calculo: resultado.metodo_calculo,
  media_real_gramatura: resultado.media_real_gramatura,
  tem_pagina_dupla: resultado.tem_pagina_dupla
})

export const obterVariantesResultado = (resultado: DistribuicaoResponse): DistribuicaoVariante[] => {
  if (resultado.variantes && resultado.variantes.length > 0) {
    return [...resultado.variantes].sort((a, b) => a.display_order - b.display_order)
  }

  return [criarVarianteBase(resultado)]
}
