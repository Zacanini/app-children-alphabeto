import React from 'react'
import { useRiscoCorte } from '../../../contexts/RiscoCorteContext'
import { useGramatura, useCalculo, usePdfUpload } from '../hooks'
import { calcularTotalPecas } from '../utils'

interface Etapa3RevisaoProps {
  gramaturaHook: ReturnType<typeof useGramatura>
  calculoHook: ReturnType<typeof useCalculo>
  pdfUpload: ReturnType<typeof usePdfUpload>
}

export function Etapa3Revisao({ gramaturaHook, calculoHook, pdfUpload }: Etapa3RevisaoProps): React.JSX.Element {
  const {
    gramatura,
    goToPreviousStep,
    medidasPorPagina,
    nomeArquivo,
    distribuicaoTamanhos
  } = useRiscoCorte()

  const {
    gramaturaMode,
    gramaturasPorModelo,
    temMultiplosModelos,
    modelosDetectados,
    modeloSelecionado,
    setModeloSelecionado,
    medidasPorModelo
  } = gramaturaHook

  const { isCalculating, handleConfirmarRevisao } = calculoHook
  const { totalPaginasOriginal, paginasExcluidas, paginasOriginaisMantidas } = pdfUpload

  return (
    <div className="step-content">
      <h3>3. Revise os dados antes de calcular</h3>

      {temMultiplosModelos && modelosDetectados.length > 0 && (
        <div className="multiplos-modelos-banner">
          <div className="banner-icon">📦</div>
          <div className="banner-content">
            <strong>{modelosDetectados.length} modelos detectados</strong>
            <p>O PDF contém peças de diferentes modelos. Serão calculados pesos médios separados para cada um.</p>
          </div>
        </div>
      )}

      <div className="revisao-summary">
        <div className="summary-card">
          <h4>Informações Gerais</h4>
          <p><strong>Arquivo:</strong> {nomeArquivo}</p>
          {temMultiplosModelos && gramaturaMode === 'different' ? (
            <div className="gramatura-resumo-modelos">
              <strong>Gramatura por referência:</strong>
              {modelosDetectados.map(m => (
                <p key={m.modelo_base} className="gramatura-resumo-item">
                  {m.modelo_base}: <strong>{gramaturasPorModelo[m.modelo_base] ?? '—'} g/m</strong>
                </p>
              ))}
            </div>
          ) : (
            <p><strong>Gramatura:</strong> {gramatura} g/m</p>
          )}
          <p><strong>Páginas:</strong> {medidasPorPagina.length}</p>
          {totalPaginasOriginal > 0 && (
            <p>
              <strong>PDF salvo:</strong> {paginasOriginaisMantidas.length || medidasPorPagina.length} de {totalPaginasOriginal} páginas
            </p>
          )}
          {paginasExcluidas.length > 0 && (
            <p><strong>Páginas removidas:</strong> {paginasExcluidas.join(', ')}</p>
          )}
          <p><strong>Total de peças:</strong> {calcularTotalPecas(medidasPorPagina)}</p>
        </div>

        {temMultiplosModelos && modelosDetectados.length > 0 ? (
          <div className="modelos-tabs-container">
            <div className="modelos-tabs">
              {modelosDetectados.map((modelo) => (
                <button
                  key={modelo.modelo_base}
                  className={`modelo-tab ${modeloSelecionado === modelo.modelo_base ? 'active' : ''}`}
                  onClick={() => setModeloSelecionado(modelo.modelo_base)}
                >
                  {modelo.modelo_base}
                  <span className="tab-badge">{modelo.quantidade_paginas} pág</span>
                </button>
              ))}
            </div>

            {modeloSelecionado && medidasPorModelo[modeloSelecionado] && (
              <div className="modelo-content">
                <div className="summary-card">
                  <h4>Modelo: {modeloSelecionado}</h4>
                  <p><strong>Páginas:</strong> {medidasPorModelo[modeloSelecionado].length}</p>
                  <p><strong>Total de peças:</strong> {calcularTotalPecas(medidasPorModelo[modeloSelecionado])}</p>
                  {gramaturaMode === 'different' && gramaturasPorModelo[modeloSelecionado] ? (
                    <p><strong>Gramatura:</strong> {gramaturasPorModelo[modeloSelecionado]} g/m</p>
                  ) : (
                    <p><strong>Gramatura:</strong> {gramatura} g/m</p>
                  )}
                </div>

                <div className="summary-card">
                  <h4>Medidas por Página</h4>
                  <div className="medidas-preview medidas-scrollable">
                    {medidasPorModelo[modeloSelecionado].map((medida) => (
                      <div key={medida.pagina} className="medida-item">
                        <span>Pág {medida.pagina}:</span>
                        <span>L={medida.LARGURA}cm</span>
                        <span>C={medida.COMPRIMENTO}cm</span>
                        {medida.grades && medida.grades.length > 0 ? (
                          medida.grades.map((grade, idx) => (
                            <span key={idx} className="grade-item">
                              T={grade.tamanho} P={grade.quantidade}
                            </span>
                          ))
                        ) : (
                          <>
                            <span>T={medida.T}</span>
                            <span>P={medida.P}</span>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="summary-card">
              <h4>Distribuição de Tamanhos</h4>
              <div className="tamanhos-grid">
                {distribuicaoTamanhos.map((dist) => (
                  <div key={dist.tamanho} className="tamanho-item">
                    <span className="tamanho-label">{dist.tamanho}</span>
                    <span className="tamanho-qtd">{dist.quantidade} peças</span>
                    <span className="tamanho-perc">({dist.percentual}%)</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="summary-card">
              <h4>Medidas por Página</h4>
              <div className="medidas-preview medidas-scrollable">
                {medidasPorPagina.map((medida) => (
                  <div key={medida.pagina} className="medida-item">
                    <span>Pág {medida.pagina}:</span>
                    <span>L={medida.LARGURA}cm</span>
                    <span>C={medida.COMPRIMENTO}cm</span>
                    {medida.grades && medida.grades.length > 0 ? (
                      medida.grades.map((grade, idx) => (
                        <span key={idx} className="grade-item">
                          T={grade.tamanho} P={grade.quantidade}
                        </span>
                      ))
                    ) : (
                      <>
                        <span>T={medida.T}</span>
                        <span>P={medida.P}</span>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>

      <div className="wizard-actions">
        <button onClick={goToPreviousStep} className="btn-secondary">
          Voltar
        </button>
        <button
          onClick={handleConfirmarRevisao}
          disabled={isCalculating}
          className="btn-primary"
        >
          {isCalculating ? 'Calculando...' : temMultiplosModelos ? `Calcular ${modelosDetectados.length} Modelos` : 'Calcular Peso Médio'}
        </button>
      </div>
    </div>
  )
}
