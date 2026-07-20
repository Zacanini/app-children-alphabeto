import React from 'react'
import { FiltrosHistorico } from '../hooks/useHistoricoFiltros'
import '../styles/components/HistoricoFiltrosBar.css'

interface TipoOption {
  value: string
  label: string
}

interface HistoricoFiltrosBarProps {
  filtros: FiltrosHistorico
  setFiltro: (patch: Partial<FiltrosHistorico>) => void
  limparFiltros: () => void
  temFiltrosAtivos: boolean
  /** Placeholder do campo de busca (diz onde a busca procura). */
  placeholder: string
  /** Opções do select de tipo (Malha/Tecido ou Aberto/Ribana). */
  tipoOptions: TipoOption[]
  tipoLabel?: string
}

/**
 * Barra de filtros padrão dos históricos: busca ao vivo, tipo e intervalo de
 * datas. O estado vive no useHistoricoFiltros — aqui é só apresentação.
 */
export function HistoricoFiltrosBar({
  filtros,
  setFiltro,
  limparFiltros,
  temFiltrosAtivos,
  placeholder,
  tipoOptions,
  tipoLabel = 'Tipo'
}: HistoricoFiltrosBarProps): React.JSX.Element {
  return (
    <div className="historico-filtros-bar">
      <div className="filtro-busca">
        <span className="filtro-busca-icon">🔎</span>
        <input
          type="text"
          value={filtros.q}
          onChange={e => setFiltro({ q: e.target.value })}
          placeholder={placeholder}
          aria-label="Buscar no histórico"
        />
      </div>

      <select
        value={filtros.tipo}
        onChange={e => setFiltro({ tipo: e.target.value })}
        aria-label={tipoLabel}
      >
        <option value="">{tipoLabel}: todos</option>
        {tipoOptions.map(opt => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>

      <div className="filtro-datas">
        <input
          type="date"
          value={filtros.dataInicio}
          onChange={e => setFiltro({ dataInicio: e.target.value })}
          aria-label="Data inicial"
        />
        <span className="filtro-datas-sep">até</span>
        <input
          type="date"
          value={filtros.dataFim}
          onChange={e => setFiltro({ dataFim: e.target.value })}
          aria-label="Data final"
        />
      </div>

      <button
        type="button"
        className="filtro-limpar"
        onClick={limparFiltros}
        disabled={!temFiltrosAtivos}
      >
        Limpar
      </button>
    </div>
  )
}
