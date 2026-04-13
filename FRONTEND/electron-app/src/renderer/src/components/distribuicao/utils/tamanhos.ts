export const ordenarTamanhos = (tamanhos: string[]): string[] => {
  return [...tamanhos].sort((a, b) => {
    const aNum = parseInt(a)
    const bNum = parseInt(b)
    if (!isNaN(aNum) && !isNaN(bNum)) {
      return aNum - bNum
    }
    return a.localeCompare(b)
  })
}
