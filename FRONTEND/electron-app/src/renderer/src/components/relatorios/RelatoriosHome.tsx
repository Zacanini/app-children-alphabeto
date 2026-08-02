import { useEffect, useState } from 'react'

import relatoriosService from '../../services/relatorios.service'
import type { RelatorioConsumoPeriodoResponse, RelatorioLancamento } from '../../types/relatorios.types'
import DashboardMetricCard from '../dashboard/DashboardMetricCard'
import DashboardMetricBars, { type DashboardMetricBarRow } from '../dashboard/DashboardMetricBars'
import '../../styles/components/DashboardHome.css'
import '../../styles/components/RelatoriosHome.css'

const numberFormatter = new Intl.NumberFormat('pt-BR')
const decimalFormatter = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
const dateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

const formatKg = (value: number): string => `${decimalFormatter.format(value)} kg`
const formatMeters = (value: number): string => `${decimalFormatter.format(value)} m`
const formatDateTime = (value: string): string => dateFormatter.format(new Date(value))

const toIsoDate = (date: Date): string => date.toISOString().slice(0, 10)

const periodoPadrao = (): { dataInicio: string; dataFim: string } => {
  const fim = new Date()
  const inicio = new Date()
  inicio.setDate(inicio.getDate() - 29)
  return { dataInicio: toIsoDate(inicio), dataFim: toIsoDate(fim) }
}

const PRESETS = [
  { key: '7d', label: '7 dias', dias: 6 },
  { key: '30d', label: '30 dias', dias: 29 },
  { key: '90d', label: '90 dias', dias: 89 },
] as const

function buildFabricBarRows(
  itens: RelatorioConsumoPeriodoResponse['consumo_por_tecido']
): { kg: DashboardMetricBarRow[]; m: DashboardMetricBarRow[] } {
  const itensKg = itens.filter((item) => item.calculation_mode === 'weight')
  const itensM = itens.filter((item) => item.calculation_mode === 'length')

  const toRow = (label: string, lista: typeof itens, formatar: (v: number) => string): DashboardMetricBarRow[] =>
    lista.length === 0
      ? []
      : [
          {
            label,
            series: lista.map((item) => ({
              label: item.fabric_name_display,
              value: item.used_total,
              tone: 'primary' as const,
              formattedValue: formatar(item.used_total),
            })),
          },
        ]

  return {
    kg: toRow('Consumo por tecido — Malha (kg)', itensKg, formatKg),
    m: toRow('Consumo por tecido — Tecido (m)', itensM, formatMeters),
  }
}

function formatQuantidade(lancamento: RelatorioLancamento): string {
  if (lancamento.calculation_mode === 'length') return formatMeters(lancamento.quantidade)
  if (lancamento.calculation_mode === 'debrum_g') return `${formatKg(lancamento.quantidade)} (debrum)`
  return formatKg(lancamento.quantidade)
}

function RelatoriosHome(): React.JSX.Element {
  const [{ dataInicio, dataFim }, setPeriodo] = useState(periodoPadrao)
  const [relatorio, setRelatorio] = useState<RelatorioConsumoPeriodoResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const carregarRelatorio = async (inicio: string, fim: string): Promise<void> => {
    setLoading(true)
    setError('')

    try {
      const dados = await relatoriosService.obterConsumoPeriodo(inicio, fim)
      setRelatorio(dados)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar relatório')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void carregarRelatorio(dataInicio, dataFim)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const aplicarPreset = (dias: number): void => {
    const fim = new Date()
    const inicio = new Date()
    inicio.setDate(inicio.getDate() - dias)
    const novoPeriodo = { dataInicio: toIsoDate(inicio), dataFim: toIsoDate(fim) }
    setPeriodo(novoPeriodo)
    void carregarRelatorio(novoPeriodo.dataInicio, novoPeriodo.dataFim)
  }

  const { kg: fabricRowsKg, m: fabricRowsM } = relatorio
    ? buildFabricBarRows(relatorio.consumo_por_tecido)
    : { kg: [], m: [] }

  return (
    <div className="dashboard-home relatorios-home">
      <section className="relatorios-filtros">
        <div className="relatorios-filtros-datas">
          <label>
            De
            <input
              type="date"
              value={dataInicio}
              onChange={(e) => setPeriodo((atual) => ({ ...atual, dataInicio: e.target.value }))}
            />
          </label>
          <label>
            Até
            <input
              type="date"
              value={dataFim}
              onChange={(e) => setPeriodo((atual) => ({ ...atual, dataFim: e.target.value }))}
            />
          </label>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void carregarRelatorio(dataInicio, dataFim)}
            disabled={loading}
          >
            {loading ? 'Carregando...' : 'Aplicar'}
          </button>
        </div>

        <div className="relatorios-filtros-presets">
          {PRESETS.map((preset) => (
            <button
              key={preset.key}
              type="button"
              className="btn btn-secondary"
              onClick={() => aplicarPreset(preset.dias)}
              disabled={loading}
            >
              {preset.label}
            </button>
          ))}
        </div>
      </section>

      {error && !relatorio ? (
        <section className="card dashboard-feedback-card danger">
          <div>
            <h3 className="card-title">Falha ao carregar o relatório</h3>
            <p className="card-body">{error}</p>
          </div>
          <button className="btn btn-primary" onClick={() => void carregarRelatorio(dataInicio, dataFim)}>
            Tentar novamente
          </button>
        </section>
      ) : null}

      {!relatorio && loading ? (
        <section className="dashboard-home-kpis">
          {Array.from({ length: 3 }).map((_, index) => (
            <article key={index} className="dashboard-metric-card is-loading">
              <span className="dashboard-skeleton dashboard-skeleton-short" />
              <span className="dashboard-skeleton dashboard-skeleton-tall" />
              <span className="dashboard-skeleton dashboard-skeleton-long" />
            </article>
          ))}
        </section>
      ) : null}

      {relatorio ? (
        <>
          {error ? <div className="dashboard-inline-warning">{error}</div> : null}

          <section className="dashboard-home-kpis relatorios-kpis">
            <DashboardMetricCard
              label="Tecido gasto (Malha)"
              value={formatKg(relatorio.totais.kg_gasto_total)}
              helper={`${numberFormatter.format(relatorio.totais.distribution_run_kg_count)} distribuições`}
              tone="primary"
            />
            <DashboardMetricCard
              label="Tecido gasto (Tecido)"
              value={formatMeters(relatorio.totais.m_gasto_total)}
              helper={`${numberFormatter.format(relatorio.totais.distribution_run_m_count)} distribuições`}
              tone="info"
            />
            <DashboardMetricCard
              label="Debrum/Ribana gasto"
              value={formatKg(relatorio.totais.debrum_kg_total)}
              helper={`${numberFormatter.format(relatorio.totais.debrum_run_count)} cálculos`}
              tone="success"
            />
          </section>

          {fabricRowsKg.length > 0 || fabricRowsM.length > 0 ? (
            <section className="card relatorios-section">
              <h3 className="card-title">Consumo por tecido no período</h3>
              <DashboardMetricBars rows={[...fabricRowsKg, ...fabricRowsM]} />
            </section>
          ) : null}

          <section className="card relatorios-section">
            <h3 className="card-title">Lançamentos do período</h3>
            {relatorio.lancamentos.length === 0 ? (
              <p className="card-body">Nenhum lançamento de tecido ou debrum no período selecionado.</p>
            ) : (
              <div className="relatorios-lancamentos-table-container">
                <table className="relatorios-lancamentos-table">
                  <thead>
                    <tr>
                      <th>Origem</th>
                      <th>Arquivo</th>
                      <th>Tecido</th>
                      <th>Quantidade</th>
                      <th>Data</th>
                    </tr>
                  </thead>
                  <tbody>
                    {relatorio.lancamentos.map((lancamento) => (
                      <tr key={`${lancamento.origem}-${lancamento.origem_id}`}>
                        <td>
                          <span className={`badge ${lancamento.origem === 'debrum' ? 'badge-info' : 'badge-secondary'}`}>
                            {lancamento.origem === 'debrum' ? 'Debrum' : 'Distribuição'}
                          </span>
                        </td>
                        <td>{lancamento.file_name}</td>
                        <td>{lancamento.fabric_name ?? '—'}</td>
                        <td>{formatQuantidade(lancamento)}</td>
                        <td>{formatDateTime(lancamento.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  )
}

export default RelatoriosHome
