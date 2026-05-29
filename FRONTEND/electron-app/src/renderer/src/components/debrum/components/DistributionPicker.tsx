import React from 'react'
import type { DistribuicaoHistoricoListItem } from '../../../types/distribuicao.types'
import { quebrarNomeRisco } from '../../distribuicao/utils'

interface DistributionPickerProps {
  distribuicoesDisponiveis: DistribuicaoHistoricoListItem[]
  distribuicaoSelecionada: DistribuicaoHistoricoListItem | null
  isDistributionPickerOpen: boolean
  setIsDistributionPickerOpen: (open: boolean) => void
  distributionSearch: string
  setDistributionSearch: (search: string) => void
  distributionPickerRef: React.RefObject<HTMLDivElement | null>
  distribuicoesFiltradas: DistribuicaoHistoricoListItem[]
  onSelecionarDistribuicao: (distributionId: number | null) => void
  disabled?: boolean
}

function formatarDataCurta(iso: string): string {
  return new Date(iso).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  })
}

function formatarTituloDistribuicao(item: DistribuicaoHistoricoListItem): string {
  return item.color_name?.trim()
    ? `${item.color_name} • Distribuição #${item.id}`
    : `Distribuição #${item.id}`
}

function formatarResumoTecido(item: DistribuicaoHistoricoListItem): string | null {
  return item.fabric_name?.trim() ? `Tecido: ${item.fabric_name.trim()}` : null
}

export function DistributionPicker({
  distribuicoesDisponiveis,
  distribuicaoSelecionada,
  isDistributionPickerOpen,
  setIsDistributionPickerOpen,
  distributionSearch,
  setDistributionSearch,
  distributionPickerRef,
  distribuicoesFiltradas,
  onSelecionarDistribuicao,
  disabled = false,
}: DistributionPickerProps): React.JSX.Element {
  const identificacaoRisco = distribuicaoSelecionada
    ? quebrarNomeRisco(distribuicaoSelecionada.nome_arquivo_risco)
    : null

  return (
    <div className="form-group">
      <label className="form-label-required">
        Vincular a uma Distribuição:
        <span
          className="tooltip-icon"
          title="Selecione uma distribuição já salva do risco escolhido para registrar o contexto do debrum"
        >
          ℹ️
        </span>
      </label>

      <div className="risk-picker" ref={distributionPickerRef}>
        <button
          type="button"
          className={[
            'risk-picker-trigger',
            distribuicaoSelecionada ? 'has-selection' : '',
            isDistributionPickerOpen ? 'is-open' : '',
            disabled ? 'is-disabled' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          onClick={() => {
            if (!disabled) {
              setIsDistributionPickerOpen(!isDistributionPickerOpen)
            }
          }}
          aria-expanded={isDistributionPickerOpen}
          aria-haspopup="listbox"
          disabled={disabled}
        >
          <div className="risk-picker-trigger-content">
            {distribuicaoSelecionada && identificacaoRisco ? (
              <>
                <span className="risk-picker-kicker">Distribuição vinculada</span>
                <strong className="risk-picker-title">{formatarTituloDistribuicao(distribuicaoSelecionada)}</strong>
                <span className="risk-picker-subtitle">
                  {identificacaoRisco.arquivo}
                  {identificacaoRisco.referencia ? ` • ${identificacaoRisco.referencia}` : ''}
                </span>
                <div className="risk-picker-meta">
                  {formatarResumoTecido(distribuicaoSelecionada) ? (
                    <span className="risk-chip">{formatarResumoTecido(distribuicaoSelecionada)}</span>
                  ) : null}
                  <span className="risk-chip">{distribuicaoSelecionada.kg_disponivel_inicial} kg</span>
                  <span className="risk-chip">{distribuicaoSelecionada.total_chapas} chapas</span>
                  <span
                    className={`risk-chip ${distribuicaoSelecionada.viabilidade ? 'success' : 'danger'}`}
                  >
                    {distribuicaoSelecionada.viabilidade ? 'Viável' : 'Não viável'}
                  </span>
                  <span className="risk-chip muted">
                    {formatarDataCurta(distribuicaoSelecionada.data_criacao)}
                  </span>
                </div>
              </>
            ) : (
              <>
                <span className="risk-picker-kicker">
                  {disabled
                    ? 'Escolha primeiro o risco de corte'
                    : 'Histórico filtrado pelo risco selecionado'}
                </span>
                <strong className="risk-picker-title">Selecionar distribuição</strong>
                <span className="risk-picker-subtitle">
                  {disabled
                    ? 'O vínculo fica disponível depois de selecionar um risco.'
                    : `${distribuicoesDisponiveis.length} distribuições compatíveis`}
                </span>
              </>
            )}
          </div>
          <span className="risk-picker-chevron">{isDistributionPickerOpen ? '▴' : '▾'}</span>
        </button>

        {isDistributionPickerOpen && !disabled && (
          <div className="risk-picker-panel">
            <div className="risk-picker-search-row">
              <input
                type="text"
                value={distributionSearch}
                onChange={event => setDistributionSearch(event.target.value)}
                placeholder="Buscar por cor, tecido, risco, chapas, kg ou status"
                className="form-control risk-picker-search"
                autoFocus
              />
            </div>

            <div className="risk-picker-list" role="listbox" aria-label="Lista de distribuições">
              <button
                type="button"
                className={`risk-option ${!distribuicaoSelecionada ? 'selected' : ''}`}
                onClick={() => onSelecionarDistribuicao(null)}
              >
                <div className="risk-option-main">
                  <strong className="risk-option-title">Sem distribuição vinculada</strong>
                  <span className="risk-option-subtitle">
                    Mantém o cálculo salvo sem referência a uma distribuição anterior.
                  </span>
                </div>
              </button>

              {distribuicoesFiltradas.length > 0 ? (
                distribuicoesFiltradas.map(item => {
                  const identificacao = quebrarNomeRisco(item.nome_arquivo_risco)
                  const isSelected = distribuicaoSelecionada?.id === item.id

                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`risk-option ${isSelected ? 'selected' : ''}`}
                      onClick={() => onSelecionarDistribuicao(item.id)}
                    >
                      <div className="risk-option-main">
                        <div className="risk-option-header">
                          <strong className="risk-option-title">{formatarTituloDistribuicao(item)}</strong>
                          {isSelected && <span className="risk-option-badge">Selecionada</span>}
                        </div>
                        <span className="risk-option-subtitle">
                          {identificacao.arquivo}
                          {identificacao.referencia ? ` • ${identificacao.referencia}` : ''}
                        </span>
                        <div className="risk-option-meta">
                          {formatarResumoTecido(item) ? (
                            <span className="risk-chip">{formatarResumoTecido(item)}</span>
                          ) : null}
                          <span className="risk-chip">{item.kg_disponivel_inicial} kg</span>
                          <span className="risk-chip">{item.total_chapas} chapas</span>
                          <span className="risk-chip muted">{formatarDataCurta(item.data_criacao)}</span>
                          <span className={`risk-chip ${item.viabilidade ? 'success' : 'danger'}`}>
                            {item.viabilidade ? 'Viável' : 'Não viável'}
                          </span>
                        </div>
                      </div>
                    </button>
                  )
                })
              ) : (
                <div className="risk-picker-empty">
                  {distributionSearch
                    ? `Nenhuma distribuição encontrada para "${distributionSearch}".`
                    : 'Nenhuma distribuição salva para este risco ainda.'}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <small className="form-hint">
        O dropdown lista apenas distribuições do risco selecionado, evitando vínculos inconsistentes.
      </small>
    </div>
  )
}