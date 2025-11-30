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
import { useRiscoCorte, MedidaPagina, DistribuicaoTamanho } from '../contexts/RiscoCorteContext'
import '../styles/components/CalculoMedioPeca.css'

interface BackendParsedData {
  M?: string
  COMPRIMENTO?: string
  LARGURA?: string
  NTP?: string
  N?: string
  T?: string
  P?: string
  raw?: string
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
    goToPreviousStep
  } = useRiscoCorte()

  // Estados locais para cada etapa
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [isCalculating, setIsCalculating] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [gramaturaInput, setGramaturaInput] = useState('')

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
      setSelectedFile(event.target.files[0])
      setErrorMessage('')
    }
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
            parsed.T &&
            parsed.P
          ) {
            const medida: MedidaPagina = {
              pagina: item.page_number,
              M: parsed.M,
              COMPRIMENTO: parseFloat(parsed.COMPRIMENTO),
              LARGURA: parseFloat(parsed.LARGURA),
              N: parseInt(parsed.N),
              T: parsed.T,
              P: parseInt(parsed.P)
            }
            medidas.push(medida)
            console.log('✅ [PDF] Medida adicionada:', medida)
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
    if (gramatura && gramatura > 0) {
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
      // Adicionar largura_arredondada a cada medida (ceil(LARGURA) + 3)
      const medidasComLarguraArredondada = medidasPorPagina.map(medida => ({
        ...medida,
        largura_arredondada: Math.ceil(medida.LARGURA) + 3
      }))

      console.log('📊 [Cálculo] Enviando dados:', {
        nome_arquivo: nomeArquivo,
        gramatura_metro: gramatura,
        medidas_por_pagina: medidasComLarguraArredondada
      })

      const payload = {
        nome_arquivo: nomeArquivo,
        gramatura_metro: gramatura,
        medidas_por_pagina: medidasComLarguraArredondada
      }

      const response = await api.post('/api/riscos-corte/calcular', payload)
      
      console.log('✅ [Cálculo] Resultado recebido:', response.data)
      setResultado(response.data)
      setCurrentStep('resultado')
      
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
    alert('Resultado salvo com sucesso!')
    resetWizard()
    setSelectedFile(null)
    setGramaturaInput('')
  }

  const handleDescartarResultado = async (): Promise<void> => {
    if (!resultado?.id) return

    try {
      await api.delete(`/api/riscos-corte/${resultado.id}`)
      alert('Resultado descartado')
      resetWizard()
      setSelectedFile(null)
      setGramaturaInput('')
    } catch (error) {
      console.error('Erro ao descartar resultado:', error)
      alert('Erro ao descartar resultado')
    }
  }

  // ====================
  // HELPERS
  // ====================
  const calcularDistribuicao = (medidas: MedidaPagina[]): DistribuicaoTamanho[] => {
    const map = new Map<string, number>()
    let total = 0

    for (const medida of medidas) {
      const atual = map.get(medida.T) || 0
      map.set(medida.T, atual + medida.P)
      total += medida.P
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
            
            <div className="upload-area">
              <input
                type="file"
                accept=".pdf"
                onChange={handleFileChange}
                disabled={isUploading}
              />
              
              {selectedFile && (
                <p className="selected-file">
                  Arquivo selecionado: <strong>{selectedFile.name}</strong>
                </p>
              )}
              
              <button
                onClick={handleUploadPdf}
                disabled={!selectedFile || isUploading}
                className="btn-primary"
              >
                {isUploading ? 'Processando...' : 'Processar PDF'}
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 2: GRAMATURA */}
        {currentStep === 'gramatura' && (
          <div className="step-content">
            <h3>2. Informe a gramatura do tecido</h3>
            <p className="step-description">
              Gramatura em gramas por metro (g/m). Este valor será usado para calcular o peso total.
            </p>
            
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
            
            <div className="info-box">
              <p><strong>Arquivo:</strong> {nomeArquivo}</p>
              <p><strong>Páginas processadas:</strong> {medidasPorPagina.length}</p>
              <p><strong>Total de peças:</strong> {medidasPorPagina.reduce((acc, m) => acc + m.P, 0)}</p>
            </div>
            
            <div className="wizard-actions">
              <button onClick={goToPreviousStep} className="btn-secondary">
                Voltar
              </button>
              <button
                onClick={handleAvancarRevisao}
                disabled={!gramatura || gramatura <= 0}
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
            
            <div className="revisao-summary">
              <div className="summary-card">
                <h4>Informações Gerais</h4>
                <p><strong>Arquivo:</strong> {nomeArquivo}</p>
                <p><strong>Gramatura:</strong> {gramatura} g/m</p>
                <p><strong>Páginas:</strong> {medidasPorPagina.length}</p>
                <p><strong>Total de peças:</strong> {medidasPorPagina.reduce((acc, m) => acc + m.P, 0)}</p>
              </div>
              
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
                <h4>Medidas por Página (primeiras 5)</h4>
                <div className="medidas-preview">
                  {medidasPorPagina.slice(0, 5).map((medida) => (
                    <div key={medida.pagina} className="medida-item">
                      <span>Pág {medida.pagina}:</span>
                      <span>L={medida.LARGURA}cm</span>
                      <span>C={medida.COMPRIMENTO}cm</span>
                      <span>T={medida.T}</span>
                      <span>P={medida.P}</span>
                    </div>
                  ))}
                  {medidasPorPagina.length > 5 && (
                    <p className="mais-itens">... e mais {medidasPorPagina.length - 5} páginas</p>
                  )}
                </div>
              </div>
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
                {isCalculating ? 'Calculando...' : 'Calcular Peso Médio'}
              </button>
            </div>
          </div>
        )}

        {/* ETAPA 4: RESULTADO */}
        {currentStep === 'resultado' && resultado && (
          <div className="step-content">
            <h3>✅ Cálculo Concluído</h3>
            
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
                <p><strong>Largura total:</strong> {resultado.largura_total_cm.toFixed(2)} cm</p>
                <p><strong>Peso total:</strong> {resultado.peso_total_kg.toFixed(3)} kg</p>
                <p><strong>Quantidade de peças:</strong> {resultado.quantidade_total_pecas}</p>
                <p><strong>Gramatura utilizada:</strong> {resultado.gramatura_metro} g/m</p>
              </div>
              
              <div className="detalhe-card">
                <h5>Cálculos Intermediários</h5>
                <p><strong>Peso médio sem segurança:</strong> {resultado.calculos_intermediarios.peso_medio_sem_seguranca.toFixed(2)} g</p>
                <p><strong>Margem de segurança:</strong> +1g</p>
                <p><strong>Peso final:</strong> {resultado.calculos_intermediarios.peso_medio_final} g</p>
              </div>
            </div>
            
            <div className="wizard-actions final">
              <button onClick={handleDescartarResultado} className="btn-danger">
                Descartar
              </button>
              <button onClick={handleSalvarResultado} className="btn-success">
                Confirmar e Salvar
              </button>
            </div>
            
            <p className="resultado-info">
              O resultado foi automaticamente salvo no histórico. Você pode descartá-lo ou confirmá-lo para continuar.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}

export default CalculoMedioPeca
