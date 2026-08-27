import React, { useEffect, useState } from 'react'
import { ALTURA_PLACA_PADRAO_M, useDebrumCalculo } from './hooks/useDebrumCalculo'
import { FormCalculo } from './components/FormCalculo'
import { HistoricoDebrum } from './components/HistoricoDebrum'
import '../../styles/components/Debrum.css'

type Tab = 'calcular' | 'historico'
export type DebrumModo = 'debrum' | 'vies'

export function Debrum(): React.JSX.Element {
  const [modo, setModo] = useState<DebrumModo>('debrum')
  const [activeTab, setActiveTab] = useState<Tab>('calcular')
  const {
    input,
    resultado,
    historico,
    riscosDisponiveis,
    distribuicoesDisponiveis,
    riscoSelecionado,
    distribuicaoSelecionada,
    producaoRealDistribuicaoSelecionada,
    riscoSelecionadoResumo,
    isRiskPickerOpen,
    setIsRiskPickerOpen,
    riskSearch,
    setRiskSearch,
    riskPickerRef,
    riscosFiltrados,
    selecionarRisco,
    isDistributionPickerOpen,
    setIsDistributionPickerOpen,
    distributionSearch,
    setDistributionSearch,
    distributionPickerRef,
    distribuicoesDoRiscoSelecionado,
    distribuicoesFiltradas,
    selecionarDistribuicao,
    isSaving,
    isLoadingHistorico,
    isLoadingLinks,
    errorMsg,
    successMsg,
    setInput,
    handleSalvar,
    handleDeletar,
    carregarHistorico,
  } = useDebrumCalculo()

  const trocarModo = (novoModo: DebrumModo): void => {
    if (novoModo === modo) return
    setModo(novoModo)
    // Cada modo entra pelo seu tipo padrao. A altura volta para 1,15 m porque
    // so o fio reto usa esse campo como largura do tecido — sair dele com
    // 1,60 m deixaria o campo (travado nos demais tipos) mostrando lixo.
    setInput({
      tipoDebrum: novoModo === 'vies' ? 'vies' : 'aberto',
      alturaPlacaM: ALTURA_PLACA_PADRAO_M
    })
  }

  useEffect(() => {
    if (activeTab === 'historico') {
      // O domínio Viés cobre os dois tipos de corte; o backend aceita a lista.
      carregarHistorico(modo === 'vies' ? { tipo_debrum: 'vies,fio_reto' } : undefined)
    }
  }, [activeTab, modo, carregarHistorico])

  return (
    <div className="debrum-container">
      <div className="debrum-header">
        <div className="header-content">
          <h1>Debrum / Viés</h1>
          <p className="subtitle">
            Calcule placas, consumo e peso técnico do debrum, do viés e do fio reto.
          </p>
        </div>
      </div>

      <div className="debrum-mode-tabs">
        <button
          type="button"
          className={`debrum-mode-tab ${modo === 'debrum' ? 'active' : ''}`}
          onClick={() => trocarModo('debrum')}
        >
          Debrum
        </button>
        <button
          type="button"
          className={`debrum-mode-tab ${modo === 'vies' ? 'active' : ''}`}
          onClick={() => trocarModo('vies')}
        >
          Viés
        </button>
      </div>

      <div className="debrum-tabs">
        <button
          type="button"
          className={`debrum-tab ${activeTab === 'calcular' ? 'active' : ''}`}
          onClick={() => setActiveTab('calcular')}
        >
          Calcular
        </button>
        <button
          type="button"
          className={`debrum-tab ${activeTab === 'historico' ? 'active' : ''}`}
          onClick={() => setActiveTab('historico')}
        >
          Histórico
        </button>
      </div>

      {errorMsg && (
        <div className="debrum-feedback debrum-feedback-error">{errorMsg}</div>
      )}

      {successMsg && (
        <div className="debrum-feedback debrum-feedback-success">{successMsg}</div>
      )}

      {activeTab === 'calcular' && (
        <div className="debrum-tab-content">
          <FormCalculo
            modo={modo}
            input={input}
            resultado={resultado}
            isSaving={isSaving}
            isLoadingLinks={isLoadingLinks}
            riskPicker={{
              riscosDisponiveis,
              riscoSelecionado,
              riscoSelecionadoResumo,
              isOpen: isRiskPickerOpen,
              setIsOpen: setIsRiskPickerOpen,
              search: riskSearch,
              setSearch: setRiskSearch,
              pickerRef: riskPickerRef,
              filtered: riscosFiltrados,
              onSelect: selecionarRisco,
            }}
            distributionPicker={{
              distribuicoesDisponiveis: distribuicoesDoRiscoSelecionado,
              distribuicaoSelecionada,
              producaoRealTotal: producaoRealDistribuicaoSelecionada,
              isOpen: isDistributionPickerOpen,
              setIsOpen: setIsDistributionPickerOpen,
              search: distributionSearch,
              setSearch: setDistributionSearch,
              pickerRef: distributionPickerRef,
              filtered: distribuicoesFiltradas,
              onSelect: selecionarDistribuicao,
            }}
            onChangeInput={setInput}
            onSalvar={handleSalvar}
          />
        </div>
      )}

      {activeTab === 'historico' && (
        <div className="debrum-tab-content">
          <HistoricoDebrum
            modo={modo}
            historico={historico}
            isLoading={isLoadingHistorico}
            riscosDisponiveis={riscosDisponiveis}
            distribuicoesDisponiveis={distribuicoesDisponiveis}
            onDeletar={handleDeletar}
            onBuscar={carregarHistorico}
          />
        </div>
      )}
    </div>
  )
}

export default Debrum
