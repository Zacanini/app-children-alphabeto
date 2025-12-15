import React, { useState } from 'react'
import api from '../services/api.service'
import { FaFilePdf, FaFileWord } from 'react-icons/fa'

// Design notes: modern desktop-style split button with clear colors and icons.

interface TwoInOneButtonProps {
  data: any
  filename?: string
}

export default function TwoInOneButton({ data, filename }: TwoInOneButtonProps): React.JSX.Element {
  const [loading, setLoading] = useState(false)

  const downloadBlob = (blob: Blob, ext: string) => {
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    const name = filename ? `${filename.split('.').slice(0, -1).join('.')}_extraction.${ext}` : `extraction.${ext}`
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    window.URL.revokeObjectURL(url)
  }

  const handleExport = async (format: 'pdf' | 'docs') => {
    try {
      setLoading(true)
      const fmt = format === 'docs' ? 'docs' : 'pdf'
      const res = await api.post(`/export-extraction/?format=${fmt}`, data, { responseType: 'blob' })
      const mime = res.headers['content-type'] || (format === 'docs' ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' : 'application/pdf')
      const blob = new Blob([res.data], { type: mime })
      downloadBlob(blob, format === 'docs' ? 'docx' : 'pdf')
    } catch (err) {
      console.error('Erro exportando:', err)
      // Poderíamos expor um toast via callback — manter simples aqui
      alert('Erro ao exportar. Veja o console para mais detalhes.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="twoinone-container" role="group" aria-label="Exportar dados">
      <button
        className="twoinone-half left"
        onClick={() => handleExport('pdf')}
        disabled={loading}
        title="Extrair dados em PDF"
        aria-disabled={loading}
      >
        <div className="twoinone-content">
          <span className="twoinone-icon pdf">
            <FaFilePdf aria-hidden />
          </span>
          <span className="twoinone-text">
            <span className="small">extrair dados</span>
            <span className="big">em pdf</span>
          </span>
        </div>
      </button>

      <button
        className="twoinone-half right"
        onClick={() => handleExport('docs')}
        disabled={loading}
        title="Extrair dados em DOCX"
        aria-disabled={loading}
      >
        <div className="twoinone-content">
          <span className="twoinone-icon docx">
            <FaFileWord aria-hidden />
          </span>
          <span className="twoinone-text">
            <span className="small">extrair dados</span>
            <span className="big">em docs</span>
          </span>
        </div>
      </button>

      {loading && <div className="twoinone-loading">⏳ Gerando...</div>}
    </div>
  )
}
