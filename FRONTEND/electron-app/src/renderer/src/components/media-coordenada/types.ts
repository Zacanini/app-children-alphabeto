/**
 * Tipos da Média Coordenada.
 *
 * O estado central é uma LISTA de arquivos, cada um carregando o próprio
 * contexto (páginas, medidas, debruns). É a diferença estrutural para o módulo
 * comum, que trabalha com um PDF em variáveis globais de contexto.
 */

import type { MedidaPagina, ModelosInfo } from '../../contexts/RiscoCorteContext'
import type { DebrumBlocoConfig } from '../../types/debrum.types'

export type PassoMediaCoordenada = 'arquivos' | 'conjunto' | 'resultado'

export type StatusArquivo = 'inspecionando' | 'pronto' | 'processando' | 'erro'

/** Uma referência do conjunto, do upload até o cálculo. */
export interface ArquivoCoordenado {
  id: string
  file: File
  nome: string
  status: StatusArquivo
  erro?: string

  /** Preenchido na inspeção (etapa 1). */
  totalPaginasOriginal: number
  paginasExcluidas: number[]

  /** Preenchido no processamento (ao confirmar a etapa 3). */
  medidas: MedidaPagina[]
  modelosInfo: ModelosInfo | null
  pdfBase64: string | null

  /** Configurado na etapa 2, por referência. */
  debruns: DebrumBlocoConfig[]
}

/** Uma referência já calculada e salva, pronta para entrar no conjunto. */
export interface ReferenciaCalculada {
  riskCutId: number
  nomeArquivo: string
  mediaPorPeca: number
  unidadeMedia: string
  totalPecas: number
}

let contador = 0
export function gerarIdArquivo(): string {
  contador += 1
  return `arq-${Date.now()}-${contador}`
}

export function criarArquivoCoordenado(file: File): ArquivoCoordenado {
  return {
    id: gerarIdArquivo(),
    file,
    nome: file.name,
    status: 'inspecionando',
    totalPaginasOriginal: 0,
    paginasExcluidas: [],
    medidas: [],
    modelosInfo: null,
    pdfBase64: null,
    debruns: []
  }
}

/** Lê o PDF como base64, do jeito que o backend espera receber. */
export function lerArquivoComoBase64(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => {
      const resultado = reader.result as string
      resolve(resultado.includes(',') ? resultado.split(',')[1] : resultado)
    }
    reader.onerror = () => resolve(null)
    reader.readAsDataURL(file)
  })
}
