import React from 'react'
import { useDistribuicao } from '../../../contexts/DistribuicaoContext'
import { useDistribuicaoWizard } from '../hooks'
import { useDistribuicaoCalculo } from '../hooks'

export function Etapa2Demanda(): React.JSX.Element {
  const {
    riscoSelecionado,
    kgDisponivel,
    rollQuantity,
    tamanhos,
    demandaTamanhos,
  } = useDistribuicao()

  const {
    handleVoltar,
    handleAlterarDemanda,
    calcularTotalDemanda,
  } = useDistribuicaoWizard()

  const { isCalculating, handleProximoEtapa2 } = useDistribuicaoCalculo()

  const totalPecas = calcularTotalDemanda()

  return (
    <div className="distribuicao-etapa fade-in">
      <div className="etapa-header">
        <h2>Etapa 2: Demanda por Tamanho</h2>
        <p className="etapa-description">
          Informe a quantidade desejada de peças para cada tamanho disponível
        </p>
      </div>

      <div className="demanda-summary">
        <div className="summary-item">
          <span className="summary-label">Risco:</span>
          <span className="summary-value">{riscoSelecionado?.nome}</span>
        </div>
        <div className="summary-item">
          <span className="summary-label">Tecido Disponível:</span>
          <span className="summary-value highlight">{kgDisponivel} kg</span>
        </div>
        <div className="summary-item">
          <span className="summary-label">Qtd. Rolos:</span>
          <span className="summary-value">{rollQuantity}</span>
        </div>
        <div className="summary-item">
          <span className="summary-label">Gramatura:</span>
          <span className="summary-value">{riscoSelecionado?.gramatura_metro} g/m</span>
        </div>
      </div>

      <div className="form-group">
        <label className="form-label-required">
          Demanda por Tamanho:
          <span className="tooltip-icon" title="Quantidade de peças que você deseja produzir em cada tamanho">
            ℹ️
          </span>
        </label>

        <div className="tamanhos-grid">
          {tamanhos.map((tamanho) => {
            const qtd = parseInt(demandaTamanhos[tamanho] || '0')
            return (
              <div key={tamanho} className="tamanho-input-card">
                <label htmlFor={`tamanho-${tamanho}`} className="tamanho-label">
                  Tamanho {tamanho}
                </label>
                <input
                  id={`tamanho-${tamanho}`}
                  type="text"
                  value={demandaTamanhos[tamanho] || '0'}
                  onChange={(e) => handleAlterarDemanda(tamanho, e.target.value)}
                  onFocus={(e) => e.target.select()}
                  className={`form-control ${qtd > 0 ? 'has-value' : ''}`}
                  placeholder="0"
                />
                {qtd > 0 && (
                  <span className="tamanho-badge">{qtd} pç{qtd !== 1 ? 's' : ''}</span>
                )}
              </div>
            )
          })}
        </div>

        {totalPecas === 0 && (
          <div className="alert-warning">
            ⚠️ Informe a quantidade para pelo menos um tamanho
          </div>
        )}

        {totalPecas > 0 && (
          <div className="alert-info">
            ℹ️ Atalho: Use Tab para navegar entre os campos rapidamente
          </div>
        )}
      </div>

      <div className={`total-counter ${totalPecas > 0 ? 'active' : ''}`}>
        <div className="counter-icon">📦</div>
        <div className="counter-content">
          <span className="counter-label">Total de Peças</span>
          <span className="counter-value">{totalPecas.toLocaleString('pt-BR')}</span>
        </div>
      </div>

      {/* Botões */}
      <div className="button-group">
        <button onClick={handleVoltar} className="btn btn-secondary">
          ← Voltar
        </button>
        <button
          onClick={handleProximoEtapa2}
          disabled={isCalculating || totalPecas === 0}
          className="btn btn-primary btn-large"
        >
          {isCalculating ? (
            <>
              <span className="spinner-small"></span>
              Calculando...
            </>
          ) : (
            'Calcular Distribuição →'
          )}
        </button>
      </div>
    </div>
  )
}
