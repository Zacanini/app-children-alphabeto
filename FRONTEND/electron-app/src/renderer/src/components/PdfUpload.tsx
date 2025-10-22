import { useState } from 'react'
import { isAxiosError } from 'axios'
import api from '../services/api.service'

interface BackendResponse {
  filename: string
  page_count: number
  text_from_first_page: string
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
    <div
      style={{
        backgroundColor: '#1e1e1e',
        padding: '20px',
        borderRadius: '8px',
        marginTop: '20px'
      }}
    >
      <h3>Upload de PDF (Protegido)</h3>

      <div style={{ marginTop: '15px', marginBottom: '15px' }}>
        <input
          type="file"
          accept=".pdf"
          onChange={handleFileChange}
          disabled={isUploading}
          style={{
            padding: '10px',
            backgroundColor: '#2a2a2a',
            border: '1px solid #444',
            borderRadius: '4px',
            color: '#fff',
            cursor: 'pointer'
          }}
        />
        <button
          onClick={handleUpload}
          disabled={!selectedFile || isUploading}
          style={{
            marginLeft: '10px',
            padding: '10px 20px',
            backgroundColor: selectedFile && !isUploading ? '#28a745' : '#555',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: selectedFile && !isUploading ? 'pointer' : 'not-allowed',
            fontSize: '14px',
            fontWeight: '600'
          }}
        >
          {isUploading ? 'Enviando...' : 'Enviar PDF'}
        </button>
      </div>

      {errorMessage && (
        <p style={{ color: '#ff6b6b', marginTop: '15px', padding: '10px', backgroundColor: '#2a1a1a', borderRadius: '4px' }}>
          {errorMessage}
        </p>
      )}

      {uploadResponse && (
        <div
          style={{
            marginTop: '20px',
            border: '1px solid #555',
            padding: '15px',
            borderRadius: '4px',
            backgroundColor: '#2a2a2a'
          }}
        >
          <strong style={{ color: '#4ecdc4' }}>✓ Arquivo processado com sucesso!</strong>
          <p style={{ marginTop: '10px' }}>
            <strong>Nome:</strong> {uploadResponse.filename}
          </p>
          <p>
            <strong>Nº de Páginas:</strong> {uploadResponse.page_count}
          </p>
          <p>
            <strong>Texto da Página 1 (início):</strong>
          </p>
          <pre
            style={{
              whiteSpace: 'pre-wrap',
              background: '#1a1a1a',
              padding: '10px',
              borderRadius: '4px',
              maxHeight: '200px',
              overflowY: 'auto',
              fontSize: '12px',
              color: '#ccc'
            }}
          >
            {uploadResponse.text_from_first_page}
          </pre>
        </div>
      )}
    </div>
  )
}

export default PdfUpload
