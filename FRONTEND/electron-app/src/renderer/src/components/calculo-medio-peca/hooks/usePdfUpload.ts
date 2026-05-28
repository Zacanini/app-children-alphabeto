import { useState, useCallback } from 'react'
import { isAxiosError } from 'axios'
import api from '../../../services/api.service'
import { useRiscoCorte, MedidaPagina, GradeItem, ModelosInfo } from '../../../contexts/RiscoCorteContext'
import { calcularDistribuicao, agruparMedidasPorModelo } from '../utils'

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

interface BackendUploadResponse {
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

interface UsePdfUploadReturn {
  selectedFile: File | null
  isUploading: boolean
  isInspectingPdf: boolean
  pdfBase64: string | null
  isDragging: boolean
  pageCount: number
  totalPaginasOriginal: number
  paginasExcluidas: number[]
  paginasOriginaisMantidas: number[]
  hasLoadedPageMetadata: boolean
  hasProcessedPdf: boolean
  isPageSelectionDirty: boolean
  handleFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void
  handleDragOver: (event: React.DragEvent<HTMLDivElement>) => void
  handleDragLeave: (event: React.DragEvent<HTMLDivElement>) => void
  handleDrop: (event: React.DragEvent<HTMLDivElement>) => void
  handleRemoveFile: () => void
  handleUploadPdf: (advanceAfterProcess?: boolean) => Promise<void>
  handleTogglePageExclusion: (pageNumber: number) => void
  handleRestoreAllPages: () => void
  handleConfirmPages: () => Promise<void>
  resetUploadState: () => void
}

export function usePdfUpload(
  setErrorMessage: (msg: string) => void,
  setGramaturaMode: (mode: 'same' | 'different') => void,
  setGramaturasPorModelo: (map: Record<string, string>) => void
): UsePdfUploadReturn {
  const {
    setCurrentStep,
    setNomeArquivo,
    setMedidasPorPagina,
    setDistribuicaoTamanhos,
    setModelosInfo,
    setModelosAgrupados,
    setModeloAtivo
  } = useRiscoCorte()

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [isInspectingPdf, setIsInspectingPdf] = useState(false)
  const [pdfBase64, setPdfBase64] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [pageCount, setPageCount] = useState(0)
  const [totalPaginasOriginal, setTotalPaginasOriginal] = useState(0)
  const [paginasExcluidas, setPaginasExcluidas] = useState<number[]>([])
  const [paginasOriginaisMantidas, setPaginasOriginaisMantidas] = useState<number[]>([])
  const [hasLoadedPageMetadata, setHasLoadedPageMetadata] = useState(false)
  const [hasProcessedPdf, setHasProcessedPdf] = useState(false)
  const [isPageSelectionDirty, setIsPageSelectionDirty] = useState(false)

  const clearProcessedData = useCallback((): void => {
    setPageCount(0)
    setTotalPaginasOriginal(0)
    setPaginasExcluidas([])
    setPaginasOriginaisMantidas([])
    setHasLoadedPageMetadata(false)
    setHasProcessedPdf(false)
    setIsPageSelectionDirty(false)
    setNomeArquivo('')
    setMedidasPorPagina([])
    setDistribuicaoTamanhos([])
    setModelosInfo(null)
    setModelosAgrupados([])
    setModeloAtivo(null)
  }, [
    setNomeArquivo,
    setMedidasPorPagina,
    setDistribuicaoTamanhos,
    setModelosInfo,
    setModelosAgrupados,
    setModeloAtivo
  ])

  const loadPdfPageMetadata = useCallback(async (file: File): Promise<void> => {
    setIsInspectingPdf(true)

    const formData = new FormData()
    formData.append('file', file)
    formData.append('apenas_contar_paginas', 'true')

    try {
      const response = await api.post<BackendUploadResponse>('/upload-pdf/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })

      const data = response.data

      if (data.error) {
        setErrorMessage(data.error)
        return
      }

      setPageCount(data.page_count)
      setTotalPaginasOriginal(data.total_paginas_original ?? data.page_count)
      setPaginasOriginaisMantidas(data.paginas_originais_mantidas ?? [])
      setHasLoadedPageMetadata(true)
    } catch (error) {
      console.error('❌ [PDF] Erro ao ler páginas:', error)
      if (isAxiosError(error)) {
        const errorMsg = error.response?.data?.error || error.message || 'Erro ao ler as páginas do PDF'
        setErrorMessage(errorMsg)
      } else {
        setErrorMessage('Erro desconhecido ao ler as páginas do PDF')
      }
    } finally {
      setIsInspectingPdf(false)
    }
  }, [setErrorMessage])

  const processFile = useCallback((file: File): void => {
    if (file.type !== 'application/pdf') {
      setErrorMessage('Por favor, selecione um arquivo PDF válido')
      return
    }
    setSelectedFile(file)
    setErrorMessage('')
    clearProcessedData()
    void loadPdfPageMetadata(file)

    const reader = new FileReader()
    reader.onload = () => {
      const result = reader.result as string
      const base64 = result.includes(',') ? result.split(',')[1] : result
      setPdfBase64(base64)
    }
    reader.onerror = () => {
      console.error('Erro ao converter PDF para base64')
      setPdfBase64(null)
    }
    reader.readAsDataURL(file)
  }, [setErrorMessage, clearProcessedData, loadPdfPageMetadata])

  const handleFileChange = useCallback((event: React.ChangeEvent<HTMLInputElement>): void => {
    if (event.target.files && event.target.files[0]) {
      processFile(event.target.files[0])
    }
  }, [processFile])

  const handleDragOver = useCallback((event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(true)
  }, [])

  const handleDragLeave = useCallback((event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)
  }, [])

  const handleDrop = useCallback((event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)

    const files = event.dataTransfer.files
    if (files && files[0]) {
      processFile(files[0])
    }
  }, [processFile])

  const handleRemoveFile = useCallback((): void => {
    setSelectedFile(null)
    setPdfBase64(null)
    setErrorMessage('')
    setGramaturaMode('same')
    setGramaturasPorModelo({})
    clearProcessedData()
  }, [setErrorMessage, setGramaturaMode, setGramaturasPorModelo, clearProcessedData])

  const handleTogglePageExclusion = useCallback((pageNumber: number): void => {
    if (!hasLoadedPageMetadata || pageNumber < 1 || pageNumber > totalPaginasOriginal) return

    setPaginasExcluidas(prev => {
      const next = prev.includes(pageNumber)
        ? prev.filter(pagina => pagina !== pageNumber)
        : [...prev, pageNumber].sort((a, b) => a - b)

      if (next.length >= totalPaginasOriginal) {
        setErrorMessage('Ao menos uma página precisa permanecer no PDF')
        return prev
      }

      setErrorMessage('')
      setIsPageSelectionDirty(true)
      return next
    })
  }, [hasLoadedPageMetadata, totalPaginasOriginal, setErrorMessage])

  const handleRestoreAllPages = useCallback((): void => {
    if (!hasLoadedPageMetadata) return
    setPaginasExcluidas([])
    setErrorMessage('')
    setIsPageSelectionDirty(true)
  }, [hasLoadedPageMetadata, setErrorMessage])

  const handleUploadPdf = useCallback(async (advanceAfterProcess = false): Promise<void> => {
    if (!selectedFile) {
      setErrorMessage('Selecione um arquivo PDF')
      return
    }

    setIsUploading(true)
    setErrorMessage('')

    const formData = new FormData()
    formData.append('file', selectedFile)
    formData.append('paginas_excluidas_json', JSON.stringify(paginasExcluidas))

    try {
      const response = await api.post<BackendUploadResponse>('/upload-pdf/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })

      const data = response.data

      console.log('📄 [PDF] Resposta do backend:', data)

      if (data.error) {
        setErrorMessage(data.error)
        setIsUploading(false)
        return
      }

      if (!data.arrays?.codigo || data.arrays.codigo.length === 0) {
        setErrorMessage('Nenhum dado válido encontrado no PDF')
        setIsUploading(false)
        return
      }

      const medidas: MedidaPagina[] = []

      for (const item of data.arrays.codigo) {
        console.log('📋 [PDF] Processando página:', item.page_number, item)

        if (item.parsed && item.has_content) {
          const parsed = item.parsed

          console.log('✅ [PDF] Dados parseados encontrados:', parsed)

          if (
            parsed.M &&
            parsed.COMPRIMENTO &&
            parsed.LARGURA &&
            parsed.N &&
            (parsed.grades?.length || (parsed.T && parsed.P))
          ) {
            let grades: GradeItem[] = []

            if (parsed.grades && parsed.grades.length > 0) {
              grades = parsed.grades.map(g => ({
                tamanho: g.tamanho,
                quantidade: g.quantidade
              }))
            } else if (parsed.T && parsed.P) {
              const quantidade = parseInt(parsed.P)
              grades = [{ tamanho: parsed.T, quantidade }]
            }

            const medida: MedidaPagina = {
              pagina: item.page_number,
              pagina_original: item.page_number_original,
              M: parsed.M,
              modelo_base: parsed.modelo_base || parsed.M?.split('.')[0] || parsed.M,
              COMPRIMENTO: parseFloat(parsed.COMPRIMENTO),
              LARGURA: parseFloat(parsed.LARGURA),
              N: parseInt(parsed.N),
              grades: grades,
              T: grades[0]?.tamanho || parsed.T || '',
              P: grades[0]?.quantidade || parseInt(parsed.P || '0'),
              tem_distribuicao_dupla: grades.length > 1,
              ntp_original: parsed.NTP
            }
            medidas.push(medida)
            console.log('✅ [PDF] Medida adicionada:', medida, 'Grades:', grades)
          } else {
            console.warn('⚠️ [PDF] Campos obrigatórios faltando:', {
              M: parsed.M,
              COMPRIMENTO: parsed.COMPRIMENTO,
              LARGURA: parsed.LARGURA,
              N: parsed.N,
              T: parsed.T,
              P: parsed.P
            })
          }
        } else {
          console.warn('⚠️ [PDF] Página sem dados parseados ou sem conteúdo:', {
            has_content: item.has_content,
            has_parsed: !!item.parsed,
            text: item.text?.substring(0, 100)
          })
        }
      }

      console.log(`📊 [PDF] Total de medidas extraídas: ${medidas.length}`)

      if (medidas.length === 0) {
        setErrorMessage('Nenhuma medida válida encontrada no PDF. Verifique se o PDF contém os dados nas áreas esperadas.')
        setIsUploading(false)
        return
      }

      const distribuicao = calcularDistribuicao(medidas)

      console.log('📊 [PDF] Distribuição calculada:', distribuicao)

      setNomeArquivo(selectedFile.name)
      setMedidasPorPagina(medidas)
      setDistribuicaoTamanhos(distribuicao)
      setPageCount(data.page_count)
      setTotalPaginasOriginal(data.total_paginas_original ?? data.page_count)
      setPaginasExcluidas(data.paginas_excluidas ?? [])
      setPaginasOriginaisMantidas(data.paginas_originais_mantidas ?? [])
      setPdfBase64(data.pdf_base64_efetivo ?? pdfBase64)
      setHasLoadedPageMetadata(true)
      setHasProcessedPdf(true)
      setIsPageSelectionDirty(false)

      if (data.modelos_info) {
        setModelosInfo(data.modelos_info)
        console.log('📊 [PDF] Modelos info:', data.modelos_info)

        if (data.modelos_info.tem_multiplos_modelos) {
          const grupos = agruparMedidasPorModelo(medidas, data.modelos_info)
          setModelosAgrupados(grupos)
          if (data.modelos_info.modelos_unicos.length > 0) {
            setModeloAtivo(data.modelos_info.modelos_unicos[0])
          }
          console.log('📊 [PDF] Múltiplos modelos detectados:', grupos)
        }
      } else {
        setModelosInfo(null)
        setModelosAgrupados([])
        setModeloAtivo(null)
      }

      console.log('✅ [PDF] Dados salvos no contexto')

      if (advanceAfterProcess) {
        setCurrentStep('gramatura')
      }

    } catch (error) {
      console.error('❌ [PDF] Erro ao processar:', error)
      if (isAxiosError(error)) {
        const errorMsg = error.response?.data?.error || error.message || 'Erro ao fazer upload do PDF'
        setErrorMessage(errorMsg)
        console.error('❌ [PDF] Detalhes do erro:', error.response?.data)
      } else {
        setErrorMessage('Erro desconhecido ao processar PDF')
      }
    } finally {
      setIsUploading(false)
    }
  }, [
    selectedFile,
    paginasExcluidas,
    pdfBase64,
    setErrorMessage,
    setCurrentStep,
    setNomeArquivo,
    setMedidasPorPagina,
    setDistribuicaoTamanhos,
    setModelosInfo,
    setModelosAgrupados,
    setModeloAtivo
  ])

  const handleConfirmPages = useCallback(async (): Promise<void> => {
    if (!hasLoadedPageMetadata) {
      setErrorMessage('Aguarde a leitura das páginas do PDF')
      return
    }

    if (!hasProcessedPdf || isPageSelectionDirty) {
      await handleUploadPdf(true)
      return
    }

    setCurrentStep('gramatura')
  }, [hasLoadedPageMetadata, hasProcessedPdf, isPageSelectionDirty, handleUploadPdf, setCurrentStep, setErrorMessage])

  const resetUploadState = useCallback((): void => {
    setSelectedFile(null)
    setPdfBase64(null)
    setGramaturaMode('same')
    setGramaturasPorModelo({})
    clearProcessedData()
  }, [setGramaturaMode, setGramaturasPorModelo, clearProcessedData])

  return {
    selectedFile,
    isUploading,
    isInspectingPdf,
    pdfBase64,
    isDragging,
    pageCount,
    totalPaginasOriginal,
    paginasExcluidas,
    paginasOriginaisMantidas,
    hasLoadedPageMetadata,
    hasProcessedPdf,
    isPageSelectionDirty,
    handleFileChange,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleRemoveFile,
    handleUploadPdf,
    handleTogglePageExclusion,
    handleRestoreAllPages,
    handleConfirmPages,
    resetUploadState
  }
}
