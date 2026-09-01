/**
 * Regras de cálculo do preview de debrum / viés.
 *
 * Núcleo COMPARTILHADO entre o Cálculo Médio comum e a Média Coordenada.
 * São regras de negócio com constantes validadas com o cliente (alturas de
 * placa, margem fixa do viés, arredondamento) — se divergirem entre os dois
 * fluxos, a média sai diferente para a mesma peça.
 *
 * Só matemática: sem estado, sem React, sem JSX. A tela de cada módulo desenha
 * o painel do jeito que fizer sentido para ela.
 */

import { arredondarPlacasMeia } from './placas'
import type { DebrumBlocoConfig, TipoDebrum } from '../types/debrum.types'

export interface DebrumPreview {
  gramaturaTecidoGm: number
  gramaturaLinearGm: number
  pecasPorPlaca: number
  pesoPlacaRealG: number
  pesoUnitarioTecnicoG: number
}

export interface DebrumPreviewVies {
  tirasPorPlaca: number
  pecasPorTira: number
  pecasPorPlaca: number
  placasParaConsumo: number
  metragemTotalM: number
  metragemPorPecaM: number
}

const ALTURA_PLACA_OPERACIONAL_M = 1.15
const ALTURA_PLACA_REAL_CONSUMO_M = 1.35 // Aberto
const ALTURA_PLACA_REAL_CONSUMO_RIBANA_M = 1.30 // Ribana
const DIVISAO_OPERACIONAL_TOLERANCIA = 1e-9
// Validado com Felipe/Alphabeto: metragem_total_m = placas_para_consumo × 2 + 3.
const METRAGEM_VIES_POR_PLACA_M = 2
const METRAGEM_VIES_MARGEM_FIXA_M = 3

export const resolverAlturaRealConsumoPadrao = (tipoDebrum: string | undefined): number =>
  (tipoDebrum ?? 'aberto') === 'ribana' ? ALTURA_PLACA_REAL_CONSUMO_RIBANA_M : ALTURA_PLACA_REAL_CONSUMO_M

export function parsePositiveNumber(value: string | undefined): number | null {
  if (!value) return null
  const parsed = parseFloat(value)
  if (isNaN(parsed) || parsed <= 0) return null
  return parsed
}

export function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function floorDivisaoOperacional(dividendo: number, divisor: number): number {
  const quociente = dividendo / divisor
  const quocienteArredondado = Math.round(quociente)

  if (Math.abs(quociente - quocienteArredondado) <= DIVISAO_OPERACIONAL_TOLERANCIA) {
    return quocienteArredondado
  }

  return Math.floor(quociente)
}

export function criarDebrumConfigVazio(tipoDebrum: TipoDebrum = 'aberto'): DebrumBlocoConfig {
  return {
    enabled: true,
    tipoDebrum,
    nome: '',
    larguraPlacaM: '',
    larguraViesM: '',
    comprimentoViesPecaM: ''
  }
}

/** Calcula o preview de UM debrum a partir da gramatura do tecido. */
export function calcularPreviewDebrum(
  gramaturaTecido: number | null,
  config: DebrumBlocoConfig
): DebrumPreview | null {
  const larguraPlaca = parsePositiveNumber(config.larguraPlacaM)
  const larguraVies = parsePositiveNumber(config.larguraViesM)
  const comprimentoViesPeca = parsePositiveNumber(config.comprimentoViesPecaM)
  if (!gramaturaTecido || !larguraPlaca || !larguraVies || !comprimentoViesPeca) {
    return null
  }

  // Ribana (tubular sem costura): sem peças por tira; tiras com floor e produto truncado.
  // Aberto: floor em cada fator (corte discreto de tiras e peças).
  let pecasPorPlaca: number
  if ((config.tipoDebrum ?? 'aberto') === 'ribana') {
    const tiras = Math.floor(ALTURA_PLACA_OPERACIONAL_M / larguraVies)
    pecasPorPlaca = Math.floor((tiras * larguraPlaca) / comprimentoViesPeca)
  } else {
    const tirasPorPlaca = floorDivisaoOperacional(ALTURA_PLACA_OPERACIONAL_M, larguraVies)
    const pecasPorTira = floorDivisaoOperacional(larguraPlaca, comprimentoViesPeca)
    pecasPorPlaca = tirasPorPlaca * pecasPorTira
  }
  if (pecasPorPlaca <= 0) return null

  const pesoPlacaRealG = roundTo(resolverAlturaRealConsumoPadrao(config.tipoDebrum) * gramaturaTecido)

  return {
    gramaturaTecidoGm: gramaturaTecido,
    gramaturaLinearGm: roundTo(gramaturaTecido),
    pecasPorPlaca,
    pesoPlacaRealG,
    pesoUnitarioTecnicoG: roundTo(pesoPlacaRealG / pecasPorPlaca)
  }
}

/** Calcula o preview de UM Viés (modo Tecido/comprimento) a partir das dimensões e do total de peças do risco. */
export function calcularPreviewVies(
  config: DebrumBlocoConfig,
  totalPecas: number
): DebrumPreviewVies | null {
  const larguraPlaca = parsePositiveNumber(config.larguraPlacaM) // comprimento da placa enviesada
  const larguraVies = parsePositiveNumber(config.larguraViesM)
  const comprimentoViesPeca = parsePositiveNumber(config.comprimentoViesPecaM)
  if (!larguraPlaca || !larguraVies || !comprimentoViesPeca || totalPecas <= 0) {
    return null
  }

  const tirasPorPlaca = floorDivisaoOperacional(ALTURA_PLACA_OPERACIONAL_M, larguraVies)
  const pecasPorTira = floorDivisaoOperacional(larguraPlaca, comprimentoViesPeca)
  const pecasPorPlaca = tirasPorPlaca * pecasPorTira
  if (pecasPorPlaca <= 0) return null

  const placasNecessarias = totalPecas / pecasPorPlaca
  const placasParaConsumo = arredondarPlacasMeia(placasNecessarias)
  const metragemTotalM = roundTo(placasParaConsumo * METRAGEM_VIES_POR_PLACA_M + METRAGEM_VIES_MARGEM_FIXA_M)

  return {
    tirasPorPlaca,
    pecasPorTira,
    pecasPorPlaca,
    placasParaConsumo,
    metragemTotalM,
    // Valor técnico: comprimento da placa ÷ rendimento do corte. Não depende do lote.
    metragemPorPecaM: Number((METRAGEM_VIES_POR_PLACA_M / pecasPorPlaca).toFixed(4))
  }
}
