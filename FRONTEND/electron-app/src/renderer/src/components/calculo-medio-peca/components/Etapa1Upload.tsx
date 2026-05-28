import React from 'react'
import { usePdfUpload } from '../hooks'

interface Etapa1UploadProps {
  pdfUpload: ReturnType<typeof usePdfUpload>
}

export function Etapa1Upload({ pdfUpload }: Etapa1UploadProps): React.JSX.Element {
  const {
    selectedFile,
    isUploading,
    isInspectingPdf,
    isDragging,
    pageCount,
    totalPaginasOriginal,
    paginasExcluidas,
    paginasOriginaisMantidas,
    hasLoadedPageMetadata,
    hasProcessedPdf,
    isPageSelectionDirty,
    handleFileChange,
    handleDragOver,
    handleDragLeave,
    handleDrop,
    handleRemoveFile,
    handleTogglePageExclusion,
    handleRestoreAllPages,
    handleConfirmPages
  } = pdfUpload

  const paginas = Array.from({ length: totalPaginasOriginal }, (_, index) => index + 1)
  const paginasPlanejadas = Math.max(totalPaginasOriginal - paginasExcluidas.length, 0)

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
              <span>
                {isInspectingPdf
                  ? 'Lendo páginas do PDF...'
                  : hasLoadedPageMetadata
                    ? `${totalPaginasOriginal} páginas identificadas`
                    : 'Arquivo pronto para processamento'}
              </span>
            </div>
          </div>
        )}
      </div>

      {selectedFile && hasLoadedPageMetadata && totalPaginasOriginal > 0 && (
        <div className="page-filter-panel">
          <div className="page-filter-header">
            <div>
              <h4>Páginas do PDF</h4>
              <p>
                {paginasPlanejadas || pageCount} de {totalPaginasOriginal} páginas serão usadas no cálculo e no histórico.
              </p>
            </div>
            {paginasExcluidas.length > 0 && (
              <button
                type="button"
                className="btn-secondary page-filter-restore"
                onClick={handleRestoreAllPages}
                disabled={isUploading}
              >
                Restaurar todas
              </button>
            )}
          </div>

          <div className="page-filter-grid" aria-label="Selecionar páginas removidas do PDF">
            {paginas.map((pagina) => {
              const isExcluded = paginasExcluidas.includes(pagina)
              return (
                <button
                  key={pagina}
                  type="button"
                  className={`page-filter-chip ${isExcluded ? 'excluded' : 'included'}`}
                  onClick={() => handleTogglePageExclusion(pagina)}
                  disabled={isUploading}
                  title={isExcluded ? `Página ${pagina} removida` : `Página ${pagina} mantida`}
                  aria-pressed={isExcluded}
                >
                  <span>Pág {pagina}</span>
                  <small>{isExcluded ? 'Removida' : 'Usar'}</small>
                </button>
              )
            })}
          </div>

          <div className="page-filter-summary">
            <span>{paginasPlanejadas || paginasOriginaisMantidas.length || pageCount} mantidas</span>
            <span>{paginasExcluidas.length} removidas</span>
            {isPageSelectionDirty && <span className="pending-selection">Seleção pendente</span>}
          </div>
        </div>
      )}

      {selectedFile && (
        <div className="upload-actions">
          <button
            onClick={() => handleConfirmPages()}
            disabled={!selectedFile || isUploading || isInspectingPdf || !hasLoadedPageMetadata}
            className="btn-primary btn-process"
          >
            {isUploading ? (
              <>
                <span className="spinner-small"></span>
                Processando...
              </>
            ) : isInspectingPdf ? (
              <>
                <span className="spinner-small"></span>
                Lendo páginas...
              </>
            ) : (
              <>
                <span>🔍</span>
                {!hasLoadedPageMetadata
                  ? 'Carregando páginas'
                  : hasProcessedPdf
                  ? isPageSelectionDirty
                    ? 'Aplicar remoção e prosseguir'
                    : 'Prosseguir para gramatura'
                  : 'Processar PDF'}
              </>
            )}
          </button>
        </div>
      )}
    </div>
  )
}
