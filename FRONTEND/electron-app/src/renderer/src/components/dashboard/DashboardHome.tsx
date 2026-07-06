import { type CSSProperties, useEffect, useState } from 'react'

import dashboardService from '../../services/dashboard.service'
import type {
  DashboardAlert,
  DashboardConsumptionPoint,
  DashboardFabricConsumptionItem,
  DashboardPrecisionPoint,
  DashboardProductionPoint,
  DashboardRecentRisk,
  DashboardSizeMixItem,
  DashboardSummaryResponse,
} from '../../types/dashboard.types'
import DashboardMetricCard from './DashboardMetricCard'
import '../../styles/components/DashboardHome.css'

interface DashboardHomeProps {
  onNavigate: (view: string) => void
}

const QUICK_ACTIONS = [
  {
    key: 'calculo-medio',
    title: 'Cálculo médio',
    description: 'Importar PDF e recalcular peso médio por peça.',
  },
  {
    key: 'distribuicao',
    title: 'Distribuição',
    description: 'Montar plano de chapas e redistribuir sobra.',
  },
  {
    key: 'historico',
    title: 'Histórico de riscos',
    description: 'Revisar riscos salvos e pontos técnicos do corte.',
  },
  {
    key: 'historico-distribuicao',
    title: 'Histórico de distribuição',
    description: 'Abrir execuções anteriores, variantes e PDFs.',
  },
  {
    key: 'debrum',
    title: 'Debrum / Viés',
    description: 'Fechar consumo adicional ou cálculo standalone.',
  },
  {
    key: 'settings',
    title: 'Configurações',
    description: 'Ajustar ambiente e parâmetros do sistema.',
  },
] as const

const numberFormatter = new Intl.NumberFormat('pt-BR')
const decimalFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const dateFormatter = new Intl.DateTimeFormat('pt-BR', {
  dateStyle: 'short',
  timeStyle: 'short',
})

const formatKg = (value: number): string => `${decimalFormatter.format(value)} kg`
const formatMeters = (value: number): string => `${decimalFormatter.format(value)} m`
const formatPercent = (value: number): string => `${decimalFormatter.format(value)}%`
const formatPieces = (value: number): string => `${numberFormatter.format(value)} pçs`
const formatDateTime = (value: string): string => dateFormatter.format(new Date(value))

const CHART_COLOR_VARS = [
  'var(--dashboard-chart-teal)',
  'var(--dashboard-chart-indigo)',
  'var(--dashboard-chart-amber)',
  'var(--dashboard-chart-rose)',
  'var(--dashboard-chart-cyan)',
  'var(--dashboard-chart-violet)',
] as const

interface DashboardChartSegment {
  key: string
  label: string
  value: number
  helper?: string
  color: string
}

const clampPercent = (value: number, minimum = 0, maximum = 100): number => {
  if (Number.isNaN(value)) {
    return minimum
  }

  return Math.min(Math.max(value, minimum), maximum)
}

const toChartStyle = (properties: Record<string, string>): CSSProperties => properties as CSSProperties

function buildConicGradient(segments: DashboardChartSegment[]): string {
  const totalValue = segments.reduce((total, segment) => total + Math.max(segment.value, 0), 0)

  if (totalValue <= 0) {
    return 'conic-gradient(var(--bg-tertiary) 0% 100%)'
  }

  let cursor = 0
  const stops = segments.map((segment) => {
    const start = cursor
    const end = cursor + (Math.max(segment.value, 0) / totalValue) * 100
    cursor = end

    return `${segment.color} ${start.toFixed(2)}% ${end.toFixed(2)}%`
  })

  return `conic-gradient(${stops.join(', ')})`
}

function buildFabricSegments(items: DashboardFabricConsumptionItem[]): DashboardChartSegment[] {
  const visibleItems = items.slice(0, 5)
  const extraItems = items.slice(5)
  const segments = visibleItems.map((item, index) => ({
    key: item.fabric_name_normalized,
    label: item.fabric_name_display,
    value: item.used_kg_total,
    helper: `${formatKg(item.used_kg_total)} consumidos · ${item.distribution_run_count} execuções`,
    color: CHART_COLOR_VARS[index % CHART_COLOR_VARS.length],
  }))

  if (extraItems.length) {
    segments.push({
      key: 'outros-tecidos',
      label: 'Outros tecidos',
      value: extraItems.reduce((total, item) => total + item.used_kg_total, 0),
      helper: `${extraItems.length} tecidos agrupados`,
      color: CHART_COLOR_VARS[5],
    })
  }

  return segments
}

function DashboardHome({ onNavigate }: DashboardHomeProps): React.JSX.Element {
  const [summary, setSummary] = useState<DashboardSummaryResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    void carregarResumo()
  }, [])

  const carregarResumo = async (): Promise<void> => {
    setLoading(true)
    setError('')

    try {
      const dados = await dashboardService.obterResumo()
      setSummary(dados)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar dashboard')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="dashboard-home">
      <section className="dashboard-shortcuts-strip">
        <div className="dashboard-shortcuts-strip-header">
          <div>
            <span className="dashboard-home-eyebrow">Atalhos operacionais</span>
            {summary ? <small>Dashboard atualizado em {formatDateTime(summary.generated_at)}</small> : null}
          </div>
          <button className="btn btn-secondary" onClick={() => void carregarResumo()} disabled={loading}>
            {loading ? 'Atualizando...' : 'Atualizar'}
          </button>
        </div>

        <div className="dashboard-shortcuts-grid">
          {QUICK_ACTIONS.map((action) => (
            <button
              key={action.key}
              type="button"
              className="dashboard-shortcut-button"
              onClick={() => onNavigate(action.key)}
            >
              <strong>{action.title}</strong>
              <span>{action.description}</span>
            </button>
          ))}
        </div>
      </section>

      {error && !summary ? (
        <section className="card dashboard-feedback-card danger">
          <div>
            <h3 className="card-title">Falha ao carregar o dashboard</h3>
            <p className="card-body">{error}</p>
          </div>
          <button className="btn btn-primary" onClick={() => void carregarResumo()}>
            Tentar novamente
          </button>
        </section>
      ) : null}

      {!summary && loading ? (
        <section className="dashboard-home-kpis">
          {Array.from({ length: 6 }).map((_, index) => (
            <article key={index} className="dashboard-metric-card is-loading">
              <span className="dashboard-skeleton dashboard-skeleton-short" />
              <span className="dashboard-skeleton dashboard-skeleton-tall" />
              <span className="dashboard-skeleton dashboard-skeleton-long" />
            </article>
          ))}
        </section>
      ) : null}

      {summary ? (
        <>
          {error ? <div className="dashboard-inline-warning">{error}</div> : null}

          <section className="dashboard-home-kpis">
            <DashboardMetricCard
              label="Riscos oficiais"
              value={numberFormatter.format(summary.totals.risk_cut_total)}
              helper={`${summary.totals.pending_risks_without_distribution} aguardando distribuição`}
              tone="primary"
            />
            <DashboardMetricCard
              label="Distribuições"
              value={numberFormatter.format(summary.totals.distribution_run_total)}
              helper={`${summary.totals.pending_distributions_without_debrum} sem debrum vinculado`}
              tone="info"
            />
            <DashboardMetricCard
              label="Debrum / Viés"
              value={numberFormatter.format(summary.totals.debrum_run_total)}
              helper={`${summary.totals.standalone_debrum_total} standalone`}
              tone="warning"
            />
            <DashboardMetricCard
              label="Consumo em kg"
              value={formatKg(summary.totals.used_kg_total)}
              helper={`${summary.totals.distinct_fabric_count} tecidos distintos · ${summary.totals.missing_fabric_name_count} sem nome`}
              tone="success"
            />
            <DashboardMetricCard
              label="Consumo em metros"
              value={formatMeters(summary.totals.used_m_total ?? 0)}
              helper={`${formatMeters(summary.totals.remaining_m_total ?? 0)} de sobra em Meia Malha`}
              tone="info"
            />
            <DashboardMetricCard
              label="Sobra em kg"
              value={formatKg(summary.totals.remaining_kg_total)}
              helper="Tecido ainda não convertido em corte"
              tone="warning"
            />
            <DashboardMetricCard
              label="Aproveitamento médio"
              value={formatPercent(summary.totals.average_utilization_percent)}
              helper="Uso médio do tecido disponível"
              tone="primary"
            />
          </section>

          <section className="dashboard-home-main-grid">
            <div className="card dashboard-panel dashboard-panel-wide">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Demanda x produção x excedente</h3>
                  <p className="dashboard-panel-subtitle">
                    Mostra a pressão real entre pedido original, produção base e produção final após sobra.
                  </p>
                </div>
                <span className="status-badge info">{summary.production_points.length} execuções</span>
              </div>
              <ProductionBulletPanel points={summary.production_points} />
            </div>

            <div className="card dashboard-panel">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Consumo x sobra</h3>
                  <p className="dashboard-panel-subtitle">
                    Leitura rápida do uso de tecido em cada execução oficial.
                  </p>
                </div>
              </div>
              <ConsumptionDonutPanel points={summary.consumption_points} />
            </div>
          </section>

          <section className="dashboard-home-secondary-grid">
            <div className="card dashboard-panel">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Riscos recentes</h3>
                  <p className="dashboard-panel-subtitle">Perfil técnico dos últimos riscos oficiais salvos.</p>
                </div>
              </div>
              <RecentRisksPanel risks={summary.recent_risks} />
            </div>

            <div className="card dashboard-panel">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Pendências operacionais</h3>
                  <p className="dashboard-panel-subtitle">Itens que indicam a próxima ação do operador.</p>
                </div>
              </div>
              <AlertsPanel alerts={summary.alerts} />
            </div>
          </section>

          <section className="dashboard-home-secondary-grid">
            <div className="card dashboard-panel">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Precisão do cálculo</h3>
                  <p className="dashboard-panel-subtitle">Diferença entre gramatura base e gramatura real por distribuição.</p>
                </div>
              </div>
              <PrecisionPanel points={summary.precision_points} />
            </div>

            <div className="card dashboard-panel">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Consumo por tecido</h3>
                  <p className="dashboard-panel-subtitle">
                    Soma o consumo por nome de tecido sem diferenciar maiúsculas e minúsculas. {summary.totals.missing_fabric_name_count} execuções sem tecido informado.
                  </p>
                </div>
              </div>
              <FabricConsumptionPanel
                items={summary.fabric_consumption}
                missingCount={summary.totals.missing_fabric_name_count}
              />
            </div>
          </section>

          <section className="dashboard-home-secondary-grid">
            <div className="card dashboard-panel">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Mix estrutural por tamanho</h3>
                  <p className="dashboard-panel-subtitle">Composição agregada dos tamanhos nos riscos oficiais.</p>
                </div>
              </div>
              <SizeMixPanel items={summary.size_mix} />
            </div>
          </section>

        </>
      ) : null}
    </div>
  )
}

function RecentRisksPanel({ risks }: { risks: DashboardRecentRisk[] }): React.JSX.Element {
  if (!risks.length) {
    return <div className="dashboard-empty-block">Nenhum risco oficial salvo ainda.</div>
  }

  return (
    <div className="dashboard-list-panel">
      {risks.map((risk) => (
        <div key={risk.risk_cut_id} className="dashboard-list-item">
          <div>
            <strong>{risk.file_name}</strong>
            <span>
              {risk.total_pages} páginas · {risk.multi_size_pages} multi-tamanho ·{' '}
              {risk.average_piece_weight_g} {risk.calculation_mode === 'length' ? 'm/peça' : 'g/peça'}
            </span>
          </div>
          <div className="dashboard-list-meta">
            <span className={`status-badge ${risk.has_distribution ? 'success' : 'warning'}`}>
              {risk.has_distribution ? 'Com distribuição' : 'Pendente'}
            </span>
            <small>{formatDateTime(risk.created_at)}</small>
          </div>
        </div>
      ))}
    </div>
  )
}

function AlertsPanel({ alerts }: { alerts: DashboardAlert[] }): React.JSX.Element {
  if (!alerts.length) {
    return <div className="dashboard-empty-block">Nenhuma pendência operacional detectada.</div>
  }

  return (
    <div className="dashboard-list-panel">
      {alerts.map((alert) => (
        <div key={`${alert.kind}-${alert.related_id}`} className="dashboard-alert-item">
          <div className="dashboard-alert-header">
            <span className={`status-badge ${alert.severity === 'warning' ? 'warning' : 'info'}`}>
              {alert.severity === 'warning' ? 'Atenção' : 'Contexto'}
            </span>
            <small>{formatDateTime(alert.created_at)}</small>
          </div>
          <strong>{alert.title}</strong>
          <p>{alert.description}</p>
        </div>
      ))}
    </div>
  )
}

function ProductionBulletPanel({ points }: { points: DashboardProductionPoint[] }): React.JSX.Element {
  if (!points.length) {
    return <div className="dashboard-empty-block">Nenhuma distribuição salva ainda.</div>
  }

  const maxValue = Math.max(
    ...points.flatMap((point) => [point.demanded_qty, point.base_produced_qty, point.total_produced_qty]),
    1,
  )

  return (
    <div className="dashboard-production-bullets">
      <div className="dashboard-chart-legend compact">
        <span><i className="legend-dot demand" /> Demanda</span>
        <span><i className="legend-dot base" /> Base</span>
        <span><i className="legend-dot final" /> Final</span>
      </div>

      {points.map((point) => {
        const demandLeft = clampPercent((point.demanded_qty / maxValue) * 100)
        const baseWidth = clampPercent((point.base_produced_qty / maxValue) * 100)
        const finalWidth = clampPercent((point.total_produced_qty / maxValue) * 100)
        const toneClass = point.total_excess_qty >= 0 ? 'success' : 'warning'
        const excessLabel =
          point.total_excess_qty >= 0
            ? `+${formatPieces(point.total_excess_qty)}`
            : `-${formatPieces(Math.abs(point.total_excess_qty))}`

        return (
          <div key={point.distribution_run_id} className="dashboard-production-bullet-row">
            <div className="dashboard-production-bullet-header">
              <div>
                <strong>{point.label}</strong>
                <span>{formatPieces(point.demanded_qty)} demandadas · {formatDateTime(point.created_at)}</span>
              </div>
              <span className={`status-badge ${toneClass}`}>{excessLabel}</span>
            </div>

            <div
              className={`dashboard-production-bullet-track ${toneClass}`}
              style={toChartStyle({
                '--base-width': `${baseWidth}%`,
                '--final-width': `${finalWidth}%`,
                '--demand-left': `${demandLeft}%`,
              })}
            >
              <span className="dashboard-production-bullet-base" />
              <span className="dashboard-production-bullet-final" />
              <span className="dashboard-production-bullet-demand" />
            </div>

            <div className="dashboard-production-bullet-values">
              <span>Base {formatPieces(point.base_produced_qty)}</span>
              <span>Final {formatPieces(point.total_produced_qty)}</span>
            </div>
          </div>
        )
      })}
    </div>
  )
}

function ConsumptionDonutPanel({ points }: { points: DashboardConsumptionPoint[] }): React.JSX.Element {
  if (!points.length) {
    return <div className="dashboard-empty-block">Sem dados de consumo para exibir.</div>
  }

  return (
    <div className="dashboard-consumption-donut-grid">
      {points.map((point) => {
        const availableKg = point.used_kg + point.remaining_kg
        const usedPercent = availableKg > 0 ? clampPercent((point.used_kg / availableKg) * 100) : 0
        const label = point.fabric_name ? `${point.label} · ${point.fabric_name}` : point.label

        return (
          <article key={point.distribution_run_id} className="dashboard-consumption-donut-card">
            <div
              className="dashboard-mini-donut"
              style={toChartStyle({ '--used-percent': `${usedPercent}%` })}
              aria-label={`${formatPercent(usedPercent)} consumido`}
            >
              <strong>{formatPercent(usedPercent)}</strong>
            </div>

            <div className="dashboard-consumption-donut-copy">
              <strong>{label}</strong>
              <span>{point.total_sheets} chapas · {formatDateTime(point.created_at)}</span>
              <div className="dashboard-consumption-donut-values">
                <span className="success">{formatKg(point.used_kg)}</span>
                <span className="warning">{formatKg(point.remaining_kg)}</span>
              </div>
            </div>
          </article>
        )
      })}
    </div>
  )
}

function PrecisionPanel({ points }: { points: DashboardPrecisionPoint[] }): React.JSX.Element {
  const validPoints = points.filter(
    (point) => point.base_piece_weight_g !== null && point.real_piece_weight_g !== null,
  )

  if (!validPoints.length) {
    return <div className="dashboard-empty-block">Sem leitura de precisão disponível.</div>
  }

  const values = validPoints.flatMap((point) => [point.base_piece_weight_g ?? 0, point.real_piece_weight_g ?? 0])
  const minWeight = Math.min(...values)
  const maxWeight = Math.max(...values)
  const padding = Math.max((maxWeight - minWeight) * 0.12, 0.8)
  const rangeMin = Math.max(0, minWeight - padding)
  const rangeMax = maxWeight + padding
  const range = Math.max(rangeMax - rangeMin, 1)

  return (
    <div className="dashboard-precision-ranges">
      {validPoints.map((point) => {
        const baseWeight = point.base_piece_weight_g ?? 0
        const realWeight = point.real_piece_weight_g ?? 0
        const startWeight = Math.min(baseWeight, realWeight)
        const endWeight = Math.max(baseWeight, realWeight)
        const rangeLeft = clampPercent(((startWeight - rangeMin) / range) * 100)
        const rangeWidth = Math.max(((endWeight - startWeight) / range) * 100, 2)
        const baseLeft = clampPercent(((baseWeight - rangeMin) / range) * 100)
        const realLeft = clampPercent(((realWeight - rangeMin) / range) * 100)
        const toneClass = point.delta_pct !== null && point.delta_pct <= 0 ? 'success' : 'warning'
        const badgeLabel = point.delta_pct !== null && point.delta_pct <= 0 ? 'Abaixo da base' : 'Acima da base'

        return (
          <div key={point.distribution_run_id} className="dashboard-precision-range-row">
            <div className="dashboard-precision-range-header">
              <div>
                <strong>{point.label}</strong>
                <span>Base {baseWeight.toFixed(2)} g · Real {realWeight.toFixed(2)} g</span>
              </div>
              <div className="dashboard-precision-range-status">
                <span className={`status-badge ${toneClass}`}>{badgeLabel}</span>
                <strong className={`dashboard-delta ${toneClass}`}>
                  {point.delta_pct !== null ? `${decimalFormatter.format(point.delta_pct)}%` : '--'}
                </strong>
              </div>
            </div>

            <div
              className={`dashboard-precision-range-track ${toneClass}`}
              style={toChartStyle({
                '--range-left': `${rangeLeft}%`,
                '--range-width': `${rangeWidth}%`,
                '--base-left': `${baseLeft}%`,
                '--real-left': `${realLeft}%`,
              })}
            >
              <span className="dashboard-precision-range-band" />
              <span className="dashboard-precision-marker base" title="Gramatura base" />
              <span className="dashboard-precision-marker real" title="Gramatura real" />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function FabricConsumptionPanel({
  items,
  missingCount,
}: {
  items: DashboardFabricConsumptionItem[]
  missingCount: number
}): React.JSX.Element {
  if (!items.length) {
    return (
      <div className="dashboard-empty-block">
        {missingCount > 0
          ? 'Há distribuições salvas sem tecido informado, mas ainda não existe consumo agrupado por tecido.'
          : 'Nenhum tecido informado para agrupar consumo ainda.'}
      </div>
    )
  }

  const segments = buildFabricSegments(items)
  const totalUsed = items.reduce((total, item) => total + item.used_kg_total, 0)

  return (
    <div className="dashboard-fabric-donut-panel">
      <div
        className="dashboard-fabric-donut"
        style={{ background: buildConicGradient(segments) }}
        aria-label={`${formatKg(totalUsed)} consumidos por tecido`}
      >
        <div>
          <strong>{formatKg(totalUsed)}</strong>
          <span>consumidos</span>
        </div>
      </div>

      <div className="dashboard-fabric-legend">
        {segments.map((segment) => {
          const sharePercent = totalUsed > 0 ? (segment.value / totalUsed) * 100 : 0

          return (
            <div key={segment.key} className="dashboard-fabric-legend-item">
              <i style={toChartStyle({ '--segment-color': segment.color })} />
              <div>
                <strong>{segment.label}</strong>
                <span>{formatPercent(sharePercent)} · {segment.helper}</span>
              </div>
            </div>
          )
        })}

        {missingCount > 0 ? (
          <div className="dashboard-fabric-missing-note">
            {missingCount} execuções sem tecido informado
          </div>
        ) : null}
      </div>
    </div>
  )
}

function SizeMixPanel({ items }: { items: DashboardSizeMixItem[] }): React.JSX.Element {
  if (!items.length) {
    return <div className="dashboard-empty-block">Sem mix de tamanhos disponível.</div>
  }

  const totalQuantity = items.reduce((total, item) => total + item.total_quantity, 0)

  return (
    <div className="dashboard-size-treemap">
      {items.map((item, index) => {
        const sharePercent = totalQuantity > 0 ? (item.total_quantity / totalQuantity) * 100 : 0
        const flexBasis = `${clampPercent(sharePercent, 18, 100)}%`

        return (
          <div
            key={item.size_code}
            className="dashboard-size-treemap-tile"
            style={toChartStyle({
              '--segment-color': CHART_COLOR_VARS[index % CHART_COLOR_VARS.length],
              '--tile-flex-basis': flexBasis,
              '--tile-flex-grow': String(Math.max(item.total_quantity, 1)),
            })}
          >
            <strong>Tam. {item.size_code}</strong>
            <span>{numberFormatter.format(item.total_quantity)} peças</span>
            <small>{decimalFormatter.format(item.average_share_percent)}% médio</small>
          </div>
        )
      })}
    </div>
  )
}

export default DashboardHome
