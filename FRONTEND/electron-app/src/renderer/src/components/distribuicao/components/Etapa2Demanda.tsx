import React from 'react'
import { useDistribuicao } from '../../../contexts/DistribuicaoContext'
import { useDistribuicaoWizard } from '../hooks'
import { useDistribuicaoCalculo } from '../hooks'
import { DemandaBlocoCard } from './DemandaBlocoCard'

export function Etapa2Demanda(): React.JSX.Element {
  const {
    blocosDistribuicao,
    riscoSelecionado,
    tamanhos,
  } = useDistribuicao()

  const {
    handleVoltar,
    handleAlterarDemanda,
    calcularTotalDemanda,
  } = useDistribuicaoWizard()

  const { isCalculating, handleProximoEtapa2 } = useDistribuicaoCalculo()

  const totalPecas = calcularTotalDemanda()
  const todosBlocosTemDemanda = blocosDistribuicao.every((bloco) => (
    Object.values(bloco.demandaTamanhos).some((valor) => (parseInt(valor) || 0) > 0)
  ))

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
          <span className="summary-label">Distribuições:</span>
          <span className="summary-value highlight">{blocosDistribuicao.length}</span>
        </div>
        <div className="summary-item">
          <span className="summary-label">Tamanhos:</span>
          <span className="summary-value">{tamanhos.join(', ')}</span>
        </div>
        <div className="summary-item">
          <span className="summary-label">Gramatura:</span>
          <span className="summary-value">{riscoSelecionado?.gramatura_metro} g/m</span>
        </div>
      </div>

      <div className="form-group">
        <label className="form-label-required">
          Demanda por Tamanho e Cor:
          <span className="tooltip-icon" title="Quantidade de peças que você deseja produzir em cada tamanho">
            ℹ️
          </span>
        </label>

        <div className="blocos-distribuicao-lista">
          {blocosDistribuicao.map((bloco, index) => (
            <DemandaBlocoCard
              key={bloco.id}
              bloco={bloco}
              index={index + 1}
              nomeRisco={riscoSelecionado?.nome || ''}
              gramaturaMetro={riscoSelecionado?.gramatura_metro}
              calculationMode={riscoSelecionado?.calculation_mode}
              tamanhos={tamanhos}
              onChangeDemanda={(tamanho, value) => handleAlterarDemanda(bloco.id, tamanho, value)}
            />
          ))}
        </div>

        {!todosBlocosTemDemanda && (
          <div className="alert-warning">
            ⚠️ Informe a quantidade para pelo menos um tamanho em cada distribuição
          </div>
        )}

        {todosBlocosTemDemanda && totalPecas > 0 && (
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
          disabled={isCalculating || totalPecas === 0 || !todosBlocosTemDemanda}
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
