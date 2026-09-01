/**
 * Serviço de leitura de PDF de risco de corte.
 *
 * Núcleo COMPARTILHADO entre o Cálculo Médio comum e a Média Coordenada.
 * Aqui mora a conversão da resposta do backend em `MedidaPagina[]` — que é a
 * regra mais sensível do módulo: se o layout do PDF mudar, o conserto é neste
 * arquivo e vale para os dois fluxos.
 *
 * Não guarda estado e não conhece React. Quem cuida de estado são os hooks de
 * cada tela.
 */

import { isAxiosError } from 'axios'

import api from './api.service'
import type { GradeItem, MedidaPagina, ModelosInfo } from '../contexts/RiscoCorteContext'

// ============================================
// FORMATO DA RESPOSTA DO BACKEND
// ============================================

interface BackendGradeItem {
  tamanho: string
  quantidade: number
}

interface BackendParsedData {
  M?: string
  modelo_base?: string
  COMPRIMENTO?: string
  LARGURA?: string
  NTP?: string
  N?: string
  T?: string
  P?: string
  raw?: string
  grades?: BackendGradeItem[]
  tem_multiplas_grades?: boolean
  total_pecas?: number
}

export interface RespostaUploadPdf {
  error?: string
  filename: string
  page_count: number
  total_paginas_original?: number
  paginas_excluidas?: number[]
  paginas_originais_mantidas?: number[]
  pdf_base64_efetivo?: string
  arrays?: {
    codigo: Array<{
      page_number: number
      page_number_original?: number
      text: string
      has_content: boolean
      used_fallback: boolean
      parsed?: BackendParsedData | null
    }>
  }
  modelos_info?: ModelosInfo
}

export interface PdfInspecionado {
  pageCount: number
  totalPaginasOriginal: number
  paginasOriginaisMantidas: number[]
}

export interface PdfProcessado {
  medidas: MedidaPagina[]
  modelosInfo: ModelosInfo | null
  pdfBase64Efetivo: string | null
  pageCount: number
  totalPaginasOriginal: number
  paginasExcluidas: number[]
  paginasOriginaisMantidas: number[]
}

/** Erro de leitura de PDF já com a mensagem pronta para exibir. */
export class RiscoPdfError extends Error {}

// ============================================
// PARSING (puro — testável sem rede)
// ============================================

/**
 * Converte a resposta do backend em medidas por página.
 *
 * Uma página só vira medida se tiver os campos obrigatórios (M, COMPRIMENTO,
 * LARGURA, N) e pelo menos uma grade — via `grades` (multi-grade) ou via o par
 * legado T/P. Página incompleta é ignorada com aviso, não derruba a leitura:
 * PDF de risco costuma ter capa e páginas de resumo no meio.
 */
export function extrairMedidas(resposta: RespostaUploadPdf): MedidaPagina[] {
  const medidas: MedidaPagina[] = []

  for (const item of resposta.arrays?.codigo ?? []) {
    if (!item.parsed || !item.has_content) {
      console.warn('⚠️ [PDF] Página sem dados parseados ou sem conteúdo:', {
        has_content: item.has_content,
        has_parsed: !!item.parsed,
        text: item.text?.substring(0, 100)
      })
      continue
    }

    const parsed = item.parsed

    const temCamposObrigatorios =
      parsed.M &&
      parsed.COMPRIMENTO &&
      parsed.LARGURA &&
      parsed.N &&
      (parsed.grades?.length || (parsed.T && parsed.P))

    if (!temCamposObrigatorios) {
      console.warn('⚠️ [PDF] Campos obrigatórios faltando:', {
        M: parsed.M,
        COMPRIMENTO: parsed.COMPRIMENTO,
        LARGURA: parsed.LARGURA,
        N: parsed.N,
        T: parsed.T,
        P: parsed.P
      })
      continue
    }

    let grades: GradeItem[] = []

    if (parsed.grades && parsed.grades.length > 0) {
      grades = parsed.grades.map((g) => ({
        tamanho: g.tamanho,
        quantidade: g.quantidade
      }))
    } else if (parsed.T && parsed.P) {
      grades = [{ tamanho: parsed.T, quantidade: parseInt(parsed.P) }]
    }

    medidas.push({
      pagina: item.page_number,
      pagina_original: item.page_number_original,
      M: parsed.M as string,
      modelo_base: parsed.modelo_base || parsed.M?.split('.')[0] || (parsed.M as string),
      COMPRIMENTO: parseFloat(parsed.COMPRIMENTO as string),
      LARGURA: parseFloat(parsed.LARGURA as string),
      N: parseInt(parsed.N as string),
      grades,
      T: grades[0]?.tamanho || parsed.T || '',
      P: grades[0]?.quantidade || parseInt(parsed.P || '0'),
      tem_distribuicao_dupla: grades.length > 1,
      ntp_original: parsed.NTP
    })
  }

  return medidas
}

// ============================================
// CHAMADAS AO BACKEND
// ============================================

function mensagemDeErro(error: unknown, fallback: string): string {
  if (isAxiosError(error)) {
    return error.response?.data?.error || error.message || fallback
  }
  return fallback
}

async function enviarPdf(file: File, campos: Record<string, string>): Promise<RespostaUploadPdf> {
  const formData = new FormData()
  formData.append('file', file)
  Object.entries(campos).forEach(([chave, valor]) => formData.append(chave, valor))

  const response = await api.post<RespostaUploadPdf>('/upload-pdf/', formData, {
    headers: { 'Content-Type': 'multipart/form-data' }
  })

  if (response.data.error) {
    throw new RiscoPdfError(response.data.error)
  }

  return response.data
}

/** Lê só a contagem de páginas, sem extrair medidas. */
export async function inspecionarPdf(file: File): Promise<PdfInspecionado> {
  try {
    const data = await enviarPdf(file, { apenas_contar_paginas: 'true' })
    return {
      pageCount: data.page_count,
      totalPaginasOriginal: data.total_paginas_original ?? data.page_count,
      paginasOriginaisMantidas: data.paginas_originais_mantidas ?? []
    }
  } catch (error) {
    if (error instanceof RiscoPdfError) throw error
    console.error('❌ [PDF] Erro ao ler páginas:', error)
    throw new RiscoPdfError(mensagemDeErro(error, 'Erro ao ler as páginas do PDF'))
  }
}

/** Processa o PDF e devolve as medidas já extraídas. */
export async function processarPdf(
  file: File,
  paginasExcluidas: number[] = []
): Promise<PdfProcessado> {
  let data: RespostaUploadPdf
  try {
    data = await enviarPdf(file, {
      paginas_excluidas_json: JSON.stringify(paginasExcluidas)
    })
  } catch (error) {
    if (error instanceof RiscoPdfError) throw error
    console.error('❌ [PDF] Erro ao processar:', error)
    throw new RiscoPdfError(mensagemDeErro(error, 'Erro ao fazer upload do PDF'))
  }

  if (!data.arrays?.codigo || data.arrays.codigo.length === 0) {
    throw new RiscoPdfError('Nenhum dado válido encontrado no PDF')
  }

  const medidas = extrairMedidas(data)

  if (medidas.length === 0) {
    throw new RiscoPdfError(
      'Nenhuma medida válida encontrada no PDF. Verifique se o PDF contém os dados nas áreas esperadas.'
    )
  }

  return {
    medidas,
    modelosInfo: data.modelos_info ?? null,
    pdfBase64Efetivo: data.pdf_base64_efetivo ?? null,
    pageCount: data.page_count,
    totalPaginasOriginal: data.total_paginas_original ?? data.page_count,
    paginasExcluidas: data.paginas_excluidas ?? [],
    paginasOriginaisMantidas: data.paginas_originais_mantidas ?? []
  }
}
