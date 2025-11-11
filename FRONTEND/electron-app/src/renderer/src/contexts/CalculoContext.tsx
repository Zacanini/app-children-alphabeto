/**
 * Contexto para gerenciamento de Cálculos de Produção
 * Gerencia estado global de riscos, simulações e cálculos
 */

import React, { createContext, useContext, useState, ReactNode, useCallback } from 'react'
import calculoService, {
  type RiscoResponse,
  type SimulacaoResponse,
  type RiscoCreate,
  type RiscoUpdate
} from '../services/calculo.service'

interface CalculoContextType {
  // Estado
  riscos: RiscoResponse[]
  riscoAtivo: RiscoResponse | null
  simulacaoAtiva: SimulacaoResponse | null
  isLoading: boolean
  error: string | null

  // Ações de Riscos
  carregarRiscos: () => Promise<void>
  criarRisco: (risco: RiscoCreate) => Promise<RiscoResponse>
  atualizarRisco: (riscoId: string, update: RiscoUpdate) => Promise<RiscoResponse>
  deletarRisco: (riscoId: string) => Promise<void>
  selecionarRisco: (risco: RiscoResponse | null) => void
  buscarRiscoPorNome: (nome: string) => Promise<RiscoResponse[]>

  // Ações de Simulação
  salvarSimulacao: (simulacao: SimulacaoResponse) => void
  limparSimulacao: () => void

  // Utilitários
  limparErro: () => void
}

const CalculoContext = createContext<CalculoContextType | undefined>(undefined)

interface CalculoProviderProps {
  children: ReactNode
}

export function CalculoProvider({ children }: CalculoProviderProps): React.JSX.Element {
  const [riscos, setRiscos] = useState<RiscoResponse[]>([])
  const [riscoAtivo, setRiscoAtivo] = useState<RiscoResponse | null>(null)
  const [simulacaoAtiva, setSimulacaoAtiva] = useState<SimulacaoResponse | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // ============================================
  // AÇÕES DE RISCOS
  // ============================================

  const carregarRiscos = useCallback(async (): Promise<void> => {
    setIsLoading(true)
    setError(null)

    try {
      const data = await calculoService.listarRiscos()
      setRiscos(data)
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar riscos')
      throw err
    } finally {
      setIsLoading(false)
    }
  }, [])

  const criarRisco = useCallback(
    async (risco: RiscoCreate): Promise<RiscoResponse> => {
      setIsLoading(true)
      setError(null)

      try {
        const novoRisco = await calculoService.criarRisco(risco)
        setRiscos((prev) => [novoRisco, ...prev])
        return novoRisco
      } catch (err: any) {
        setError(err.message || 'Erro ao criar risco')
        throw err
      } finally {
        setIsLoading(false)
      }
    },
    []
  )

  const atualizarRisco = useCallback(
    async (riscoId: string, update: RiscoUpdate): Promise<RiscoResponse> => {
      setIsLoading(true)
      setError(null)

      try {
        const riscoAtualizado = await calculoService.atualizarRisco(riscoId, update)
        setRiscos((prev) => prev.map((r) => (r.id === riscoId ? riscoAtualizado : r)))

        // Atualizar risco ativo se for o mesmo
        if (riscoAtivo?.id === riscoId) {
          setRiscoAtivo(riscoAtualizado)
        }

        return riscoAtualizado
      } catch (err: any) {
        setError(err.message || 'Erro ao atualizar risco')
        throw err
      } finally {
        setIsLoading(false)
      }
    },
    [riscoAtivo]
  )

  const deletarRisco = useCallback(
    async (riscoId: string): Promise<void> => {
      setIsLoading(true)
      setError(null)

      try {
        await calculoService.deletarRisco(riscoId)
        setRiscos((prev) => prev.filter((r) => r.id !== riscoId))

        // Limpar risco ativo se for o deletado
        if (riscoAtivo?.id === riscoId) {
          setRiscoAtivo(null)
        }
      } catch (err: any) {
        setError(err.message || 'Erro ao deletar risco')
        throw err
      } finally {
        setIsLoading(false)
      }
    },
    [riscoAtivo]
  )

  const selecionarRisco = useCallback((risco: RiscoResponse | null): void => {
    setRiscoAtivo(risco)
  }, [])

  const buscarRiscoPorNome = useCallback(async (nome: string): Promise<RiscoResponse[]> => {
    setIsLoading(true)
    setError(null)

    try {
      const resultados = await calculoService.buscarRiscoPorNome(nome)
      return resultados
    } catch (err: any) {
      setError(err.message || 'Erro ao buscar riscos')
      throw err
    } finally {
      setIsLoading(false)
    }
  }, [])

  // ============================================
  // AÇÕES DE SIMULAÇÃO
  // ============================================

  const salvarSimulacao = useCallback((simulacao: SimulacaoResponse): void => {
    setSimulacaoAtiva(simulacao)
  }, [])

  const limparSimulacao = useCallback((): void => {
    setSimulacaoAtiva(null)
  }, [])

  // ============================================
  // UTILITÁRIOS
  // ============================================

  const limparErro = useCallback((): void => {
    setError(null)
  }, [])

  return (
    <CalculoContext.Provider
      value={{
        // Estado
        riscos,
        riscoAtivo,
        simulacaoAtiva,
        isLoading,
        error,

        // Ações
        carregarRiscos,
        criarRisco,
        atualizarRisco,
        deletarRisco,
        selecionarRisco,
        buscarRiscoPorNome,
        salvarSimulacao,
        limparSimulacao,
        limparErro
      }}
    >
      {children}
    </CalculoContext.Provider>
  )
}

export function useCalculo(): CalculoContextType {
  const context = useContext(CalculoContext)

  if (context === undefined) {
    throw new Error('useCalculo must be used within a CalculoProvider')
  }

  return context
}
