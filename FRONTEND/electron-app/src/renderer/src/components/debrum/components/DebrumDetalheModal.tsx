import React, { useEffect } from 'react'
import { FiTrash2, FiX } from 'react-icons/fi'
import type { DebrumRunResponse } from '../../../types/debrum.types'
import { DebrumCutDiagram } from './DebrumCutDiagram'

interface DebrumDetalheModalProps {
  item: DebrumRunResponse
  titulo: string
  dataFormatada: string
  riscoLabel: string | null
  distribuicaoLabel: string | null
  referenciaLabel: string | null
  onClose: () => void
  onDeletar: (id: number) => void
}

interface DebrumOrigemVisual {
  label: string
  badgeClassName: string
}

function obterOrigemVisual(sourceContext: string | null | undefined): DebrumOrigemVisual {
  if ((sourceContext?.trim() || 'standalone') === 'calculo_medio_mesmo_tecido') {
    return {
      label: 'Módulo de média',
      badgeClassName: 'debrum-badge-origin-media'
    }
  }

  return {
    label: 'Módulo Debrum',
    badgeClassName: 'debrum-badge-origin-standalone'
  }
}

function formatarMetro(valor: number, casasDecimais: number): string {
  return `${valor.toFixed(casasDecimais)} m`
}

function formatarPlacas(valor: number): string {
  return `${valor.toFixed(2)} exatas (${Math.ceil(valor)} sugeridas)`
}

function formatarPecas(valor: number, casasDecimais = 0): string {
  return valor.toLocaleString('pt-BR', {
    minimumFractionDigits: casasDecimais,
    maximumFractionDigits: casasDecimais
  })
}

export function DebrumDetalheModal({
  item,
  titulo,
  dataFormatada,
  riscoLabel,
  distribuicaoLabel,
  referenciaLabel,
  onClose,
  onDeletar
}: DebrumDetalheModalProps): React.JSX.Element {
  const sobraProgramada = item.pecas_produzidas_sugeridas - item.total_pecas
  const origem = obterOrigemVisual(item.source_context)

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('keydown', handleEscape)
    return (): void => document.removeEventListener('keydown', handleEscape)
  }, [onClose])

  const handleDeletar = (): void => {
    if (confirm(`Remover cálculo #${item.id}?`)) {
      onDeletar(item.id)
      onClose()
    }
  }

  return (
    <div className="debrum-modal-overlay" onClick={onClose}>
      <div className="debrum-modal-content" onClick={(event) => event.stopPropagation()}>
        <header className="debrum-modal-header">
          <div>
            <span className="debrum-card-kicker">Cálculo salvo #{item.id}</span>
            <h2>{titulo}</h2>
            <p>{dataFormatada}</p>
          </div>
          <button
            type="button"
            className="debrum-modal-close"
            onClick={onClose}
            aria-label="Fechar detalhes"
          >
            <FiX aria-hidden="true" />
          </button>
        </header>

        <div className="debrum-modal-body">
          <section className="debrum-modal-section debrum-modal-section-highlight">
            <div className="debrum-modal-section-header">
              <span className="debrum-card-kicker">Resumo operacional</span>
              <h3>Resultado do corte</h3>
            </div>
            <div className="debrum-modal-metrics">
              <div className="debrum-modal-metric primary">
                <span>Placas exatas</span>
                <strong>{item.placas_necessarias.toFixed(2)}</strong>
                <small>{Math.ceil(item.placas_necessarias)} sugeridas</small>
              </div>
              <div className="debrum-modal-metric">
                <span>Peças por placa</span>
                <strong>{item.pecas_por_placa}</strong>
              </div>
              <div className="debrum-modal-metric">
                <span>Demanda</span>
                <strong>{formatarPecas(item.total_pecas)}</strong>
              </div>
              <div className="debrum-modal-metric">
                <span>Produção exata</span>
                <strong>{formatarPecas(item.pecas_produzidas_exatas, 2)}</strong>
                <small>placas fracionadas exibidas</small>
              </div>
              <div className="debrum-modal-metric">
                <span>Produção sugerida</span>
                <strong>{formatarPecas(item.pecas_produzidas_sugeridas)}</strong>
                <small>{formatarPecas(sobraProgramada)} acima da demanda</small>
              </div>
              <div className="debrum-modal-metric">
                <span>Sequência</span>
                <strong>
                  {item.tiras_por_placa} × {item.pecas_por_tira}
                </strong>
                <small>{item.pecas_por_placa} peças por placa</small>
              </div>
            </div>
          </section>

          <section className="debrum-modal-section">
            <div className="debrum-modal-section-header">
              <span className="debrum-card-kicker">Diagrama técnico</span>
              <h3>Placa, tiras e peças</h3>
            </div>
            <DebrumCutDiagram item={item} />
          </section>

          <section className="debrum-modal-section">
            <div className="debrum-modal-section-header">
              <span className="debrum-card-kicker">Dimensões e vínculos</span>
              <h3>Dados completos</h3>
            </div>
            <div className="debrum-modal-info-grid">
              <div>
                <span>Placa</span>
                <strong>
                  {formatarMetro(item.altura_placa_m, 2)} × {formatarMetro(item.largura_placa_m, 2)}
                </strong>
              </div>
              <div>
                <span>Largura do viés</span>
                <strong>{formatarMetro(item.largura_vies_m, 3)}</strong>
              </div>
              <div>
                <span>Comprimento por peça</span>
                <strong>{formatarMetro(item.comprimento_vies_peca_m, 2)}</strong>
              </div>
              <div>
                <span>Placas necessárias</span>
                <strong>{formatarPlacas(item.placas_necessarias)}</strong>
              </div>
              <div>
                <span>Produção com placas exatas</span>
                <strong>{formatarPecas(item.pecas_produzidas_exatas, 2)} peças</strong>
              </div>
              <div>
                <span>Produção com placas sugeridas</span>
                <strong>{formatarPecas(item.pecas_produzidas_sugeridas)} peças</strong>
              </div>
              <div>
                <span>Gramatura do viés</span>
                <strong>
                  {item.gramatura_vies_g_m2 ? `${item.gramatura_vies_g_m2} g/m²` : 'Não informada'}
                </strong>
              </div>
              <div>
                <span>Gramatura por peça</span>
                <strong>
                  {item.gramatura_por_peca_g !== null
                    ? `${item.gramatura_por_peca_g} g`
                    : 'Não calculada'}
                </strong>
              </div>
              <div>
                <span>Origem</span>
                <strong>{origem.label}</strong>
              </div>
            </div>

            <div className="debrum-modal-tags">
              <span className={`debrum-badge ${origem.badgeClassName}`}>{origem.label}</span>
              {riscoLabel && <span className="debrum-badge">{riscoLabel}</span>}
              {distribuicaoLabel && (
                <span className="debrum-badge debrum-badge-dist">{distribuicaoLabel}</span>
              )}
              {referenciaLabel && (
                <span className="debrum-badge debrum-badge-secondary">{referenciaLabel}</span>
              )}
            </div>

            {item.observacoes && (
              <div className="debrum-modal-observacoes">
                <span>Observações</span>
                <p>{item.observacoes}</p>
              </div>
            )}
          </section>
        </div>

        <footer className="debrum-modal-footer">
          <button type="button" className="debrum-modal-secondary" onClick={onClose}>
            Fechar
          </button>
          <button type="button" className="debrum-modal-danger" onClick={handleDeletar}>
            <FiTrash2 aria-hidden="true" />
            Remover
          </button>
        </footer>
      </div>
    </div>
  )
}
