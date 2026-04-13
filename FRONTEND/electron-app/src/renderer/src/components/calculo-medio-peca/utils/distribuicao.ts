import { MedidaPagina, DistribuicaoTamanho, ModeloGrupo, ModelosInfo } from '../../../contexts/RiscoCorteContext'

export function calcularTotalPecas(medidas: MedidaPagina[]): number {
  return medidas.reduce((acc, m) => {
    if (m.grades && m.grades.length > 0) {
      return acc + m.grades.reduce((sum, g) => sum + g.quantidade, 0)
    }
    return acc + m.P
  }, 0)
}

export function calcularDistribuicao(medidas: MedidaPagina[]): DistribuicaoTamanho[] {
  const map = new Map<string, number>()
  let total = 0

  for (const medida of medidas) {
    if (medida.grades && medida.grades.length > 0) {
      for (const grade of medida.grades) {
        const atual = map.get(grade.tamanho) || 0
        map.set(grade.tamanho, atual + grade.quantidade)
        total += grade.quantidade
      }
    } else {
      const atual = map.get(medida.T) || 0
      map.set(medida.T, atual + medida.P)
      total += medida.P
    }
  }

  const distribuicao: DistribuicaoTamanho[] = []

  for (const [tamanho, quantidade] of map.entries()) {
    distribuicao.push({
      tamanho,
      quantidade,
      percentual: parseFloat(((quantidade / total) * 100).toFixed(2))
    })
  }

  distribuicao.sort((a, b) => {
    const aNum = parseInt(a.tamanho)
    const bNum = parseInt(b.tamanho)
    if (!isNaN(aNum) && !isNaN(bNum)) {
      return aNum - bNum
    }
    return a.tamanho.localeCompare(b.tamanho)
  })

  return distribuicao
}

export function agruparMedidasPorModelo(medidas: MedidaPagina[], info: ModelosInfo): ModeloGrupo[] {
  const grupos: ModeloGrupo[] = []

  for (const modeloBase of info.modelos_unicos) {
    const medidasDoModelo = medidas.filter(m => m.modelo_base === modeloBase)
    const paginasDoModelo = info.paginas_por_modelo[modeloBase] || []

    grupos.push({
      modelo_base: modeloBase,
      paginas: paginasDoModelo,
      medidas: medidasDoModelo,
      quantidade_paginas: medidasDoModelo.length
    })
  }

  return grupos
}
