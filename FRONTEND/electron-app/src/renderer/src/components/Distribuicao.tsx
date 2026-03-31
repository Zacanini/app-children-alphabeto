/**
 * Wizard de 3 etapas para Distribuição de Tecido
 * 
 * Etapas:
 * 1. Seleção do risco de corte + entrada de kg disponível
 * 2. Entrada da demanda por tamanho
 * 3. Resultado do cálculo com visualização detalhada
 */

import React, { useState, useEffect, useMemo, useCallback } from 'react'
import distribuicaoService from '../services/distribuicao.service'
import type {
  RiscoCorteOption,
  DistribuicaoRequest,
  DistribuicaoResponse,
  DistribuicaoVariante,
  DistribuicaoStep,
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
  // Estado do wizard
  const [currentStep, setCurrentStep] = useState<DistribuicaoStep>('selecao-risco')
  
  // Dados do formulário
  const [riscosDisponiveis, setRiscosDisponiveis] = useState<RiscoCorteOption[]>([])
  const [riscoSelecionado, setRiscoSelecionado] = useState<RiscoCorteOption | null>(null)
  const [kgDisponivel, setKgDisponivel] = useState<string>('')
  const [rollQuantity, setRollQuantity] = useState<string>('1')
  const [demandaTamanhos, setDemandaTamanhos] = useState<Record<string, string>>({})
  const [tamanhos, setTamanhos] = useState<string[]>([])
  
  // Resultado e estados
  const [resultado, setResultado] = useState<DistribuicaoResponse | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isCalculating, setIsCalculating] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')
  const [showHelp, setShowHelp] = useState(false)
  const [kgTouched, setKgTouched] = useState(false)
  const [rollTouched, setRollTouched] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')
  const [isRedistributingSurplus, setIsRedistributingSurplus] = useState(false)
  const [activeVariantIndex, setActiveVariantIndex] = useState(0)

  // Carregar riscos ao montar componente
  useEffect(() => {
    carregarRiscos()
  }, [])

  // Carregar tamanhos quando selecionar risco
  useEffect(() => {
    if (riscoSelecionado) {
      carregarTamanhosDoRisco()
    }
    return undefined
  }, [riscoSelecionado])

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

  const carregarTamanhosDoRisco = async (): Promise<void> => {
    if (!riscoSelecionado) return
    
    try {
      const detalhes = await distribuicaoService.buscarRiscoCorteDetalhes(riscoSelecionado.id)
      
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
      setErrorMessage(error instanceof Error ? error.message : 'Erro ao carregar tamanhos do risco')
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
    setCurrentStep('selecao-risco')
    setRiscoSelecionado(null)
    setKgDisponivel('')
    setRollQuantity('1')
    setDemandaTamanhos({})
    setTamanhos([])
    setResultado(null)
    setErrorMessage('')
    setSuccessMessage('')
    setKgTouched(false)
    setRollTouched(false)
    setIsRedistributingSurplus(false)
    setActiveVariantIndex(0)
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
      setSuccessMessage('✅ Distribuição salva com sucesso!')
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

  const handleSelecionarRisco = (riscoId: number): void => {
    const risco = riscosDisponiveis.find((r) => r.id === riscoId)
    setRiscoSelecionado(risco || null)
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
            <label htmlFor="risco-select" className="form-label-required">
              Selecione o Risco de Corte:
              <span className="tooltip-icon" title="Escolha o risco que será utilizado na produção">
                ℹ️
              </span>
            </label>
            <select
              id="risco-select"
              value={riscoSelecionado?.id || ''}
              onChange={(e) => handleSelecionarRisco(parseInt(e.target.value))}
              className="form-control"
            >
              <option value="">-- Selecione um risco --</option>
              {riscosDisponiveis.map((risco) => (
                <option key={risco.id} value={risco.id}>
                  {risco.nome} - {risco.gramatura_metro}g/m - {risco.paginas_count} páginas
                  {risco.tem_distribuicao_dupla && ' ⭐'}
                </option>
              ))}
            </select>
            <small className="form-hint">
              ⭐ = Possui distribuição dupla (mais eficiente)
            </small>
          </div>

          {/* Info do risco selecionado */}
          {riscoSelecionado && (
            <div className="risco-info slide-down">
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
                id="kg-input"
                type="text"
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

          {/* Preview considerando apenas tara por rolo (sem perda fixa) */}
          {riscoSelecionado && kgValidation.isValid && rollValidation.isValid && parseFloat(kgDisponivel) > 0 && (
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
        const produzido = varianteAtiva.distribuicao_final[tamanho] || 0
        const percentualMix = totalDemandado > 0 ? (demandado / totalDemandado) * 100 : 0
        const diferenca = produzido - demandado
        const atendido = produzido >= demandado

        return {
          tamanho,
          demandado,
          produzido,
          percentualMix,
          diferenca,
          atendido
        }
      })

    const totalProduzido = Object.values(varianteAtiva.distribuicao_final).reduce((sum, q) => sum + q, 0)
    const metodoBadge = (() => {
      if (varianteAtiva.metodo_calculo === 'gramatura_real') {
        return {
          className: 'metodo-real',
          background: 'var(--success-bg, #d4edda)',
          color: 'var(--success, #28a745)',
          label: '✓ Cálculo por Gramatura Real'
        }
      }

      if (varianteAtiva.metodo_calculo === 'consumo_folha') {
        return {
          className: 'metodo-folha',
          background: 'rgba(255, 138, 101, 0.14)',
          color: 'var(--primary-color, #ff8a65)',
          label: 'Cálculo por Consumo de Folha'
        }
      }

      return {
        className: 'metodo-media',
        background: 'var(--info-bg, #e2e8f0)',
        color: 'var(--text-secondary, #6c757d)',
        label: 'Cálculo por Média Global'
      }
    })()
    const exibeConsumoPorTamanho = !varianteAtiva.tem_pagina_dupla && varianteAtiva.consumo_real_por_tamanho && varianteAtiva.consumo_total_real != null
    const exibeResumoPorFolha = !!varianteAtiva.tem_pagina_dupla && varianteAtiva.consumo_total_real != null
    const podeRedistribuirSobra = resultado.viavel && resultado.kg_sobrando > 0 && !resultado.has_surplus_variant
    const mediaReferenciaSobra = resultado.media_real_gramatura ?? resultado.gramatura_peca_real
    const estimativaPecasSobra = mediaReferenciaSobra
      ? Math.floor((resultado.kg_sobrando * 1000) / mediaReferenciaSobra)
      : null

    return (
      <div className="distribuicao-etapa fade-in">
        <div className="etapa-header">
          <h2>Etapa 3: Resultado da Distribuição</h2>
          <p className="etapa-description">
            Análise completa do cálculo de distribuição de tecido
          </p>
        </div>

        {resultado.selected_strategy === 'base_plus_surplus' && (
          <div className="alert-info" style={{ marginBottom: '1rem' }}>
            <span>ℹ️</span>
            <div>
              <strong>Estratégia oficial: Base + Sobra</strong>
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.875rem' }}>
                Use o carrossel abaixo para alternar entre a distribuição inicial e a redistribuição da sobra.
              </p>
            </div>
          </div>
        )}

        {variantes.length > 1 && (
          <div className="variant-carousel">
            <button
              type="button"
              className="variant-carousel-nav"
              onClick={() => setActiveVariantIndex((indiceVarianteAtiva - 1 + variantes.length) % variantes.length)}
            >
              ←
            </button>
            <div className="variant-carousel-track">
              {variantes.map((variante, index) => (
                <button
                  key={`${variante.variant_kind}-${index}`}
                  type="button"
                  className={`variant-pill ${index === indiceVarianteAtiva ? 'active' : ''}`}
                  onClick={() => setActiveVariantIndex(index)}
                >
                  <span className="variant-pill-title">{variante.title}</span>
                  <span className="variant-pill-meta">{variante.kg_gasto.toFixed(2)} kg • {variante.total_chapas} chapas</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              className="variant-carousel-nav"
              onClick={() => setActiveVariantIndex((indiceVarianteAtiva + 1) % variantes.length)}
            >
              →
            </button>
          </div>
        )}

        <div className="variant-header-card">
          <div>
            <h3>{varianteAtiva.title}</h3>
            {varianteAtiva.description && <p>{varianteAtiva.description}</p>}
          </div>
          <div className="variant-header-badges">
            <span className={`badge ${varianteAtiva.viavel ? 'badge-success' : 'badge-warning'}`}>
              {varianteAtiva.viavel ? 'Variante Viável' : 'Variante Ajustada'}
            </span>
            {varianteAtiva.variant_kind === 'surplus' && (
              <span className="badge badge-info">Derivada da sobra</span>
            )}
          </div>
        </div>

        {/* Status de Viabilidade */}
        <div className={`viabilidade-status ${varianteAtiva.viavel ? 'viavel' : 'inviavel'}`}>
          <div className="status-icon">
            {varianteAtiva.viavel ? '✓' : '⚠'}
          </div>
          <div className="status-content">
            <h3>{varianteAtiva.viavel ? 'Tecido Suficiente' : 'Tecido Insuficiente para produção desejada'}</h3>
            <p>
              {varianteAtiva.viavel
                ? varianteAtiva.metodo_calculo === 'gramatura_real'
                  ? 'Tecido suficiente — verificado pelo cálculo real de consumo por tamanho.'
                  : varianteAtiva.metodo_calculo === 'consumo_folha'
                    ? 'Tecido suficiente — verificado pelo plano real de consumo por folha em todas as páginas do PDF.'
                  : 'Há tecido suficiente para produzir toda a demanda solicitada.'
                : varianteAtiva.metodo_calculo === 'consumo_folha'
                  ? 'A quantidade de tecido disponível não atende a demanda total no plano por folha. Foi aplicada redistribuição proporcional.'
                  : 'A quantidade de tecido disponível não atende a demanda total. Foi aplicada redistribuição proporcional.'}
            </p>
            {varianteAtiva.metodo_calculo && (
              <span
                className={`metodo-badge ${metodoBadge.className}`}
                style={{
                  display: 'inline-block',
                  marginTop: '0.5rem',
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
            )}
            {varianteAtiva.pecas_possiveis_media != null && (
              <p className="pecas-media-info">
                Pela gramatura média ({varianteAtiva.gramatura_peca_inicial ?? '—'}g/peça), seria possível produzir no máximo <strong>{varianteAtiva.pecas_possiveis_media.toLocaleString('pt-BR')} peças</strong> com o tecido disponível.
                {varianteAtiva.viavel && varianteAtiva.pecas_possiveis_media < totalProduzido && (
                  <span className="falso-negativo-nota">
                    {' '}
                    {varianteAtiva.metodo_calculo === 'consumo_folha'
                      ? 'A média indicaria escassez, mas o plano por folha confirmou que a demanda cabe.'
                      : 'A média indicaria escassez, mas o cálculo real confirmou que a demanda cabe.'}
                  </span>
                )}
              </p>
            )}
          </div>
        </div>

        {podeRedistribuirSobra && (
          <div className="surplus-cta-card">
            <div>
              <h4>Redistribuir a sobra de tecido</h4>
              <p>
                A distribuição base deixou {resultado.kg_sobrando.toFixed(2)} kg disponíveis.
                {estimativaPecasSobra != null && estimativaPecasSobra > 0 && (
                  <>
                    {' '}Pela média real atual, a sobra equivale a cerca de <strong>{estimativaPecasSobra}</strong> peças extras,
                    preservando o mix original da demanda.
                  </>
                )}
              </p>
              <small>
                Se você não redistribuir, o resultado atual já é mantido. Ao redistribuir, o sistema calcula uma segunda variante completa e salva ambas no histórico.
              </small>
            </div>
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleRedistribuirSobra}
              disabled={isRedistributingSurplus}
            >
              {isRedistributingSurplus ? 'Redistribuindo...' : 'Redistribuir Sobra'}
            </button>
          </div>
        )}

        {/* Tabela Comparativa TRANSPOSTA - Demanda vs Possível */}
        <div className="comparacao-producao-nova">
          <h4>Demanda vs Produção da Variante</h4>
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
                {/* Linha: Desejado */}
                <tr>
                  <td className="col-metrica"><strong>Desejado</strong></td>
                  {comparacaoItems.map((item) => (
                    <td key={item.tamanho} className="col-valor">
                      {item.demandado}
                    </td>
                  ))}
                  <td className="col-total"><strong>{totalDemandado}</strong></td>
                </tr>

                {/* Linha: Mix % */}
                <tr>
                  <td className="col-metrica"><strong>Mix %</strong></td>
                  {comparacaoItems.map((item) => (
                    <td key={item.tamanho} className="col-valor">
                      {item.percentualMix.toFixed(1)}%
                    </td>
                  ))}
                  <td className="col-total"><strong>100%</strong></td>
                </tr>

                {/* Linha: Possível */}
                <tr className={comparacaoItems.some(item => !item.atendido) ? 'row-nao-atendido' : ''}>
                  <td className="col-metrica"><strong>Possível</strong></td>
                  {comparacaoItems.map((item) => (
                    <td 
                      key={item.tamanho} 
                      className={`col-valor ${!item.atendido ? 'valor-reduzido' : 'valor-ok'}`}
                    >
                      {item.produzido}
                      {!item.atendido && (
                        <span className="reducao-icon" title="Quantidade reduzida por falta de tecido">
                          ⚠️
                        </span>
                      )}
                    </td>
                  ))}
                  <td className={`col-total ${totalProduzido < totalDemandado ? 'valor-reduzido' : 'valor-ok'}`}>
                    <strong>{totalProduzido}</strong>
                  </td>
                </tr>

                {/* Linha: Diferença */}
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
                  <td className={`col-total ${(totalProduzido - totalDemandado) < 0 ? 'diferenca-negativa' : 'diferenca-positiva'}`}>
                    <strong>
                      {totalProduzido - totalDemandado > 0 && '+'}
                      {totalProduzido - totalDemandado}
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
                  O sistema manteve o mix (proporção) original de tamanhos, 
                  reduzindo proporcionalmente as quantidades para caber no tecido disponível.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Resumo de Consumo */}
        <div className="resumo-consumo">
          <h4>Resumo de Consumo:</h4>
          {varianteAtiva.plano_corte_aproximado && (
            <div className="alert-info" style={{ marginBottom: '1rem' }}>
              <span>ℹ️</span>
              <div>
                <strong>Redistribuição Proporcional Aplicada</strong>
                <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.875rem' }}>
                  Os valores são baseados na quantidade possível de produzir com o tecido disponível, 
                  mantendo a proporção (mix) original de tamanhos.
                </p>
              </div>
            </div>
          )}
          <div className="resumo-grid">
            <div className="resumo-item">
              <span className="resumo-label">Kg Disponível Inicial:</span>
              <span className="resumo-value">{varianteAtiva.kg_disponivel_inicial.toFixed(2)} kg</span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Perda de Tecido:</span>
              <span className="resumo-value">{varianteAtiva.perda_tecido.toFixed(2)} kg</span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Kg Ajustado (após perda):</span>
              <span className="resumo-value">{varianteAtiva.kg_ajustado.toFixed(2)} kg</span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Kg Efetivamente Gasto:</span>
              <span className="resumo-value highlight">{varianteAtiva.kg_gasto.toFixed(2)} kg</span>
              {(() => {
                const somaKgRiscos = varianteAtiva.riscos_utilizados.reduce((soma, risco) => soma + risco.kg_utilizado, 0)
                const diferenca = Math.abs(varianteAtiva.kg_gasto - somaKgRiscos)
                const verificacao = diferenca < 0.01 ? '✓' : '⚠'
                return (
                  <span style={{ fontSize: '0.75rem', marginLeft: '8px', color: diferenca < 0.01 ? 'var(--success)' : 'var(--warning)' }}>
                    {verificacao} (soma riscos: {somaKgRiscos.toFixed(2)} kg)
                  </span>
                )
              })()}
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Kg Sobrando:</span>
              <span className="resumo-value">{varianteAtiva.kg_sobrando.toFixed(2)} kg</span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Total de Chapas:</span>
              <span className="resumo-value">
                {varianteAtiva.total_chapas}
                {varianteAtiva.plano_corte_aproximado && <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}> (aprox.)</span>}
              </span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Utilização:</span>
              <span className={`resumo-value ${isApertado ? 'text-warning' : ''}`}>
                {percentualUtilizado}%
                {isApertado && ' (Muito próximo do limite!)'}
              </span>
            </div>
            {varianteAtiva.pecas_possiveis_media != null && (
              <div className="resumo-item resumo-item-destaque">
                <span className="resumo-label">Máx. peças pela média:</span>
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

        {resultado.consolidado_final && varianteAtiva.variant_kind === 'surplus' && (
          <div className="resumo-consumo resumo-consumo-consolidado">
            <h4>Consolidado Final da Estratégia</h4>
            <div className="resumo-grid">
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
                <span className="resumo-label">Utilização Consolidada:</span>
                <span className="resumo-value">{resultado.consolidado_final.percentual_utilizacao_total.toFixed(2)}%</span>
              </div>
            </div>
          </div>
        )}

        {/* Tabela de Consumo Real por Tamanho */}
        {exibeConsumoPorTamanho && (() => {
          const sortedSizes = ordenarTamanhos(Object.keys(varianteAtiva.consumo_real_por_tamanho!))

          return (
            <div className="consumo-real-section">
              <h4>Consumo Real por Tamanho</h4>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                Cálculo baseado em: folhas necessárias × comprimento do risco × gramatura do tecido
              </p>
              <div className="tabela-wrapper">
                <table className="tabela-comparativa tabela-transposta">
                  <thead>
                    <tr>
                      <th className="col-metrica">Métrica</th>
                      {sortedSizes.map((tamanho) => (
                        <th key={tamanho} className="col-tamanho">{tamanho}</th>
                      ))}
                      <th className="col-total">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Linha: Peças */}
                    <tr>
                      <td className="col-metrica"><strong>Peças</strong></td>
                      {sortedSizes.map((tamanho) => (
                        <td key={tamanho} className="col-valor">
                          {varianteAtiva.distribuicao_final[tamanho] || 0}
                        </td>
                      ))}
                      <td className="col-total">
                        <strong>{Object.values(varianteAtiva.distribuicao_final).reduce((s, v) => s + v, 0)}</strong>
                      </td>
                    </tr>
                    {/* Linha: Gramatura Real (g/peça) */}
                    {varianteAtiva.gramatura_real_por_tamanho && (
                      <tr>
                        <td className="col-metrica"><strong>Gram. Real (g/peça)</strong></td>
                        {sortedSizes.map((tamanho) => (
                          <td key={tamanho} className="col-valor col-gramatura-real">
                            {varianteAtiva.gramatura_real_por_tamanho![tamanho] != null
                              ? varianteAtiva.gramatura_real_por_tamanho![tamanho].toFixed(1)
                              : '—'}
                          </td>
                        ))}
                        <td className="col-total">
                          <strong>
                            {(() => {
                              const vals = Object.values(varianteAtiva.gramatura_real_por_tamanho!)
                              return vals.length > 0
                                ? (vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(1)
                                : '—'
                            })()}
                          </strong>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginLeft: '4px' }}>média</span>
                        </td>
                      </tr>
                    )}
                    {/* Linha: Consumo (kg) */}
                    <tr>
                      <td className="col-metrica"><strong>Consumo (kg)</strong></td>
                      {sortedSizes.map((tamanho) => (
                        <td key={tamanho} className="col-valor">
                          {varianteAtiva.consumo_real_por_tamanho![tamanho].toFixed(2)}
                        </td>
                      ))}
                      <td className="col-total">
                        <strong>{varianteAtiva.consumo_total_real!.toFixed(2)} kg</strong>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Indicador de sobra */}
              {varianteAtiva.viavel && varianteAtiva.consumo_total_real! < varianteAtiva.kg_ajustado && (
                <div className="sobra-indicador">
                  Sobram {(varianteAtiva.kg_ajustado - varianteAtiva.consumo_total_real!).toFixed(2)} kg de tecido
                  (consumo real: {varianteAtiva.consumo_total_real!.toFixed(2)} kg de {varianteAtiva.kg_ajustado.toFixed(2)} kg disponíveis)
                </div>
              )}
              {varianteAtiva.media_real_gramatura && (
                <div className="media-real-info">
                  Média real: <strong>{varianteAtiva.media_real_gramatura.toFixed(1)} g/peça</strong>
                  {' '}(calculada pelo consumo real das folhas)
                </div>
              )}
            </div>
          )
        })()}

        {/* Resumo do Consumo por Folha */}
        {exibeResumoPorFolha && (
          <div className="consumo-real-section">
            <h4>Consumo Real do Plano</h4>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
              Como o PDF possui ao menos uma página dupla, todo o cálculo final foi fechado por folha. Não há gramatura real por tamanho neste cenário.
            </p>
            <div className="resumo-grid consumo-real-dupla-grid">
              <div className="resumo-item resumo-item-destaque">
                <span className="resumo-label">Consumo Total Real:</span>
                <span className="resumo-value highlight">{varianteAtiva.consumo_total_real!.toFixed(2)} kg</span>
              </div>
              {varianteAtiva.media_real_gramatura != null && (
                <div className="resumo-item resumo-item-destaque">
                  <span className="resumo-label">Média Real Final:</span>
                  <span className="resumo-value">{varianteAtiva.media_real_gramatura.toFixed(1)} g/peça</span>
                </div>
              )}
              <div className="resumo-item">
                <span className="resumo-label">Método Aplicado:</span>
                <span className="resumo-value">Consumo por folha</span>
              </div>
            </div>
          </div>
        )}

        {/* Detalhes dos Riscos Utilizados */}
        <div className="riscos-detalhes">
          <h4>Plano de Corte - Riscos Utilizados</h4>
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
                      {!varianteAtiva.tem_pagina_dupla && <th>Gram. Real</th>}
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
                          {!varianteAtiva.tem_pagina_dupla && (
                            <td className="gram-destaque">
                              {risco.gramatura_por_tamanho_pagina?.[tamanho]?.toFixed(1) ?? risco.gramatura_real.toFixed(1)} g
                            </td>
                          )}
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
        </div>

        {/* Botões */}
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
