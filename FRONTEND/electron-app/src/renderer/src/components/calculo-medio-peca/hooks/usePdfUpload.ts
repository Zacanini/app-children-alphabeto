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
  filename: string
  page_count: number
  arrays?: {
    codigo: Array<{
      page_number: number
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
  pdfBase64: string | null
  isDragging: boolean
  handleFileChange: (event: React.ChangeEvent<HTMLInputElement>) => void
  handleDragOver: (event: React.DragEvent<HTMLDivElement>) => void
  handleDragLeave: (event: React.DragEvent<HTMLDivElement>) => void
  handleDrop: (event: React.DragEvent<HTMLDivElement>) => void
  handleRemoveFile: () => void
  handleUploadPdf: () => Promise<void>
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
  const [pdfBase64, setPdfBase64] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)

  const processFile = useCallback((file: File): void => {
    if (file.type !== 'application/pdf') {
      setErrorMessage('Por favor, selecione um arquivo PDF válido')
      return
    }
    setSelectedFile(file)
    setErrorMessage('')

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
  }, [setErrorMessage])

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
  }, [setErrorMessage, setGramaturaMode, setGramaturasPorModelo])

  const handleUploadPdf = useCallback(async (): Promise<void> => {
    if (!selectedFile) {
      setErrorMessage('Selecione um arquivo PDF')
      return
    }

    setIsUploading(true)
    setErrorMessage('')

    const formData = new FormData()
    formData.append('file', selectedFile)

    try {
      const response = await api.post<BackendUploadResponse>('/upload-pdf/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      })

      const data = response.data

      console.log('📄 [PDF] Resposta do backend:', data)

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
      }

      console.log('✅ [PDF] Dados salvos no contexto, avançando para gramatura')

      setCurrentStep('gramatura')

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
  }, [selectedFile, setErrorMessage, setCurrentStep, setNomeArquivo, setMedidasPorPagina, setDistribuicaoTamanhos, setModelosInfo, setModelosAgrupados, setModeloAtivo])

  const resetUploadState = useCallback((): void => {
    setSelectedFile(null)
    setPdfBase64(null)
    setGramaturaMode('same')
    setGramaturasPorModelo({})
  }, [setGramaturaMode, setGramaturasPorModelo])

  return {
    selectedFile,
    isUploading,
    pdfBase64,
    isDragging,
    handleFileChange,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleRemoveFile,
    handleUploadPdf,
    resetUploadState
  }
}
