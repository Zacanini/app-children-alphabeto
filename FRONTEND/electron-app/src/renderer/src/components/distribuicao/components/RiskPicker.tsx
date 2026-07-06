import React from 'react'
import type { RiscoCorteOption } from '../../../types/distribuicao.types'
import { quebrarNomeRisco } from '../utils'

interface RiskPickerProps {
  riscosDisponiveis: RiscoCorteOption[]
  riscoSelecionado: RiscoCorteOption | null
  riscoSelecionadoResumo: { arquivo: string; referencia: string | null } | null
  isRiskPickerOpen: boolean
  setIsRiskPickerOpen: (open: boolean) => void
  riskSearch: string
  setRiskSearch: (search: string) => void
  riskPickerRef: React.RefObject<HTMLDivElement | null>
  riscosFiltrados: RiscoCorteOption[]
  onSelecionarRisco: (riscoId: number | null) => void
  label?: string
  helpTitle?: string
  emptyKicker?: string
  emptyTitle?: string
  emptySubtitle?: string
  selectedKicker?: string
  clearOptionTitle?: string
  clearOptionSubtitle?: string
  searchPlaceholder?: string
  hintText?: string
}

export function RiskPicker({
  riscosDisponiveis,
  riscoSelecionado,
  riscoSelecionadoResumo,
  isRiskPickerOpen,
  setIsRiskPickerOpen,
  riskSearch,
  setRiskSearch,
  riskPickerRef,
  riscosFiltrados,
  onSelecionarRisco,
  label = 'Selecione o Risco de Corte:',
  helpTitle = 'Escolha o risco que será utilizado na produção',
  emptyKicker = 'Escolha o risco que alimenta a distribuição',
  emptyTitle = 'Selecione um risco',
  emptySubtitle,
  selectedKicker = 'Risco selecionado',
  clearOptionTitle = 'Sem risco selecionado',
  clearOptionSubtitle = 'Volta o campo para o estado inicial',
  searchPlaceholder = 'Buscar por arquivo, referência, gramatura ou média/peça',
  hintText =
    'Os dados agora ficam separados por contexto: identificação no topo e métricas em chips logo abaixo.',
}: RiskPickerProps): React.JSX.Element {
  const emptySubtitleText = emptySubtitle ?? `${riscosDisponiveis.length} riscos disponíveis`
  const getRiskModeLabel = (risco: RiscoCorteOption): string =>
    risco.calculation_mode === 'length' ? 'Meia Malha' : 'Tecido'
  const getAverageLabel = (risco: RiscoCorteOption): string =>
    risco.calculation_mode === 'length'
      ? `${(risco.average_piece_consumption ?? risco.peso_medio_gramas_peca).toFixed(3)} m/peça`
      : `${risco.peso_medio_gramas_peca} g/peça`

  return (
    <div className="form-group">
      <label className="form-label-required">
        {label}
        <span className="tooltip-icon" title={helpTitle}>
          ℹ️
        </span>
      </label>
      <div className="risk-picker" ref={riskPickerRef}>
        <button
          type="button"
          className={`risk-picker-trigger ${riscoSelecionado ? 'has-selection' : ''} ${isRiskPickerOpen ? 'is-open' : ''}`}
          onClick={() => setIsRiskPickerOpen(!isRiskPickerOpen)}
          aria-expanded={isRiskPickerOpen}
          aria-haspopup="listbox"
        >
          <div className="risk-picker-trigger-content">
            {riscoSelecionado && riscoSelecionadoResumo ? (
              <>
                <span className="risk-picker-kicker">{selectedKicker}</span>
                <strong className="risk-picker-title">{riscoSelecionadoResumo.arquivo}</strong>
                <span className="risk-picker-subtitle">{riscoSelecionadoResumo.referencia || 'Sem referência complementar'}</span>
                <div className="risk-picker-meta">
                  <span className="risk-chip">{getRiskModeLabel(riscoSelecionado)}</span>
                  {riscoSelecionado.calculation_mode !== 'length' && (
                    <span className="risk-chip">{riscoSelecionado.gramatura_metro} g/m</span>
                  )}
                  <span className="risk-chip">{getAverageLabel(riscoSelecionado)}</span>
                  <span className="risk-chip">{riscoSelecionado.paginas_count} páginas</span>
                  {riscoSelecionado.tem_distribuicao_dupla && <span className="risk-chip accent">Dupla</span>}
                </div>
              </>
            ) : (
              <>
                <span className="risk-picker-kicker">{emptyKicker}</span>
                <strong className="risk-picker-title">{emptyTitle}</strong>
                <span className="risk-picker-subtitle">{emptySubtitleText}</span>
              </>
            )}
          </div>
          <span className="risk-picker-chevron">{isRiskPickerOpen ? '▴' : '▾'}</span>
        </button>

        {isRiskPickerOpen && (
          <div className="risk-picker-panel">
            <div className="risk-picker-search-row">
              <input
                type="text"
                value={riskSearch}
                onChange={(e) => setRiskSearch(e.target.value)}
                placeholder={searchPlaceholder}
                className="form-control risk-picker-search"
                autoFocus
              />
            </div>

            <div className="risk-picker-list" role="listbox" aria-label="Lista de riscos de corte">
              <button
                type="button"
                className={`risk-option ${!riscoSelecionado ? 'selected' : ''}`}
                onClick={() => onSelecionarRisco(null)}
              >
                <div className="risk-option-main">
                  <strong className="risk-option-title">{clearOptionTitle}</strong>
                  <span className="risk-option-subtitle">{clearOptionSubtitle}</span>
                </div>
              </button>

              {riscosFiltrados.length > 0 ? riscosFiltrados.map((risco) => {
                const identificacao = quebrarNomeRisco(risco.nome)
                const isSelected = riscoSelecionado?.id === risco.id

                return (
                  <button
                    key={risco.id}
                    type="button"
                    className={`risk-option ${isSelected ? 'selected' : ''}`}
                    onClick={() => onSelecionarRisco(risco.id)}
                  >
                    <div className="risk-option-main">
                      <div className="risk-option-header">
                        <strong className="risk-option-title">{identificacao.arquivo}</strong>
                        {isSelected && <span className="risk-option-badge">Selecionado</span>}
                      </div>
                      <span className="risk-option-subtitle">{identificacao.referencia || 'Sem referência complementar'}</span>
                      <div className="risk-option-meta">
                        <span className="risk-chip">{getRiskModeLabel(risco)}</span>
                        {risco.calculation_mode !== 'length' && (
                          <span className="risk-chip">{risco.gramatura_metro} g/m</span>
                        )}
                        <span className="risk-chip">{getAverageLabel(risco)}</span>
                        <span className="risk-chip">{risco.paginas_count} páginas</span>
                        {risco.tem_distribuicao_dupla && <span className="risk-chip accent">Distribuição dupla</span>}
                      </div>
                    </div>
                  </button>
                )
              }) : (
                <div className="risk-picker-empty">
                  Nenhum risco encontrado para &quot;{riskSearch}&quot;.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
      <small className="form-hint">
        {hintText}
      </small>
    </div>
  )
}

