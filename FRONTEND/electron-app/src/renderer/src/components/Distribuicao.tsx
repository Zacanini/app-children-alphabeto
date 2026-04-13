/**
 * Wizard de 3 etapas para Distribuição de Tecido
 * 
 * Etapas:
 * 1. Seleção do risco de corte + entrada de kg disponível
 * 2. Entrada da demanda por tamanho
 * 3. Resultado do cálculo com visualização detalhada
 */

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import distribuicaoService from '../services/distribuicao.service'
import { useDistribuicao } from '../contexts/DistribuicaoContext'
import type {
  DistribuicaoRequest,
  DistribuicaoResponse,
  DistribuicaoVariante,
  RiscoDetalhadoHistorico,
  DistribuicaoHistoricoCreate
} from '../types/distribuicao.types'
import '../styles/components/Distribuicao.css'

/**
 * Calcula a tara por rolo baseado na gramatura do tecido.
 * Fórmula: gramatura_metro / 1000 = kg por metro de tecido
 * Cada rolo "perde" aproximadamente 1 metro de tecido na emenda.
 */
const calcularTaraPorRolo = (gramaturaMetro: number): number => {
  if (!gramaturaMetro || gramaturaMetro <= 0) return 1 // fallback para 1kg se não tiver gramatura
  return gramaturaMetro / 1000
}

const ordenarTamanhos = (tamanhos: string[]): string[] => {
  return [...tamanhos].sort((a, b) => {
    const aNum = parseInt(a)
    const bNum = parseInt(b)
    if (!isNaN(aNum) && !isNaN(bNum)) {
      return aNum - bNum
    }
    return a.localeCompare(b)
  })
}

const quebrarNomeRisco = (nome: string): { arquivo: string, referencia: string | null } => {
  const partes = nome.split(' - ').map((parte) => parte.trim()).filter(Boolean)
  return {
    arquivo: partes[0] || nome,
    referencia: partes.slice(1).join(' - ') || null
  }
}

const criarVarianteBase = (resultado: DistribuicaoResponse): DistribuicaoVariante => ({
  variant_kind: 'base',
  display_order: 1,
  title: 'Distribuição Inicial',
  description: 'Variante base sintetizada no frontend para compatibilidade.',
  viavel: resultado.viavel,
  kg_disponivel_inicial: resultado.kg_disponivel_inicial,
  perda_tecido: resultado.perda_tecido,
  kg_ajustado: resultado.kg_ajustado,
  kg_gasto: resultado.kg_gasto,
  kg_sobrando: resultado.kg_sobrando,
  distribuicao_final: resultado.distribuicao_final,
  producao_plano_corte: resultado.producao_plano_corte,
  demanda_original: resultado.demanda_original,
  riscos_utilizados: resultado.riscos_utilizados,
  total_chapas: resultado.total_chapas,
  houve_ajuste: resultado.houve_ajuste,
  tipo_ajuste: resultado.tipo_ajuste,
  gramatura_peca_inicial: resultado.gramatura_peca_inicial,
  gramatura_peca_real: resultado.gramatura_peca_real,
  mensagens: resultado.mensagens,
  plano_corte_aproximado: resultado.plano_corte_aproximado,
  kg_gasto_plano_corte: resultado.kg_gasto_plano_corte,
  consumo_real_por_tamanho: resultado.consumo_real_por_tamanho,
  pecas_possiveis_media: resultado.pecas_possiveis_media,
  gramatura_real_por_tamanho: resultado.gramatura_real_por_tamanho,
  consumo_total_real: resultado.consumo_total_real,
  metodo_calculo: resultado.metodo_calculo,
  media_real_gramatura: resultado.media_real_gramatura,
  tem_pagina_dupla: resultado.tem_pagina_dupla
})

const obterVariantesResultado = (resultado: DistribuicaoResponse): DistribuicaoVariante[] => {
  if (resultado.variantes && resultado.variantes.length > 0) {
    return [...resultado.variantes].sort((a, b) => a.display_order - b.display_order)
  }

  return [criarVarianteBase(resultado)]
}

function Distribuicao(): React.JSX.Element {
  // Estado persistido via context (sobrevive a troca de view)
  const {
    currentStep, setCurrentStep,
    riscosDisponiveis, setRiscosDisponiveis,
    riscoSelecionado, setRiscoSelecionado,
    kgDisponivel, setKgDisponivel,
    rollQuantity, setRollQuantity,
    demandaTamanhos, setDemandaTamanhos,
    tamanhos, setTamanhos,
    resultado, setResultado,
    isCalculating, setIsCalculating,
    isSaving, setIsSaving,
    errorMessage, setErrorMessage,
    successMessage, setSuccessMessage,
    showHelp, setShowHelp,
    kgTouched, setKgTouched,
    rollTouched, setRollTouched,
    isRedistributingSurplus, setIsRedistributingSurplus,
    activeVariantIndex, setActiveVariantIndex,
    taraCalculada, setTaraCalculada,
    collapsedSections,
    toggleSection,
    resetWizard,
  } = useDistribuicao()

  // Estado local (não precisa persistir)
  const [isLoading, setIsLoading] = useState(false)
  const [isRiskPickerOpen, setIsRiskPickerOpen] = useState(false)
  const [riskSearch, setRiskSearch] = useState('')
  const [isLoadingRiskDetails, setIsLoadingRiskDetails] = useState(false)
  const riskPickerRef = useRef<HTMLDivElement | null>(null)
  const kgInputRef = useRef<HTMLInputElement | null>(null)
  const riskDetailsRequestRef = useRef(0)

  // Carregar riscos ao montar componente (sempre recarrega para captar novos riscos)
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
  // setTimeout(50) garante que o Chromium/Electron já fez o paint e reanexou o IME
  useEffect(() => {
    if (riscoSelecionado && tamanhos.length > 0 && !kgDisponivel) {
      const timer = setTimeout(() => {
        kgInputRef.current?.focus()
      }, 50)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [riscoSelecionado, tamanhos.length])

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

  // ============================================
  // FUNÇÕES DE CARREGAMENTO
  // ============================================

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
        // MULTI-GRADE: Se tem grades, extrair todos os tamanhos delas
        if (medida.grades && Array.isArray(medida.grades) && medida.grades.length > 0) {
          medida.grades.forEach((grade: any) => {
            if (grade.tamanho) {
              tamanhosSet.add(String(grade.tamanho))
            }
          })
        } else if (medida.T) {
          // Fallback: usar T se não tem grades
          tamanhosSet.add(medida.T)
        }
        
        // Também verificar tamanhos_na_pagina se existir (legado)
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

  // ============================================
  // NAVEGAÇÃO DO WIZARD
  // ============================================

  const handleProximoEtapa1 = (): void => {
    setErrorMessage('')
    
    // Validações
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

  const montarRequestCalculo = useCallback(
    (incluirRedistribuicaoSobra: boolean = false): DistribuicaoRequest | null => {
      if (!riscoSelecionado) {
        setErrorMessage('Selecione um risco de corte')
        return null
      }

      const demandaNumeros: Record<string, number> = {}
      let temDemanda = false

      for (const [tamanho, qtdStr] of Object.entries(demandaTamanhos)) {
        const qtd = parseInt(qtdStr)
        if (isNaN(qtd) || qtd < 0) {
          setErrorMessage(`Quantidade inválida para tamanho ${tamanho}`)
          return null
        }
        demandaNumeros[tamanho] = qtd
        if (qtd > 0) {
          temDemanda = true
        }
      }

      if (!temDemanda) {
        setErrorMessage('Informe a demanda para pelo menos um tamanho')
        return null
      }

      const kgBase = parseFloat(kgDisponivel)
      const rollQty = parseInt(rollQuantity || '0')
      const taraPorRolo = riscoSelecionado.gramatura_metro
        ? calcularTaraPorRolo(riscoSelecionado.gramatura_metro)
        : 1
      const kgDisponivelAjustado = kgBase - rollQty * taraPorRolo

      if (isNaN(kgDisponivelAjustado) || kgDisponivelAjustado <= 0) {
        setErrorMessage('Kg disponível após tara deve ser maior que zero')
        return null
      }

      return {
        risco_corte_id: riscoSelecionado.id,
        kg_disponivel: kgDisponivelAjustado,
        demanda_tamanhos: demandaNumeros,
        incluir_redistribuicao_sobra: incluirRedistribuicaoSobra
      }
    },
    [demandaTamanhos, kgDisponivel, riscoSelecionado, rollQuantity]
  )

  const handleProximoEtapa2 = async (): Promise<void> => {
    setErrorMessage('')

    // Executar cálculo
    setIsCalculating(true)
    
    try {
      const request = montarRequestCalculo(false)
      if (!request) {
        setIsCalculating(false)
        return
      }

      const resp = await distribuicaoService.calcularDistribuicao(request)
      // Guardar tara calculada para exibição no resultado
      const rollQtyCalc = parseInt(rollQuantity || '0')
      const taraPorRoloCalc = riscoSelecionado?.gramatura_metro
        ? calcularTaraPorRolo(riscoSelecionado.gramatura_metro)
        : 1
      setTaraCalculada(rollQtyCalc * taraPorRoloCalc)
      setResultado(resp)
      setActiveVariantIndex(0)
      setCurrentStep('resultado')
      
      // Mensagem de sucesso
      if (resp.viavel) {
        setSuccessMessage('✅ Distribuição calculada com sucesso! A produção é viável.')
      } else {
        setSuccessMessage('⚠️ Cálculo concluído. Tecido insuficiente - redistribuição aplicada.')
      }
      
      // Limpar mensagem após 5 segundos
      setTimeout(() => setSuccessMessage(''), 5000)
      
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Erro ao calcular distribuição')
    } finally {
      setIsCalculating(false)
    }
  }

  const handleVoltar = (): void => {
    if (currentStep === 'entrada-dados') {
      setCurrentStep('selecao-risco')
    } else if (currentStep === 'resultado') {
      setCurrentStep('entrada-dados')
    }
    setErrorMessage('')
  }

  const handleNovoCalculo = (): void => {
    resetWizard()
  }

  // ============================================
  // SALVAR DISTRIBUIÇÃO NO HISTÓRICO
  // ============================================

  const handleSalvarDistribuicao = async (): Promise<void> => {
    if (!resultado || !riscoSelecionado) return

    setIsSaving(true)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      // Calcular percentual de utilização
      const percentualUtilizado = distribuicaoService.calcularPercentualViabilidade(
        resultado.kg_gasto,
        resultado.kg_ajustado
      )

      // Converter riscos utilizados para formato de armazenamento
      const riscosDetalhados: RiscoDetalhadoHistorico[] = resultado.riscos_utilizados.map(
        (risco) => ({
          numero_pagina: risco.numero_pagina,
          quantidade_chapas: risco.quantidade_chapas,
          tamanhos_str: Object.entries(risco.tamanhos_na_pagina)
            .map(([t, q]) => `${t} (${q}x)`)
            .join(', '),
          producao_str: Object.entries(risco.distribuicao_produzida)
            .map(([t, q]) => `${t}: ${q}`)
            .join(', '),
          kg_utilizado: risco.kg_utilizado,
          gramatura_real: risco.gramatura_real,
          eh_distribuicao_dupla: risco.eh_distribuicao_dupla
        })
      )

      // Montar dados para salvar
      const dadosHistorico: DistribuicaoHistoricoCreate = {
        risco_corte_id: riscoSelecionado.id,
        nome_arquivo_risco: riscoSelecionado.nome,
        kg_disponivel_inicial: resultado.kg_disponivel_inicial,
        perda_tecido: resultado.perda_tecido,
        kg_ajustado: resultado.kg_ajustado,
        kg_gasto: resultado.kg_gasto,
        kg_sobrando: resultado.kg_sobrando,
        total_chapas: resultado.total_chapas,
        viabilidade: resultado.viavel,
        percentual_utilizacao: percentualUtilizado,
        demanda_tamanhos: resultado.demanda_original,
        producao_tamanhos: resultado.distribuicao_final,
        producao_plano_corte_tamanhos: resultado.producao_plano_corte,
        riscos_detalhados: riscosDetalhados,
        metodo_calculo: resultado.metodo_calculo,
        consumo_total_real: resultado.consumo_total_real,
        media_real_gramatura: resultado.media_real_gramatura,
        tem_pagina_dupla: resultado.tem_pagina_dupla,
        selected_strategy: resultado.selected_strategy,
        has_surplus_variant: resultado.has_surplus_variant,
        variantes: obterVariantesResultado(resultado),
        consolidado_final: resultado.consolidado_final ?? null
      }

      await distribuicaoService.salvarHistorico(dadosHistorico)

      const totalPecas = Object.values(resultado.producao_plano_corte).reduce((s, v) => s + v, 0)
      const estrategia = resultado.has_surplus_variant ? ' (Base + Sobra)' : ''
      setSuccessMessage(`✅ Distribuição salva! ${totalPecas.toLocaleString('pt-BR')} peças${estrategia} — ${resultado.kg_gasto.toFixed(2)} kg gastos`)

      handleNovoCalculo()
    } catch (error: any) {
      setErrorMessage(error.message || 'Erro ao salvar distribuição')
    } finally {
      setIsSaving(false)
    }
  }

  const handleRedistribuirSobra = async (): Promise<void> => {
    if (!resultado) return

    setIsRedistributingSurplus(true)
    setErrorMessage('')
    setSuccessMessage('')

    try {
      const request = montarRequestCalculo(true)
      if (!request) {
        return
      }

      const resp = await distribuicaoService.calcularDistribuicao(request)
      setResultado(resp)
      setActiveVariantIndex(resp.has_surplus_variant ? 1 : 0)

      if (resp.has_surplus_variant) {
        setSuccessMessage('✅ Sobra redistribuída com sucesso!')
      } else {
        setSuccessMessage('ℹ️ A sobra não gerou produção adicional aproveitável.')
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Erro ao redistribuir sobra')
    } finally {
      setIsRedistributingSurplus(false)
    }
  }

  // ============================================
  // MODAL DE AJUDA
  // ============================================

  const renderModalAjuda = (): React.JSX.Element | null => {
    if (!showHelp) return null

    return (
      <div className="modal-overlay" onClick={() => setShowHelp(false)}>
        <div className="modal-content" onClick={(e) => e.stopPropagation()}>
          <div className="modal-header">
            <h3>📖 Guia Rápido - Distribuição de Tecido</h3>
            <button className="modal-close" onClick={() => setShowHelp(false)}>
              ✕
            </button>
          </div>
          <div className="modal-body">
            <div className="help-section">
              <h4>🎯 Objetivo</h4>
              <p>
                Este módulo calcula se há tecido suficiente para produzir a demanda desejada
                e otimiza a distribuição para maximizar o aproveitamento.
              </p>
            </div>

            <div className="help-section">
              <h4>📋 Como usar</h4>
              <ol>
                <li>
                  <strong>Etapa 1:</strong> Selecione um risco de corte validado e informe a
                  quantidade de tecido disponível em kg
                </li>
                <li>
                  <strong>Etapa 2:</strong> Informe a quantidade desejada para cada tamanho
                </li>
                <li>
                  <strong>Etapa 3:</strong> Visualize o resultado e decida se prossegue com a
                  produção
                </li>
              </ol>
            </div>

            <div className="help-section">
              <h4>💡 Dicas</h4>
              <ul>
                <li>
                  <strong>Perda de tecido:</strong> É calculada automaticamente usando a fórmula
                  (kg/18) × gramatura
                </li>
                <li>
                  <strong>Páginas duplas:</strong> São priorizadas na otimização por serem mais
                  eficientes
                </li>
                <li>
                  <strong>Tecido insuficiente:</strong> O sistema redistribui proporcionalmente
                  quando não há tecido para toda demanda
                </li>
                <li>
                  <strong>Utilização acima de 90%:</strong> Indica que o tecido está no limite -
                  considere adicionar margem de segurança
                </li>
              </ul>
            </div>

            <div className="help-section">
              <h4>⚙️ Regras de Cálculo</h4>
              <ul>
                <li>Perda sempre arredondada: &lt; 0.5kg = 0.5kg, ≥ 0.5kg = 1.0kg</li>
                <li>Prioridade: Páginas com distribuição dupla &gt; Tamanhos maiores</li>
                <li>
                  Redistribuição: Mantém proporções originais quando tecido insuficiente
                </li>
              </ul>
            </div>
          </div>
          <div className="modal-footer">
            <button className="btn btn-primary" onClick={() => setShowHelp(false)}>
              Entendi
            </button>
          </div>
        </div>
      </div>
    )
  }

  // ============================================
  // HANDLERS DE INPUT
  // ============================================

  const handleSelecionarRisco = (riscoId: number | null): void => {
    const risco = riscosDisponiveis.find((r) => r.id === riscoId)
    setRiscoSelecionado(risco || null)
    setIsRiskPickerOpen(false)
    setRiskSearch('')
    setErrorMessage('')
  }

  const handleAlterarKg = useCallback((value: string): void => {
    // Permitir apenas números e ponto decimal - validação simples e rápida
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
    // Permitir apenas números inteiros
    if (value === '' || /^\d+$/.test(value)) {
      setDemandaTamanhos(prev => ({
        ...prev,
        [tamanho]: value
      }))
      setErrorMessage('')
    }
  }, [])

  // ============================================
  // VALIDAÇÕES EM TEMPO REAL (Memoizadas para performance)
  // ============================================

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

  const riscosFiltrados = useMemo(() => {
    const termo = riskSearch.trim().toLowerCase()
    if (!termo) return riscosDisponiveis

    return riscosDisponiveis.filter((risco) => {
      const campos = [
        risco.nome,
        `${risco.gramatura_metro}`,
        `${risco.peso_medio_gramas_peca}`,
        `${risco.paginas_count}`,
        risco.tem_distribuicao_dupla ? 'dupla' : 'simples'
      ]

      return campos.some((campo) => campo.toLowerCase().includes(termo))
    })
  }, [riskSearch, riscosDisponiveis])

  const riscoSelecionadoResumo = useMemo(() => {
    return riscoSelecionado ? quebrarNomeRisco(riscoSelecionado.nome) : null
  }, [riscoSelecionado])

  // ============================================
  // RENDERIZAÇÃO DAS ETAPAS
  // ============================================

  const renderEtapa1 = (): React.JSX.Element => (
    <div className="distribuicao-etapa fade-in">
      <div className="etapa-header">
        <h2>Etapa 1: Seleção do Risco e Quantidade</h2>
        <p className="etapa-description">
          Selecione o risco de corte validado e informe a quantidade de tecido disponível
        </p>
      </div>
      
      {isLoading && (
        <div className="loading-spinner">
          <div className="spinner"></div>
          <p>Carregando riscos...</p>
        </div>
      )}
      
      {!isLoading && (
        <>
          {/* Seleção do Risco */}
          <div className="form-group">
            <label className="form-label-required">
              Selecione o Risco de Corte:
              <span className="tooltip-icon" title="Escolha o risco que será utilizado na produção">
                ℹ️
              </span>
            </label>
            <div className="risk-picker" ref={riskPickerRef}>
              <button
                type="button"
                className={`risk-picker-trigger ${riscoSelecionado ? 'has-selection' : ''} ${isRiskPickerOpen ? 'is-open' : ''}`}
                onClick={() => setIsRiskPickerOpen((aberto) => !aberto)}
                aria-expanded={isRiskPickerOpen}
                aria-haspopup="listbox"
              >
                <div className="risk-picker-trigger-content">
                  {riscoSelecionado && riscoSelecionadoResumo ? (
                    <>
                      <span className="risk-picker-kicker">Risco selecionado</span>
                      <strong className="risk-picker-title">{riscoSelecionadoResumo.arquivo}</strong>
                      <span className="risk-picker-subtitle">{riscoSelecionadoResumo.referencia || 'Sem referência complementar'}</span>
                      <div className="risk-picker-meta">
                        <span className="risk-chip">{riscoSelecionado.gramatura_metro} g/m</span>
                        <span className="risk-chip">{riscoSelecionado.peso_medio_gramas_peca} g/peça</span>
                        <span className="risk-chip">{riscoSelecionado.paginas_count} páginas</span>
                        {riscoSelecionado.tem_distribuicao_dupla && <span className="risk-chip accent">Dupla</span>}
                      </div>
                    </>
                  ) : (
                    <>
                      <span className="risk-picker-kicker">Escolha o risco que alimenta a distribuição</span>
                      <strong className="risk-picker-title">Selecione um risco</strong>
                      <span className="risk-picker-subtitle">{riscosDisponiveis.length} riscos disponíveis</span>
                    </>
                  )}
                </div>
                <span className="risk-picker-chevron">{isRiskPickerOpen ? '▴' : '▾'}</span>
              </button>

              {isRiskPickerOpen && (
                <div className="risk-picker-panel">
                  <div className="risk-picker-search-row">
                    <input
                      type="text"
                      value={riskSearch}
                      onChange={(e) => setRiskSearch(e.target.value)}
                      placeholder="Buscar por arquivo, referência, gramatura ou média/peça"
                      className="form-control risk-picker-search"
                      autoFocus
                    />
                  </div>

                  <div className="risk-picker-list" role="listbox" aria-label="Lista de riscos de corte">
                    <button
                      type="button"
                      className={`risk-option ${!riscoSelecionado ? 'selected' : ''}`}
                      onClick={() => handleSelecionarRisco(null)}
                    >
                      <div className="risk-option-main">
                        <strong className="risk-option-title">Sem risco selecionado</strong>
                        <span className="risk-option-subtitle">Volta o campo para o estado inicial</span>
                      </div>
                    </button>

                    {riscosFiltrados.length > 0 ? riscosFiltrados.map((risco) => {
                      const identificacao = quebrarNomeRisco(risco.nome)
                      const isSelected = riscoSelecionado?.id === risco.id

                      return (
                        <button
                          key={risco.id}
                          type="button"
                          className={`risk-option ${isSelected ? 'selected' : ''}`}
                          onClick={() => handleSelecionarRisco(risco.id)}
                        >
                          <div className="risk-option-main">
                            <div className="risk-option-header">
                              <strong className="risk-option-title">{identificacao.arquivo}</strong>
                              {isSelected && <span className="risk-option-badge">Selecionado</span>}
                            </div>
                            <span className="risk-option-subtitle">{identificacao.referencia || 'Sem referência complementar'}</span>
                            <div className="risk-option-meta">
                              <span className="risk-chip">{risco.gramatura_metro} g/m</span>
                              <span className="risk-chip">{risco.peso_medio_gramas_peca} g/peça</span>
                              <span className="risk-chip">{risco.paginas_count} páginas</span>
                              {risco.tem_distribuicao_dupla && <span className="risk-chip accent">Distribuição dupla</span>}
                            </div>
                          </div>
                        </button>
                      )
                    }) : (
                      <div className="risk-picker-empty">
                        Nenhum risco encontrado para “{riskSearch}”.
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
            <small className="form-hint">
              Os dados agora ficam separados por contexto: identificação no topo e métricas em chips logo abaixo.
            </small>
          </div>

          {/* Entrada de Kg */}
          <div className="form-group">
            <label htmlFor="kg-input" className="form-label-required">
              Kg de Tecido Disponível:
              <span className="tooltip-icon" title="Quantidade total de tecido em estoque para esta produção">
                ℹ️
              </span>
            </label>
            <div className="input-with-validation">
              <input
                key={riscoSelecionado?.id ?? 'sem-risco'}
                id="kg-input"
                ref={kgInputRef}
                type="text"
                inputMode="decimal"
                value={kgDisponivel}
                onChange={(e) => handleAlterarKg(e.target.value)}
                onBlur={() => setKgTouched(true)}
                placeholder="Ex: 50.5"
                className={`form-control ${
                  kgTouched
                    ? kgValidation.isValid
                      ? 'is-valid'
                      : 'is-invalid'
                    : ''
                }`}
              />
              {kgTouched && !kgValidation.isValid && (
                <span className="validation-error">{kgValidation.message}</span>
              )}
              {kgTouched && kgValidation.isValid && kgDisponivel && (
                <span className="validation-success">✓ {kgValidation.message}</span>
              )}
            </div>
            <small className="form-hint">
              💡 Informe a quantidade total disponível. A perda será calculada automaticamente.
            </small>
          </div>

          {/* Quantidade de Rolos */}
          <div className="form-group">
            <label htmlFor="roll-qty-input" className="form-label-required">
              Quantidade de Rolos:
              <span className="tooltip-icon" title={`Informe quantos rolos serão usados. Tara por rolo: ${riscoSelecionado?.gramatura_metro ? (riscoSelecionado.gramatura_metro / 1000).toFixed(2) : '1'} kg (gramatura/1000)`}>
                ℹ️
              </span>
            </label>
            <div className="input-with-validation">
              <input
                id="roll-qty-input"
                type="text"
                value={rollQuantity}
                onChange={(e) => handleAlterarRollQuantity(e.target.value)}
                onBlur={() => setRollTouched(true)}
                placeholder="Ex: 10"
                disabled={!riscoSelecionado}
                className={`form-control ${
                  rollTouched
                    ? rollValidation.isValid
                      ? 'is-valid'
                      : 'is-invalid'
                    : ''
                }`}
              />
              {rollTouched && !rollValidation.isValid && (
                <span className="validation-error">{rollValidation.message}</span>
              )}
              {rollTouched && rollValidation.isValid && rollQuantity && (
                <span className="validation-success">✓ {rollValidation.message}</span>
              )}
            </div>
            <small className="form-hint">
              Tara total aplicada: {rollQuantity && riscoSelecionado?.gramatura_metro 
                ? (parseInt(rollQuantity || '0') * calcularTaraPorRolo(riscoSelecionado.gramatura_metro)).toFixed(2) 
                : rollQuantity ? parseInt(rollQuantity || '0') : 0} kg
            </small>
          </div>

          {/* Info do risco selecionado */}
          {riscoSelecionado && (
            <div className="risco-info">
              <div className="info-badge success">✓ Risco Selecionado</div>
              <div className="info-grid">
                <div className="info-item">
                  <span className="info-label">Nome:</span>
                  <span className="info-value">{riscoSelecionado.nome}</span>
                </div>
                <div className="info-item">
                  <span className="info-label">Gramatura:</span>
                  <span className="info-value">{riscoSelecionado.gramatura_metro} g/m</span>
                </div>
                <div className="info-item">
                  <span className="info-label">Média/Peça:</span>
                  <span className="info-value">{riscoSelecionado.peso_medio_gramas_peca} g/peça</span>
                </div>
                <div className="info-item">
                  <span className="info-label">Páginas:</span>
                  <span className="info-value">{riscoSelecionado.paginas_count}</span>
                </div>
                <div className="info-item">
                  <span className="info-label">Distribuição Dupla:</span>
                  <span className="info-value">
                    {riscoSelecionado.tem_distribuicao_dupla ? '✓ Sim' : '✗ Não'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Preview considerando apenas tara por rolo (sem perda fixa) */}
          {riscoSelecionado && !isLoadingRiskDetails && kgValidation.isValid && rollValidation.isValid && parseFloat(kgDisponivel) > 0 && (
            <div className="preview-card slide-down">
              <h4>📊 Preview do Cálculo</h4>
              {(() => {
                const kgBase = parseFloat(kgDisponivel)
                const qty = parseInt(rollQuantity || '0') || 0
                const taraPorRolo = riscoSelecionado?.gramatura_metro 
                  ? calcularTaraPorRolo(riscoSelecionado.gramatura_metro) 
                  : 1
                const taraTotal = qty * taraPorRolo
                const kgAposTara = kgBase - taraTotal
                return (
                  <>
                    <div className="preview-item">
                      <span>Tara total ({qty} rolo{qty === 1 ? '' : 's'}):</span>
                      <span className="preview-value">{taraTotal.toFixed(2)} kg</span>
                    </div>
                    <div className="preview-item">
                      <span>Tecido após tara:</span>
                      <span className="preview-value">{kgAposTara.toFixed(2)} kg</span>
                    </div>
                    <small className="preview-note">
                      * Apenas tara de rolos considerada aqui; perdas adicionais dependem do cálculo completo
                    </small>
                  </>
                )
              })()}
            </div>
          )}

          {/* Botões */}
          <div className="button-group">
            <button
              onClick={handleProximoEtapa1}
              disabled={!riscoSelecionado || !kgValidation.isValid || !rollValidation.isValid}
              className="btn btn-primary btn-large"
            >
              Próximo: Definir Demanda →
            </button>
          </div>
        </>
      )}
    </div>
  )

  const renderEtapa2 = (): React.JSX.Element => {
    const totalPecas = calcularTotalDemanda()

    return (
      <div className="distribuicao-etapa fade-in">
        <div className="etapa-header">
          <h2>Etapa 2: Demanda por Tamanho</h2>
          <p className="etapa-description">
            Informe a quantidade desejada de peças para cada tamanho disponível
          </p>
        </div>
        
        <div className="demanda-summary">
          <div className="summary-item">
            <span className="summary-label">Risco:</span>
            <span className="summary-value">{riscoSelecionado?.nome}</span>
          </div>
          <div className="summary-item">
            <span className="summary-label">Tecido Disponível:</span>
            <span className="summary-value highlight">{kgDisponivel} kg</span>
          </div>
          <div className="summary-item">
            <span className="summary-label">Qtd. Rolos:</span>
            <span className="summary-value">{rollQuantity}</span>
          </div>
          <div className="summary-item">
            <span className="summary-label">Gramatura:</span>
            <span className="summary-value">{riscoSelecionado?.gramatura_metro} g/m</span>
          </div>
        </div>

        <div className="form-group">
          <label className="form-label-required">
            Demanda por Tamanho:
            <span className="tooltip-icon" title="Quantidade de peças que você deseja produzir em cada tamanho">
              ℹ️
            </span>
          </label>
          
          <div className="tamanhos-grid">
            {tamanhos.map((tamanho) => {
              const qtd = parseInt(demandaTamanhos[tamanho] || '0')
              return (
                <div key={tamanho} className="tamanho-input-card">
                  <label htmlFor={`tamanho-${tamanho}`} className="tamanho-label">
                    Tamanho {tamanho}
                  </label>
                  <input
                    id={`tamanho-${tamanho}`}
                    type="text"
                    value={demandaTamanhos[tamanho] || '0'}
                    onChange={(e) => handleAlterarDemanda(tamanho, e.target.value)}
                    onFocus={(e) => e.target.select()}
                    className={`form-control ${qtd > 0 ? 'has-value' : ''}`}
                    placeholder="0"
                  />
                  {qtd > 0 && (
                    <span className="tamanho-badge">{qtd} pç{qtd !== 1 ? 's' : ''}</span>
                  )}
                </div>
              )
            })}
          </div>

          {totalPecas === 0 && (
            <div className="alert-warning">
              ⚠️ Informe a quantidade para pelo menos um tamanho
            </div>
          )}

          {totalPecas > 0 && (
            <div className="alert-info">
              ℹ️ Atalho: Use Tab para navegar entre os campos rapidamente
            </div>
          )}
        </div>

        <div className={`total-counter ${totalPecas > 0 ? 'active' : ''}`}>
          <div className="counter-icon">📦</div>
          <div className="counter-content">
            <span className="counter-label">Total de Peças</span>
            <span className="counter-value">{totalPecas.toLocaleString('pt-BR')}</span>
          </div>
        </div>

        {/* Botões */}
        <div className="button-group">
          <button onClick={handleVoltar} className="btn btn-secondary">
            ← Voltar
          </button>
          <button
            onClick={handleProximoEtapa2}
            disabled={isCalculating || totalPecas === 0}
            className="btn btn-primary btn-large"
          >
            {isCalculating ? (
              <>
                <span className="spinner-small"></span>
                Calculando...
              </>
            ) : (
              'Calcular Distribuição →'
            )}
          </button>
        </div>
      </div>
    )
  }

  const renderEtapa3 = (): React.JSX.Element => {
    if (!resultado) return <div>Nenhum resultado disponível</div>

    const variantes = obterVariantesResultado(resultado)
    const indiceVarianteAtiva = Math.min(activeVariantIndex, variantes.length - 1)
    const varianteAtiva = variantes[indiceVarianteAtiva]

    const percentualUtilizado = distribuicaoService.calcularPercentualViabilidade(
      varianteAtiva.kg_gasto,
      varianteAtiva.kg_ajustado
    )

    const isApertado = distribuicaoService.isDistribuicaoApertada(
      varianteAtiva.kg_gasto,
      varianteAtiva.kg_ajustado
    )

    const totalDemandado = Object.values(varianteAtiva.demanda_original).reduce((sum, q) => sum + q, 0)
    const comparacaoItems = ordenarTamanhos(Object.keys(varianteAtiva.demanda_original))
      .map((tamanho) => {
        const demandado = varianteAtiva.demanda_original[tamanho]
        const possivel = varianteAtiva.distribuicao_final[tamanho] || 0
        const planoCorte = varianteAtiva.producao_plano_corte[tamanho] || 0
        const percentualMix = totalDemandado > 0 ? (demandado / totalDemandado) * 100 : 0
        const diferenca = planoCorte - demandado
        const possivelAtende = possivel >= demandado
        const planoAtende = planoCorte >= demandado

        return {
          tamanho,
          demandado,
          possivel,
          planoCorte,
          percentualMix,
          diferenca,
          possivelAtende,
          planoAtende
        }
      })

    const totalPossivel = Object.values(varianteAtiva.distribuicao_final).reduce((sum, q) => sum + q, 0)
    const totalPlanoCorte = Object.values(varianteAtiva.producao_plano_corte).reduce((sum, q) => sum + q, 0)
    const metodoBadge = (() => {
      if (varianteAtiva.metodo_calculo === 'consumo_folha' || varianteAtiva.metodo_calculo === 'gramatura_real') {
        return {
          className: 'metodo-folha',
          background: 'var(--success-bg, #d4edda)',
          color: 'var(--success, #28a745)',
          label: '✓ Consumo por Folha'
        }
      }

      return {
        className: 'metodo-media',
        background: 'var(--info-bg, #e2e8f0)',
        color: 'var(--text-secondary, #6c757d)',
        label: 'Média Global (sem dados de página)'
      }
    })()
    const exibeConsumoReal = varianteAtiva.consumo_total_real != null
    const podeRedistribuirSobra = resultado.kg_sobrando > 0 && !resultado.has_surplus_variant
    const mediaReferenciaSobra = resultado.media_real_gramatura ?? resultado.gramatura_peca_real
    const estimativaPecasSobra = mediaReferenciaSobra
      ? Math.floor((resultado.kg_sobrando * 1000) / mediaReferenciaSobra)
      : null

    // Determine visual state label
    const estadoVisual = (() => {
      const metodo = varianteAtiva.metodo_calculo
      const viavel = varianteAtiva.viavel
      if (metodo === 'consumo_folha' || metodo === 'gramatura_real') {
        return viavel
          ? { tag: 'Cenário A', titulo: 'Suficiente (consumo por folha)', cor: 'var(--success, #28a745)' }
          : { tag: 'Cenário B', titulo: 'Insuficiente — redistribuição aplicada', cor: 'var(--warning, #ffc107)' }
      }
      return viavel
        ? { tag: 'Cenário E', titulo: 'Suficiente (média global)', cor: 'var(--success, #28a745)' }
        : { tag: 'Cenário F', titulo: 'Insuficiente (média global)', cor: 'var(--warning, #ffc107)' }
    })()

    return (
      <div className="distribuicao-etapa fade-in">
        <div className="etapa-header">
          <h2>Etapa 3: Resultado da Distribuição</h2>
          <p className="etapa-description">
            Análise completa do cálculo de distribuição de tecido
          </p>
        </div>

        {/* ============================================================
            BLOCO 1 — CONSOLIDADO OFICIAL (sempre visível no topo)
            ============================================================ */}
        {resultado.consolidado_final && resultado.has_surplus_variant ? (
          <div className="resumo-consumo resumo-consumo-consolidado" style={{ marginBottom: '1.5rem' }}>
            <h4>Resultado Oficial — Base + Sobra</h4>
            <div className="resumo-grid">
              <div className="resumo-item resumo-item-destaque">
                <span className="resumo-label">Total de Peças:</span>
                <span className="resumo-value highlight">
                  {Object.values(resultado.consolidado_final.producao_plano_corte_total).reduce((s, v) => s + v, 0).toLocaleString('pt-BR')}
                </span>
              </div>
              <div className="resumo-item resumo-item-destaque">
                <span className="resumo-label">Kg Gasto Total:</span>
                <span className="resumo-value highlight">{resultado.consolidado_final.kg_gasto_total.toFixed(2)} kg</span>
              </div>
              <div className="resumo-item">
                <span className="resumo-label">Kg Sobrando Final:</span>
                <span className="resumo-value">{resultado.consolidado_final.kg_sobrando_total.toFixed(2)} kg</span>
              </div>
              <div className="resumo-item">
                <span className="resumo-label">Chapas Totais:</span>
                <span className="resumo-value">{resultado.consolidado_final.total_chapas_total}</span>
              </div>
              <div className="resumo-item">
                <span className="resumo-label">Utilização:</span>
                <span className="resumo-value">{resultado.consolidado_final.percentual_utilizacao_total.toFixed(1)}%</span>
              </div>
            </div>
            {/* Tabela consolidada de produção */}
            <div className="tabela-wrapper" style={{ marginTop: '1rem' }}>
              <table className="tabela-comparativa tabela-transposta">
                <thead>
                  <tr>
                    <th className="col-metrica">Tamanho</th>
                    {ordenarTamanhos(Object.keys(resultado.consolidado_final.producao_total)).map(t => (
                      <th key={t} className="col-tamanho">{t}</th>
                    ))}
                    <th className="col-total">Total</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="col-metrica"><strong>Demanda</strong></td>
                    {ordenarTamanhos(Object.keys(resultado.demanda_original)).map(t => (
                      <td key={t} className="col-valor">{resultado.demanda_original[t]}</td>
                    ))}
                    <td className="col-total"><strong>{Object.values(resultado.demanda_original).reduce((s, v) => s + v, 0)}</strong></td>
                  </tr>
                  <tr>
                    <td className="col-metrica"><strong>Possível</strong></td>
                    {ordenarTamanhos(Object.keys(resultado.consolidado_final.producao_total)).map(t => (
                      <td key={t} className="col-valor">{resultado.consolidado_final!.producao_total[t]}</td>
                    ))}
                    <td className="col-total"><strong>{Object.values(resultado.consolidado_final.producao_total).reduce((s, v) => s + v, 0)}</strong></td>
                  </tr>
                  <tr>
                    <td className="col-metrica"><strong>Plano de Corte</strong></td>
                    {ordenarTamanhos(Object.keys(resultado.consolidado_final.producao_plano_corte_total)).map(t => (
                      <td key={t} className="col-valor">{resultado.consolidado_final!.producao_plano_corte_total[t]}</td>
                    ))}
                    <td className="col-total"><strong>{Object.values(resultado.consolidado_final.producao_plano_corte_total).reduce((s, v) => s + v, 0)}</strong></td>
                  </tr>
                  <tr>
                    <td className="col-metrica"><strong>Diferença</strong></td>
                    {ordenarTamanhos(Object.keys(resultado.demanda_original)).map(t => {
                      const diferenca = (resultado.consolidado_final?.producao_plano_corte_total[t] || 0) - (resultado.demanda_original[t] || 0)
                      return (
                        <td key={t} className="col-valor">
                          {diferenca > 0 && '+'}{diferenca}
                        </td>
                      )
                    })}
                    <td className="col-total">
                      <strong>
                        {(() => {
                          const diferencaTotal = Object.keys(resultado.demanda_original).reduce(
                            (sum, tamanho) => sum + ((resultado.consolidado_final?.producao_plano_corte_total[tamanho] || 0) - (resultado.demanda_original[tamanho] || 0)),
                            0
                          )
                          return <>{diferencaTotal > 0 && '+'}{diferencaTotal}</>
                        })()}
                      </strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          /* Quando só tem base: status resumido no topo */
          <div className={`viabilidade-status ${varianteAtiva.viavel ? 'viavel' : 'inviavel'}`} style={{ marginBottom: '1.5rem' }}>
            <div className="status-icon">
              {varianteAtiva.viavel ? '✓' : '⚠'}
            </div>
            <div className="status-content">
              <h3>{varianteAtiva.viavel ? 'Tecido Suficiente' : 'Tecido Insuficiente — Redistribuição Aplicada'}</h3>
              <p style={{ margin: '0.25rem 0' }}>
                <strong>{totalPlanoCorte.toLocaleString('pt-BR')}</strong> peças no plano
                {' · '}<strong>{varianteAtiva.kg_gasto.toFixed(2)}</strong> kg gastos
                {' · '}<strong>{varianteAtiva.kg_sobrando.toFixed(2)}</strong> kg sobrando
                {' · '}{percentualUtilizado}% utilização
              </p>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                <span
                  className={`metodo-badge ${metodoBadge.className}`}
                  style={{
                    display: 'inline-block',
                    padding: '0.25rem 0.75rem',
                    borderRadius: '12px',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    background: metodoBadge.background,
                    color: metodoBadge.color,
                  }}
                >
                  {metodoBadge.label}
                </span>
                <span
                  style={{
                    display: 'inline-block',
                    padding: '0.25rem 0.75rem',
                    borderRadius: '12px',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    background: 'var(--bg-secondary, #f0f0f0)',
                    color: estadoVisual.cor,
                  }}
                >
                  {estadoVisual.tag}: {estadoVisual.titulo}
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            CTA REDISTRIBUIR SOBRA (disponível com ou sem viabilidade)
            ============================================================ */}
        {podeRedistribuirSobra && (
          <div className="surplus-cta-card">
            <div>
              <h4>
                {resultado.viavel
                  ? 'Redistribuir a sobra de tecido'
                  : 'Reaproveitar saldo restante'}
              </h4>
              <p>
                {resultado.viavel
                  ? <>A distribuição base deixou <strong>{resultado.kg_sobrando.toFixed(2)} kg</strong> disponíveis.</>
                  : <>Mesmo após a redistribuição proporcional, restaram <strong>{resultado.kg_sobrando.toFixed(2)} kg</strong> de tecido.</>}
                {estimativaPecasSobra != null && estimativaPecasSobra > 0 && (
                  <>
                    {' '}Pela média ponderada atual, isso equivale a cerca de <strong>{estimativaPecasSobra}</strong> peças extras,
                    preservando o mix original da demanda.
                  </>
                )}
              </p>
              <small>
                {resultado.viavel
                  ? 'Ao redistribuir, o sistema calcula uma segunda variante completa e salva ambas no histórico.'
                  : 'O sistema tentará produzir peças adicionais com o saldo, usando a mesma proporção de tamanhos.'}
              </small>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleRedistribuirSobra}
              disabled={isRedistributingSurplus}
            >
              {isRedistributingSurplus ? 'Redistribuindo...' : resultado.viavel ? 'Redistribuir Sobra' : 'Reaproveitar Saldo'}
            </button>
          </div>
        )}

        {/* ============================================================
            TABS DE VARIANTES (substitui o carrossel)
            ============================================================ */}
        {variantes.length > 1 && (
          <div className="variant-tabs" style={{ display: 'flex', gap: '0', borderBottom: '2px solid var(--border-color, #dee2e6)', marginBottom: '1.5rem' }}>
            {variantes.map((variante, index) => (
              <button
                key={`${variante.variant_kind}-${index}`}
                type="button"
                onClick={() => setActiveVariantIndex(index)}
                style={{
                  padding: '0.75rem 1.25rem',
                  border: 'none',
                  borderBottom: index === indiceVarianteAtiva ? '3px solid var(--primary-color, #ff8a65)' : '3px solid transparent',
                  background: index === indiceVarianteAtiva ? 'var(--bg-secondary, #f8f9fa)' : 'transparent',
                  fontWeight: index === indiceVarianteAtiva ? 700 : 400,
                  color: index === indiceVarianteAtiva ? 'var(--text-primary, #212529)' : 'var(--text-secondary, #6c757d)',
                  cursor: 'pointer',
                  fontSize: '0.9rem',
                  transition: 'all 0.2s',
                }}
              >
                {variante.title}
                <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 400, color: 'var(--text-secondary, #6c757d)' }}>
                  {Object.values(variante.producao_plano_corte).reduce((s, v) => s + v, 0)} peças no plano · {variante.kg_gasto.toFixed(2)} kg
                </span>
              </button>
            ))}
          </div>
        )}

        {/* ============================================================
            BLOCO 2 — HEADER + VIABILIDADE DA VARIANTE ATIVA
            ============================================================ */}
        {variantes.length > 1 && (
          <div className="variant-header-card">
            <div>
              <h3>{varianteAtiva.title}</h3>
              {varianteAtiva.description && <p>{varianteAtiva.description}</p>}
            </div>
            <div className="variant-header-badges">
              <span className={`badge ${varianteAtiva.viavel ? 'badge-success' : 'badge-warning'}`}>
                {varianteAtiva.viavel ? 'Viável' : 'Ajustada'}
              </span>
              {varianteAtiva.variant_kind === 'surplus' && (
                <span className="badge badge-info">Sobra</span>
              )}
              <span
                className={`metodo-badge ${metodoBadge.className}`}
                style={{
                  padding: '0.2rem 0.6rem',
                  borderRadius: '12px',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  background: metodoBadge.background,
                  color: metodoBadge.color,
                }}
              >
                {metodoBadge.label}
              </span>
            </div>
          </div>
        )}

        {/* ============================================================
            BLOCO 3 — TABELA COMPARATIVA Demanda vs Produção
            ============================================================ */}
        <div className="comparacao-producao-nova">
          <h4>{variantes.length > 1 ? 'Demanda vs Produção da Variante' : 'Demanda vs Produção'}</h4>
          <div className="tabela-wrapper">
            <table className="tabela-comparativa tabela-transposta">
              <thead>
                <tr>
                  <th className="col-metrica">Métrica</th>
                  {comparacaoItems.map((item) => (
                    <th key={item.tamanho} className="col-tamanho">
                      {item.tamanho}
                    </th>
                  ))}
                  <th className="col-total">Total</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="col-metrica"><strong>Desejado</strong></td>
                  {comparacaoItems.map((item) => (
                    <td key={item.tamanho} className="col-valor">{item.demandado}</td>
                  ))}
                  <td className="col-total"><strong>{totalDemandado}</strong></td>
                </tr>
                <tr>
                  <td className="col-metrica"><strong>Mix %</strong></td>
                  {comparacaoItems.map((item) => (
                    <td key={item.tamanho} className="col-valor">{item.percentualMix.toFixed(1)}%</td>
                  ))}
                  <td className="col-total"><strong>100%</strong></td>
                </tr>
                <tr className={comparacaoItems.some(item => !item.possivelAtende) ? 'row-nao-atendido' : ''}>
                  <td className="col-metrica"><strong>Possível</strong></td>
                  {comparacaoItems.map((item) => (
                    <td
                      key={item.tamanho}
                      className={`col-valor ${!item.possivelAtende ? 'valor-reduzido' : 'valor-ok'}`}
                    >
                      {item.possivel}
                      {!item.possivelAtende && (
                        <span className="reducao-icon" title="Quantidade reduzida por falta de tecido">⚠️</span>
                      )}
                    </td>
                  ))}
                  <td className={`col-total ${totalPossivel < totalDemandado ? 'valor-reduzido' : 'valor-ok'}`}>
                    <strong>{totalPossivel}</strong>
                  </td>
                </tr>
                <tr className={comparacaoItems.some(item => !item.planoAtende) ? 'row-nao-atendido' : ''}>
                  <td className="col-metrica"><strong>Plano de corte</strong></td>
                  {comparacaoItems.map((item) => (
                    <td
                      key={item.tamanho}
                      className={`col-valor ${!item.planoAtende ? 'valor-reduzido' : 'valor-ok'}`}
                    >
                      {item.planoCorte}
                      {!item.planoAtende && (
                        <span className="reducao-icon" title="Produção real do plano abaixo do desejado">⚠️</span>
                      )}
                    </td>
                  ))}
                  <td className={`col-total ${totalPlanoCorte < totalDemandado ? 'valor-reduzido' : 'valor-ok'}`}>
                    <strong>{totalPlanoCorte}</strong>
                  </td>
                </tr>
                <tr>
                  <td className="col-metrica"><strong>Diferença</strong></td>
                  {comparacaoItems.map((item) => (
                    <td
                      key={item.tamanho}
                      className={`col-valor ${item.diferenca < 0 ? 'diferenca-negativa' : 'diferenca-positiva'}`}
                    >
                      {item.diferenca > 0 && '+'}{item.diferenca}
                    </td>
                  ))}
                  <td className={`col-total ${(totalPlanoCorte - totalDemandado) < 0 ? 'diferenca-negativa' : 'diferenca-positiva'}`}>
                    <strong>
                      {totalPlanoCorte - totalDemandado > 0 && '+'}
                      {totalPlanoCorte - totalDemandado}
                    </strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {!varianteAtiva.viavel && (
            <div className="alerta-redistribuicao">
              <div className="alerta-icon">⚠️</div>
              <div className="alerta-content">
                <strong>Redistribuição Proporcional Aplicada</strong>
                <p>
                  O sistema manteve o mix original na linha "Possível" e a linha "Plano de corte"
                  mostra a produção real que cabe no tecido disponível.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* ============================================================
            BLOCO 4 — RESUMO DE CONSUMO (indicadores-chave)
            ============================================================ */}
        <div className="resumo-consumo">
          <h4>Resumo de Consumo</h4>
          <div className="resumo-grid">
            <div className="resumo-item">
              <span className="resumo-label">Kg Disponível Inicial:</span>
              <span className="resumo-value">{varianteAtiva.kg_disponivel_inicial.toFixed(2)} kg</span>
            </div>
            {taraCalculada > 0 && (
              <div className="resumo-item">
                <span className="resumo-label">Tara ({parseInt(rollQuantity || '0')} rolos):</span>
                <span className="resumo-value">{taraCalculada.toFixed(2)} kg</span>
              </div>
            )}
            <div className="resumo-item">
              <span className="resumo-label">Kg Ajustado (após tara):</span>
              <span className="resumo-value">{varianteAtiva.kg_ajustado.toFixed(2)} kg</span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Kg Gasto:</span>
              <span className="resumo-value highlight">{varianteAtiva.kg_gasto.toFixed(2)} kg</span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Kg Sobrando:</span>
              <span className="resumo-value">{varianteAtiva.kg_sobrando.toFixed(2)} kg</span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Chapas:</span>
              <span className="resumo-value">
                {varianteAtiva.total_chapas}
                {varianteAtiva.plano_corte_aproximado && <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}> (aprox.)</span>}
              </span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Utilização:</span>
              <span className={`resumo-value ${isApertado ? 'text-warning' : ''}`}>
                {percentualUtilizado}%
                {isApertado && ' ⚠'}
              </span>
            </div>
            {varianteAtiva.gramatura_peca_real != null && (
              <div className="resumo-item resumo-item-destaque">
                <span className="resumo-label">Média ponderada (produção):</span>
                <span className="resumo-value">
                  {varianteAtiva.gramatura_peca_real.toFixed(1)} g/peça
                </span>
              </div>
            )}
            {varianteAtiva.pecas_possiveis_media != null && (
              <div className="resumo-item">
                <span className="resumo-label">Máx. peças pela média inicial:</span>
                <span className="resumo-value">
                  {varianteAtiva.pecas_possiveis_media.toLocaleString('pt-BR')} peças
                  {varianteAtiva.gramatura_peca_inicial && (
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginLeft: '6px' }}>
                      ({varianteAtiva.gramatura_peca_inicial}g/peça)
                    </span>
                  )}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* ============================================================
            BLOCO 5 — CONSUMO REAL DO PLANO
            ============================================================ */}
        {exibeConsumoReal && (
          <div className="consumo-real-section">
            <h4>Consumo Real do Plano</h4>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              O cálculo final foi fechado por consumo de folha.
            </p>
            <div className="resumo-grid consumo-real-dupla-grid">
              <div className="resumo-item resumo-item-destaque">
                <span className="resumo-label">Consumo Total Real:</span>
                <span className="resumo-value highlight">{varianteAtiva.consumo_total_real!.toFixed(2)} kg</span>
              </div>
              {varianteAtiva.media_real_gramatura != null && (
                <div className="resumo-item resumo-item-destaque">
                  <span className="resumo-label">Média Real (ponderada):</span>
                  <span className="resumo-value">{varianteAtiva.media_real_gramatura.toFixed(1)} g/peça</span>
                </div>
              )}
              <div className="resumo-item">
                <span className="resumo-label">Método:</span>
                <span className="resumo-value">Consumo por folha</span>
              </div>
            </div>
          </div>
        )}

        {/* ============================================================
            BLOCO 6 — PLANO DE CORTE (colapsável)
            ============================================================ */}
        <div className="riscos-detalhes">
          <button
            type="button"
            className="section-toggle"
            onClick={() => toggleSection('planoCorte')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: '0.5rem 0',
              width: '100%',
              textAlign: 'left',
            }}
          >
            <span style={{ transition: 'transform 0.2s', transform: collapsedSections.planoCorte ? 'rotate(-90deg)' : 'rotate(0deg)' }}>▼</span>
            <h4 style={{ margin: 0 }}>Plano de Corte — Riscos Utilizados ({varianteAtiva.riscos_utilizados.length})</h4>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginLeft: 'auto' }}>
              {collapsedSections.planoCorte ? 'Expandir' : 'Recolher'}
            </span>
          </button>
          {!collapsedSections.planoCorte && (
            <>
              <p className="riscos-ordem-info">
                Ordem de processamento: páginas duplas primeiro (maior tamanho), depois simples (maior tamanho)
              </p>
              <div className="riscos-detalhes-grid">
                {varianteAtiva.riscos_utilizados.map((risco, index) => (
                  <div key={index} className="risco-card risco-card-simplificado">
                    <div className="risco-card-header-simples">
                      <span className="risco-numero">{index + 1}.</span>
                      <span className="risco-pagina-simples">Página {risco.numero_pagina}</span>
                      {risco.eh_distribuicao_dupla && (
                        <span className="risco-badge-dupla-simples">Dupla</span>
                      )}
                    </div>

                    <table className="risco-tabela-simples">
                      <thead>
                        <tr>
                          <th>Tamanho</th>
                          <th>Peças/Chapa</th>
                          <th>Produzidas</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.entries(risco.distribuicao_produzida)
                          .sort(([a], [b]) => parseInt(a) - parseInt(b))
                          .map(([tamanho, quantidade]) => (
                            <tr key={tamanho}>
                              <td className="tam-destaque">{tamanho}</td>
                              <td>{risco.tamanhos_na_pagina[tamanho] || '—'}x</td>
                              <td className="pecas-destaque">{quantidade}</td>
                            </tr>
                          ))}
                      </tbody>
                    </table>

                    <div className="risco-resumo-simples">
                      <div className="resumo-stat">
                        <span className="stat-label">Chapas</span>
                        <span className="stat-valor">{risco.quantidade_chapas}</span>
                      </div>
                      <div className="resumo-stat">
                        <span className="stat-label">Kg Utilizado</span>
                        <span className="stat-valor">{risco.kg_utilizado.toFixed(2)}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* ============================================================
            BOTÕES DE AÇÃO
            ============================================================ */}
        <div className="button-group">
          <button
            onClick={handleSalvarDistribuicao}
            disabled={isSaving}
            className="btn btn-success"
          >
            {isSaving ? (
              <>
                <span className="spinner-small"></span>
                Salvando...
              </>
            ) : (
              resultado.has_surplus_variant ? '💾 Salvar Distribuições' : '💾 Salvar Distribuição'
            )}
          </button>
          <button onClick={handleNovoCalculo} className="btn btn-primary">
            Novo Cálculo
          </button>
        </div>
      </div>
    )
  }

  // ============================================
  // RENDER PRINCIPAL
  // ============================================

  return (
    <div className="distribuicao-container">
      <div className="distribuicao-header">
        <div className="header-content">
          <h1>📦 Distribuição de Tecido</h1>
          <p className="subtitle">
            Calcule se há tecido suficiente e otimize a distribuição para produção
          </p>
        </div>
        <button
          className="btn-help"
          onClick={() => setShowHelp(true)}
          title="Abrir guia de ajuda"
        >
          ❓ Ajuda
        </button>
      </div>

      {/* Indicador de Progresso */}
      <div className="progress-indicator">
        <div className={`step ${currentStep === 'selecao-risco' ? 'active' : 'completed'}`}>
          <div className="step-number">1</div>
          <div className="step-label">Seleção</div>
        </div>
        <div className="progress-line">
          <div
            className={`progress-fill ${
              currentStep === 'entrada-dados' || currentStep === 'resultado' ? 'active' : ''
            }`}
          ></div>
        </div>
        <div
          className={`step ${
            currentStep === 'entrada-dados'
              ? 'active'
              : currentStep === 'resultado'
              ? 'completed'
              : ''
          }`}
        >
          <div className="step-number">2</div>
          <div className="step-label">Demanda</div>
        </div>
        <div className="progress-line">
          <div className={`progress-fill ${currentStep === 'resultado' ? 'active' : ''}`}></div>
        </div>
        <div className={`step ${currentStep === 'resultado' ? 'active' : ''}`}>
          <div className="step-number">3</div>
          <div className="step-label">Resultado</div>
        </div>
      </div>

      {/* Mensagem de Sucesso */}
      {successMessage && (
        <div className="success-message fade-in">
          {successMessage}
        </div>
      )}

      {/* Mensagem de Erro */}
      {errorMessage && (
        <div className="error-message shake">
          <strong>⚠️ Erro:</strong> {errorMessage}
        </div>
      )}

      {/* Renderizar Etapa Atual */}
      {currentStep === 'selecao-risco' && renderEtapa1()}
      {currentStep === 'entrada-dados' && renderEtapa2()}
      {currentStep === 'resultado' && renderEtapa3()}

      {/* Modal de Ajuda */}
      {renderModalAjuda()}
    </div>
  )
}

export default Distribuicao
