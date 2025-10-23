import { useState } from 'react'
import { isAxiosError } from 'axios'
import api from '../services/api.service'
import '../styles/components/PdfUpload.css'

interface BackendResponse {
  filename: string
  page_count: number
  bounding_box: {
    x0: number
    y0: number
    x1: number
    y1: number
  }
  text_from_bbox: string
}

interface BackendError {
  error: string
}

function PdfUpload(): React.JSX.Element {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploadResponse, setUploadResponse] = useState<BackendResponse | null>(null)
  const [errorMessage, setErrorMessage] = useState<string>('')
  const [isUploading, setIsUploading] = useState(false)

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
        setUploadResponse(response.data as BackendResponse)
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
              <div className="pdf-result-field">
                <strong className="pdf-result-label">Nome do arquivo:</strong>
                <p className="pdf-result-value">{uploadResponse.filename}</p>
              </div>

              <div className="pdf-result-field">
                <strong className="pdf-result-label">Número de páginas:</strong>
                <p className="pdf-result-value">{uploadResponse.page_count}</p>
              </div>

              <div className="pdf-result-field">
                <strong className="pdf-result-label">Bounding Box (Área de Leitura):</strong>
                <p className="pdf-result-value">
                  x0: {uploadResponse.bounding_box.x0}, y0: {uploadResponse.bounding_box.y0}<br />
                  x1: {uploadResponse.bounding_box.x1}, y1: {uploadResponse.bounding_box.y1}
                </p>
              </div>

              <div className="pdf-result-field">
                <strong className="pdf-result-label">Texto Extraído da Área:</strong>
                <pre className="pdf-preview">{uploadResponse.text_from_bbox}</pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export default PdfUpload
