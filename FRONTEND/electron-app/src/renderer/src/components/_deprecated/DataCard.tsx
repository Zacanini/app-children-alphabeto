import React from 'react'
import '../styles/components/DataCard.css'

interface ParsedData {
  M?: string
  COMPRIMENTO?: string
  LARGURA?: string
  NTP?: string
  N?: string
  T?: string
  P?: string
  raw?: string
}

interface DataCardProps {
  data: ParsedData | null
  fallback?: React.ReactNode
}

/**
 * Componente reutilizável para renderizar dados estruturados como cards.
 * Ideal para exibir informações parseadas com visual moderno para desktop.
 */
export default function DataCard({ data, fallback }: DataCardProps): React.JSX.Element {
  if (!data) {
    return <div className="data-card-empty">{fallback || <span className="text-muted">—</span>}</div>
  }

  const fields = [
    { key: 'M', label: 'Código', },
    { key: 'COMPRIMENTO', label: 'Comprimento do Risco', },
    { key: 'LARGURA', label: 'Largura do Risco', },
    { key: 'N', label: 'Qtd Itens no Risco', },
    { key: 'T', label: 'Tamanho da Peça', },
    { key: 'P', label: 'Qtd de Peças', }
  ]

  return (
    <div className="data-card-grid">
      {fields.map(field => {
        const value = data[field.key as keyof ParsedData]
        return value ? (
          <div key={field.key} className="data-card-item">
            <div className="data-card-content">
              <span className="data-card-label">{field.label}</span>
              <span className="data-card-value">{value}</span>
            </div>
          </div>
        ) : null
      })}
    </div>
  )
}
