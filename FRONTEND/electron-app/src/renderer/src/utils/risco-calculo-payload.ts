/**
 * Montagem do payload de cálculo de média por peça.
 *
 * Núcleo COMPARTILHADO entre o Cálculo Médio comum e a Média Coordenada.
 * Guarda duas regras de negócio que não podem divergir entre os dois fluxos:
 *
 *  1. `comprimento_arredondado = ceil(COMPRIMENTO) + 3` — os 3 cm são a margem
 *     de corte entre folhas.
 *  2. A tradução dos debruns configurados na tela para o formato do backend,
 *     incluindo a regra de que modo Tecido só aceita 'vies' e modo Malha só
 *     aceita 'aberto'/'ribana'.
 *
 * Sem estado e sem React.
 */

import type { MedidaPagina, ModeloGrupo } from '../contexts/RiscoCorteContext'
import type { CalculationMode } from '../components/calculo-medio-peca/types'
import type { DebrumBlocoConfig } from '../types/debrum.types'

export interface DebrumIntegradoPayload {
  tipo_debrum: 'aberto' | 'ribana' | 'vies'
  largura_placa_m: number
  largura_vies_m: number
  comprimento_vies_peca_m: number
  nome?: string
}

/** Metadados de auditoria das páginas descartadas antes do cálculo. */
export interface AuditoriaPdf {
  paginasExcluidas: number[]
  paginasOriginaisMantidas: number[]
  totalPaginasOriginal: number
}

interface BaseArgs {
  nomeArquivo: string
  calculationMode: CalculationMode
  /** g/m no modo Malha; ignorada (enviada como 0) no modo Tecido. */
  gramatura: number
  pdfBase64: string | null
  debruns: DebrumBlocoConfig[]
  auditoria: AuditoriaPdf
}

/**
 * Converte os debruns da tela para o payload do backend.
 * Debrum incompleto ou com medida inválida é ignorado, não derruba o cálculo.
 * Retorna `null` quando não sobrou nenhum — o backend não quer o campo vazio.
 */
export function montarDebrunsPayload(
  debruns: DebrumBlocoConfig[],
  calculationMode: CalculationMode
): DebrumIntegradoPayload[] | null {
  const isLengthMode = calculationMode === 'length'
  const habilitados = debruns.filter((d) => d.enabled)
  if (habilitados.length === 0) return null

  const payload: DebrumIntegradoPayload[] = []

  for (const config of habilitados) {
    const larguraPlaca = parseFloat(config.larguraPlacaM)
    const larguraVies = parseFloat(config.larguraViesM)
    const comprimentoViesPeca = parseFloat(config.comprimentoViesPecaM)

    if (
      isNaN(larguraPlaca) || larguraPlaca <= 0 ||
      isNaN(larguraVies) || larguraVies <= 0 ||
      isNaN(comprimentoViesPeca) || comprimentoViesPeca <= 0
    ) {
      continue
    }

    payload.push({
      // Modo Tecido só aceita 'vies'; modo Malha só aceita 'aberto'/'ribana'.
      tipo_debrum: isLengthMode ? 'vies' : config.tipoDebrum === 'ribana' ? 'ribana' : 'aberto',
      largura_placa_m: larguraPlaca,
      largura_vies_m: larguraVies,
      comprimento_vies_peca_m: comprimentoViesPeca,
      ...(config.nome?.trim() ? { nome: config.nome.trim() } : {})
    })
  }

  return payload.length > 0 ? payload : null
}

/** Acrescenta a cada medida o comprimento arredondado que o backend espera. */
export function comMedidasArredondadas(medidas: MedidaPagina[]): MedidaPagina[] {
  return medidas.map((medida) => ({
    ...medida,
    comprimento_arredondado: Math.ceil(medida.COMPRIMENTO) + 3
  }))
}

function auditoriaPayload(auditoria: AuditoriaPdf): Record<string, unknown> {
  return {
    paginas_excluidas_lista: auditoria.paginasExcluidas,
    paginas_originais_mantidas: auditoria.paginasOriginaisMantidas,
    total_paginas_original: auditoria.totalPaginasOriginal || null
  }
}

/** Payload de `POST /api/riscos-corte/calcular` (risco de modelo único). */
export function montarPayloadCalculo(
  args: BaseArgs & { medidas: MedidaPagina[] }
): Record<string, unknown> {
  const debruns = montarDebrunsPayload(args.debruns, args.calculationMode)

  return {
    nome_arquivo: args.nomeArquivo,
    gramatura_metro: args.calculationMode === 'length' ? 0 : args.gramatura,
    calculation_mode: args.calculationMode,
    medidas_por_pagina: comMedidasArredondadas(args.medidas),
    pdf_base64: args.pdfBase64,
    ...auditoriaPayload(args.auditoria),
    ...(debruns ? { debruns_integrados: debruns } : {})
  }
}

/**
 * Payload de `POST /api/riscos-corte/calcular-multiplos` (PDF com N modelos).
 *
 * `gramaturasPorModelo` só é enviado no modo Malha e quando o usuário escolheu
 * gramatura diferente por modelo — no coordenado isso nunca acontece, porque as
 * referências dividem o mesmo rolo.
 */
export function montarPayloadCalculoMultiplos(
  args: BaseArgs & {
    modelosAgrupados: ModeloGrupo[]
    gramaturasPorModelo?: Record<string, number>
  }
): Record<string, unknown> {
  const debruns = montarDebrunsPayload(args.debruns, args.calculationMode)

  const modelos = args.modelosAgrupados.map((grupo) => ({
    modelo_base: grupo.modelo_base,
    paginas: grupo.paginas,
    quantidade_paginas: grupo.quantidade_paginas,
    medidas: comMedidasArredondadas(grupo.medidas)
  }))

  const usaGramaturaPorModelo =
    args.calculationMode === 'weight' &&
    !!args.gramaturasPorModelo &&
    Object.keys(args.gramaturasPorModelo).length > 0

  return {
    nome_arquivo: args.nomeArquivo,
    gramatura_metro: args.calculationMode === 'length' ? 0 : args.gramatura,
    calculation_mode: args.calculationMode,
    modelos,
    pdf_base64: args.pdfBase64,
    ...auditoriaPayload(args.auditoria),
    ...(debruns ? { debruns_integrados: debruns } : {}),
    ...(usaGramaturaPorModelo ? { gramaturas_por_modelo: args.gramaturasPorModelo } : {})
  }
}
