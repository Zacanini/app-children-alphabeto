import React, { useEffect, useMemo, useRef, useState } from 'react'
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
  totalPecasMax: '',
  q: '',
  tipoDebrum: '',
  dataInicio: '',
  dataFim: ''
}

const BUSCA_DEBOUNCE_MS = 300

const DISTRIBUICAO_OBSERVACAO_RE = /distribuicao #(\d+)/i

/** Badge de tipo exibido no histórico e no modal de detalhe. */
const TIPO_BADGE: Record<string, { label: string; className: string }> = {
  aberto: { label: 'Aberto', className: 'debrum-badge-aberto' },
  ribana: { label: 'Ribana', className: 'debrum-badge-ribana' },
  vies: { label: 'Viés', className: 'debrum-badge-vies' },
  fio_reto: { label: 'Fio reto', className: 'debrum-badge-fio-reto' }
}

/** Tipos de cada domínio da tela; o modo Viés cobre enviesado e fio reto. */
const TIPOS_POR_MODO = {
  vies: ['vies', 'fio_reto'],
  debrum: ['aberto', 'ribana']
} as const

interface HistoricoDebrumProps {
  /** Modo da tela: 'debrum' (aberto+ribana) ou 'vies' (enviesado+fio reto). */
  modo: 'debrum' | 'vies'
  historico: DebrumRunResponse[]
  isLoading: boolean
  riscosDisponiveis: RiscoCorteOption[]
  distribuicoesDisponiveis: DistribuicaoHistoricoListItem[]
  onDeletar: (id: number) => void
  /** Recarrega o histórico no backend com os filtros de busca ao vivo. */
  onBuscar?: (filtros?: {
    q?: string
    tipo_debrum?: string
    data_inicio?: string
    data_fim?: string
  }) => void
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

function extrairDistributionRunIdObservacoes(observacoes: string | null | undefined): number | null {
  const match = observacoes?.match(DISTRIBUICAO_OBSERVACAO_RE)
  if (!match) return null

  const id = Number(match[1])
  return Number.isFinite(id) && id > 0 ? id : null
}

function obterDistributionRunId(item: DebrumRunResponse): number | null {
  return item.distribution_run_id ?? extrairDistributionRunIdObservacoes(item.observacoes)
}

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

function formatarDistribuicaoHistorico(item: DistribuicaoHistoricoListItem): string {
  const base = item.color_name?.trim()
    ? item.color_name.trim()
    : `#${item.id}`

  if (!item.fabric_name?.trim()) {
    return base
  }

  return `${base} • ${item.fabric_name.trim()}`
}

export function HistoricoDebrum({
  modo,
  historico,
  isLoading,
  riscosDisponiveis,
  distribuicoesDisponiveis,
  onDeletar,
  onBuscar
}: HistoricoDebrumProps): React.JSX.Element {
  const [itemSelecionado, setItemSelecionado] = useState<DebrumRunResponse | null>(null)
  const [filtros, setFiltros] = useState<DebrumHistoricoFiltros>(EMPTY_FILTROS)
  const isVies = modo === 'vies'

  // Busca ao vivo: os campos q/tipo/datas são resolvidos no backend, com
  // debounce para não disparar uma request por tecla.
  const primeiraBuscaRef = useRef(true)
  useEffect(() => {
    if (!onBuscar) return undefined
    if (primeiraBuscaRef.current) {
      primeiraBuscaRef.current = false
      return undefined
    }
    const timer = setTimeout(() => {
      onBuscar({
        q: filtros.q.trim() || undefined,
        // Sem escolha no select, pede o domínio inteiro do modo (o backend
        // aceita a lista); com escolha, pede só aquele tipo.
        tipo_debrum: filtros.tipoDebrum || TIPOS_POR_MODO[isVies ? 'vies' : 'debrum'].join(','),
        data_inicio: filtros.dataInicio || undefined,
        data_fim: filtros.dataFim || undefined
      })
    }, BUSCA_DEBOUNCE_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros.q, filtros.tipoDebrum, filtros.dataInicio, filtros.dataFim, isVies])

  const riscosPorId = useMemo(
    () => new Map(riscosDisponiveis.map((risco) => [risco.id, risco])),
    [riscosDisponiveis]
  )

  const distribuicoesPorId = useMemo(
    () => new Map(distribuicoesDisponiveis.map((item) => [item.id, item])),
    [distribuicoesDisponiveis]
  )

  const obterContextoVisual = (item: DebrumRunResponse): DebrumContextoVisual => {
    const distributionRunId = obterDistributionRunId(item)
    const risco = item.risk_cut_id ? (riscosPorId.get(item.risk_cut_id) ?? null) : null
    const distribuicao = distributionRunId
      ? (distribuicoesPorId.get(distributionRunId) ?? null)
      : null
    const riscoResumo = risco ? quebrarNomeRisco(risco.nome) : null
    const distribuicaoResumo = distribuicao
      ? quebrarNomeRisco(distribuicao.nome_arquivo_risco)
      : null
    const distribuicaoNome = distribuicao?.color_name?.trim() ||
      (distributionRunId ? `#${distributionRunId}` : null)
    const distribuicaoComTecido = distribuicao
      ? formatarDistribuicaoHistorico(distribuicao)
      : null

    return {
      titulo: riscoResumo?.arquivo ?? 'Debrum / Viés',
      riscoNome: riscoResumo?.arquivo ?? (item.risk_cut_id ? `#${item.risk_cut_id}` : null),
      distribuicaoNome,
      riscoLabel: item.risk_cut_id
        ? riscoResumo
          ? `Risco: ${riscoResumo.arquivo}`
          : `Risco #${item.risk_cut_id}`
        : null,
      distribuicaoLabel: distributionRunId
        ? distribuicao
          ? `Distribuição: ${distribuicaoComTecido}`
          : `Distribuição #${distributionRunId}`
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
      // Separação dos domínios: o modo Debrum nunca exibe viés/fio reto e
      // vice-versa (cobre o "Todos os tipos" e o item recém-salvo no estado).
      const isDoDominioVies = (TIPOS_POR_MODO.vies as readonly string[]).includes(item.tipo_debrum)
      if (isVies !== isDoDominioVies) return false
      if (filtros.tipoDebrum && item.tipo_debrum !== filtros.tipoDebrum) return false
      if (!isNaN(riskCutId) && riskCutId > 0 && item.risk_cut_id !== riskCutId) return false
      if (
        !isNaN(distributionRunId) &&
        distributionRunId > 0 &&
        obterDistributionRunId(item) !== distributionRunId
      )
        return false
      if (sourceContext && normalizarSourceContext(item.source_context) !== sourceContext)
        return false
      if (larguraViesMin !== null && item.largura_vies_m < larguraViesMin) return false
      if (larguraViesMax !== null && item.largura_vies_m > larguraViesMax) return false
      if (totalPecasMin !== null && (item.total_pecas == null || item.total_pecas < totalPecasMin)) return false
      if (totalPecasMax !== null && (item.total_pecas == null || item.total_pecas > totalPecasMax)) return false
      return true
    })
  }, [filtros, historico, isVies])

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

  if (historico.length === 0 && !temFiltrosAtivos) {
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
            <label htmlFor="debrum-hist-busca">Buscar</label>
            <input
              id="debrum-hist-busca"
              type="text"
              value={filtros.q}
              onChange={(event) => atualizarFiltro({ q: event.target.value })}
              placeholder="Nome do risco, label ou observações"
            />
          </div>

          <div className="form-group">
            <label htmlFor="debrum-hist-tipo">Tipo</label>
            <select
              id="debrum-hist-tipo"
              value={filtros.tipoDebrum}
              onChange={(event) => atualizarFiltro({ tipoDebrum: event.target.value })}
            >
              <option value="">Todos os tipos</option>
              {TIPOS_POR_MODO[isVies ? 'vies' : 'debrum'].map((tipo) => (
                <option key={tipo} value={tipo}>
                  {TIPO_BADGE[tipo].label}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label htmlFor="debrum-hist-data-inicio">De</label>
            <input
              id="debrum-hist-data-inicio"
              type="date"
              value={filtros.dataInicio}
              onChange={(event) => atualizarFiltro({ dataInicio: event.target.value })}
            />
          </div>

          <div className="form-group">
            <label htmlFor="debrum-hist-data-fim">Até</label>
            <input
              id="debrum-hist-data-fim"
              type="date"
              value={filtros.dataFim}
              onChange={(event) => atualizarFiltro({ dataFim: event.target.value })}
            />
          </div>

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
                  {formatarDistribuicaoHistorico(item)}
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
                const isRibana = item.tipo_debrum === 'ribana'
                const isFioReto = item.tipo_debrum === 'fio_reto'
                const gramaturaLinear = item.gramatura_linear_g_m ?? item.gramatura_vies_g_m2
                const distributionRunId = obterDistributionRunId(item)
                const aguardandoDistribuicao =
                  normalizarSourceContext(item.source_context) === 'calculo_medio_mesmo_tecido' &&
                  distributionRunId == null
                const fechamentoSemVinculo =
                  aguardandoDistribuicao &&
                  (item.observacoes?.toLowerCase().includes('fechamento') ?? false)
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

                return (
                  <tr key={item.id}>
                    <td>
                      <div className="debrum-history-cell-main">
                        <strong>
                          #{item.id}
                          {item.label ? ` — ${item.label}` : ''}
                        </strong>
                        <span>{formatarData(item.created_at)}</span>
                        <div className="debrum-history-inline-badges">
                          <span className={`debrum-badge ${origem.badgeClassName}`}>
                            {origem.label}
                          </span>
                          <span className={`debrum-badge ${TIPO_BADGE[item.tipo_debrum]?.className ?? 'debrum-badge-aberto'}`}>
                            {TIPO_BADGE[item.tipo_debrum]?.label ?? 'Aberto'}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div className="debrum-history-cell-stack">
                        <strong>{contexto.riscoNome ?? 'Sem risco'}</strong>
                        <span>
                          {contexto.distribuicaoLabel
                            ? contexto.distribuicaoLabel
                            : fechamentoSemVinculo
                              ? 'Fechamento sem vínculo'
                              : aguardandoDistribuicao
                                ? 'Aguardando distribuição'
                                : 'Sem distribuição'}
                        </span>
                        {contexto.referenciaLabel && <small>{contexto.referenciaLabel}</small>}
                      </div>
                    </td>
                    <td>
                      <div className="debrum-history-cell-stack">
                        <strong>
                          {isFioReto ? 'Tira' : 'Viés'} {formatarMetro(item.largura_vies_m, 3)} m
                        </strong>
                        <span>
                          {isFioReto ? 'Comprimento' : 'Peça'}{' '}
                          {formatarMetro(item.comprimento_vies_peca_m, 2)} m
                        </span>
                        <small>
                          {isFioReto
                            ? `Tecido ${formatarMetro(item.altura_placa_m, 2)} m de largura`
                            : item.tipo_debrum === 'vies'
                            ? `Placa ${formatarMetro(item.altura_placa_m, 2)} m`
                            : `Placa ${formatarMetro(item.altura_placa_m, 2)} m op. / ${formatarMetro(item.altura_placa_real_m, 2)} m consumo`}
                        </small>
                      </div>
                    </td>
                    <td>
                      <div className="debrum-history-cell-stack">
                        {demandaPendente ? (
                          <>
                            <strong>Aguardando distribuição</strong>
                            <span>Quantidade final pendente</span>
                            <small>Consumo fecha ao salvar o plano</small>
                          </>
                        ) : (
                          <>
                            <strong>{formatarNumero(totalPecas ?? 0)} peças</strong>
                            {isFioReto ? (
                              <>
                                <span>{item.pecas_por_tira ?? 0} fileiras</span>
                                <small>corte contínuo, sem placas</small>
                              </>
                            ) : (
                              <>
                                <span>{(placasNecessarias ?? 0).toFixed(2)} placas exatas</span>
                                <small>{placasParaConsumo} placas para consumo</small>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="debrum-history-cell-stack">
                        {producaoPendente ? (
                          <>
                            <strong>Pendente</strong>
                            <span>Sem plano salvo</span>
                            <small>O registro será atualizado no fechamento</small>
                          </>
                        ) : (
                          <>
                            <strong>{formatarNumero(pecasProduzidasExatas ?? 0, 2)} exatas</strong>
                            <span>{formatarNumero(pecasProduzidasSugeridas ?? 0)} sugeridas</span>
                            <small>
                              {formatarNumero((pecasProduzidasSugeridas ?? 0) - (totalPecas ?? 0))} acima
                              da demanda
                            </small>
                          </>
                        )}
                      </div>
                    </td>
                    <td>
                      <div className="debrum-history-cell-stack">
                        <strong>
                          {isRibana
                            ? `${item.tiras_por_placa} tiras`
                            : `${item.tiras_por_placa} × ${item.pecas_por_tira}`}
                        </strong>
                        <span>
                          {isFioReto
                            ? `${item.pecas_por_placa} tiras no total`
                            : `${item.pecas_por_placa} peças por placa`}
                        </span>
                        <small>
                          {item.tipo_debrum === 'vies' || isFioReto
                            ? demandaPendente || item.metragem_total_vies_m === null
                              ? 'Metragem pendente'
                              : `${formatarNumero(item.metragem_total_vies_m, 2)} m total | ${formatarNumero(item.metragem_por_peca_vies_m ?? 0, 4)} m/peça`
                            : demandaPendente && item.peso_unitario_tecnico_g !== null
                            ? `${formatarNumero(item.peso_unitario_tecnico_g, 2)} g técnico | rateio pendente`
                            : item.peso_unitario_tecnico_g !== null
                            ? `${formatarNumero(item.peso_unitario_tecnico_g, 2)} g técnico | ${formatarNumero(item.gramatura_por_peca_g ?? 0, 2)} g rateio`
                            : gramaturaLinear
                            ? `${formatarNumero(gramaturaLinear, 2)} g/m | ${formatarNumero(item.peso_total_placas_g ?? 0, 2)} g placas`
                            : contexto.titulo}
                        </small>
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
