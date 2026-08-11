import { RELEASE_NOTES } from '../../data/releaseNotes'
import ReleaseNoteVersionBlock from './ReleaseNoteVersionBlock'
import '../../styles/components/DashboardHome.css'
import '../../styles/components/ReleaseNotesModal.css'

function ReleaseNotesHome(): React.JSX.Element {
  const entradas = [...RELEASE_NOTES].sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))

  return (
    <div className="dashboard-home release-notes-home">
      <section className="card release-notes-home-list">
        <h3 className="card-title">Histórico de novidades</h3>
        {entradas.length === 0 ? (
          <p className="card-body">Nenhuma novidade registrada ainda.</p>
        ) : (
          entradas.map((entrada, index) => (
            <ReleaseNoteVersionBlock key={entrada.version} entry={entrada} defaultExpanded={index === 0} />
          ))
        )}
      </section>
    </div>
  )
}

export default ReleaseNotesHome
