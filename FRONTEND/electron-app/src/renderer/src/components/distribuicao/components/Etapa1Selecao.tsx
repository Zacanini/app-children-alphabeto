import React from 'react'
import { useDistribuicao } from '../../../contexts/DistribuicaoContext'
import { useRiskPicker } from '../hooks'
import { useRiskLoader } from '../hooks'
import { useDistribuicaoWizard } from '../hooks'
import { calcularTaraPorRolo } from '../utils'
import { RiskPicker } from './RiskPicker'

export function Etapa1Selecao(): React.JSX.Element {
  const {
    riscoSelecionado,
    kgDisponivel,
    rollQuantity,
    kgTouched, setKgTouched,
    rollTouched, setRollTouched,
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
    handleAlterarKg,
    handleAlterarRollQuantity,
    kgValidation,
    rollValidation,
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

          {/* Entrada de Kg */}
          <div className="form-group">
            <label htmlFor="kg-input" className="form-label-required">
              Kg de Tecido Disponível:
              <span className="tooltip-icon" title="Quantidade total de tecido em estoque para esta produção">
                ℹ️
              </span>
            </label>
            <div className="input-with-validation">
              <input
                key={riscoSelecionado?.id ?? 'sem-risco'}
                id="kg-input"
                ref={kgInputRef}
                type="text"
                inputMode="decimal"
                value={kgDisponivel}
                onChange={(e) => handleAlterarKg(e.target.value)}
                onBlur={() => setKgTouched(true)}
                placeholder="Ex: 50.5"
                className={`form-control ${
                  kgTouched
                    ? kgValidation.isValid
                      ? 'is-valid'
                      : 'is-invalid'
                    : ''
                }`}
              />
              {kgTouched && !kgValidation.isValid && (
                <span className="validation-error">{kgValidation.message}</span>
              )}
              {kgTouched && kgValidation.isValid && kgDisponivel && (
                <span className="validation-success">✓ {kgValidation.message}</span>
              )}
            </div>
            <small className="form-hint">
              💡 Informe a quantidade total disponível. A perda será calculada automaticamente.
            </small>
          </div>

          {/* Quantidade de Rolos */}
          <div className="form-group">
            <label htmlFor="roll-qty-input" className="form-label-required">
              Quantidade de Rolos:
              <span className="tooltip-icon" title={`Informe quantos rolos serão usados. Tara por rolo: ${riscoSelecionado?.gramatura_metro ? (riscoSelecionado.gramatura_metro / 1000).toFixed(2) : '1'} kg (gramatura/1000)`}>
                ℹ️
              </span>
            </label>
            <div className="input-with-validation">
              <input
                id="roll-qty-input"
                type="text"
                value={rollQuantity}
                onChange={(e) => handleAlterarRollQuantity(e.target.value)}
                onBlur={() => setRollTouched(true)}
                placeholder="Ex: 10"
                disabled={!riscoSelecionado}
                className={`form-control ${
                  rollTouched
                    ? rollValidation.isValid
                      ? 'is-valid'
                      : 'is-invalid'
                    : ''
                }`}
              />
              {rollTouched && !rollValidation.isValid && (
                <span className="validation-error">{rollValidation.message}</span>
              )}
              {rollTouched && rollValidation.isValid && rollQuantity && (
                <span className="validation-success">✓ {rollValidation.message}</span>
              )}
            </div>
            <small className="form-hint">
              Tara total aplicada: {rollQuantity && riscoSelecionado?.gramatura_metro
                ? (parseInt(rollQuantity || '0') * calcularTaraPorRolo(riscoSelecionado.gramatura_metro)).toFixed(2)
                : rollQuantity ? parseInt(rollQuantity || '0') : 0} kg
            </small>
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
                  <span className="info-label">Gramatura:</span>
                  <span className="info-value">{riscoSelecionado.gramatura_metro} g/m</span>
                </div>
                <div className="info-item">
                  <span className="info-label">Média/Peça:</span>
                  <span className="info-value">{riscoSelecionado.peso_medio_gramas_peca} g/peça</span>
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

          {/* Preview considerando apenas tara por rolo */}
          {riscoSelecionado && !isLoadingRiskDetails && kgValidation.isValid && rollValidation.isValid && parseFloat(kgDisponivel) > 0 && (
            <div className="preview-card slide-down">
              <h4>📊 Preview do Cálculo</h4>
              {(() => {
                const kgBase = parseFloat(kgDisponivel)
                const qty = parseInt(rollQuantity || '0') || 0
                const taraPorRolo = riscoSelecionado?.gramatura_metro
                  ? calcularTaraPorRolo(riscoSelecionado.gramatura_metro)
                  : 1
                const taraTotal = qty * taraPorRolo
                const kgAposTara = kgBase - taraTotal
                return (
                  <>
                    <div className="preview-item">
                      <span>Tara total ({qty} rolo{qty === 1 ? '' : 's'}):</span>
                      <span className="preview-value">{taraTotal.toFixed(2)} kg</span>
                    </div>
                    <div className="preview-item">
                      <span>Tecido após tara:</span>
                      <span className="preview-value">{kgAposTara.toFixed(2)} kg</span>
                    </div>
                    <small className="preview-note">
                      * Apenas tara de rolos considerada aqui; perdas adicionais dependem do cálculo completo
                    </small>
                  </>
                )
              })()}
            </div>
          )}

          {/* Botões */}
          <div className="button-group">
            <button
              onClick={handleProximoEtapa1}
              disabled={!riscoSelecionado || !kgValidation.isValid || !rollValidation.isValid}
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
