import React, { useEffect, useState } from 'react'
import { useDebrumCalculo } from './hooks/useDebrumCalculo'
import { FormCalculo } from './components/FormCalculo'
import { HistoricoDebrum } from './components/HistoricoDebrum'
import '../../styles/components/Debrum.css'

type Tab = 'calcular' | 'historico'

export function Debrum(): React.JSX.Element {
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

  useEffect(() => {
    if (activeTab === 'historico') {
      carregarHistorico()
    }
  }, [activeTab, carregarHistorico])

  return (
    <div className="debrum-container">
      <div className="debrum-header">
        <div className="header-content">
          <h1>Debrum / Viés</h1>
          <p className="subtitle">
            Calcule placas, consumo e peso técnico do viés.
          </p>
        </div>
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
