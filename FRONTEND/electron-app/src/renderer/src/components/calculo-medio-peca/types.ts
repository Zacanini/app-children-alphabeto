/**
 * Tipos locais do módulo Cálculo Médio por Peça.
 *
 * `BlocoGramatura` representa uma "média" individual quando o usuário trabalha
 * com múltiplas cores em cima do mesmo risco — cada bloco vira um registro
 * independente no banco (`risk_cut`).
 */

import type {
  RiscoCorteResponse,
  RiscoCorteMultiplosResponse
} from '../../contexts/RiscoCorteContext'
import type { DebrumBlocoConfig } from '../../types/debrum.types'

/** Modo de gramatura dentro de um bloco (replica o toggle existente). */
export type GramaturaMode = 'same' | 'different'
export type CalculationMode = 'weight' | 'length'

/**
 * Um bloco de gramatura corresponde a 1 "cor" na operação multi-cor.
 *
 * - `nome` é o input do usuário (ex.: "amarelo"). Vazio significa default.
 * - `gramaturaMode` controla se as gramaturas são únicas para todos os
 *   modelos do risco ou diferentes por modelo (só aparece quando o risco
 *   tem múltiplos modelos).
 * - `gramaturaInput` é usado quando `gramaturaMode === 'same'` ou quando
 *   o risco só tem 1 modelo.
 * - `gramaturasPorModelo` é usado quando `gramaturaMode === 'different'`,
 *   indexado pelo `modelo_base`.
 */
export interface BlocoGramatura {
  id: string
  nome: string
  calculationMode: CalculationMode
  gramaturaMode: GramaturaMode
  gramaturaInput: string
  gramaturasPorModelo: Record<string, string>
  /**
   * Debruns integrados (mesmo tecido). Undefined/vazio = sem debrum.
   * A peça pode ter N debruns (ex: gola e punho).
   */
  debruns?: DebrumBlocoConfig[]
  /** @deprecated formato antigo com 1 debrum; normalizado para `debruns` ao hidratar. */
  debrum?: DebrumBlocoConfig
}

/**
 * Normaliza o formato antigo (`debrum` singular) para a lista `debruns` e
 * garante `tipoDebrum='aberto'` em configs antigas que não tinham o campo
 * (retrocompatibilidade — antes só existia Debrum Aberto).
 */
export function normalizarDebrunsDoBloco(bloco: BlocoGramatura): DebrumBlocoConfig[] {
  const lista = bloco.debruns && bloco.debruns.length > 0
    ? bloco.debruns
    : bloco.debrum
      ? [bloco.debrum]
      : []
  return lista.map(config => ({ ...config, tipoDebrum: config.tipoDebrum ?? 'aberto' }))
}

/**
 * Resultado armazenado por bloco depois do cálculo. Pode ser single (um
 * `RiscoCorteResponse`) ou múltiplos modelos (um `RiscoCorteMultiplosResponse`),
 * dependendo do `gramaturaMode` daquele bloco e da estrutura do risco.
 */
export type ResultadoBloco =
  | { kind: 'single'; data: RiscoCorteResponse }
  | { kind: 'multiplos'; data: RiscoCorteMultiplosResponse }

/** Mapa `blocoId -> resultado` exibido na Etapa 4. */
export type ResultadosPorBloco = Record<string, ResultadoBloco>

/** Cria um bloco vazio com um id local único. */
export function criarBlocoGramaturaVazio(): BlocoGramatura {
  return {
    id: gerarIdLocal(),
    nome: '',
    calculationMode: 'weight',
    gramaturaMode: 'same',
    gramaturaInput: '',
    gramaturasPorModelo: {}
  }
}

/**
 * Gera um id local curto suficiente para chave de React (não persistido).
 * Usa Date.now() + Math.random para evitar colisões mesmo em adições rápidas.
 */
export function gerarIdLocal(): string {
  return `b_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}
