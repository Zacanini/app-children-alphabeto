import { useMemo, useCallback, useEffect } from 'react'
import { useDistribuicao } from '../../../contexts/DistribuicaoContext'
import { calcularTaraPorRolo } from '../utils'

export function useDistribuicaoWizard() {
  const {
    currentStep, setCurrentStep,
    riscoSelecionado,
    kgDisponivel, setKgDisponivel,
    rollQuantity, setRollQuantity,
    demandaTamanhos, setDemandaTamanhos,
    kgTouched, setKgTouched,
    rollTouched, setRollTouched,
    setErrorMessage,
    successMessage, setSuccessMessage,
  } = useDistribuicao()

  // Limpar mensagem de sucesso após 5 segundos
  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => {
        setSuccessMessage('')
      }, 5000)
      return (): void => { clearTimeout(timer) }
    }
    return undefined
  }, [successMessage])

  const handleProximoEtapa1 = (): void => {
    setErrorMessage('')

    if (!riscoSelecionado) {
      setErrorMessage('Selecione um risco de corte')
      return
    }

    const kg = parseFloat(kgDisponivel)
    if (isNaN(kg) || kg <= 0) {
      setErrorMessage('Informe uma quantidade válida de kg disponível')
      return
    }

    const rollQty = parseInt(rollQuantity)
    if (isNaN(rollQty) || rollQty <= 0) {
      setErrorMessage('Informe a quantidade de rolos')
      return
    }

    const taraPorRolo = riscoSelecionado?.gramatura_metro
      ? calcularTaraPorRolo(riscoSelecionado.gramatura_metro)
      : 1
    const kgAposTara = kg - rollQty * taraPorRolo
    if (kgAposTara <= 0) {
      setErrorMessage('Kg disponível após descontar a tara dos rolos deve ser maior que zero')
      return
    }

    setCurrentStep('entrada-dados')
  }

  const handleVoltar = (): void => {
    if (currentStep === 'entrada-dados') {
      setCurrentStep('selecao-risco')
    } else if (currentStep === 'resultado') {
      setCurrentStep('entrada-dados')
    }
    setErrorMessage('')
  }

  const handleAlterarKg = useCallback((value: string): void => {
    if (value === '' || /^\d*\.?\d*$/.test(value)) {
      setKgDisponivel(value)
      setKgTouched(true)
      setErrorMessage('')
    }
  }, [])

  const handleAlterarRollQuantity = useCallback((value: string): void => {
    if (value === '' || /^\d+$/.test(value)) {
      setRollQuantity(value)
      setRollTouched(true)
      setErrorMessage('')
    }
  }, [])

  const handleAlterarDemanda = useCallback((tamanho: string, value: string): void => {
    if (value === '' || /^\d+$/.test(value)) {
      setDemandaTamanhos(prev => ({
        ...prev,
        [tamanho]: value
      }))
      setErrorMessage('')
    }
  }, [])

  const kgValidation = useMemo(() => {
    if (!kgTouched) return { isValid: true, message: '' }

    const kg = parseFloat(kgDisponivel)
    if (!kgDisponivel) {
      return { isValid: false, message: 'Campo obrigatório' }
    }
    if (isNaN(kg) || kg <= 0) {
      return { isValid: false, message: 'Valor deve ser maior que zero' }
    }
    if (kg > 10000) {
      return { isValid: false, message: 'Valor muito alto (máx: 10000 kg)' }
    }
    return { isValid: true, message: 'Quantidade válida' }
  }, [kgDisponivel, kgTouched])

  const rollValidation = useMemo(() => {
    if (!rollTouched) return { isValid: true, message: '' }

    const qty = parseInt(rollQuantity || '0')
    if (!rollQuantity) {
      return { isValid: false, message: 'Campo obrigatório' }
    }
    if (isNaN(qty) || qty <= 0) {
      return { isValid: false, message: 'Valor deve ser maior que zero' }
    }
    if (qty > 1000) {
      return { isValid: false, message: 'Valor muito alto (máx: 1000 rolos)' }
    }
    return { isValid: true, message: 'Quantidade válida' }
  }, [rollQuantity, rollTouched])

  const calcularTotalDemanda = useCallback((): number => {
    return Object.values(demandaTamanhos).reduce(
      (sum, qtd) => sum + (parseInt(qtd) || 0),
      0
    )
  }, [demandaTamanhos])

  return {
    handleProximoEtapa1,
    handleVoltar,
    handleAlterarKg,
    handleAlterarRollQuantity,
    handleAlterarDemanda,
    kgValidation,
    rollValidation,
    calcularTotalDemanda,
  }
}
