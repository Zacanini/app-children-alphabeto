import React from 'react'
import { useRiscoCorte } from '../../../contexts/RiscoCorteContext'
import { montarNomeFinal } from '../../../utils/nome-arquivo'
import { BlocoGramatura } from '../types'

interface BlocoGramaturaCardProps {
  bloco: BlocoGramatura
  /** Índice 1-based exibido no cabeçalho (ex.: "Média 1 / 3"). */
  indice: number
  totalBlocos: number
  temMultiplosModelos: boolean
  modelosDetectados: Array<{ modelo_base: string; quantidade_paginas: number }>
  /** Indica se o bloco passa na validação atual (controla classe visual). */
  isValido: boolean
  onAlterarNome: (valor: string) => void
  onAlterarModo: (modo: 'same' | 'different') => void
  onAlterarGramaturaInput: (valor: string) => void
  onAlterarGramaturaDeModelo: (modeloBase: string, valor: string) => void
  onRemover?: () => void
}

/**
 * Bloco visual que representa UMA "média" (uma cor) na Etapa 2.
 *
 * Cada bloco encapsula:
 *  - Input opcional de nome (compõe `${nome}_${arquivo}`)
 *  - Toggle same/different (só aparece se o risco tem múltiplos modelos)
 *  - Inputs de gramatura (1 ou N por modelo)
 *  - Botão remover (só aparece quando há ≥ 2 blocos)
 */
export function BlocoGramaturaCard({
  bloco,
  indice,
  totalBlocos,
  temMultiplosModelos,
  modelosDetectados,
  isValido,
  onAlterarNome,
  onAlterarModo,
  onAlterarGramaturaInput,
  onAlterarGramaturaDeModelo,
  onRemover
}: BlocoGramaturaCardProps): React.JSX.Element {
  const { nomeArquivo } = useRiscoCorte()

  const nomeFinalPreview = montarNomeFinal(bloco.nome, nomeArquivo)
  const idGramatura = `gramatura-${bloco.id}`
  const idNome = `nome-${bloco.id}`
  const podeRemover = totalBlocos > 1 && !!onRemover

  return (
    <div
      className={`bloco-gramatura-card ${isValido ? 'is-valid' : 'is-pending'}`}
      data-bloco-id={bloco.id}
    >
      <div className="bloco-gramatura-header">
        <div className="bloco-gramatura-titulo">
          <span className="bloco-gramatura-indice">Média {indice}</span>
          {totalBlocos > 1 && (
            <span className="bloco-gramatura-total"> / {totalBlocos}</span>
          )}
        </div>
        {podeRemover && (
          <button
            type="button"
            className="btn-remover-bloco"
            onClick={onRemover}
            aria-label={`Remover média ${indice}`}
            title="Remover esta média"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="3 6 5 6 21 6" />
              <path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6" />
              <path d="M10 11v6" />
              <path d="M14 11v6" />
              <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
            </svg>
          </button>
        )}
      </div>

      <div className="bloco-gramatura-body">
        <div className="form-group">
          <label htmlFor={idNome}>
            Nome desta média <span className="form-label-optional">(opcional)</span>
          </label>
          <input
            id={idNome}
            type="text"
            className="bloco-gramatura-nome-input"
            value={bloco.nome}
            onChange={e => onAlterarNome(e.target.value)}
            placeholder="Ex: amarelo"
            maxLength={40}
          />
          {nomeArquivo && (
            <small className="form-hint">
              Será salvo como: <code>{nomeFinalPreview}</code>
              {!bloco.nome.trim() && (
                <span className="form-hint-suffix"> (nome padrão do arquivo)</span>
              )}
            </small>
          )}
        </div>

        {temMultiplosModelos && modelosDetectados.length > 0 && (
          <div className="gramatura-mode-toggle">
            <label className="gramatura-mode-label">Gramatura por referência:</label>
            <div className="gramatura-mode-options">
              <label
                className={`gramatura-mode-option ${
                  bloco.gramaturaMode === 'same' ? 'active' : ''
                }`}
              >
                <input
                  type="radio"
                  name={`gramaturaMode-${bloco.id}`}
                  value="same"
                  checked={bloco.gramaturaMode === 'same'}
                  onChange={() => onAlterarModo('same')}
                />
                Mesma gramatura para todos
              </label>
              <label
                className={`gramatura-mode-option ${
                  bloco.gramaturaMode === 'different' ? 'active' : ''
                }`}
              >
                <input
                  type="radio"
                  name={`gramaturaMode-${bloco.id}`}
                  value="different"
                  checked={bloco.gramaturaMode === 'different'}
                  onChange={() => onAlterarModo('different')}
                />
                Gramatura diferente por referência
              </label>
            </div>
          </div>
        )}

        {(!temMultiplosModelos || bloco.gramaturaMode === 'same') && (
          <div className="form-group">
            <label htmlFor={idGramatura}>Gramatura (g/m):</label>
            <div className="gramatura-input-wrapper">
              <input
                id={idGramatura}
                type="number"
                step="0.01"
                min="0"
                value={bloco.gramaturaInput}
                onChange={e => onAlterarGramaturaInput(e.target.value)}
                placeholder="Ex: 150.5"
              />
              <span className="gramatura-unit">g/m</span>
            </div>
          </div>
        )}

        {temMultiplosModelos && bloco.gramaturaMode === 'different' && (
          <div className="gramatura-por-modelo">
            {modelosDetectados.map(modelo => (
              <div
                key={modelo.modelo_base}
                className="form-group gramatura-modelo-item"
              >
                <label htmlFor={`gramatura-${bloco.id}-${modelo.modelo_base}`}>
                  {modelo.modelo_base}
                  <span className="gramatura-modelo-pages">
                    {' '}
                    ({modelo.quantidade_paginas} páginas)
                  </span>
                </label>
                <div className="gramatura-input-wrapper">
                  <input
                    id={`gramatura-${bloco.id}-${modelo.modelo_base}`}
                    type="number"
                    step="0.01"
                    min="0"
                    value={bloco.gramaturasPorModelo[modelo.modelo_base] ?? ''}
                    onChange={e =>
                      onAlterarGramaturaDeModelo(modelo.modelo_base, e.target.value)
                    }
                    placeholder="Ex: 150.5"
                  />
                  <span className="gramatura-unit">g/m</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
