import { useState } from 'react'
import type { ReleaseNoteEntry } from '../../data/releaseNotes'
import ReleaseNoteItemRow from './ReleaseNoteItemRow'

const dateFormatter = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' })

function formatDate(value: string): string {
  const [ano, mes, dia] = value.split('-').map(Number)
  return dateFormatter.format(new Date(ano, mes - 1, dia))
}

interface ReleaseNoteVersionBlockProps {
  entry: ReleaseNoteEntry
  defaultExpanded?: boolean
}

function ReleaseNoteVersionBlock({ entry, defaultExpanded = false }: ReleaseNoteVersionBlockProps): React.JSX.Element {
  const [expandido, setExpandido] = useState(defaultExpanded)

  return (
    <article className="release-note-version">
      <button
        type="button"
        className="release-note-version-header"
        onClick={() => setExpandido((atual) => !atual)}
        aria-expanded={expandido}
      >
        <span className="release-note-version-heading">
          <span className="release-note-version-numero">Versão {entry.version}</span>
          <span className="release-note-version-data">{formatDate(entry.date)}</span>
        </span>
        <span className="release-note-version-chevron">{expandido ? '▴' : '▾'}</span>
      </button>

      {expandido && (
        <div className="release-note-version-body">
          {entry.novidades.length > 0 && (
            <div className="release-note-group">
              <span className="status-badge success">Novidades</span>
              <ul className="release-note-item-list">
                {entry.novidades.map((item) => (
                  <ReleaseNoteItemRow key={item.titulo} item={item} />
                ))}
              </ul>
            </div>
          )}

          {entry.correcoes.length > 0 && (
            <div className="release-note-group">
              <span className="status-badge info">Correções</span>
              <ul className="release-note-item-list">
                {entry.correcoes.map((item) => (
                  <ReleaseNoteItemRow key={item.titulo} item={item} />
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </article>
  )
}

export default ReleaseNoteVersionBlock
