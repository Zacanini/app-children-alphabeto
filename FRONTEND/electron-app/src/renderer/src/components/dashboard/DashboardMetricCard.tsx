interface DashboardMetricCardProps {
  label: string
  value: string
  helper: string
  tone: 'primary' | 'success' | 'info' | 'warning'
}

function DashboardMetricCard({ label, value, helper, tone }: DashboardMetricCardProps): React.JSX.Element {
  return (
    <article className={`dashboard-metric-card tone-${tone}`}>
      <span className="dashboard-metric-label">{label}</span>
      <strong className="dashboard-metric-value">{value}</strong>
      <span className="dashboard-metric-helper">{helper}</span>
    </article>
  )
}

export default DashboardMetricCard