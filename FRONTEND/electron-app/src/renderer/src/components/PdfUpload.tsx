import React, { useState, lazy, Suspense, useTransition, useDeferredValue, useMemo } from 'react'
import { isAxiosError } from 'axios'
import api from '../services/api.service'
import '../styles/components/PdfUpload.css'
import Activity from './ui/Activity'
import DataCard from './DataCard'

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
  arrays?: {
    codigo: Array<{ 
      page_number: number
      text: string
      has_content: boolean
      used_fallback: boolean
      parsed?: {
        M?: string
        L?: string
        A?: string
        NTP?: string
        N?: string
        TAMANHO?: string
        QUANTIDADE?: string
        raw?: string
      } | null
    }>
    titulo: Array<{ page_number: number; text: string; has_content: boolean; used_fallback: boolean }>
    quantidade_metragem: Array<{ page_number: number; text: string; has_content: boolean; used_fallback: boolean }>
  }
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

  // React 19: usar deferred value para evitar travamentos ao renderizar grandes tabelas
  const deferredResponse = useDeferredValue(uploadResponse)

  const rows = useMemo(() => {
    const codigoArr = deferredResponse?.arrays?.codigo ?? []
    const tituloArr = deferredResponse?.arrays?.titulo ?? []
    const qtdArr = deferredResponse?.arrays?.quantidade_metragem ?? []

    const maxRows = Math.max(codigoArr.length, tituloArr.length, qtdArr.length)
    const result = [] as Array<{ codigo?: any; titulo?: any; quantidade?: any }>

    for (let i = 0; i < maxRows; i++) {
      result.push({
        codigo: codigoArr[i],
        titulo: tituloArr[i],
        quantidade: qtdArr[i]
      })
    }

    return result
  }, [deferredResponse])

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
                <strong className="pdf-result-label">Dados Extraídos (Tabela)</strong>
                <div style={{ overflowX: 'auto', marginTop: 'var(--spacing-sm)' }}>
                  <table className="pdf-arrays-table" aria-labelledby="extraction-table">
                    <thead>
                      <tr>
                        <th>📋 Código</th>
                        <th>🏷️ Título</th>
                        <th>📏 Quantidade / Metragem</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r, idx) => (
                        <tr key={idx}>
                          <td>
                            {r.codigo?.parsed ? (
                              <DataCard data={r.codigo.parsed} />
                            ) : r.codigo?.text ? (
                              <>
                                <div className="table-item-text">{r.codigo.text}</div>
                                <div className="table-item-meta">
                                  {r.codigo.used_fallback && <span className="status-badge info" style={{ marginRight: 6 }}>📍</span>}
                                  {!r.codigo.has_content && <span className="status-badge warning">⚠</span>}
                                </div>
                              </>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td>
                            {r.titulo?.text ? (
                              <>
                                <div className="table-item-text">{r.titulo.text}</div>
                                <div className="table-item-meta">
                                  {r.titulo.used_fallback && <span className="status-badge info" style={{ marginRight: 6 }}>📍</span>}
                                  {!r.titulo.has_content && <span className="status-badge warning">⚠</span>}
                                </div>
                              </>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td>
                            {r.quantidade?.text ? (
                              <>
                                <div className="table-item-text">{r.quantidade.text}</div>
                                <div className="table-item-meta">
                                  {r.quantidade.used_fallback && <span className="status-badge info" style={{ marginRight: 6 }}>📍</span>}
                                  {!r.quantidade.has_content && <span className="status-badge warning">⚠</span>}
                                </div>
                              </>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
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
