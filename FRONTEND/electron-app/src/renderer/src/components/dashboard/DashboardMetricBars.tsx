export interface DashboardMetricBarSeries {
  label: string
  value: number
  tone: 'neutral' | 'primary' | 'info' | 'success' | 'warning'
  formattedValue?: string
}

export interface DashboardMetricBarRow {
  label: string
  caption?: string
  footer?: string
  series: DashboardMetricBarSeries[]
}

interface DashboardMetricBarsProps {
  rows: DashboardMetricBarRow[]
}

function DashboardMetricBars({ rows }: DashboardMetricBarsProps): React.JSX.Element {
  const maxValue = rows.reduce((currentMax, row) => {
    const rowMax = row.series.reduce((seriesMax, series) => Math.max(seriesMax, series.value), 0)
    return Math.max(currentMax, rowMax)
  }, 0)

  return (
    <div className="dashboard-metric-bars">
      {rows.map((row) => (
        <div key={row.label} className="dashboard-metric-bars-row">
          <div className="dashboard-metric-bars-header">
            <div>
              <strong>{row.label}</strong>
              {row.caption ? <span>{row.caption}</span> : null}
            </div>
            {row.footer ? <small>{row.footer}</small> : null}
          </div>

          <div className="dashboard-metric-bars-series-list">
            {row.series.map((series) => {
              const widthPercent = maxValue > 0 ? Math.max((series.value / maxValue) * 100, series.value > 0 ? 4 : 0) : 0

              return (
                <div key={`${row.label}-${series.label}`} className="dashboard-metric-bar-item">
                  <div className="dashboard-metric-bar-meta">
                    <span>{series.label}</span>
                    <strong>{series.formattedValue ?? Intl.NumberFormat('pt-BR').format(series.value)}</strong>
                  </div>
                  <div className="dashboard-metric-bar-track">
                    <div
                      className={`dashboard-metric-bar-fill tone-${series.tone}`}
                      style={{ width: `${widthPercent}%` }}
                    />
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

export default DashboardMetricBars