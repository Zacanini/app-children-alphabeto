import React, { useEffect, useMemo, useState } from 'react'
import { FiEye, FiTrash2 } from 'react-icons/fi'
import type { DebrumHistoricoFiltros, DebrumRunResponse } from '../../../types/debrum.types'
import type {
  DistribuicaoHistoricoListItem,
  RiscoCorteOption
} from '../../../types/distribuicao.types'
import { quebrarNomeRisco } from '../../distribuicao/utils'
import { DebrumDetalheModal } from './DebrumDetalheModal'

const EMPTY_FILTROS: DebrumHistoricoFiltros = {
  riskCutId: '',
  distributionRunId: '',
  sourceContext: '',
  larguraViesMin: '',
  larguraViesMax: '',
  totalPecasMin: '',
  totalPecasMax: ''
}

interface HistoricoDebrumProps {
  historico: DebrumRunResponse[]
  isLoading: boolean
  riscosDisponiveis: RiscoCorteOption[]
  distribuicoesDisponiveis: DistribuicaoHistoricoListItem[]
  onDeletar: (id: number) => void
}

function formatarData(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })
}

function formatarMetro(valor: number, casasDecimais: number): string {
  return valor.toFixed(casasDecimais)
}

function formatarNumero(valor: number, casasDecimais = 0): string {
  return valor.toLocaleString('pt-BR', {
    minimumFractionDigits: casasDecimais,
    maximumFractionDigits: casasDecimais
  })
}

function parseFiltroNumero(valor: string): number | null {
  const normalizado = valor.trim().replace(',', '.')
  if (!normalizado) return null
  const numero = Number(normalizado)
  return Number.isFinite(numero) ? numero : null
}

interface DebrumContextoVisual {
  titulo: string
  riscoNome: string | null
  distribuicaoNome: string | null
  riscoLabel: string | null
  distribuicaoLabel: string | null
  referenciaLabel: string | null
}

interface DebrumOrigemVisual {
  label: string
  badgeClassName: string
}

function normalizarSourceContext(sourceContext: string | null | undefined): string {
  const valor = sourceContext?.trim()
  return valor ? valor : 'standalone'
}

function obterOrigemVisual(sourceContext: string | null | undefined): DebrumOrigemVisual {
  if (normalizarSourceContext(sourceContext) === 'calculo_medio_mesmo_tecido') {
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

export function HistoricoDebrum({
  historico,
  isLoading,
  riscosDisponiveis,
  distribuicoesDisponiveis,
  onDeletar
}: HistoricoDebrumProps): React.JSX.Element {
  const [itemSelecionado, setItemSelecionado] = useState<DebrumRunResponse | null>(null)
  const [filtros, setFiltros] = useState<DebrumHistoricoFiltros>(EMPTY_FILTROS)

  const riscosPorId = useMemo(
    () => new Map(riscosDisponiveis.map((risco) => [risco.id, risco])),
    [riscosDisponiveis]
  )

  const distribuicoesPorId = useMemo(
    () => new Map(distribuicoesDisponiveis.map((item) => [item.id, item])),
    [distribuicoesDisponiveis]
  )

  const obterContextoVisual = (item: DebrumRunResponse): DebrumContextoVisual => {
    const risco = item.risk_cut_id ? (riscosPorId.get(item.risk_cut_id) ?? null) : null
    const distribuicao = item.distribution_run_id
      ? (distribuicoesPorId.get(item.distribution_run_id) ?? null)
      : null
    const riscoResumo = risco ? quebrarNomeRisco(risco.nome) : null
    const distribuicaoResumo = distribuicao
      ? quebrarNomeRisco(distribuicao.nome_arquivo_risco)
      : null

    return {
      titulo: riscoResumo?.arquivo ?? 'Debrum / Viés',
      riscoNome: riscoResumo?.arquivo ?? (item.risk_cut_id ? `#${item.risk_cut_id}` : null),
      distribuicaoNome:
        distribuicao?.color_name ??
        (item.distribution_run_id ? `#${item.distribution_run_id}` : null),
      riscoLabel: item.risk_cut_id
        ? riscoResumo
          ? `Risco: ${riscoResumo.arquivo}`
          : `Risco #${item.risk_cut_id}`
        : null,
      distribuicaoLabel: item.distribution_run_id
        ? distribuicao
          ? `Distribuição: ${distribuicao.color_name || `#${distribuicao.id}`}`
          : `Distribuição #${item.distribution_run_id}`
        : null,
      referenciaLabel: distribuicaoResumo?.referencia ?? null
    }
  }

  const distribuicoesFiltradas = useMemo(() => {
    const riskCutId = parseInt(filtros.riskCutId, 10)
    if (isNaN(riskCutId) || riskCutId <= 0) return distribuicoesDisponiveis

    return distribuicoesDisponiveis.filter((item) => item.risco_corte_id === riskCutId)
  }, [distribuicoesDisponiveis, filtros.riskCutId])

  useEffect(() => {
    if (!filtros.distributionRunId) return

    const distributionRunId = parseInt(filtros.distributionRunId, 10)
    const existe = distribuicoesFiltradas.some((item) => item.id === distributionRunId)

    if (!existe) {
      setFiltros((prev) => ({ ...prev, distributionRunId: '' }))
    }
  }, [distribuicoesFiltradas, filtros.distributionRunId])

  const historicoFiltrado = useMemo(() => {
    const larguraViesMin = parseFiltroNumero(filtros.larguraViesMin)
    const larguraViesMax = parseFiltroNumero(filtros.larguraViesMax)
    const totalPecasMin = parseFiltroNumero(filtros.totalPecasMin)
    const totalPecasMax = parseFiltroNumero(filtros.totalPecasMax)
    const riskCutId = parseInt(filtros.riskCutId, 10)
    const distributionRunId = parseInt(filtros.distributionRunId, 10)
    const sourceContext = filtros.sourceContext.trim()

    return historico.filter((item) => {
      if (!isNaN(riskCutId) && riskCutId > 0 && item.risk_cut_id !== riskCutId) return false
      if (
        !isNaN(distributionRunId) &&
        distributionRunId > 0 &&
        item.distribution_run_id !== distributionRunId
      )
        return false
      if (sourceContext && normalizarSourceContext(item.source_context) !== sourceContext)
        return false
      if (larguraViesMin !== null && item.largura_vies_m < larguraViesMin) return false
      if (larguraViesMax !== null && item.largura_vies_m > larguraViesMax) return false
      if (totalPecasMin !== null && item.total_pecas < totalPecasMin) return false
      if (totalPecasMax !== null && item.total_pecas > totalPecasMax) return false
      return true
    })
  }, [filtros, historico])

  const temFiltrosAtivos = useMemo(
    () => Object.values(filtros).some((valor) => valor.trim() !== ''),
    [filtros]
  )

  const atualizarFiltro = (patch: Partial<DebrumHistoricoFiltros>): void => {
    setFiltros((prev) => ({ ...prev, ...patch }))
  }

  const handleDeletar = (item: DebrumRunResponse): void => {
    if (confirm(`Remover cálculo #${item.id}?`)) {
      onDeletar(item.id)
      if (itemSelecionado?.id === item.id) setItemSelecionado(null)
    }
  }

  if (isLoading) {
    return (
      <div className="debrum-empty-state debrum-surface-card">
        <strong>Carregando histórico…</strong>
        <p>Buscando os cálculos de debrum salvos para montar a linha do tempo.</p>
      </div>
    )
  }

  if (historico.length === 0) {
    return (
      <div className="debrum-empty-state debrum-surface-card">
        <strong>Nenhum cálculo salvo ainda.</strong>
        <p>Use a aba Calcular para registrar o primeiro debrum no histórico.</p>
      </div>
    )
  }

  const itemSelecionadoContexto = itemSelecionado ? obterContextoVisual(itemSelecionado) : null

  return (
    <div className="debrum-history-layout">
      <section className="debrum-surface-card debrum-history-toolbar">
        <div className="debrum-history-toolbar-header">
          <div>
            <span className="debrum-card-kicker">Filtro operacional</span>
            <h3 className="debrum-historico-title">Tabela compacta do histórico</h3>
            <p className="debrum-historico-subtitle">
              Filtre por vínculo e faixa operacional para encontrar o debrum certo sem navegar por
              cards grandes.
            </p>
          </div>

          <div className="debrum-history-toolbar-actions">
            <span className="debrum-history-counter">
              {historicoFiltrado.length} de {historico.length} registros
            </span>
            <button
              type="button"
              className="debrum-history-clear"
              onClick={() => setFiltros(EMPTY_FILTROS)}
              disabled={!temFiltrosAtivos}
            >
              Limpar filtros
            </button>
          </div>
        </div>

        <div className="debrum-history-filter-grid">
          <div className="form-group">
            <label htmlFor="debrum-hist-risk">Risco</label>
            <select
              id="debrum-hist-risk"
              value={filtros.riskCutId}
              onChange={(event) =>
                atualizarFiltro({ riskCutId: event.target.value, distributionRunId: '' })
              }
            >
              <option value="">Todos os riscos</option>
              {riscosDisponiveis.map((risco) => {
                const riscoResumo = quebrarNomeRisco(risco.nome)

                return (
                  <option key={risco.id} value={String(risco.id)}>
                    {riscoResumo.arquivo}
                  </option>
                )
              })}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="debrum-hist-distribution">Distribuição</label>
            <select
              id="debrum-hist-distribution"
              value={filtros.distributionRunId}
              onChange={(event) => atualizarFiltro({ distributionRunId: event.target.value })}
            >
              <option value="">Todas as distribuições</option>
              {distribuicoesFiltradas.map((item) => (
                <option key={item.id} value={String(item.id)}>
                  {item.color_name || `Distribuição #${item.id}`}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="debrum-hist-source">Origem</label>
            <select
              id="debrum-hist-source"
              value={filtros.sourceContext}
              onChange={(event) => atualizarFiltro({ sourceContext: event.target.value })}
            >
              <option value="">Todas as origens</option>
              <option value="standalone">Módulo Debrum</option>
              <option value="calculo_medio_mesmo_tecido">Módulo de média</option>
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="debrum-hist-largura-min">Largura do viés mín. (m)</label>
            <input
              id="debrum-hist-largura-min"
              type="number"
              step="0.001"
              min="0"
              value={filtros.larguraViesMin}
              onChange={(event) => atualizarFiltro({ larguraViesMin: event.target.value })}
              placeholder="Ex: 0.032"
            />
          </div>

          <div className="form-group">
            <label htmlFor="debrum-hist-largura-max">Largura do viés máx. (m)</label>
            <input
              id="debrum-hist-largura-max"
              type="number"
              step="0.001"
              min="0"
              value={filtros.larguraViesMax}
              onChange={(event) => atualizarFiltro({ larguraViesMax: event.target.value })}
              placeholder="Ex: 0.050"
            />
          </div>

          <div className="form-group">
            <label htmlFor="debrum-hist-total-min">Qtd. de peças mín.</label>
            <input
              id="debrum-hist-total-min"
              type="number"
              step="1"
              min="0"
              value={filtros.totalPecasMin}
              onChange={(event) => atualizarFiltro({ totalPecasMin: event.target.value })}
              placeholder="Ex: 300"
            />
          </div>

          <div className="form-group">
            <label htmlFor="debrum-hist-total-max">Qtd. de peças máx.</label>
            <input
              id="debrum-hist-total-max"
              type="number"
              step="1"
              min="0"
              value={filtros.totalPecasMax}
              onChange={(event) => atualizarFiltro({ totalPecasMax: event.target.value })}
              placeholder="Ex: 1200"
            />
          </div>
        </div>
      </section>

      <section className="debrum-surface-card debrum-history-table-shell">
        <div className="debrum-history-table-wrap">
          <table className="debrum-history-table">
            <thead>
              <tr>
                <th>Registro</th>
                <th>Vínculos</th>
                <th>Medidas</th>
                <th>Demanda</th>
                <th>Produção</th>
                <th>Corte</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {historicoFiltrado.map((item) => {
                const contexto = obterContextoVisual(item)
                const origem = obterOrigemVisual(item.source_context)

                return (
                  <tr key={item.id}>
                    <td>
                      <div className="debrum-history-cell-main">
                        <strong>#{item.id}</strong>
                        <span>{formatarData(item.created_at)}</span>
                        <div className="debrum-history-inline-badges">
                          <span className={`debrum-badge ${origem.badgeClassName}`}>
                            {origem.label}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="debrum-history-cell-stack">
                        <strong>{contexto.riscoNome ?? 'Sem risco'}</strong>
                        <span>
                          {contexto.distribuicaoNome
                            ? `Distribuição ${contexto.distribuicaoNome}`
                            : 'Sem distribuição'}
                        </span>
                        {contexto.referenciaLabel && <small>{contexto.referenciaLabel}</small>}
                      </div>
                    </td>
                    <td>
                      <div className="debrum-history-cell-stack">
                        <strong>Viés {formatarMetro(item.largura_vies_m, 3)} m</strong>
                        <span>Peça {formatarMetro(item.comprimento_vies_peca_m, 2)} m</span>
                        <small>
                          Placa {formatarMetro(item.altura_placa_m, 2)} ×{' '}
                          {formatarMetro(item.largura_placa_m, 2)} m
                        </small>
                      </div>
                    </td>
                    <td>
                      <div className="debrum-history-cell-stack">
                        <strong>{formatarNumero(item.total_pecas)} peças</strong>
                        <span>{item.placas_necessarias.toFixed(2)} placas exatas</span>
                        <small>{Math.ceil(item.placas_necessarias)} placas sugeridas</small>
                      </div>
                    </td>
                    <td>
                      <div className="debrum-history-cell-stack">
                        <strong>{formatarNumero(item.pecas_produzidas_exatas, 2)} exatas</strong>
                        <span>{formatarNumero(item.pecas_produzidas_sugeridas)} sugeridas</span>
                        <small>
                          {formatarNumero(item.pecas_produzidas_sugeridas - item.total_pecas)} acima
                          da demanda
                        </small>
                      </div>
                    </td>
                    <td>
                      <div className="debrum-history-cell-stack">
                        <strong>
                          {item.tiras_por_placa} × {item.pecas_por_tira}
                        </strong>
                        <span>{item.pecas_por_placa} peças por placa</span>
                        <small>{contexto.titulo}</small>
                      </div>
                    </td>
                    <td>
                      <div className="debrum-history-row-actions">
                        <button
                          type="button"
                          className="debrum-history-row-button"
                          onClick={() => setItemSelecionado(item)}
                        >
                          <FiEye aria-hidden="true" />
                          Detalhes
                        </button>
                        <button
                          type="button"
                          className="debrum-history-row-button danger"
                          onClick={() => handleDeletar(item)}
                        >
                          <FiTrash2 aria-hidden="true" />
                          Remover
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
              {historicoFiltrado.length === 0 && (
                <tr>
                  <td colSpan={7}>
                    <div className="debrum-history-no-results">
                      Nenhum cálculo corresponde aos filtros atuais.
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {itemSelecionado && itemSelecionadoContexto && (
        <DebrumDetalheModal
          item={itemSelecionado}
          titulo={itemSelecionadoContexto.titulo}
          dataFormatada={formatarData(itemSelecionado.created_at)}
          riscoLabel={itemSelecionadoContexto.riscoLabel}
          distribuicaoLabel={itemSelecionadoContexto.distribuicaoLabel}
          referenciaLabel={itemSelecionadoContexto.referenciaLabel}
          onClose={() => setItemSelecionado(null)}
          onDeletar={onDeletar}
        />
      )}
    </div>
  )
}
