import React, { useState } from 'react'
import axios, { isAxiosError } from 'axios'

// Opcional, mas boa prática em TypeScript: definir o que esperamos do backend
interface BackendResponse {
  filename: string
  page_count: number
  text_from_first_page: string
}

// O que esperamos em caso de erro do Python
interface BackendError {
  error: string
}

function App(): React.JSX.Element {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [uploadResponse, setUploadResponse] = useState<BackendResponse | null>(null)
  const [errorMessage, setErrorMessage] = useState<string>('')

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
    if (event.target.files) {
      setSelectedFile(event.target.files[0])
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

      const response = await axios.post<BackendResponse | BackendError>(
        'http://localhost:8000/upload-pdf/',
        formData,
        {
          headers: {
            'Content-Type': 'multipart/form-data',
          },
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
        setErrorMessage(`Erro de Rede: ${error.message}. O backend Python está rodando?`)
      } else {
        setErrorMessage('Ocorreu um erro desconhecido.')
      }
    }
  }

  return (
    <div style={{ padding: '20px' }}>
      <h2>Teste de Upload de PDF</h2>
      <input type="file" accept=".pdf" onChange={handleFileChange} />
      <button onClick={handleUpload}>Enviar PDF para o Backend</button>

      {errorMessage && <p style={{ color: 'red', marginTop: '15px' }}>{errorMessage}</p>}

      {uploadResponse && (
        <div style={{ marginTop: '20px', border: '1px solid #555', padding: '10px' }}>
          <strong>Arquivo processado com sucesso!</strong>
          <p>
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
              background: '#222',
              padding: '5px',
              borderRadius: '4px',
              maxHeight: '200px',
              overflowY: 'auto',
            }}
          >
            {uploadResponse.text_from_first_page}
          </pre>
        </div>
      )}
    </div>
  )
}

export default App