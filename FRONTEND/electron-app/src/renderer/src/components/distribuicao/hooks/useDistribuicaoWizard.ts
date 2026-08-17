import { useCallback, useEffect, useMemo } from 'react'
import { useDistribuicao } from '../../../contexts/DistribuicaoContext'
import { calcularTaraMeiaMalhaPorRolo, calcularTaraPorRolo } from '../utils'

export function useDistribuicaoWizard() {
  const {
    blocosDistribuicao,
    adicionarBlocoDistribuicao,
    removerBlocoDistribuicao,
    atualizarBlocoDistribuicao,
    currentStep,
    setCurrentStep,
    riscoSelecionado,
    tamanhos,
    setErrorMessage,
    successMessage,
    setSuccessMessage,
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

    if (tamanhos.length === 0) {
      setErrorMessage('Aguarde o carregamento dos tamanhos do risco selecionado')
      return
    }

    if (blocosDistribuicao.length === 0) {
      setErrorMessage('Adicione ao menos uma distribuição')
      return
    }

    const indiceInvalido = blocosDistribuicao.findIndex((bloco) => !validarBlocoEtapa1(bloco))
    if (indiceInvalido >= 0) {
      setErrorMessage(`Revise kg e rolos da distribuição ${indiceInvalido + 1}`)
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

  const handleAlterarDemanda = useCallback((blocoId: string, tamanho: string, value: string): void => {
    if (value === '' || /^\d+$/.test(value)) {
      const blocoAtual = blocosDistribuicao.find((bloco) => bloco.id === blocoId)
      if (!blocoAtual) return

      atualizarBlocoDistribuicao(blocoId, {
        demandaTamanhos: {
          ...blocoAtual.demandaTamanhos,
          [tamanho]: value
        }
      })
      setErrorMessage('')
    }
  }, [atualizarBlocoDistribuicao, blocosDistribuicao])

  const validarBlocoEtapa1 = useCallback((bloco: (typeof blocosDistribuicao)[number]): boolean => {
    // Produção à vontade não informa material nem rolos — nada a validar aqui.
    if (bloco.recursoIlimitado) {
      return true
    }
    const kg = parseFloat(bloco.kgDisponivel)
    const rollQty = parseInt(bloco.rollQuantity || '0')
    if (Number.isNaN(kg) || kg <= 0 || kg > 10000) {
      return false
    }
    if (Number.isNaN(rollQty) || rollQty <= 0 || rollQty > 1000) {
      return false
    }

    const taraPorRolo = riscoSelecionado?.calculation_mode === 'length'
      ? calcularTaraMeiaMalhaPorRolo()
      : riscoSelecionado?.gramatura_metro
        ? calcularTaraPorRolo(riscoSelecionado.gramatura_metro)
        : 1
    const kgAposTara = kg - rollQty * taraPorRolo
    return kgAposTara > 0
  }, [blocosDistribuicao, riscoSelecionado])

  const todosBlocosValidos = useMemo(() => (
    blocosDistribuicao.length > 0 && blocosDistribuicao.every((bloco) => validarBlocoEtapa1(bloco))
  ), [blocosDistribuicao, validarBlocoEtapa1])

  const calcularTotalDemanda = useCallback((): number => {
    return blocosDistribuicao.reduce((somaBlocos, bloco) => (
      somaBlocos + Object.values(bloco.demandaTamanhos).reduce(
        (somaTamanhos, qtd) => somaTamanhos + (parseInt(qtd) || 0),
        0
      )
    ), 0)
  }, [blocosDistribuicao])

  return {
    handleProximoEtapa1,
    handleVoltar,
    handleAlterarDemanda,
    calcularTotalDemanda,
    adicionarBloco: adicionarBlocoDistribuicao,
    removerBloco: removerBlocoDistribuicao,
    atualizarBloco: atualizarBlocoDistribuicao,
    todosBlocosValidos,
    validarBlocoEtapa1,
  }
}
