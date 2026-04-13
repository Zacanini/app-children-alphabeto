const ORDEM_TAMANHOS: Record<string, number> = {
  PP: 1, P: 2, M: 3, G: 4, GG: 5, XGG: 6, EX: 7, EXG: 8, EXGG: 9,
}

export const ordenarTamanhos = (tamanhos: string[]): string[] => {
  return [...tamanhos].sort((a, b) => {
    const aNum = parseInt(a)
    const bNum = parseInt(b)
    if (!isNaN(aNum) && !isNaN(bNum)) {
      return aNum - bNum
    }
    const aOrdem = ORDEM_TAMANHOS[a.toUpperCase()]
    const bOrdem = ORDEM_TAMANHOS[b.toUpperCase()]
    if (aOrdem !== undefined && bOrdem !== undefined) {
      return aOrdem - bOrdem
    }
    if (aOrdem !== undefined) return -1
    if (bOrdem !== undefined) return 1
    return a.localeCompare(b)
  })
}
