import { useCallback, useEffect, useRef, useState } from 'react'

export interface FiltrosHistorico {
  /** Busca livre (nome do arquivo, tecido, cor, label...). */
  q: string
  /** 'weight' | 'length' (média/distribuição) ou 'aberto' | 'ribana' (debrum). */
  tipo: string
  /** YYYY-MM-DD inclusivo. */
  dataInicio: string
  dataFim: string
}

export const FILTROS_VAZIOS: FiltrosHistorico = {
  q: '',
  tipo: '',
  dataInicio: '',
  dataFim: ''
}

const DEBOUNCE_MS = 300
export const PAGINA_HISTORICO = 30

type FetchPagina<T> = (
  filtros: FiltrosHistorico,
  limite: number,
  offset: number,
  signal: AbortSignal
) => Promise<T[]>

interface UseHistoricoFiltrosReturn<T> {
  itens: T[]
  setItens: React.Dispatch<React.SetStateAction<T[]>>
  loading: boolean
  error: string
  filtros: FiltrosHistorico
  setFiltro: (patch: Partial<FiltrosHistorico>) => void
  limparFiltros: () => void
  temFiltrosAtivos: boolean
  /** true quando a última página veio cheia (provavelmente há mais registros). */
  temMais: boolean
  carregandoMais: boolean
  carregarMais: () => void
  recarregar: () => void
}

/**
 * Busca "ao vivo" nos históricos: debounce no texto, cancelamento da request
 * anterior (AbortController) e paginação incremental — a primeira página é
 * pequena e o restante só carrega sob demanda ("Carregar mais").
 */
export function useHistoricoFiltros<T>(fetchPagina: FetchPagina<T>): UseHistoricoFiltrosReturn<T> {
  const [itens, setItens] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [carregandoMais, setCarregandoMais] = useState(false)
  const [error, setError] = useState('')
  const [filtros, setFiltros] = useState<FiltrosHistorico>(FILTROS_VAZIOS)
  const [temMais, setTemMais] = useState(false)
  // Versão para invalidar respostas atrasadas e para o botão "recarregar".
  const [versao, setVersao] = useState(0)

  const abortRef = useRef<AbortController | null>(null)
  const offsetRef = useRef(0)
  const fetchRef = useRef(fetchPagina)
  fetchRef.current = fetchPagina

  useEffect(() => {
    const timer = setTimeout(() => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      offsetRef.current = 0
      setLoading(true)
      setError('')

      fetchRef.current(filtros, PAGINA_HISTORICO, 0, controller.signal)
        .then(pagina => {
          if (controller.signal.aborted) return
          setItens(pagina)
          setTemMais(pagina.length === PAGINA_HISTORICO)
          setLoading(false)
        })
        .catch(err => {
          if (controller.signal.aborted) return
          setError(err instanceof Error ? err.message : 'Erro ao carregar histórico')
          setLoading(false)
        })
    }, DEBOUNCE_MS)

    return () => clearTimeout(timer)
  }, [filtros, versao])

  const carregarMais = useCallback(() => {
    const controller = abortRef.current ?? new AbortController()
    const proximoOffset = offsetRef.current + PAGINA_HISTORICO
    setCarregandoMais(true)

    fetchRef.current(filtros, PAGINA_HISTORICO, proximoOffset, controller.signal)
      .then(pagina => {
        if (controller.signal.aborted) return
        offsetRef.current = proximoOffset
        setItens(prev => [...prev, ...pagina])
        setTemMais(pagina.length === PAGINA_HISTORICO)
      })
      .catch(err => {
        if (controller.signal.aborted) return
        setError(err instanceof Error ? err.message : 'Erro ao carregar mais registros')
      })
      .finally(() => setCarregandoMais(false))
  }, [filtros])

  const setFiltro = useCallback((patch: Partial<FiltrosHistorico>) => {
    setFiltros(prev => ({ ...prev, ...patch }))
  }, [])

  const limparFiltros = useCallback(() => setFiltros(FILTROS_VAZIOS), [])
  const recarregar = useCallback(() => setVersao(v => v + 1), [])

  const temFiltrosAtivos = Object.values(filtros).some(v => v.trim() !== '')

  return {
    itens,
    setItens,
    loading,
    error,
    filtros,
    setFiltro,
    limparFiltros,
    temFiltrosAtivos,
    temMais,
    carregandoMais,
    carregarMais,
    recarregar
  }
}
