import { useState, useRef, useEffect, useMemo } from 'react'
import { useDistribuicao } from '../../../contexts/DistribuicaoContext'
import { quebrarNomeRisco } from '../utils'

export function useRiskPicker() {
  const {
    riscosDisponiveis,
    riscoSelecionado,
    setRiscoSelecionado,
    setErrorMessage,
  } = useDistribuicao()

  const [isRiskPickerOpen, setIsRiskPickerOpen] = useState(false)
  const [riskSearch, setRiskSearch] = useState('')
  const riskPickerRef = useRef<HTMLDivElement | null>(null)

  // Click-outside e Escape para fechar picker
  useEffect(() => {
    if (!isRiskPickerOpen) return undefined

    const handlePointerDown = (event: MouseEvent): void => {
      if (riskPickerRef.current && !riskPickerRef.current.contains(event.target as Node)) {
        setIsRiskPickerOpen(false)
      }
    }

    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setIsRiskPickerOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleEscape)

    return (): void => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isRiskPickerOpen])

  const handleSelecionarRisco = (riscoId: number | null): void => {
    const risco = riscosDisponiveis.find((r) => r.id === riscoId)
    setRiscoSelecionado(risco || null)
    setIsRiskPickerOpen(false)
    setRiskSearch('')
    setErrorMessage('')
  }

  const riscosFiltrados = useMemo(() => {
    const termo = riskSearch.trim().toLowerCase()
    if (!termo) return riscosDisponiveis

    return riscosDisponiveis.filter((risco) => {
      const campos = [
        risco.nome,
        risco.calculation_mode === 'length' ? 'meia malha metros m' : 'tecido kg gramatura',
        `${risco.gramatura_metro}`,
        `${risco.average_piece_consumption ?? risco.peso_medio_gramas_peca}`,
        `${risco.paginas_count}`,
        risco.tem_distribuicao_dupla ? 'dupla' : 'simples'
      ]

      return campos.some((campo) => campo.toLowerCase().includes(termo))
    })
  }, [riskSearch, riscosDisponiveis])

  const riscoSelecionadoResumo = useMemo(() => {
    return riscoSelecionado ? quebrarNomeRisco(riscoSelecionado.nome) : null
  }, [riscoSelecionado])

  return {
    isRiskPickerOpen,
    setIsRiskPickerOpen,
    riskSearch,
    setRiskSearch,
    riskPickerRef,
    handleSelecionarRisco,
    riscosFiltrados,
    riscoSelecionadoResumo,
  }
}
