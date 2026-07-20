import { useEffect, useState } from 'react'

const STATUS_CLASS: Record<AppUpdateState['status'], string> = {
  idle: 'neutral',
  checking: 'info',
  available: 'info',
  downloading: 'info',
  downloaded: 'success',
  'up-to-date': 'success',
  error: 'error',
  unavailable: 'neutral'
}

const INITIAL_STATE: AppUpdateState = {
  status: 'idle',
  message: 'Carregando status da atualização...'
}

export default function AppUpdateSettings(): React.JSX.Element {
  const [state, setState] = useState<AppUpdateState>(INITIAL_STATE)
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    void window.api.appUpdate.getStatus().then(setState).catch(() => {
      setState({ status: 'unavailable', message: 'Atualização indisponível nesta execução.' })
    })

    return window.api.appUpdate.onStatus((nextState) => {
      setState(nextState)
      if (nextState.status !== 'checking') setChecking(false)
    })
  }, [])

  const buscarAtualizacao = async (): Promise<void> => {
    setChecking(true)
    try {
      setState(await window.api.appUpdate.check())
    } finally {
      setChecking(false)
    }
  }

  const downloadEmAndamento = state.status === 'available' || state.status === 'downloading'
  const desabilitado = checking || downloadEmAndamento || state.status === 'downloaded' || state.status === 'unavailable'

  return (
    <section className="app-update-settings">
      <div className="app-update-settings-header">
        <div>
          <h4>Atualizações do aplicativo</h4>
          <p>Verifique manualmente se existe uma nova versão disponível.</p>
        </div>
        <button
          type="button"
          className="btn-update-check"
          onClick={() => void buscarAtualizacao()}
          disabled={desabilitado}
        >
          {checking || state.status === 'checking' ? 'Buscando...' : 'Buscar atualizações'}
        </button>
      </div>

      <div className={`app-update-status ${STATUS_CLASS[state.status]}`} role="status">
        <span className="app-update-status-dot" />
        <div>
          <strong>{state.message}</strong>
          {state.percent !== undefined && state.status === 'downloading' && (
            <div className="app-update-progress" aria-label={`Download: ${Math.round(state.percent)}%`}>
              <span style={{ width: `${Math.max(0, Math.min(100, state.percent))}%` }} />
            </div>
          )}
          {state.status === 'downloaded' && <small>Feche e abra novamente, ou escolha “Reiniciar agora” na mensagem exibida.</small>}
        </div>
      </div>
    </section>
  )
}
