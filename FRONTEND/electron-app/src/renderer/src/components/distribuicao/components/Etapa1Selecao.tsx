import React from 'react'
import { useDistribuicao } from '../../../contexts/DistribuicaoContext'
import { useRiskPicker } from '../hooks'
import { useRiskLoader } from '../hooks'
import { useDistribuicaoWizard } from '../hooks'
import { RiskPicker } from './RiskPicker'
import { BlocoDistribuicaoCard } from './BlocoDistribuicaoCard'

export function Etapa1Selecao(): React.JSX.Element {
  const {
    blocosDistribuicao,
    riscoSelecionado,
  } = useDistribuicao()

  const { isLoading, isLoadingRiskDetails, kgInputRef } = useRiskLoader()
  const {
    isRiskPickerOpen, setIsRiskPickerOpen,
    riskSearch, setRiskSearch,
    riskPickerRef,
    handleSelecionarRisco,
    riscosFiltrados,
    riscoSelecionadoResumo,
  } = useRiskPicker()
  const {
    handleProximoEtapa1,
    adicionarBloco,
    removerBloco,
    atualizarBloco,
    todosBlocosValidos,
  } = useDistribuicaoWizard()

  return (
    <div className="distribuicao-etapa fade-in">
      <div className="etapa-header">
        <h2>Etapa 1: Seleção do Risco e Quantidade</h2>
        <p className="etapa-description">
          Selecione o risco de corte validado e informe a quantidade de tecido disponível
        </p>
      </div>

      {isLoading && (
        <div className="loading-spinner">
          <div className="spinner"></div>
          <p>Carregando riscos...</p>
        </div>
      )}

      {!isLoading && (
        <>
          <RiskPicker
            riscosDisponiveis={riscosFiltrados.length > 0 || riskSearch ? riscosFiltrados : []}
            riscoSelecionado={riscoSelecionado}
            riscoSelecionadoResumo={riscoSelecionadoResumo}
            isRiskPickerOpen={isRiskPickerOpen}
            setIsRiskPickerOpen={setIsRiskPickerOpen}
            riskSearch={riskSearch}
            setRiskSearch={setRiskSearch}
            riskPickerRef={riskPickerRef}
            riscosFiltrados={riscosFiltrados}
            onSelecionarRisco={handleSelecionarRisco}
          />

          <div className="form-group">
            <div className="etapa-inline-header">
              <div>
                <label className="form-label-required">Distribuições por cor e tecido</label>
                <small className="form-hint">Cada bloco abaixo vira uma distribuição independente com nome, tecido, kg e rolos próprios.</small>
              </div>
            </div>

            {isLoadingRiskDetails && riscoSelecionado && (
              <div className="alert-info">ℹ️ Carregando tamanhos e detalhes do risco selecionado...</div>
            )}

            <div className="blocos-distribuicao-lista">
              {blocosDistribuicao.map((bloco, index) => (
                <BlocoDistribuicaoCard
                  key={bloco.id}
                  bloco={bloco}
                  index={index + 1}
                  totalBlocos={blocosDistribuicao.length}
                  nomeRisco={riscoSelecionado?.nome || ''}
                  gramaturaMetro={riscoSelecionado?.gramatura_metro}
                  calculationMode={riscoSelecionado?.calculation_mode}
                  onUpdate={(patch) => atualizarBloco(bloco.id, patch)}
                  onRemover={() => removerBloco(bloco.id)}
                  kgInputRef={index === 0 ? kgInputRef : undefined}
                />
              ))}
            </div>

            <button type="button" className="btn-adicionar-distribuicao" onClick={adicionarBloco}>
              + Adicionar Distribuição
            </button>
          </div>

          {/* Info do risco selecionado */}
          {riscoSelecionado && (
            <div className="risco-info">
              <div className="info-badge success">✓ Risco Selecionado</div>
              <div className="info-grid">
                <div className="info-item">
                  <span className="info-label">Nome:</span>
                  <span className="info-value">{riscoSelecionado.nome}</span>
                </div>
                <div className="info-item">
                  <span className="info-label">
                    {riscoSelecionado.calculation_mode === 'length' ? 'Metragem:' : 'Gramatura:'}
                  </span>
                  <span className="info-value">
                    {riscoSelecionado.gramatura_metro} {riscoSelecionado.calculation_mode === 'length' ? 'm' : 'g/m'}
                  </span>
                </div>
                <div className="info-item">
                  <span className="info-label">Média/Peça:</span>
                  <span className="info-value">
                    {riscoSelecionado.peso_medio_gramas_peca} {riscoSelecionado.calculation_mode === 'length' ? 'm/peça' : 'g/peça'}
                  </span>
                </div>
                <div className="info-item">
                  <span className="info-label">Páginas:</span>
                  <span className="info-value">{riscoSelecionado.paginas_count}</span>
                </div>
                <div className="info-item">
                  <span className="info-label">Distribuição Dupla:</span>
                  <span className="info-value">
                    {riscoSelecionado.tem_distribuicao_dupla ? '✓ Sim' : '✗ Não'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Botões */}
          <div className="button-group">
            <button
              onClick={handleProximoEtapa1}
              disabled={!riscoSelecionado || !todosBlocosValidos || isLoadingRiskDetails}
              className="btn btn-primary btn-large"
            >
              Próximo: Definir Demanda →
            </button>
          </div>
        </>
      )}
    </div>
  )
}
