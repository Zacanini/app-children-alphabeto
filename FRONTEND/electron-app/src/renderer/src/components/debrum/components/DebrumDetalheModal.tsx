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

const DISTRIBUICAO_OBSERVACAO_RE = /distribuicao #(\d+)/i

function obterOrigemVisual(sourceContext: string | null | undefined): DebrumOrigemVisual {
  const origem = normalizarSourceContext(sourceContext)
  if (origem === 'calculo_medio_mesmo_tecido' || origem === 'calculo_medio_fechamento_distribuicao') {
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

function normalizarSourceContext(sourceContext: string | null | undefined): string {
  const valor = sourceContext?.trim()
  return valor ? valor : 'standalone'
}

function extrairDistributionRunIdObservacoes(observacoes: string | null | undefined): number | null {
  const match = observacoes?.match(DISTRIBUICAO_OBSERVACAO_RE)
  if (!match) return null

  const id = Number(match[1])
  return Number.isFinite(id) && id > 0 ? id : null
}

function obterDistributionRunId(item: DebrumRunResponse): number | null {
  return item.distribution_run_id ?? extrairDistributionRunIdObservacoes(item.observacoes)
}

function formatarMetro(valor: number, casasDecimais: number): string {
  return `${valor.toFixed(casasDecimais)} m`
}

function formatarPlacas(exato: number, paraConsumo: number): string {
  return `${exato.toFixed(2)} exatas (${paraConsumo} para consumo)`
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
  const origem = obterOrigemVisual(item.source_context)
  const isRibana = item.tipo_debrum === 'ribana'
  const isFioReto = item.tipo_debrum === 'fio_reto'
  // Enviesado e fio reto compartilham o painel de metragem (nenhum tem peso).
  const isVies = item.tipo_debrum === 'vies' || isFioReto
  // Fio reto: o comprimento a cortar já inclui a margem; o útil é derivável.
  const comprimentoUtilM = isFioReto
    ? (item.pecas_por_tira ?? 0) * item.comprimento_vies_peca_m
    : null
  const gramaturaLinear = item.gramatura_linear_g_m ?? item.gramatura_vies_g_m2
  const distributionRunId = obterDistributionRunId(item)
  const aguardandoDistribuicao =
    normalizarSourceContext(item.source_context) === 'calculo_medio_mesmo_tecido' &&
    distributionRunId == null
  const totalPecas = item.total_pecas
  const placasNecessarias = item.placas_necessarias
  const placasParaConsumo = item.placas_para_consumo
  const pecasProduzidasExatas = item.pecas_produzidas_exatas
  const pecasProduzidasSugeridas = item.pecas_produzidas_sugeridas
  const demandaPendente =
    aguardandoDistribuicao ||
    totalPecas == null ||
    placasNecessarias == null ||
    placasParaConsumo == null
  const producaoPendente =
    demandaPendente ||
    pecasProduzidasExatas == null ||
    pecasProduzidasSugeridas == null
  const sobraProgramada = producaoPendente ? null : pecasProduzidasSugeridas - totalPecas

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
            <span className="debrum-card-kicker">
              Cálculo salvo #{item.id}
              {item.label ? ` — ${item.label}` : ''}
            </span>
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
                {demandaPendente ? (
                  <>
                    <strong>Aguardando distribuição</strong>
                    <small>fecha ao salvar o plano</small>
                  </>
                ) : (
                  <>
                    <strong>{(placasNecessarias ?? 0).toFixed(2)}</strong>
                    <small>{placasParaConsumo} para consumo</small>
                  </>
                )}
              </div>
              <div className="debrum-modal-metric">
                <span>Peças por placa</span>
                <strong>{item.pecas_por_placa}</strong>
              </div>
              <div className="debrum-modal-metric">
                <span>Demanda</span>
                {demandaPendente ? (
                  <>
                    <strong>Aguardando distribuição</strong>
                    <small>quantidade final pendente</small>
                  </>
                ) : (
                  <strong>{formatarPecas(totalPecas ?? 0)}</strong>
                )}
              </div>
              <div className="debrum-modal-metric">
                <span>Produção exata</span>
                {producaoPendente ? (
                  <>
                    <strong>Pendente</strong>
                    <small>depende do plano salvo</small>
                  </>
                ) : (
                  <>
                    <strong>{formatarPecas(pecasProduzidasExatas ?? 0, 2)}</strong>
                    <small>placas fracionadas exibidas</small>
                  </>
                )}
              </div>
              <div className="debrum-modal-metric">
                <span>Produção sugerida</span>
                {producaoPendente ? (
                  <>
                    <strong>Pendente</strong>
                    <small>será atualizada no fechamento</small>
                  </>
                ) : (
                  <>
                    <strong>{formatarPecas(pecasProduzidasSugeridas ?? 0)}</strong>
                    <small>{formatarPecas(sobraProgramada ?? 0)} acima da demanda</small>
                  </>
                )}
              </div>
              <div className="debrum-modal-metric">
                <span>{isRibana ? 'Rendimento' : 'Sequência'}</span>
                <strong>
                  {isRibana
                    ? `${item.tiras_por_placa} tiras`
                    : `${item.tiras_por_placa} × ${item.pecas_por_tira}`}
                </strong>
                <small>
                  {isFioReto
                    ? `${item.pecas_por_placa} tiras no total`
                    : `${item.pecas_por_placa} peças por placa`}
                </small>
              </div>
              {!isVies && (
                <>
                  <div className="debrum-modal-metric">
                    <span>Peso das placas</span>
                    {producaoPendente ? (
                      <>
                        <strong>Pendente</strong>
                        <small>consumo fecha no plano</small>
                      </>
                    ) : (
                      <>
                        <strong>
                          {item.peso_total_placas_g !== null
                            ? `${formatarPecas(item.peso_total_placas_g, 2)} g`
                            : '--'}
                        </strong>
                        <small>altura real {formatarMetro(item.altura_placa_real_m, 2)}</small>
                      </>
                    )}
                  </div>
                  <div className="debrum-modal-metric primary">
                    <span>Peso técnico</span>
                    <strong>
                      {item.peso_unitario_tecnico_g !== null
                        ? `${formatarPecas(item.peso_unitario_tecnico_g, 2)} g`
                        : '--'}
                    </strong>
                    <small>por peça física</small>
                  </div>
                </>
              )}
              {isVies && (
                <div className="debrum-modal-metric primary">
                  <span>Metragem total</span>
                  {producaoPendente ? (
                    <>
                      <strong>Pendente</strong>
                      <small>consumo fecha no plano</small>
                    </>
                  ) : (
                    <>
                      <strong>
                        {item.metragem_total_vies_m !== null
                          ? `${formatarPecas(item.metragem_total_vies_m, 2)} m`
                          : '--'}
                      </strong>
                      <small>
                        {isFioReto
                          ? `${formatarMetro(comprimentoUtilM ?? 0, 2)} útil + 0,10 de margem`
                          : `${placasParaConsumo} × 2 + 3`}
                      </small>
                    </>
                  )}
                </div>
              )}
            </div>
          </section>

          <section className="debrum-modal-section">
            <div className="debrum-modal-section-header">
              <span className="debrum-card-kicker">Diagrama técnico</span>
              <h3>{isFioReto ? 'Tecido, tiras e fileiras' : 'Placa, tiras e peças'}</h3>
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
                <span>
                  {isFioReto
                    ? 'Tecido (largura × compr. a cortar)'
                    : isVies
                    ? 'Placa (altura × compr. enviesado)'
                    : isRibana
                      ? 'Placa (compr. × largura ribana)'
                      : 'Placa operacional'}
                </span>
                <strong>
                  {formatarMetro(item.altura_placa_m, 2)} × {formatarMetro(item.largura_placa_m, 2)}
                </strong>
              </div>
              {!isVies && (
                <div>
                  <span>Altura real para consumo</span>
                  <strong>{formatarMetro(item.altura_placa_real_m, 2)}</strong>
                </div>
              )}
              {isVies && (
                <div>
                  <span>Metragem por peça</span>
                  <strong>
                    {producaoPendente
                      ? 'Pendente'
                      : item.metragem_por_peca_vies_m !== null
                      ? `${item.metragem_por_peca_vies_m} m`
                      : 'Não calculada'}
                  </strong>
                </div>
              )}
              <div>
                <span>
                  {isFioReto ? 'Largura da tira' : isRibana ? 'Largura do debrum' : 'Largura do viés'}
                </span>
                <strong>{formatarMetro(item.largura_vies_m, 3)}</strong>
              </div>
              <div>
                <span>
                  {isFioReto
                    ? 'Comprimento da tira'
                    : isVies
                    ? 'Comprimento de viés por peça'
                    : isRibana
                      ? 'Comprimento da tira'
                      : 'Comprimento por peça'}
                </span>
                <strong>{formatarMetro(item.comprimento_vies_peca_m, 2)}</strong>
              </div>
              <div>
                <span>{isFioReto ? 'Fileiras' : 'Placas necessárias'}</span>
                <strong>
                  {demandaPendente
                    ? 'Aguardando distribuição'
                    : isFioReto
                    ? `${item.pecas_por_tira ?? 0} × ${formatarMetro(item.comprimento_vies_peca_m, 2)}`
                    : formatarPlacas(placasNecessarias ?? 0, placasParaConsumo ?? 0)}
                </strong>
              </div>
              <div>
                <span>Produção com placas exatas</span>
                <strong>
                  {producaoPendente ? 'Pendente' : `${formatarPecas(pecasProduzidasExatas ?? 0, 2)} peças`}
                </strong>
              </div>
              <div>
                <span>Produção com placas sugeridas</span>
                <strong>
                  {producaoPendente ? 'Pendente' : `${formatarPecas(pecasProduzidasSugeridas ?? 0)} peças`}
                </strong>
              </div>
              {!isVies && (
                <>
                  <div>
                    <span>Gramatura linear</span>
                    <strong>
                      {gramaturaLinear ? `${gramaturaLinear} g/m` : 'Não informada'}
                    </strong>
                  </div>
                  <div>
                    <span>Peso total das placas</span>
                    <strong>
                      {producaoPendente
                        ? 'Pendente'
                        : item.peso_total_placas_g !== null
                        ? `${formatarPecas(item.peso_total_placas_g, 2)} g`
                        : 'Não calculado'}
                    </strong>
                  </div>
                  <div>
                    <span>Peso técnico por peça</span>
                    <strong>
                      {item.peso_unitario_tecnico_g !== null
                        ? `${item.peso_unitario_tecnico_g} g`
                        : 'Não calculado'}
                    </strong>
                  </div>
                  <div>
                    <span>Rateio do lote</span>
                    <strong>
                      {producaoPendente
                        ? 'Pendente'
                        : item.gramatura_por_peca_g !== null
                        ? `${item.gramatura_por_peca_g} g`
                        : 'Não calculada'}
                    </strong>
                  </div>
                </>
              )}
              <div>
                <span>Origem</span>
                <strong>{origem.label}</strong>
              </div>
            </div>

            <div className="debrum-modal-tags">
              <span
                className={`debrum-badge ${
                  isFioReto
                    ? 'debrum-badge-fio-reto'
                    : isVies
                    ? 'debrum-badge-vies'
                    : isRibana
                    ? 'debrum-badge-ribana'
                    : 'debrum-badge-aberto'
                }`}
              >
                {isFioReto ? 'Fio reto' : isVies ? 'Viés' : isRibana ? 'Ribana' : 'Aberto'}
              </span>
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
