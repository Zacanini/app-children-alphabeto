/**
 * Calcula a tara por rolo baseado na gramatura do tecido.
 * Fórmula: gramatura_metro / 1000 = kg por metro de tecido
 * Cada rolo "perde" aproximadamente 1 metro de tecido na emenda.
 */
export const calcularTaraPorRolo = (gramaturaMetro: number): number => {
  if (!gramaturaMetro || gramaturaMetro <= 0) return 1 // fallback para 1kg se não tiver gramatura
  return gramaturaMetro / 1000
}

// Meia Malha: tara fixa atual de 1 m por rolo. Alterar aqui se o cliente pedir.
export const calcularTaraMeiaMalhaPorRolo = (): number => 1
