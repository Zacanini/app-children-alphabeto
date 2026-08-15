/**
 * Regra de arredondamento de placas de debrum (reunião com a Alphabeto, 16/07/2026):
 * a placa pode ser cortada pela metade, então o consumo é fechado em meias placas —
 * nunca menos que a necessidade exata. Espelha `BACKEND/utils/placas.py::arredondar_placas_meia`.
 */

// Tolerância para absorver ruído binário de ponto flutuante (ex.: 6.000000001).
const TOLERANCIA = 1e-9

/**
 * Arredonda placas necessárias para cima em passos de meia placa.
 *
 * Regra: fração ≤ 0,5 sobe para 0,5; fração > 0,5 sobe para o inteiro seguinte.
 * Valores inteiros (ou quase, por erro de float) não sobem.
 *
 *     5.0  -> 5.0
 *     5.2  -> 5.5
 *     5.5  -> 5.5
 *     5.7  -> 6.0
 */
export function arredondarPlacasMeia(placas: number): number {
  if (placas <= 0) return 0

  const inteiro = Math.floor(placas)
  const fracao = placas - inteiro

  if (fracao <= TOLERANCIA) return inteiro
  if (fracao <= 0.5 + TOLERANCIA) return inteiro + 0.5
  return inteiro + 1
}
