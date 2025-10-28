import React, { useState, lazy, Suspense, useTransition } from 'react'
import { isAxiosError } from 'axios'
import api from '../services/api.service'
import '../styles/components/PdfUpload.css'
import Activity from './ui/Activity'

const TwoInOneButton = lazy(() => import('./TwoInOneButton'))

interface BackendResponse {
  filename: string
  page_count: number
  bounding_boxes: {
    codigo: {
      x0: number
      y0: number
      x1: number
      y1: number
    }
    titulo: {
      x0: number
      y0: number
      x1: number
      y1: number
    }
    quantidade_metragem: {
      x0: number
      y0: number
      x1: number
      y1: number
    }
  }
  pages: Array<{
    page_number: number
    areas: {
      codigo: {
        text: string
        has_content: boolean
        used_fallback: boolean
      }
      titulo: {
        text: string
        has_content: boolean
        used_fallback: boolean
      }
      quantidade_metragem: {
        text: string
        has_content: boolean
        used_fallback: boolean
      }
    }
  }>
}

interface BackendError {
  error: string
}

function PdfUpload(): React.JSX.Element {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploadResponse, setUploadResponse] = useState<BackendResponse | null>(null)
  const [errorMessage, setErrorMessage] = useState<string>('')
  const [isUploading, setIsUploading] = useState(false)
  const [, startTransition] = useTransition()

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
    if (event.target.files) {
      setSelectedFile(event.target.files[0])
      setUploadResponse(null)
      setErrorMessage('')
    } else {
      setSelectedFile(null)
    }
  }

  const handleUpload = async (): Promise<void> => {
    if (!selectedFile) {
      setErrorMessage('Por favor, selecione um arquivo.')
      setUploadResponse(null)
      return
    }

    const formData = new FormData()
    formData.append('file', selectedFile)

    try {
      setErrorMessage('')
      setUploadResponse(null)
      setIsUploading(true)

      const response = await api.post<BackendResponse | BackendError>(
        '/upload-pdf/',
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data'
          }
        }
      )

      if (response.data && 'error' in response.data) {
        setErrorMessage(`Erro do Backend: ${response.data.error}`)
      } else {
          // Usar startTransition para atualizações não-urgentes (melhora responsividade)
          startTransition(() => {
            setUploadResponse(response.data as BackendResponse)
          })
      }
    } catch (error) {
      console.error('Erro ao fazer upload:', error)
      if (isAxiosError(error)) {
        if (error.response?.status === 401) {
          setErrorMessage('Sessão expirada. Faça login novamente.')
        } else {
          setErrorMessage(`Erro: ${error.message}`)
        }
      } else {
        setErrorMessage('Ocorreu um erro desconhecido.')
      }
    } finally {
      setIsUploading(false)
    }
  }

  

  return (
    <>
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">📄 Upload de PDF</h3>
          <span className="status-badge info">Protegido</span>
        </div>
        <div className="card-body">
          <p style={{ marginBottom: 'var(--spacing-lg)' }}>
            Envie um arquivo PDF para processamento e extração de conteúdo.
          </p>

          <div style={{ display: 'flex', gap: 'var(--spacing-sm)', alignItems: 'center' }}>
            <input
              type="file"
              accept=".pdf"
              onChange={handleFileChange}
              disabled={isUploading}
              className="pdf-upload-input"
            />
            <button
              onClick={handleUpload}
              disabled={!selectedFile || isUploading}
              className="btn btn-primary"
            >
              {isUploading ? '⏳ Enviando...' : '📤 Enviar'}
            </button>
          </div>

          {errorMessage && (
            <div className="pdf-error-box">
              <span>⚠️</span>
              <span>{errorMessage}</span>
            </div>
          )}
        </div>
      </div>

      {uploadResponse && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">✓ Processamento Concluído</h3>
            <span className="status-badge success">Sucesso</span>
          </div>
          <div className="card-body">
            <div className="pdf-result-section">
              <Suspense fallback={<div>Carregando opções de exportação...</div>}>
                <Activity when={!!uploadResponse}>
                  <TwoInOneButton data={uploadResponse} filename={uploadResponse.filename} />
                </Activity>
              </Suspense>
              <div className="pdf-result-field">
                <strong className="pdf-result-label">Nome do arquivo:</strong>
                <p className="pdf-result-value">{uploadResponse.filename}</p>
              </div>

              <div className="pdf-result-field">
                <strong className="pdf-result-label">Número de páginas:</strong>
                <p className="pdf-result-value">{uploadResponse.page_count}</p>
              </div>

              <div className="pdf-result-field">
                <strong className="pdf-result-label">Áreas de Leitura Configuradas:</strong>
                <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-secondary)' }}>
                  <p>📋 Código: ({uploadResponse.bounding_boxes.codigo.x0}, {uploadResponse.bounding_boxes.codigo.y0}) → ({uploadResponse.bounding_boxes.codigo.x1}, {uploadResponse.bounding_boxes.codigo.y1})</p>
                  <p>🏷️ Título: ({uploadResponse.bounding_boxes.titulo.x0}, {uploadResponse.bounding_boxes.titulo.y0}) → ({uploadResponse.bounding_boxes.titulo.x1}, {uploadResponse.bounding_boxes.titulo.y1})</p>
                  <p>📏 Quantidade/Metragem: ({uploadResponse.bounding_boxes.quantidade_metragem.x0}, {uploadResponse.bounding_boxes.quantidade_metragem.y0}) → ({uploadResponse.bounding_boxes.quantidade_metragem.x1}, {uploadResponse.bounding_boxes.quantidade_metragem.y1})</p>
                </div>
              </div>

              <div className="pdf-result-field">
                <strong className="pdf-result-label">Dados Extraídos (Todas as Páginas):</strong>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-lg)' }}>
                  {uploadResponse.pages.map((page) => (
                    <div key={page.page_number} 
                         style={{ 
                           padding: 'var(--spacing-md)',
                           border: '1px solid var(--border-color)',
                           borderRadius: 'var(--radius-md)',
                           backgroundColor: 'var(--bg-secondary)'
                         }}>
                      <div style={{ 
                        display: 'flex', 
                        alignItems: 'center', 
                        gap: 'var(--spacing-sm)',
                        marginBottom: 'var(--spacing-md)',
                        paddingBottom: 'var(--spacing-sm)',
                        borderBottom: '1px solid var(--border-color)'
                      }}>
                        <span className="status-badge info">📄 Página {page.page_number}</span>
                      </div>

                      {/* Código */}
                      <div style={{ marginBottom: 'var(--spacing-md)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-xs)', marginBottom: 'var(--spacing-xs)' }}>
                          <strong style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }}>📋 Código:</strong>
                          {page.areas.codigo.has_content ? (
                            <span className="status-badge success" style={{ fontSize: 'var(--font-size-xs)' }}>✓</span>
                          ) : (
                            <span className="status-badge warning" style={{ fontSize: 'var(--font-size-xs)' }}>⚠</span>
                          )}
                        </div>
                        {page.areas.codigo.text ? (
                          <pre className="pdf-preview" style={{ margin: 0 }}>{page.areas.codigo.text}</pre>
                        ) : (
                          <p style={{ color: 'var(--text-tertiary)', fontStyle: 'italic', fontSize: 'var(--font-size-xs)', margin: 0 }}>
                            Sem conteúdo
                          </p>
                        )}
                      </div>

                      {/* Título */}
                      <div style={{ marginBottom: 'var(--spacing-md)' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-xs)', marginBottom: 'var(--spacing-xs)' }}>
                          <strong style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }}>🏷️ Título:</strong>
                          {page.areas.titulo.has_content ? (
                            <span className="status-badge success" style={{ fontSize: 'var(--font-size-xs)' }}>✓</span>
                          ) : (
                            <span className="status-badge warning" style={{ fontSize: 'var(--font-size-xs)' }}>⚠</span>
                          )}
                        </div>
                        {page.areas.titulo.text ? (
                          <pre className="pdf-preview" style={{ margin: 0 }}>{page.areas.titulo.text}</pre>
                        ) : (
                          <p style={{ color: 'var(--text-tertiary)', fontStyle: 'italic', fontSize: 'var(--font-size-xs)', margin: 0 }}>
                            Sem conteúdo
                          </p>
                        )}
                      </div>

                      {/* Quantidade/Metragem */}
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--spacing-xs)', marginBottom: 'var(--spacing-xs)' }}>
                          <strong style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-primary)' }}>📏 Quantidade/Metragem:</strong>
                          {page.areas.quantidade_metragem.has_content ? (
                            <span className="status-badge success" style={{ fontSize: 'var(--font-size-xs)' }}>✓</span>
                          ) : (
                            <span className="status-badge warning" style={{ fontSize: 'var(--font-size-xs)' }}>⚠</span>
                          )}
                          {page.areas.quantidade_metragem.used_fallback && (
                            <span className="status-badge info" style={{ fontSize: 'var(--font-size-xs)' }}>
                              📍 Posição alternativa
                            </span>
                          )}
                        </div>
                        {page.areas.quantidade_metragem.text ? (
                          <pre className="pdf-preview" style={{ margin: 0 }}>{page.areas.quantidade_metragem.text}</pre>
                        ) : (
                          <p style={{ color: 'var(--text-tertiary)', fontStyle: 'italic', fontSize: 'var(--font-size-xs)', margin: 0 }}>
                            Sem conteúdo
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default PdfUpload
