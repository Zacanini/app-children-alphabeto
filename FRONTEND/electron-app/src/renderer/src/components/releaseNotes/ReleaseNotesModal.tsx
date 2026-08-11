import type { ReleaseNoteEntry } from '../../data/releaseNotes'
import ReleaseNoteVersionBlock from './ReleaseNoteVersionBlock'
import '../../styles/components/ReleaseNotesModal.css'

interface ReleaseNotesModalProps {
  entries: ReleaseNoteEntry[]
  onClose: () => void
}

function ReleaseNotesModal({ entries, onClose }: ReleaseNotesModalProps): React.JSX.Element | null {
  if (entries.length === 0) return null

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content release-notes-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>Novidades desta versão</h3>
          <button className="modal-close" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          {entries.map((entry) => (
            <ReleaseNoteVersionBlock key={entry.version} entry={entry} defaultExpanded />
          ))}
        </div>
        <div className="modal-footer">
          <button className="btn btn-primary" onClick={onClose}>
            Entendi
          </button>
        </div>
      </div>
    </div>
  )
}

export default ReleaseNotesModal
