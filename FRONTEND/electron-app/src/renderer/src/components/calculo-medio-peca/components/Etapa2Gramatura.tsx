import React from 'react'
import { useRiscoCorte } from '../../../contexts/RiscoCorteContext'
import { useGramatura } from '../hooks'
import { calcularTotalPecas } from '../utils'
import { BlocoGramaturaCard } from './BlocoGramaturaCard'

interface Etapa2GramaturaProps {
  gramaturaHook: ReturnType<typeof useGramatura>
}

/**
 * Etapa 2 do wizard — Gramatura(s).
 *
 * Suporta múltiplas "médias" (cores) sobre o mesmo risco. Cada bloco é um
 * `BlocoGramaturaCard` independente. O usuário pode adicionar quantos blocos
 * quiser via "+ Adicionar Média" e remover blocos quando houver ≥ 2.
 *
 * Cada bloco vira 1 registro independente em `risk_cut` na Etapa 4.
 */
export function Etapa2Gramatura({ gramaturaHook }: Etapa2GramaturaProps): React.JSX.Element {
  const { goToPreviousStep, medidasPorPagina, nomeArquivo } = useRiscoCorte()

  const {
    blocos,
    adicionarBloco,
    removerBloco,
    setNomeDoBloco,
    setCalculationModeDoBloco,
    setGramaturaModeDoBloco,
    setGramaturaInputDoBloco,
    setGramaturaDeModeloDoBloco,
    setDebrunsDoBloco,
    validarBloco,
    todosBlocosValidos,
    handleAvancarRevisao,
    temMultiplosModelos,
    modelosDetectados
  } = gramaturaHook

  return (
    <div className="step-content">
      <h3>2. Informe a gramatura do tecido</h3>
      <p className="step-description">
        Gramatura em gramas por metro (g/m). Você pode adicionar mais médias para
        calcular várias cores do mesmo risco numa só operação.
      </p>

      {temMultiplosModelos && modelosDetectados.length > 0 && (
        <div className="multiplos-modelos-banner">
          <div className="banner-icon">📦</div>
          <div className="banner-content">
            <strong>{modelosDetectados.length} referências detectadas neste PDF</strong>
            <p>
              {modelosDetectados
                .map(m => `${m.modelo_base} (${m.quantidade_paginas} pág)`)
                .join(', ')}
            </p>
          </div>
        </div>
      )}

      <div className="blocos-gramatura-lista">
        {blocos.map((bloco, idx) => (
          <BlocoGramaturaCard
            key={bloco.id}
            bloco={bloco}
            indice={idx + 1}
            totalBlocos={blocos.length}
            totalPecas={calcularTotalPecas(medidasPorPagina)}
            temMultiplosModelos={temMultiplosModelos}
            modelosDetectados={modelosDetectados}
            isValido={validarBloco(bloco)}
            onAlterarCalculationMode={modo => setCalculationModeDoBloco(bloco.id, modo)}
            onAlterarNome={valor => setNomeDoBloco(bloco.id, valor)}
            onAlterarModo={modo => setGramaturaModeDoBloco(bloco.id, modo)}
            onAlterarGramaturaInput={valor =>
              setGramaturaInputDoBloco(bloco.id, valor)
            }
            onAlterarGramaturaDeModelo={(modeloBase, valor) =>
              setGramaturaDeModeloDoBloco(bloco.id, modeloBase, valor)
            }
            onRemover={
              blocos.length > 1 ? () => removerBloco(bloco.id) : undefined
            }
            onAlterarDebruns={configs => setDebrunsDoBloco(bloco.id, configs)}
          />
        ))}
      </div>

      <button
        type="button"
        className="btn-adicionar-media"
        onClick={adicionarBloco}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          width="18"
          height="18"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
        Adicionar Média
      </button>

      <div className="info-box info-box-enhanced">
        <h4>Resumo do PDF Processado</h4>
        <div className="info-grid-compact">
          <div className="info-item-compact">
            <span className="info-label-compact">Arquivo:</span>
            <span className="info-value-compact">{nomeArquivo}</span>
          </div>
          <div className="info-item-compact">
            <span className="info-label-compact">Páginas processadas:</span>
            <span className="info-value-compact highlight">
              {medidasPorPagina.length}
            </span>
          </div>
          <div className="info-item-compact">
            <span className="info-label-compact">Total de peças:</span>
            <span className="info-value-compact highlight">
              {calcularTotalPecas(medidasPorPagina)}
            </span>
          </div>
          {medidasPorPagina.length > 0 && (
            <>
              <div className="info-item-compact">
                <span className="info-label-compact">Tamanhos detectados:</span>
                <span className="info-value-compact">
                  {Array.from(
                    new Set(
                      medidasPorPagina.flatMap(m =>
                        m.grades?.map(g => g.tamanho) || [m.T]
                      )
                    )
                  )
                    .sort((a, b) => {
                      const aNum = parseInt(a)
                      const bNum = parseInt(b)
                      if (!isNaN(aNum) && !isNaN(bNum)) return aNum - bNum
                      return a.localeCompare(b)
                    })
                    .join(', ')}
                </span>
              </div>
              <div className="info-item-compact">
                <span className="info-label-compact">Largura média:</span>
                <span className="info-value-compact">
                  {(
                    medidasPorPagina.reduce((acc, m) => acc + m.LARGURA, 0) /
                    medidasPorPagina.length
                  ).toFixed(1)}{' '}
                  cm
                </span>
              </div>
            </>
          )}
        </div>
      </div>

      <div className="wizard-actions">
        <button onClick={goToPreviousStep} className="btn-secondary">
          Voltar
        </button>
        <button
          onClick={handleAvancarRevisao}
          disabled={!todosBlocosValidos}
          className="btn-primary"
        >
          Próximo
        </button>
      </div>
    </div>
  )
}
