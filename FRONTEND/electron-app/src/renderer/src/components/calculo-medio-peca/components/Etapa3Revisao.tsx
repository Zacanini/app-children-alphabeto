import React from 'react'
import { MedidaPagina, useRiscoCorte } from '../../../contexts/RiscoCorteContext'
import { useGramatura, useCalculo, usePdfUpload } from '../hooks'
import { calcularTotalPecas } from '../utils'

interface Etapa3RevisaoProps {
  gramaturaHook: ReturnType<typeof useGramatura>
  calculoHook: ReturnType<typeof useCalculo>
  pdfUpload: ReturnType<typeof usePdfUpload>
}

function formatCm(value: number): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })
}

function somaComprimentos(medidas: MedidaPagina[]): number {
  return medidas.reduce((acc, m) => acc + (m.COMPRIMENTO ?? 0), 0)
}

/** Largura única do risco, ou null quando varia entre páginas. */
function larguraUnica(medidas: MedidaPagina[]): number | null {
  const larguras = [...new Set(medidas.map(m => m.LARGURA))]
  return larguras.length === 1 ? larguras[0] : null
}

function descreverTamanhos(medida: MedidaPagina): string {
  if (medida.grades && medida.grades.length > 0) {
    return medida.grades.map(g => `${g.tamanho} × ${g.quantidade}`).join(', ')
  }
  return `${medida.T} × ${medida.P}`
}

/** Tabela de medidas por página com rodapé de totais — o que entra no cálculo. */
function TabelaMedidas({ medidas }: { medidas: MedidaPagina[] }): React.JSX.Element {
  const largura = larguraUnica(medidas)

  return (
    <div className="revisao-tabela-wrapper">
      <table className="revisao-tabela">
        <thead>
          <tr>
            <th>Pág</th>
            <th>Largura</th>
            <th>Comprimento</th>
            <th>Tamanhos × peças</th>
          </tr>
        </thead>
        <tbody>
          {medidas.map(medida => (
            <tr key={medida.pagina}>
              <td className="col-pagina">{medida.pagina}</td>
              <td>{formatCm(medida.LARGURA)} cm</td>
              <td>{formatCm(medida.COMPRIMENTO)} cm</td>
              <td>{descreverTamanhos(medida)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={2}>Total</td>
            <td>{formatCm(somaComprimentos(medidas))} cm</td>
            <td>{calcularTotalPecas(medidas)} peças</td>
          </tr>
        </tfoot>
      </table>
      {largura === null && (
        <p className="revisao-nota">⚠️ A largura varia entre as páginas — confira se é esperado.</p>
      )}
    </div>
  )
}

export function Etapa3Revisao({ gramaturaHook, calculoHook, pdfUpload }: Etapa3RevisaoProps): React.JSX.Element {
  const {
    gramatura,
    goToPreviousStep,
    medidasPorPagina,
    nomeArquivo,
    distribuicaoTamanhos,
    blocosGramatura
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

  const isTecido = blocosGramatura.length > 0 && blocosGramatura.every(b => b.calculationMode === 'length')
  const gramaturaUnica = !temMultiplosModelos || gramaturaMode !== 'different'
  const largura = larguraUnica(medidasPorPagina)
  const paginasSalvas = paginasOriginaisMantidas.length || medidasPorPagina.length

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

      <div className="resultado-card revisao-card">
        <div className="resultado-card-header">
          <div className="resultado-card-id">
            <span className="modelo-icon">📄</span>
            <h4>{nomeArquivo}</h4>
            <span className={`resultado-tipo-badge ${isTecido ? 'is-tecido' : 'is-malha'}`}>
              {isTecido
                ? 'Tecido'
                : `Malha${gramaturaUnica && gramatura ? ` · ${gramatura} g/m` : ''}`}
            </span>
          </div>
          {totalPaginasOriginal > 0 && (
            <span className="resultado-card-pecas">
              {paginasSalvas} de {totalPaginasOriginal} páginas no PDF
            </span>
          )}
        </div>

        <div className="resultado-fatos-grid com-divisor revisao-fatos">
          <div className="fato">
            <span className="fato-label">Total de peças</span>
            <strong>{calcularTotalPecas(medidasPorPagina)}</strong>
          </div>
          <div className="fato">
            <span className="fato-label">Páginas medidas</span>
            <strong>{medidasPorPagina.length}</strong>
          </div>
          <div className="fato">
            <span className="fato-label">Largura do risco</span>
            <strong>{largura !== null ? `${formatCm(largura)} cm` : 'varia por página'}</strong>
          </div>
          <div className="fato">
            <span className="fato-label">Comprimento somado</span>
            <strong>{formatCm(somaComprimentos(medidasPorPagina))} cm</strong>
          </div>
        </div>

        {!isTecido && !gramaturaUnica && (
          <div className="revisao-gramaturas">
            <span className="fato-label">Gramatura por referência:</span>
            {modelosDetectados.map(m => (
              <span key={m.modelo_base} className="tamanho-chip">
                {m.modelo_base} <strong>{gramaturasPorModelo[m.modelo_base] ?? '—'} g/m</strong>
              </span>
            ))}
          </div>
        )}

        {!temMultiplosModelos && distribuicaoTamanhos.length > 0 && (
          <div className="revisao-tamanhos">
            <span className="fato-label">Tamanhos:</span>
            {distribuicaoTamanhos.map(dist => (
              <span key={dist.tamanho} className="tamanho-chip">
                {dist.tamanho} <strong>{dist.quantidade}</strong>
                <small>{dist.percentual}%</small>
              </span>
            ))}
          </div>
        )}

        {temMultiplosModelos && modelosDetectados.length > 0 ? (
          <div className="modelos-tabs-container revisao-tabs">
            <div className="modelos-tabs">
              {modelosDetectados.map(modelo => (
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
              <div className="revisao-modelo-conteudo">
                <div className="resultado-fatos-grid revisao-fatos">
                  <div className="fato">
                    <span className="fato-label">Peças do modelo</span>
                    <strong>{calcularTotalPecas(medidasPorModelo[modeloSelecionado])}</strong>
                  </div>
                  <div className="fato">
                    <span className="fato-label">Páginas</span>
                    <strong>{medidasPorModelo[modeloSelecionado].length}</strong>
                  </div>
                  {!isTecido && (
                    <div className="fato">
                      <span className="fato-label">Gramatura</span>
                      <strong>
                        {gramaturaMode === 'different'
                          ? `${gramaturasPorModelo[modeloSelecionado] ?? '—'} g/m`
                          : `${gramatura} g/m`}
                      </strong>
                    </div>
                  )}
                </div>
                <TabelaMedidas medidas={medidasPorModelo[modeloSelecionado]} />
              </div>
            )}
          </div>
        ) : (
          <TabelaMedidas medidas={medidasPorPagina} />
        )}

        <p className="revisao-nota">
          {paginasExcluidas.length > 0
            ? `Páginas removidas do PDF: ${paginasExcluidas.join(', ')}. `
            : ''}
          Esses números entram direto no cálculo.
        </p>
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
