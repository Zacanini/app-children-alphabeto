import { useState, useCallback } from 'react'
import { useRiscoCorte } from '../../../contexts/RiscoCorteContext'
import {
  RiscoPdfError,
  inspecionarPdf,
  processarPdf
} from '../../../services/risco-pdf.service'
import { calcularDistribuicao, agruparMedidasPorModelo } from '../utils'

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

    try {
      const info = await inspecionarPdf(file)
      setPageCount(info.pageCount)
      setTotalPaginasOriginal(info.totalPaginasOriginal)
      setPaginasOriginaisMantidas(info.paginasOriginaisMantidas)
      setHasLoadedPageMetadata(true)
    } catch (error) {
      setErrorMessage(
        error instanceof RiscoPdfError ? error.message : 'Erro desconhecido ao ler as páginas do PDF'
      )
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

    try {
      const processado = await processarPdf(selectedFile, paginasExcluidas)

      setNomeArquivo(selectedFile.name)
      setMedidasPorPagina(processado.medidas)
      setDistribuicaoTamanhos(calcularDistribuicao(processado.medidas))
      setPageCount(processado.pageCount)
      setTotalPaginasOriginal(processado.totalPaginasOriginal)
      setPaginasExcluidas(processado.paginasExcluidas)
      setPaginasOriginaisMantidas(processado.paginasOriginaisMantidas)
      setPdfBase64(processado.pdfBase64Efetivo ?? pdfBase64)
      setHasLoadedPageMetadata(true)
      setHasProcessedPdf(true)
      setIsPageSelectionDirty(false)

      if (processado.modelosInfo) {
        setModelosInfo(processado.modelosInfo)

        if (processado.modelosInfo.tem_multiplos_modelos) {
          setModelosAgrupados(agruparMedidasPorModelo(processado.medidas, processado.modelosInfo))
          if (processado.modelosInfo.modelos_unicos.length > 0) {
            setModeloAtivo(processado.modelosInfo.modelos_unicos[0])
          }
        }
      } else {
        setModelosInfo(null)
        setModelosAgrupados([])
        setModeloAtivo(null)
      }

      if (advanceAfterProcess) {
        setCurrentStep('gramatura')
      }
    } catch (error) {
      setErrorMessage(
        error instanceof RiscoPdfError ? error.message : 'Erro desconhecido ao processar PDF'
      )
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
