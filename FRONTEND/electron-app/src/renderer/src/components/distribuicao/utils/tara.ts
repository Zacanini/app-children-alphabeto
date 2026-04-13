/**
 * Calcula a tara por rolo baseado na gramatura do tecido.
 * Fórmula: gramatura_metro / 1000 = kg por metro de tecido
 * Cada rolo "perde" aproximadamente 1 metro de tecido na emenda.
 */
export const calcularTaraPorRolo = (gramaturaMetro: number): number => {
  if (!gramaturaMetro || gramaturaMetro <= 0) return 1 // fallback para 1kg se não tiver gramatura
  return gramaturaMetro / 1000
}
