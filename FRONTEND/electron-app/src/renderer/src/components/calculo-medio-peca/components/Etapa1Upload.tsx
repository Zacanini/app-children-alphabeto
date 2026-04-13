import React from 'react'
import { usePdfUpload } from '../hooks'

interface Etapa1UploadProps {
  pdfUpload: ReturnType<typeof usePdfUpload>
}

export function Etapa1Upload({ pdfUpload }: Etapa1UploadProps): React.JSX.Element {
  const {
    selectedFile,
    isUploading,
    isDragging,
    handleFileChange,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleRemoveFile,
    handleUploadPdf
  } = pdfUpload

  return (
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
  )
}
