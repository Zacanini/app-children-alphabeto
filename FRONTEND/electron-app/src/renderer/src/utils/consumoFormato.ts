import type { CalculationMode } from '../types/distribuicao.types'

/**
 * Formatação de consumo (kg/g para malha, m para tecido) compartilhada entre
 * as telas de Histórico. Mesma lógica já usada em Etapa4Resultado.tsx,
 * RiskPicker.tsx etc., centralizada aqui para não reimplementar de novo.
 */

export function isModoComprimento(calculationMode?: CalculationMode | null): boolean {
  return calculationMode === 'length'
}

export function formatarRecurso(valor: number, calculationMode?: CalculationMode | null): string {
  return isModoComprimento(calculationMode) ? `${valor.toFixed(2)} m` : `${valor.toFixed(2)} kg`
}

export function formatarMedia(valor: number, calculationMode?: CalculationMode | null): string {
  return isModoComprimento(calculationMode)
    ? `${valor.toFixed(3)} m/peça`
    : `${valor.toFixed(1)} g/peça`
}

export function labelRecurso(calculationMode?: CalculationMode | null): string {
  return isModoComprimento(calculationMode) ? 'm' : 'kg'
}

/**
 * Produção à vontade: o tecido é ilimitado, então disponível, sobra e
 * aproveitamento não têm significado e são ocultados nas telas. Centralizado
 * aqui para a regra não se espalhar por resultado, histórico e relatórios.
 */
export function isRecursoIlimitado(
  origem?: { recurso_ilimitado?: boolean | null } | null
): boolean {
  return Boolean(origem?.recurso_ilimitado)
}
