/**
 * Wizard de 4 etapas para Cálculo de Peso Médio por Peça
 * 
 * Etapas:
 * 1. Upload do PDF e extração de dados
 * 2. Inserir gramatura do tecido
 * 3. Revisar dados e distribuição
 * 4. Calcular e exibir resultado com opção de salvar/descartar
 */

import React, { useState, useEffect } from 'react'
import { isAxiosError } from 'axios'
import api from '../services/api.service'
import {
  useRiscoCorte,
  MedidaPagina,
  GradeItem,
  DistribuicaoTamanho,
  ModeloGrupo,
  ModelosInfo,
  RiscoCorteMultiplosResponse
} from '../contexts/RiscoCorteContext'
import '../styles/components/CalculoMedioPeca.css'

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
  // NOVO: Suporte a multi-grade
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

function CalculoMedioPeca(): React.JSX.Element {
  const {
    currentStep,
    setCurrentStep,
    nomeArquivo,
    setNomeArquivo,
    medidasPorPagina,
    setMedidasPorPagina,
    gramatura,
    setGramatura,
    distribuicaoTamanhos,
    setDistribuicaoTamanhos,
    resultado,
    setResultado,
    resetWizard,
    goToNextStep,
    goToPreviousStep,
    // Novos para múltiplos modelos
    modelosInfo,
    setModelosInfo,
    modelosAgrupados,
    setModelosAgrupados,
    resultadoMultiplos,
    setResultadoMultiplos,
    modeloAtivo,
    setModeloAtivo
  } = useRiscoCorte()

  // Estados locais para cada etapa
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [isCalculating, setIsCalculating] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [gramaturaInput, setGramaturaInput] = useState('')
  const [pdfBase64, setPdfBase64] = useState<string | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [gramaturaMode, setGramaturaMode] = useState<'same' | 'different'>('same')
  const [gramaturasPorModelo, setGramaturasPorModelo] = useState<Record<string, string>>({})

  // Helper: Calcular total de peças de uma lista de medidas (suporta multi-grade)
  const calcularTotalPecas = (medidas: MedidaPagina[]): number => {
    return medidas.reduce((acc, m) => {
      if (m.grades && m.grades.length > 0) {
        return acc + m.grades.reduce((sum, g) => sum + g.quantidade, 0)
      }
      return acc + m.P
    }, 0)
  }

  // Variáveis derivadas para múltiplos modelos (facilitam uso na UI)
  const temMultiplosModelos = modelosInfo?.tem_multiplos_modelos ?? false
  const modelosDetectados = modelosAgrupados.map(g => ({
    modelo_base: g.modelo_base,
    quantidade_paginas: g.quantidade_paginas
  }))
  const modeloSelecionado = modeloAtivo
  const setModeloSelecionado = setModeloAtivo

  // Mapa de medidas por modelo para acesso fácil
  const medidasPorModelo: Record<string, MedidaPagina[]> = {}
  for (const grupo of modelosAgrupados) {
    medidasPorModelo[grupo.modelo_base] = grupo.medidas
  }

  // Resultados múltiplos como array para a UI
  const resultadosMultiplos = resultadoMultiplos?.resultados?.map(r => ({
    modelo_base: r.modelo_base,
    resultado: {
      peso_medio_gramas_peca: r.peso_medio_gramas_peca,
      largura_total_cm: r.calculos_intermediarios?.largura_total_cm ?? 0,
      peso_total_kg: r.calculos_intermediarios?.peso_total_kg ?? 0,
      quantidade_total_pecas: r.quantidade_total_pecas
    }
  })) ?? []

  // Limpar mensagem de sucesso após 4 segundos
  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(''), 4000)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [successMessage])

  // Reset ao desmontar
  useEffect(() => {
    return () => {
      // Não resetar automaticamente - deixar usuário decidir
    }
  }, [])

  // ====================
  // ETAPA 1: UPLOAD PDF
  // ====================
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
    if (event.target.files && event.target.files[0]) {
      processFile(event.target.files[0])
    }
  }

  const processFile = (file: File): void => {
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
  }

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(true)
  }

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)
  }

  const handleDrop = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault()
    event.stopPropagation()
    setIsDragging(false)

    const files = event.dataTransfer.files
    if (files && files[0]) {
      processFile(files[0])
    }
  }

  const handleRemoveFile = (): void => {
    setSelectedFile(null)
    setPdfBase64(null)
    setErrorMessage('')
    setGramaturaMode('same')
    setGramaturasPorModelo({})
  }

  const handleUploadPdf = async (): Promise<void> => {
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

      // Extrair medidas de cada página
      if (!data.arrays?.codigo || data.arrays.codigo.length === 0) {
        setErrorMessage('Nenhum dado válido encontrado no PDF')
        setIsUploading(false)
        return
      }

      const medidas: MedidaPagina[] = []

      for (const item of data.arrays.codigo) {
        console.log('📋 [PDF] Processando página:', item.page_number, item)

        // Verificar se tem dados parseados E tem conteúdo
        if (item.parsed && item.has_content) {
          const parsed = item.parsed

          console.log('✅ [PDF] Dados parseados encontrados:', parsed)

          // Validar campos obrigatórios
          if (
            parsed.M &&
            parsed.COMPRIMENTO &&
            parsed.LARGURA &&
            parsed.N &&
            (parsed.grades?.length || (parsed.T && parsed.P))  // Aceita grades OU T/P
          ) {
            // Construir array de grades
            let grades: GradeItem[] = []

            if (parsed.grades && parsed.grades.length > 0) {
              // Usar grades do backend (multi-grade)
              grades = parsed.grades.map(g => ({
                tamanho: g.tamanho,
                quantidade: g.quantidade
              }))
            } else if (parsed.T && parsed.P) {
              // Fallback: criar grade única a partir de T/P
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
              // Campos legacy (primeiro item de grades para retrocompatibilidade)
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

      // Calcular distribuição de tamanhos
      const distribuicao = calcularDistribuicao(medidas)

      console.log('📊 [PDF] Distribuição calculada:', distribuicao)

      // Salvar no contexto
      setNomeArquivo(selectedFile.name)
      setMedidasPorPagina(medidas)
      setDistribuicaoTamanhos(distribuicao)

      // NOVO: Salvar informações de modelos
      if (data.modelos_info) {
        setModelosInfo(data.modelos_info)
        console.log('📊 [PDF] Modelos info:', data.modelos_info)

        // Se tem múltiplos modelos, agrupar medidas por modelo
        if (data.modelos_info.tem_multiplos_modelos) {
          const grupos = agruparMedidasPorModelo(medidas, data.modelos_info)
          setModelosAgrupados(grupos)
          // Definir primeiro modelo como ativo
          if (data.modelos_info.modelos_unicos.length > 0) {
            setModeloAtivo(data.modelos_info.modelos_unicos[0])
          }
          console.log('📊 [PDF] Múltiplos modelos detectados:', grupos)
        }
      }

      console.log('✅ [PDF] Dados salvos no contexto, avançando para gramatura')

      // Avançar para próxima etapa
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
  }

  // ====================
  // ETAPA 2: GRAMATURA
  // ====================
  const handleGramaturaChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const value = event.target.value
    setGramaturaInput(value)

    const numero = parseFloat(value)
    if (!isNaN(numero) && numero > 0) {
      setGramatura(numero)
    } else {
      setGramatura(null)
    }
  }

  const handleAvancarRevisao = (): void => {
    if (temMultiplosModelos && gramaturaMode === 'different') {
      // Validar que todos os modelos têm gramatura válida
      const todosValidos = modelosDetectados.every(m => {
        const val = parseFloat(gramaturasPorModelo[m.modelo_base] ?? '')
        return !isNaN(val) && val > 0
      })
      if (!todosValidos) return

      // Usar a primeira gramatura como fallback global
      const primeiraGramatura = parseFloat(Object.values(gramaturasPorModelo)[0])
      setGramatura(primeiraGramatura)
      setGramaturaInput(Object.values(gramaturasPorModelo)[0])
      goToNextStep()
    } else if (gramatura && gramatura > 0) {
      goToNextStep()
    }
  }

  // ====================
  // ETAPA 3: REVISÃO
  // ====================
  const handleConfirmarRevisao = async (): Promise<void> => {
    if (!gramatura || medidasPorPagina.length === 0) {
      setErrorMessage('Dados incompletos para cálculo')
      return
    }

    setIsCalculating(true)
    setErrorMessage('')

    try {
      // Verificar se tem múltiplos modelos
      const temMultiplosModelos = modelosInfo?.tem_multiplos_modelos && modelosAgrupados.length > 1

      if (temMultiplosModelos) {
        // NOVO FLUXO: Múltiplos modelos
        console.log('📊 [Cálculo] Processando MÚLTIPLOS modelos:', modelosAgrupados.length)

        // Preparar grupos com comprimento_arredondado
        const gruposComLargura = modelosAgrupados.map(grupo => ({
          modelo_base: grupo.modelo_base,
          paginas: grupo.paginas,
          quantidade_paginas: grupo.quantidade_paginas,
          medidas: grupo.medidas.map(medida => ({
            ...medida,
            comprimento_arredondado: Math.ceil(medida.COMPRIMENTO) + 3
          }))
        }))

        const payloadMultiplos: Record<string, unknown> = {
          nome_arquivo: nomeArquivo,
          gramatura_metro: gramatura,
          modelos: gruposComLargura,
          pdf_base64: pdfBase64
        }

        // Se gramatura diferente por modelo, enviar mapa
        if (gramaturaMode === 'different' && Object.keys(gramaturasPorModelo).length > 0) {
          payloadMultiplos.gramaturas_por_modelo = Object.fromEntries(
            Object.entries(gramaturasPorModelo)
              .map(([k, v]) => [k, parseFloat(v)])
              .filter(([, v]) => typeof v === 'number' && v > 0)
          )
        }

        console.log('📊 [Cálculo] Enviando para calcular-multiplos:', payloadMultiplos)

        const response = await api.post<RiscoCorteMultiplosResponse>(
          '/api/riscos-corte/calcular-multiplos',
          payloadMultiplos
        )

        console.log('✅ [Cálculo] Resultados múltiplos recebidos:', response.data)
        setResultadoMultiplos(response.data)
        setResultado(null) // Limpar resultado único
        setCurrentStep('resultado')

      } else {
        // FLUXO ORIGINAL: Modelo único
        console.log('📊 [Cálculo] Processando modelo ÚNICO')

        // Adicionar comprimento_arredondado a cada medida (ceil(COMPRIMENTO) + 3)
        const medidasComComprimentoArredondado = medidasPorPagina.map(medida => ({
          ...medida,
          comprimento_arredondado: Math.ceil(medida.COMPRIMENTO) + 3
        }))

        console.log('📊 [Cálculo] Enviando dados:', {
          nome_arquivo: nomeArquivo,
          gramatura_metro: gramatura,
          medidas_por_pagina: medidasComComprimentoArredondado
        })

        const payload = {
          nome_arquivo: nomeArquivo,
          gramatura_metro: gramatura,
          medidas_por_pagina: medidasComComprimentoArredondado,
          pdf_base64: pdfBase64
        }

        const response = await api.post('/api/riscos-corte/calcular', payload)

        console.log('✅ [Cálculo] Resultado recebido:', response.data)
        setResultado(response.data)
        setResultadoMultiplos(null) // Limpar resultados múltiplos
        setCurrentStep('resultado')
      }

    } catch (error) {
      console.error('❌ [Cálculo] Erro ao calcular:', error)
      if (isAxiosError(error)) {
        const errorDetail = error.response?.data?.detail
        // Se detail é um array de erros de validação
        if (Array.isArray(errorDetail)) {
          const errorMessages = errorDetail.map((err: any) =>
            `${err.loc?.join('.')} - ${err.msg}`
          ).join(', ')
          setErrorMessage(`Erro de validação: ${errorMessages}`)
        } else {
          setErrorMessage(errorDetail || 'Erro ao calcular peso médio')
        }
        console.error('❌ [Cálculo] Detalhes do erro:', error.response?.data)
      } else {
        setErrorMessage('Erro desconhecido ao realizar cálculo')
      }
    } finally {
      setIsCalculating(false)
    }
  }

  // ====================
  // ETAPA 4: RESULTADO
  // ====================
  const handleSalvarResultado = (): void => {
    // Resultado já foi salvo no backend durante o cálculo
    // Apenas resetar wizard e voltar ao início
    const qtdModelos = resultadoMultiplos ? resultadoMultiplos.quantidade_modelos : 1
    setSuccessMessage(`✅ ${qtdModelos} registro(s) salvo(s) com sucesso!`)
    resetWizard()
    setSelectedFile(null)
    setGramaturaInput('')
    setPdfBase64(null)
    setGramaturaMode('same')
    setGramaturasPorModelo({})
  }

  const handleDescartarResultado = async (): Promise<void> => {
    try {
      // Se tem resultados múltiplos, deletar todos
      if (resultadoMultiplos) {
        for (const item of resultadoMultiplos.resultados) {
          await api.delete(`/api/riscos-corte/${item.id}`)
        }
        setSuccessMessage(`✅ ${resultadoMultiplos.quantidade_modelos} registro(s) descartado(s)`)
      } else if (resultado?.id) {
        // Resultado único
        await api.delete(`/api/riscos-corte/${resultado.id}`)
        setSuccessMessage('✅ Resultado descartado')
      }

      resetWizard()
      setSelectedFile(null)
      setGramaturaInput('')
      setPdfBase64(null)
      setGramaturaMode('same')
      setGramaturasPorModelo({})
    } catch (error) {
      console.error('Erro ao descartar resultado:', error)
      setErrorMessage('Erro ao descartar resultado')
    }
  }

  // ====================
  // HELPERS
  // ====================
  const calcularDistribuicao = (medidas: MedidaPagina[]): DistribuicaoTamanho[] => {
    const map = new Map<string, number>()
    let total = 0

    for (const medida of medidas) {
      // MULTI-GRADE: Se tem grades, iterar sobre todas
      if (medida.grades && medida.grades.length > 0) {
        for (const grade of medida.grades) {
          const atual = map.get(grade.tamanho) || 0
          map.set(grade.tamanho, atual + grade.quantidade)
          total += grade.quantidade
        }
      } else {
        // Fallback para T/P (retrocompatibilidade)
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

    // Ordenar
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

  // NOVO: Agrupar medidas por modelo base
  const agruparMedidasPorModelo = (medidas: MedidaPagina[], info: ModelosInfo): ModeloGrupo[] => {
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

  // NOVO: Obter distribuição de tamanhos para um modelo específico
  const _getDistribuicaoModelo = (modeloBase: string): DistribuicaoTamanho[] => {
    const grupo = modelosAgrupados.find(g => g.modelo_base === modeloBase)
    if (!grupo) return []
    return calcularDistribuicao(grupo.medidas)
  }
  // Função reservada para uso futuro
  void _getDistribuicaoModelo

  // ====================
  // RENDER
  // ====================
  return (
    <div className="calculo-medio-peca">
      <div className="wizard-header">
        <h2>Cálculo de Peso Médio por Peça</h2>

        <div className="wizard-progress">
          <div className={`step ${currentStep === 'upload' ? 'active' : ''} ${['gramatura', 'revisao', 'resultado'].includes(currentStep) ? 'completed' : ''}`}>
            <div className="step-number">1</div>
            <div className="step-label">Upload PDF</div>
          </div>

          <div className="progress-line"></div>

          <div className={`step ${currentStep === 'gramatura' ? 'active' : ''} ${['revisao', 'resultado'].includes(currentStep) ? 'completed' : ''}`}>
            <div className="step-number">2</div>
            <div className="step-label">Gramatura</div>
          </div>

          <div className="progress-line"></div>

          <div className={`step ${currentStep === 'revisao' ? 'active' : ''} ${currentStep === 'resultado' ? 'completed' : ''}`}>
            <div className="step-number">3</div>
            <div className="step-label">Revisão</div>
          </div>

          <div className="progress-line"></div>

          <div className={`step ${currentStep === 'resultado' ? 'active' : ''}`}>
            <div className="step-number">4</div>
            <div className="step-label">Resultado</div>
          </div>
        </div>
      </div>

      <div className="wizard-content">
        {successMessage && (
          <div className="success-message" style={{ background: 'var(--color-success-bg, #d4edda)', color: 'var(--color-success-text, #155724)', padding: '12px 16px', borderRadius: '8px', marginBottom: '16px', fontWeight: 500 }}>
            {successMessage}
          </div>
        )}
        {errorMessage && (
          <div className="error-message">
            {errorMessage}
          </div>
        )}

        {/* ETAPA 1: UPLOAD */}
        {currentStep === 'upload' && (
          <div className="step-content">
            <h3>1. Selecione o arquivo PDF do risco de corte</h3>
            <p className="step-description">
              O PDF deve conter as informações de medidas de cada página do risco.
            </p>

            <div
              className={`upload-area ${isDragging ? 'dragging' : ''} ${selectedFile ? 'has-file' : ''}`}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
            >
              {!selectedFile ? (
                <>
                  <div className="upload-icon">📄</div>
                  <div className="upload-text">
                    <p className="upload-main-text">Arraste e solte o arquivo PDF aqui</p>
                    <p className="upload-sub-text">ou</p>
                  </div>
                  <label className="upload-button">
                    <input
                      type="file"
                      accept=".pdf"
                      onChange={handleFileChange}
                      disabled={isUploading}
                    />
                    Escolher arquivo
                  </label>
                  <p className="upload-hint">Formatos aceitos: PDF</p>
                </>
              ) : (
                <div className="file-preview">
                  <div className="file-info">
                    <div className="file-icon">📄</div>
                    <div className="file-details">
                      <span className="file-name">{selectedFile.name}</span>
                      <span className="file-size">{(selectedFile.size / 1024).toFixed(1)} KB</span>
                    </div>
                    <button
                      className="file-remove"
                      onClick={handleRemoveFile}
                      title="Remover arquivo"
                      disabled={isUploading}
                    >
                      ✕
                    </button>
                  </div>
                  <div className="file-status">
                    <span className="status-icon">✓</span>
                    <span>Arquivo pronto para processamento</span>
                  </div>
                </div>
              )}
            </div>

            {selectedFile && (
              <div className="upload-actions">
                <button
                  onClick={handleUploadPdf}
                  disabled={!selectedFile || isUploading}
                  className="btn-primary btn-process"
                >
                  {isUploading ? (
                    <>
                      <span className="spinner-small"></span>
                      Processando...
                    </>
                  ) : (
                    <>
                      <span>🔍</span>
                      Processar PDF
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        )}

        {/* ETAPA 2: GRAMATURA */}
        {currentStep === 'gramatura' && (
          <div className="step-content">
            <h3>2. Informe a gramatura do tecido</h3>
            <p className="step-description">
              Gramatura em gramas por metro (g/m). Este valor será usado para calcular o peso total.
            </p>

            {/* Banner de múltiplos modelos detectados */}
            {temMultiplosModelos && modelosDetectados.length > 0 && (
              <div className="multiplos-modelos-banner">
                <div className="banner-icon">📦</div>
                <div className="banner-content">
                  <strong>{modelosDetectados.length} referências detectadas neste PDF</strong>
                  <p>
                    {modelosDetectados.map(m => `${m.modelo_base} (${m.quantidade_paginas} pág)`).join(', ')}
                  </p>
                </div>
              </div>
            )}

            {/* Toggle: mesma gramatura ou diferente por modelo */}
            {temMultiplosModelos && modelosDetectados.length > 0 && (
              <div className="gramatura-mode-toggle">
                <label className="gramatura-mode-label">Gramatura por referência:</label>
                <div className="gramatura-mode-options">
                  <label className={`gramatura-mode-option ${gramaturaMode === 'same' ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="gramaturaMode"
                      value="same"
                      checked={gramaturaMode === 'same'}
                      onChange={() => setGramaturaMode('same')}
                    />
                    Mesma gramatura para todos
                  </label>
                  <label className={`gramatura-mode-option ${gramaturaMode === 'different' ? 'active' : ''}`}>
                    <input
                      type="radio"
                      name="gramaturaMode"
                      value="different"
                      checked={gramaturaMode === 'different'}
                      onChange={() => setGramaturaMode('different')}
                    />
                    Gramatura diferente por referência
                  </label>
                </div>
              </div>
            )}

            {/* Input único (modo padrão ou "mesma gramatura") */}
            {(!temMultiplosModelos || gramaturaMode === 'same') && (
              <div className="form-group">
                <label htmlFor="gramatura">Gramatura (g/m):</label>
                <input
                  id="gramatura"
                  type="number"
                  step="0.01"
                  min="0"
                  value={gramaturaInput}
                  onChange={handleGramaturaChange}
                  placeholder="Ex: 150.5"
                />
              </div>
            )}

            {/* Inputs por modelo (modo "diferente") */}
            {temMultiplosModelos && gramaturaMode === 'different' && (
              <div className="gramatura-por-modelo">
                {modelosDetectados.map(modelo => (
                  <div key={modelo.modelo_base} className="form-group gramatura-modelo-item">
                    <label htmlFor={`gramatura-${modelo.modelo_base}`}>
                      {modelo.modelo_base} <span className="gramatura-modelo-pages">({modelo.quantidade_paginas} páginas)</span>
                    </label>
                    <div className="gramatura-input-wrapper">
                      <input
                        id={`gramatura-${modelo.modelo_base}`}
                        type="number"
                        step="0.01"
                        min="0"
                        value={gramaturasPorModelo[modelo.modelo_base] ?? ''}
                        onChange={(e) => {
                          setGramaturasPorModelo(prev => ({
                            ...prev,
                            [modelo.modelo_base]: e.target.value
                          }))
                        }}
                        placeholder="Ex: 150.5"
                      />
                      <span className="gramatura-unit">g/m</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="info-box info-box-enhanced">
              <h4>Resumo do PDF Processado</h4>
              <div className="info-grid-compact">
                <div className="info-item-compact">
                  <span className="info-label-compact">Arquivo:</span>
                  <span className="info-value-compact">{nomeArquivo}</span>
                </div>
                <div className="info-item-compact">
                  <span className="info-label-compact">Páginas processadas:</span>
                  <span className="info-value-compact highlight">{medidasPorPagina.length}</span>
                </div>
                <div className="info-item-compact">
                  <span className="info-label-compact">Total de peças:</span>
                  <span className="info-value-compact highlight">{calcularTotalPecas(medidasPorPagina)}</span>
                </div>
                {medidasPorPagina.length > 0 && (
                  <>
                    <div className="info-item-compact">
                      <span className="info-label-compact">Tamanhos detectados:</span>
                      <span className="info-value-compact">
                        {Array.from(new Set(medidasPorPagina.flatMap(m =>
                          m.grades?.map(g => g.tamanho) || [m.T]
                        ))).sort((a, b) => {
                          const aNum = parseInt(a)
                          const bNum = parseInt(b)
                          if (!isNaN(aNum) && !isNaN(bNum)) return aNum - bNum
                          return a.localeCompare(b)
                        }).join(', ')}
                      </span>
                    </div>
                    <div className="info-item-compact">
                      <span className="info-label-compact">Largura média:</span>
                      <span className="info-value-compact">
                        {(medidasPorPagina.reduce((acc, m) => acc + m.LARGURA, 0) / medidasPorPagina.length).toFixed(1)} cm
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="wizard-actions">
              <button onClick={goToPreviousStep} className="btn-secondary">
                Voltar
              </button>
              <button
                onClick={handleAvancarRevisao}
                disabled={
                  temMultiplosModelos && gramaturaMode === 'different'
                    ? !modelosDetectados.every(m => {
                        const val = parseFloat(gramaturasPorModelo[m.modelo_base] ?? '')
                        return !isNaN(val) && val > 0
                      })
                    : !gramatura || gramatura <= 0
                }
                className="btn-primary"
              >
                Próximo
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 3: REVISÃO */}
        {currentStep === 'revisao' && (
          <div className="step-content">
            <h3>3. Revise os dados antes de calcular</h3>

            {/* Banner de múltiplos modelos */}
            {temMultiplosModelos && modelosDetectados.length > 0 && (
              <div className="multiplos-modelos-banner">
                <div className="banner-icon">📦</div>
                <div className="banner-content">
                  <strong>{modelosDetectados.length} modelos detectados</strong>
                  <p>O PDF contém peças de diferentes modelos. Serão calculados pesos médios separados para cada um.</p>
                </div>
              </div>
            )}

            <div className="revisao-summary">
              <div className="summary-card">
                <h4>Informações Gerais</h4>
                <p><strong>Arquivo:</strong> {nomeArquivo}</p>
                {temMultiplosModelos && gramaturaMode === 'different' ? (
                  <div className="gramatura-resumo-modelos">
                    <strong>Gramatura por referência:</strong>
                    {modelosDetectados.map(m => (
                      <p key={m.modelo_base} className="gramatura-resumo-item">
                        {m.modelo_base}: <strong>{gramaturasPorModelo[m.modelo_base] ?? '—'} g/m</strong>
                      </p>
                    ))}
                  </div>
                ) : (
                  <p><strong>Gramatura:</strong> {gramatura} g/m</p>
                )}
                <p><strong>Páginas:</strong> {medidasPorPagina.length}</p>
                <p><strong>Total de peças:</strong> {calcularTotalPecas(medidasPorPagina)}</p>
              </div>

              {/* Se tem múltiplos modelos, mostrar tabs/acordeões por modelo */}
              {temMultiplosModelos && modelosDetectados.length > 0 ? (
                <div className="modelos-tabs-container">
                  {/* Tabs de seleção de modelo */}
                  <div className="modelos-tabs">
                    {modelosDetectados.map((modelo) => (
                      <button
                        key={modelo.modelo_base}
                        className={`modelo-tab ${modeloSelecionado === modelo.modelo_base ? 'active' : ''}`}
                        onClick={() => setModeloSelecionado(modelo.modelo_base)}
                      >
                        {modelo.modelo_base}
                        <span className="tab-badge">{modelo.quantidade_paginas} pág</span>
                      </button>
                    ))}
                  </div>

                  {/* Conteúdo do modelo selecionado */}
                  {modeloSelecionado && medidasPorModelo[modeloSelecionado] && (
                    <div className="modelo-content">
                      <div className="summary-card">
                        <h4>Modelo: {modeloSelecionado}</h4>
                        <p><strong>Páginas:</strong> {medidasPorModelo[modeloSelecionado].length}</p>
                        <p><strong>Total de peças:</strong> {calcularTotalPecas(medidasPorModelo[modeloSelecionado])}</p>
                        {gramaturaMode === 'different' && gramaturasPorModelo[modeloSelecionado] ? (
                          <p><strong>Gramatura:</strong> {gramaturasPorModelo[modeloSelecionado]} g/m</p>
                        ) : (
                          <p><strong>Gramatura:</strong> {gramatura} g/m</p>
                        )}
                      </div>

                      <div className="summary-card">
                        <h4>Medidas por Página</h4>
                        <div className="medidas-preview medidas-scrollable">
                          {medidasPorModelo[modeloSelecionado].map((medida) => (
                            <div key={medida.pagina} className="medida-item">
                              <span>Pág {medida.pagina}:</span>
                              <span>L={medida.LARGURA}cm</span>
                              <span>C={medida.COMPRIMENTO}cm</span>
                              {/* Multi-grade: exibir todas as grades */}
                              {medida.grades && medida.grades.length > 0 ? (
                                medida.grades.map((grade, idx) => (
                                  <span key={idx} className="grade-item">
                                    T={grade.tamanho} P={grade.quantidade}
                                  </span>
                                ))
                              ) : (
                                <>
                                  <span>T={medida.T}</span>
                                  <span>P={medida.P}</span>
                                </>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  {/* Visualização padrão para modelo único */}
                  <div className="summary-card">
                    <h4>Distribuição de Tamanhos</h4>
                    <div className="tamanhos-grid">
                      {distribuicaoTamanhos.map((dist) => (
                        <div key={dist.tamanho} className="tamanho-item">
                          <span className="tamanho-label">{dist.tamanho}</span>
                          <span className="tamanho-qtd">{dist.quantidade} peças</span>
                          <span className="tamanho-perc">({dist.percentual}%)</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="summary-card">
                    <h4>Medidas por Página</h4>
                    <div className="medidas-preview medidas-scrollable">
                      {medidasPorPagina.map((medida) => (
                        <div key={medida.pagina} className="medida-item">
                          <span>Pág {medida.pagina}:</span>
                          <span>L={medida.LARGURA}cm</span>
                          <span>C={medida.COMPRIMENTO}cm</span>
                          {/* Multi-grade: exibir todas as grades */}
                          {medida.grades && medida.grades.length > 0 ? (
                            medida.grades.map((grade, idx) => (
                              <span key={idx} className="grade-item">
                                T={grade.tamanho} P={grade.quantidade}
                              </span>
                            ))
                          ) : (
                            <>
                              <span>T={medida.T}</span>
                              <span>P={medida.P}</span>
                            </>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="wizard-actions">
              <button onClick={goToPreviousStep} className="btn-secondary">
                Voltar
              </button>
              <button
                onClick={handleConfirmarRevisao}
                disabled={isCalculating}
                className="btn-primary"
              >
                {isCalculating ? 'Calculando...' : temMultiplosModelos ? `Calcular ${modelosDetectados.length} Modelos` : 'Calcular Peso Médio'}
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 4: RESULTADO */}
        {currentStep === 'resultado' && (resultado || resultadosMultiplos.length > 0) && (
          <div className="step-content">
            <h3>✅ Cálculo Concluído</h3>

            {/* Resultados para múltiplos modelos */}
            {temMultiplosModelos && resultadosMultiplos.length > 0 ? (
              <>
                <div className="multiplos-resultados-header">
                  <div className="header-icon">📊</div>
                  <div className="header-content">
                    <strong>{resultadosMultiplos.length} modelos calculados</strong>
                    <p>Cada modelo terá seu peso médio salvo separadamente no histórico.</p>
                  </div>
                </div>

                <div className="resultados-grid">
                  {resultadosMultiplos.map((res) => (
                    <div key={res.modelo_base} className="resultado-modelo-card">
                      <div className="modelo-header">
                        <span className="modelo-icon">📦</span>
                        <h4>{res.modelo_base}</h4>
                      </div>

                      <div className="peso-medio-destaque">
                        <div className="peso-valor">{res.resultado.peso_medio_gramas_peca} g</div>
                        <p className="peso-label">peso médio/peça</p>
                      </div>

                      <div className="modelo-detalhes">
                        <p><strong>Comprimento total:</strong> {res.resultado.largura_total_cm.toFixed(2)} cm</p>
                        <p><strong>Peso total:</strong> {res.resultado.peso_total_kg.toFixed(3)} kg</p>
                        <p><strong>Qtd peças:</strong> {res.resultado.quantidade_total_pecas}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : resultado ? (
              <>
                {/* Resultado único (comportamento original) */}
                <div className="resultado-destaque">
                  <div className="peso-medio-card">
                    <h4>Peso Médio por Peça</h4>
                    <div className="peso-valor">
                      {resultado.peso_medio_gramas_peca} g
                    </div>
                    <p className="peso-descricao">
                      Peso individual estimado para cada peça produzida
                    </p>
                  </div>
                </div>

                <div className="resultado-detalhes">
                  <div className="detalhe-card">
                    <h5>Informações do Cálculo</h5>
                    <p><strong>Comprimento total:</strong> {resultado.largura_total_cm.toFixed(2)} cm</p>
                    <p><strong>Peso total:</strong> {resultado.peso_total_kg.toFixed(3)} kg</p>
                    <p><strong>Quantidade de peças:</strong> {resultado.quantidade_total_pecas}</p>
                    <p><strong>Gramatura utilizada:</strong> {resultado.gramatura_metro} g/m</p>
                  </div>

                  <div className="detalhe-card">
                    <h5>Cálculos Intermediários</h5>
                    <p><strong>Peso médio sem segurança:</strong> {resultado.calculos_intermediarios.peso_medio_sem_seguranca.toFixed(2)} g</p>
                    <p><strong>Margem de segurança:</strong> +1g</p>
                    <p><strong>Peso final (média):</strong> {resultado.calculos_intermediarios.peso_medio_final} g</p>
                  </div>

                  {/* Tabela de gramatura por tamanho removida — o cálculo real
                      de consumo por tamanho é feito no módulo de Distribuição */}
                </div>
              </>
            ) : null}

            <div className="wizard-actions final">
              <button onClick={handleDescartarResultado} className="btn-danger">
                Descartar{temMultiplosModelos && resultadosMultiplos.length > 1 ? ' Todos' : ''}
              </button>
              <button onClick={handleSalvarResultado} className="btn-success">
                Confirmar e Salvar{temMultiplosModelos && resultadosMultiplos.length > 1 ? ` (${resultadosMultiplos.length} registros)` : ''}
              </button>
            </div>

            <p className="resultado-info">
              {temMultiplosModelos && resultadosMultiplos.length > 0
                ? `Os ${resultadosMultiplos.length} resultados foram automaticamente salvos no histórico. Você pode descartá-los ou confirmá-los.`
                : 'O resultado foi automaticamente salvo no histórico. Você pode descartá-lo ou confirmá-lo para continuar.'
              }
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export default CalculoMedioPeca
