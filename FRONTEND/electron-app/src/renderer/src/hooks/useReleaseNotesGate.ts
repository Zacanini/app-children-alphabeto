import { useEffect, useState } from 'react'
import { RELEASE_NOTES, type ReleaseNoteEntry } from '../data/releaseNotes'

const STORAGE_KEY = 'release_notes_last_seen_version'

function compararVersoes(a: string, b: string): number {
  const partesA = a.split('.').map(Number)
  const partesB = b.split('.').map(Number)

  for (let i = 0; i < Math.max(partesA.length, partesB.length); i++) {
    const diff = (partesA[i] ?? 0) - (partesB[i] ?? 0)
    if (diff !== 0) return diff
  }

  return 0
}

interface UseReleaseNotesGateResult {
  entradasPendentes: ReleaseNoteEntry[]
  marcarComoVisto: () => void
}

export function useReleaseNotesGate(): UseReleaseNotesGateResult {
  const [entradasPendentes, setEntradasPendentes] = useState<ReleaseNoteEntry[]>([])
  const [versaoAtual, setVersaoAtual] = useState<string | null>(null)

  useEffect(() => {
    let cancelado = false

    const verificar = async (): Promise<void> => {
      const versao = await window.api.getVersion()
      if (cancelado) return

      setVersaoAtual(versao)
      const ultimaVersaoVista = localStorage.getItem(STORAGE_KEY)

      if (!ultimaVersaoVista) {
        localStorage.setItem(STORAGE_KEY, versao)
        return
      }

      if (compararVersoes(versao, ultimaVersaoVista) <= 0) {
        return
      }

      const pendentes = RELEASE_NOTES.filter(
        (entrada) => compararVersoes(entrada.version, ultimaVersaoVista) > 0
      )
      setEntradasPendentes(pendentes)
    }

    void verificar()

    return () => {
      cancelado = true
    }
  }, [])

  const marcarComoVisto = (): void => {
    if (versaoAtual) {
      localStorage.setItem(STORAGE_KEY, versaoAtual)
    }
    setEntradasPendentes([])
  }

  return { entradasPendentes, marcarComoVisto }
}
