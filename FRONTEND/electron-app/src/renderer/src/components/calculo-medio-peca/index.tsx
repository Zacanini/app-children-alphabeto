import React, { useState, useEffect } from 'react'
import { useRiscoCorte } from '../../contexts/RiscoCorteContext'
import { usePdfUpload, useGramatura, useCalculo } from './hooks'
import { MessageBanner, ProgressIndicator, Etapa1Upload, Etapa2Gramatura, Etapa3Revisao, Etapa4Resultado } from './components'
import '../../styles/components/CalculoMedioPeca.css'

function CalculoMedioPeca(): React.JSX.Element {
  const { currentStep } = useRiscoCorte()

  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  const gramaturaHook = useGramatura()
  const { gramaturaMode, gramaturasPorModelo, setGramaturaMode, setGramaturasPorModelo } = gramaturaHook

  const pdfUpload = usePdfUpload(setErrorMessage, setGramaturaMode, setGramaturasPorModelo)

  const calculoHook = useCalculo(
    pdfUpload.pdfBase64,
    gramaturaMode,
    gramaturasPorModelo,
    setErrorMessage,
    setSuccessMessage,
    pdfUpload.resetUploadState,
    gramaturaHook.resetGramaturaState,
    {
      paginasExcluidas: pdfUpload.paginasExcluidas,
      paginasOriginaisMantidas: pdfUpload.paginasOriginaisMantidas,
      totalPaginasOriginal: pdfUpload.totalPaginasOriginal
    }
  )

  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(''), 4000)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [successMessage])

  return (
    <div className="calculo-medio-peca">
      <div className="wizard-header">
        <h2>Cálculo de Peso Médio por Peça</h2>
        <ProgressIndicator currentStep={currentStep} />
      </div>

      <div className="wizard-content">
        <MessageBanner successMessage={successMessage} errorMessage={errorMessage} />

        {currentStep === 'upload' && <Etapa1Upload pdfUpload={pdfUpload} />}
        {currentStep === 'gramatura' && <Etapa2Gramatura gramaturaHook={gramaturaHook} />}
        {currentStep === 'revisao' && <Etapa3Revisao gramaturaHook={gramaturaHook} calculoHook={calculoHook} pdfUpload={pdfUpload} />}
        {currentStep === 'resultado' && <Etapa4Resultado gramaturaHook={gramaturaHook} calculoHook={calculoHook} />}
      </div>
    </div>
  )
}

export default CalculoMedioPeca
