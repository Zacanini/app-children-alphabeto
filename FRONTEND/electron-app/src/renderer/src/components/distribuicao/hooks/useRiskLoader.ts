import { useState, useRef, useEffect } from 'react'
import distribuicaoService from '../../../services/distribuicao.service'
import { useDistribuicao } from '../../../contexts/DistribuicaoContext'

export function useRiskLoader() {
  const {
    setRiscosDisponiveis,
    riscoSelecionado,
    kgDisponivel,
    tamanhos,
    setTamanhos,
    setDemandaTamanhos,
    setErrorMessage,
  } = useDistribuicao()

  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingRiskDetails, setIsLoadingRiskDetails] = useState(false)
  const kgInputRef = useRef<HTMLInputElement | null>(null)
  const riskDetailsRequestRef = useRef(0)

  // Carregar riscos ao montar componente
  useEffect(() => {
    carregarRiscos()
  }, [])

  // Carregar tamanhos quando selecionar risco
  useEffect(() => {
    if (!riscoSelecionado) {
      return undefined
    }

    void carregarTamanhosDoRisco(riscoSelecionado.id)
    return undefined
  }, [riscoSelecionado])

  // Foco no KG após risco selecionado e tamanhos carregados
  useEffect(() => {
    if (riscoSelecionado && tamanhos.length > 0 && !kgDisponivel) {
      const timer = setTimeout(() => {
        kgInputRef.current?.focus()
      }, 50)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [riscoSelecionado, tamanhos.length])

  const carregarRiscos = async (): Promise<void> => {
    setIsLoading(true)
    setErrorMessage('')

    try {
      const riscos = await distribuicaoService.buscarRiscosCorte()
      setRiscosDisponiveis(riscos)
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Erro ao carregar riscos de corte')
    } finally {
      setIsLoading(false)
    }
  }

  const carregarTamanhosDoRisco = async (riscoId: number): Promise<void> => {
    const requestId = riskDetailsRequestRef.current + 1
    riskDetailsRequestRef.current = requestId
    setIsLoadingRiskDetails(true)

    try {
      const detalhes = await distribuicaoService.buscarRiscoCorteDetalhes(riscoId)

      if (requestId !== riskDetailsRequestRef.current) {
        return
      }

      // Extrair tamanhos únicos das páginas (suporta multi-grade)
      const tamanhosSet = new Set<string>()
      detalhes.medidas_por_pagina?.forEach((medida: any) => {
        if (medida.grades && Array.isArray(medida.grades) && medida.grades.length > 0) {
          medida.grades.forEach((grade: any) => {
            if (grade.tamanho) {
              tamanhosSet.add(String(grade.tamanho))
            }
          })
        } else if (medida.T) {
          tamanhosSet.add(medida.T)
        }

        if (medida.tamanhos_na_pagina) {
          Object.keys(medida.tamanhos_na_pagina).forEach((tamanho) => {
            tamanhosSet.add(tamanho)
          })
        }
      })

      // Ordenar tamanhos: numéricos primeiro, depois alfabéticos
      const tamanhosArray = Array.from(tamanhosSet).sort((a, b) => {
        const aNum = parseInt(a)
        const bNum = parseInt(b)
        if (!isNaN(aNum) && !isNaN(bNum)) {
          return aNum - bNum
        }
        return a.localeCompare(b)
      })
      setTamanhos(tamanhosArray)

      // Inicializar demanda com zeros
      const demandaInicial: Record<string, string> = {}
      tamanhosArray.forEach((tamanho) => {
        demandaInicial[tamanho] = '0'
      })
      setDemandaTamanhos(demandaInicial)
    } catch (error) {
      if (requestId === riskDetailsRequestRef.current) {
        setErrorMessage(error instanceof Error ? error.message : 'Erro ao carregar tamanhos do risco')
      }
    } finally {
      if (requestId === riskDetailsRequestRef.current) {
        setIsLoadingRiskDetails(false)
      }
    }
  }

  return {
    isLoading,
    isLoadingRiskDetails,
    kgInputRef,
  }
}
