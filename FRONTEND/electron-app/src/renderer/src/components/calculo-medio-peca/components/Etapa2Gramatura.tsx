import React from 'react'
import { useRiscoCorte } from '../../../contexts/RiscoCorteContext'
import { useGramatura } from '../hooks'
import { calcularTotalPecas } from '../utils'

interface Etapa2GramaturaProps {
  gramaturaHook: ReturnType<typeof useGramatura>
}

export function Etapa2Gramatura({ gramaturaHook }: Etapa2GramaturaProps): React.JSX.Element {
  const {
    gramatura,
    goToPreviousStep,
    medidasPorPagina,
    nomeArquivo
  } = useRiscoCorte()

  const {
    gramaturaInput,
    gramaturaMode,
    setGramaturaMode,
    gramaturasPorModelo,
    setGramaturasPorModelo,
    handleGramaturaChange,
    handleAvancarRevisao,
    temMultiplosModelos,
    modelosDetectados
  } = gramaturaHook

  return (
    <div className="step-content">
      <h3>2. Informe a gramatura do tecido</h3>
      <p className="step-description">
        Gramatura em gramas por metro (g/m). Este valor será usado para calcular o peso total.
      </p>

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
  )
}
