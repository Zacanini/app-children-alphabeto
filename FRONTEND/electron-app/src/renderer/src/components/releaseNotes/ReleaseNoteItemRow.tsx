import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import type { ReleaseNoteItem } from '../../data/releaseNotes'

interface ReleaseNoteItemRowProps {
  item: ReleaseNoteItem
}

function ReleaseNoteItemRow({ item }: ReleaseNoteItemRowProps): React.JSX.Element {
  const [aberto, setAberto] = useState(false)
  const temDetalhes = Boolean(item.detalhes?.trim())

  return (
    <li className="release-note-item">
      <div className="release-note-item-main">
        <span className="release-note-item-titulo">{item.titulo}</span>
        <span className="release-note-item-resumo">{item.resumo}</span>
      </div>

      {temDetalhes && (
        <>
          <button
            type="button"
            className="release-note-item-toggle"
            onClick={() => setAberto((atual) => !atual)}
            aria-expanded={aberto}
          >
            {aberto ? 'Ocultar detalhes' : 'Ver detalhes'}
            <span className="release-note-item-chevron">{aberto ? '▴' : '▾'}</span>
          </button>

          {aberto && (
            <div className="release-note-markdown">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{item.detalhes}</ReactMarkdown>
            </div>
          )}
        </>
      )}
    </li>
  )
}

export default ReleaseNoteItemRow
