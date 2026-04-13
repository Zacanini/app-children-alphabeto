import React from 'react'

type WizardStep = 'upload' | 'gramatura' | 'revisao' | 'resultado'

interface ProgressIndicatorProps {
  currentStep: WizardStep
}

export function ProgressIndicator({ currentStep }: ProgressIndicatorProps): React.JSX.Element {
  return (
    <div className="wizard-progress">
      <div className={`step ${currentStep === 'upload' ? 'active' : ''} ${['gramatura', 'revisao', 'resultado'].includes(currentStep) ? 'completed' : ''}`}>
        <div className="step-number">1</div>
        <div className="step-label">Upload PDF</div>
      </div>

      <div className="progress-line"></div>

      <div className={`step ${currentStep === 'gramatura' ? 'active' : ''} ${['revisao', 'resultado'].includes(currentStep) ? 'completed' : ''}`}>
        <div className="step-number">2</div>
        <div className="step-label">Gramatura</div>
      </div>

      <div className="progress-line"></div>

      <div className={`step ${currentStep === 'revisao' ? 'active' : ''} ${currentStep === 'resultado' ? 'completed' : ''}`}>
        <div className="step-number">3</div>
        <div className="step-label">Revisão</div>
      </div>

      <div className="progress-line"></div>

      <div className={`step ${currentStep === 'resultado' ? 'active' : ''}`}>
        <div className="step-number">4</div>
        <div className="step-label">Resultado</div>
      </div>
    </div>
  )
}
