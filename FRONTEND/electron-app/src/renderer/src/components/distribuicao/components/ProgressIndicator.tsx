import React from 'react'
import type { DistribuicaoStep } from '../../../types/distribuicao.types'

interface ProgressIndicatorProps {
  currentStep: DistribuicaoStep
}

export function ProgressIndicator({ currentStep }: ProgressIndicatorProps): React.JSX.Element {
  return (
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
  )
}
