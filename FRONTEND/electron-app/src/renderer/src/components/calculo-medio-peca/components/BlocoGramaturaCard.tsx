import React, { useState } from 'react'
import { useRiscoCorte } from '../../../contexts/RiscoCorteContext'
import { montarNomeFinal } from '../../../utils/nome-arquivo'
import { BlocoGramatura } from '../types'
import type { DebrumBlocoConfig } from '../../../types/debrum.types'

interface DebrumPreview {
  gramaturaTecidoGm: number
  gramaturaLinearGm: number
  pecasPorPlaca: number
  pesoPlacaRealG: number
  pesoUnitarioTecnicoG: number
}

const ALTURA_PLACA_OPERACIONAL_M = 1.15
const ALTURA_PLACA_REAL_CONSUMO_M = 1.35
const DIVISAO_OPERACIONAL_TOLERANCIA = 1e-9

function parsePositiveNumber(value: string | undefined): number | null {
  if (!value) return null
  const parsed = parseFloat(value)
  if (isNaN(parsed) || parsed <= 0) return null
  return parsed
}

function roundTo(value: number, decimals = 2): number {
  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function floorDivisaoOperacional(dividendo: number, divisor: number): number {
  const quociente = dividendo / divisor
  const quocienteArredondado = Math.round(quociente)

  if (Math.abs(quociente - quocienteArredondado) <= DIVISAO_OPERACIONAL_TOLERANCIA) {
    return quocienteArredondado
  }

  return Math.floor(quociente)
}

function buildDebrumConfig(
  enabled: boolean,
  current?: DebrumBlocoConfig,
  patch?: Partial<DebrumBlocoConfig>
): DebrumBlocoConfig {
  return {
    enabled,
    larguraPlacaM: patch?.larguraPlacaM ?? current?.larguraPlacaM ?? '',
    larguraViesM: patch?.larguraViesM ?? current?.larguraViesM ?? '',
    comprimentoViesPecaM: patch?.comprimentoViesPecaM ?? current?.comprimentoViesPecaM ?? ''
  }
}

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
  onAlterarDebrum: (config: DebrumBlocoConfig) => void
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
  onRemover,
  onAlterarDebrum
}: BlocoGramaturaCardProps): React.JSX.Element {
  const { nomeArquivo } = useRiscoCorte()
  const [debrumOpen, setDebrumOpen] = useState(bloco.debrum?.enabled ?? false)

  const nomeFinalPreview = montarNomeFinal(bloco.nome, nomeArquivo)
  const idGramatura = `gramatura-${bloco.id}`
  const idNome = `nome-${bloco.id}`
  const podeRemover = totalBlocos > 1 && !!onRemover
  const gramaturaTecido = parsePositiveNumber(bloco.gramaturaInput)
  const larguraPlaca = parsePositiveNumber(bloco.debrum?.larguraPlacaM)
  const larguraVies = parsePositiveNumber(bloco.debrum?.larguraViesM)
  const comprimentoViesPeca = parsePositiveNumber(bloco.debrum?.comprimentoViesPecaM)

  const debrumPreview: DebrumPreview | null = (() => {
    if (temMultiplosModelos && bloco.gramaturaMode === 'different') return null
    if (!gramaturaTecido || !larguraPlaca || !larguraVies || !comprimentoViesPeca) {
      return null
    }

    const tirasPorPlaca = floorDivisaoOperacional(ALTURA_PLACA_OPERACIONAL_M, larguraVies)
    const pecasPorTira = floorDivisaoOperacional(larguraPlaca, comprimentoViesPeca)
    const pecasPorPlaca = tirasPorPlaca * pecasPorTira
    if (pecasPorPlaca <= 0) return null

    const pesoPlacaRealG = roundTo(ALTURA_PLACA_REAL_CONSUMO_M * gramaturaTecido)

    return {
      gramaturaTecidoGm: gramaturaTecido,
      gramaturaLinearGm: roundTo(gramaturaTecido),
      pecasPorPlaca,
      pesoPlacaRealG,
      pesoUnitarioTecnicoG: roundTo(pesoPlacaRealG / pecasPorPlaca)
    }
  })()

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

      {/* ──── Seção Debrum (mesmo tecido) ──── */}
      <div className="bloco-debrum-section">
        <button
          type="button"
          className={`bloco-debrum-toggle ${debrumOpen ? 'open' : ''}`}
          onClick={() => {
            const next = !debrumOpen
            setDebrumOpen(next)
            onAlterarDebrum(buildDebrumConfig(next, bloco.debrum))
          }}
        >
          <span className="bloco-debrum-toggle-icon">{debrumOpen ? '▾' : '▸'}</span>
          Debrum / Viés{' '}
          <span className="form-label-optional">(mesmo tecido)</span>
          {debrumOpen && debrumPreview && (
            <span className="bloco-debrum-preview">+{debrumPreview.pesoUnitarioTecnicoG} g/peça</span>
          )}
          {debrumOpen && !debrumPreview && temMultiplosModelos && bloco.gramaturaMode === 'different' && (
            <span className="bloco-debrum-preview is-neutral">calculado por referência</span>
          )}
        </button>

        {debrumOpen && (
          <div className="bloco-debrum-body">
            <div className="bloco-debrum-row">
              <div className="form-group">
                <label htmlFor={`dv-placa-${bloco.id}`}>Largura da placa (m)</label>
                <div className="gramatura-input-wrapper">
                  <input
                    id={`dv-placa-${bloco.id}`}
                    type="number"
                    step="0.01"
                    min="0"
                    value={bloco.debrum?.larguraPlacaM ?? ''}
                    onChange={e =>
                      onAlterarDebrum(
                        buildDebrumConfig(true, bloco.debrum, { larguraPlacaM: e.target.value })
                      )
                    }
                    placeholder="Ex: 1.60"
                  />
                  <span className="gramatura-unit">m</span>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor={`dv-larg-${bloco.id}`}>Largura do viés (m)</label>
                <div className="gramatura-input-wrapper">
                  <input
                    id={`dv-larg-${bloco.id}`}
                    type="number"
                    step="0.001"
                    min="0"
                    value={bloco.debrum?.larguraViesM ?? ''}
                    onChange={e =>
                      onAlterarDebrum(
                        buildDebrumConfig(true, bloco.debrum, { larguraViesM: e.target.value })
                      )
                    }
                    placeholder="Ex: 0.032"
                  />
                  <span className="gramatura-unit">m</span>
                </div>
              </div>

              <div className="form-group">
                <label htmlFor={`dv-compr-${bloco.id}`}>Comprimento viés/peça (m)</label>
                <div className="gramatura-input-wrapper">
                  <input
                    id={`dv-compr-${bloco.id}`}
                    type="number"
                    step="0.01"
                    min="0"
                    value={bloco.debrum?.comprimentoViesPecaM ?? ''}
                    onChange={e =>
                      onAlterarDebrum(
                        buildDebrumConfig(true, bloco.debrum, {
                          comprimentoViesPecaM: e.target.value
                        })
                      )
                    }
                    placeholder="Ex: 0.50"
                  />
                  <span className="gramatura-unit">m</span>
                </div>
              </div>

            </div>

            <div className="bloco-debrum-summary">
              {debrumPreview ? (
                <>
                  <div className="bloco-debrum-summary-grid">
                    <div className="bloco-debrum-summary-item">
                      <span>Gramatura do tecido</span>
                      <strong>{debrumPreview.gramaturaTecidoGm} g/m</strong>
                    </div>
                    <div className="bloco-debrum-summary-item">
                      <span>Altura operacional</span>
                      <strong>1,15 m</strong>
                    </div>
                    <div className="bloco-debrum-summary-item highlight">
                      <span>Altura real para consumo</span>
                      <strong>1,35 m</strong>
                    </div>
                    <div className="bloco-debrum-summary-item highlight">
                      <span>Gramatura linear usada</span>
                      <strong>{debrumPreview.gramaturaLinearGm} g/m</strong>
                    </div>
                    <div className="bloco-debrum-summary-item">
                      <span>Peças por placa</span>
                      <strong>{debrumPreview.pecasPorPlaca}</strong>
                    </div>
                    <div className="bloco-debrum-summary-item highlight">
                      <span>Debrum técnico</span>
                      <strong>{debrumPreview.pesoUnitarioTecnicoG} g/peça</strong>
                    </div>
                  </div>
                  <p className="bloco-debrum-note">
                    O viés usa o mesmo tecido desta média. A média usa o peso técnico por peça;
                    o consumo por placas fica para a auditoria e o fechamento da distribuição.
                  </p>
                </>
              ) : (
                <p className="bloco-debrum-note">
                  {temMultiplosModelos && bloco.gramaturaMode === 'different'
                    ? 'O debrum será calculado individualmente por referência após o cálculo, usando a gramatura resolvida de cada modelo.'
                    : 'Preencha largura da placa, largura do viés e comprimento por peça para ver o acréscimo do debrum neste bloco.'}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
