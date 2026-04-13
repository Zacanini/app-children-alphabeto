import React from 'react'
import { useDistribuicao } from '../../contexts/DistribuicaoContext'
import { MessageBanner, ProgressIndicator, ModalAjuda, Etapa1Selecao, Etapa2Demanda, Etapa3Resultado } from './components'
import '../../styles/components/Distribuicao.css'

function Distribuicao(): React.JSX.Element {
  const {
    currentStep,
    errorMessage,
    successMessage,
    showHelp, setShowHelp,
  } = useDistribuicao()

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

      <ProgressIndicator currentStep={currentStep} />

      <MessageBanner successMessage={successMessage} errorMessage={errorMessage} />

      {currentStep === 'selecao-risco' && <Etapa1Selecao />}
      {currentStep === 'entrada-dados' && <Etapa2Demanda />}
      {currentStep === 'resultado' && <Etapa3Resultado />}

      <ModalAjuda showHelp={showHelp} onClose={() => setShowHelp(false)} />
    </div>
  )
}

export default Distribuicao
