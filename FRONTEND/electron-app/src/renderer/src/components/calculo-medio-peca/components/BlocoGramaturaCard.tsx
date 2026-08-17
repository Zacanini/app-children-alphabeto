import React, { useState } from 'react'
import { FiChevronDown, FiChevronRight, FiPlus, FiX } from 'react-icons/fi'
import { useRiscoCorte } from '../../../contexts/RiscoCorteContext'
import { montarNomeFinal } from '../../../utils/nome-arquivo'
import { arredondarPlacasMeia } from '../../../utils/placas'
import { BlocoGramatura, CalculationMode, normalizarDebrunsDoBloco } from '../types'
import type { DebrumBlocoConfig, TipoDebrum } from '../../../types/debrum.types'

interface DebrumPreview {
  gramaturaTecidoGm: number
  gramaturaLinearGm: number
  pecasPorPlaca: number
  pesoPlacaRealG: number
  pesoUnitarioTecnicoG: number
}

interface DebrumPreviewVies {
  tirasPorPlaca: number
  pecasPorTira: number
  pecasPorPlaca: number
  placasParaConsumo: number
  metragemTotalM: number
  metragemPorPecaM: number
}

const ALTURA_PLACA_OPERACIONAL_M = 1.15
const ALTURA_PLACA_REAL_CONSUMO_M = 1.35 // Aberto
const ALTURA_PLACA_REAL_CONSUMO_RIBANA_M = 1.30 // Ribana
const DIVISAO_OPERACIONAL_TOLERANCIA = 1e-9
// Validado com Felipe/Alphabeto: metragem_total_m = placas_para_consumo × 2 + 3.
const METRAGEM_VIES_POR_PLACA_M = 2
const METRAGEM_VIES_MARGEM_FIXA_M = 3

const resolverAlturaRealConsumoPadrao = (tipoDebrum: string | undefined): number =>
  (tipoDebrum ?? 'aberto') === 'ribana' ? ALTURA_PLACA_REAL_CONSUMO_RIBANA_M : ALTURA_PLACA_REAL_CONSUMO_M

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

function criarDebrumConfigVazio(tipoDebrum: TipoDebrum = 'aberto'): DebrumBlocoConfig {
  return {
    enabled: true,
    tipoDebrum,
    nome: '',
    larguraPlacaM: '',
    larguraViesM: '',
    comprimentoViesPecaM: ''
  }
}

/** Calcula o preview de UM debrum a partir da gramatura do tecido. */
function calcularPreviewDebrum(
  gramaturaTecido: number | null,
  config: DebrumBlocoConfig
): DebrumPreview | null {
  const larguraPlaca = parsePositiveNumber(config.larguraPlacaM)
  const larguraVies = parsePositiveNumber(config.larguraViesM)
  const comprimentoViesPeca = parsePositiveNumber(config.comprimentoViesPecaM)
  if (!gramaturaTecido || !larguraPlaca || !larguraVies || !comprimentoViesPeca) {
    return null
  }

  // Ribana (tubular sem costura): sem peças por tira; tiras com floor e produto truncado.
  // Aberto: floor em cada fator (corte discreto de tiras e peças).
  let pecasPorPlaca: number
  if ((config.tipoDebrum ?? 'aberto') === 'ribana') {
    const tiras = Math.floor(ALTURA_PLACA_OPERACIONAL_M / larguraVies)
    pecasPorPlaca = Math.floor((tiras * larguraPlaca) / comprimentoViesPeca)
  } else {
    const tirasPorPlaca = floorDivisaoOperacional(ALTURA_PLACA_OPERACIONAL_M, larguraVies)
    const pecasPorTira = floorDivisaoOperacional(larguraPlaca, comprimentoViesPeca)
    pecasPorPlaca = tirasPorPlaca * pecasPorTira
  }
  if (pecasPorPlaca <= 0) return null

  const pesoPlacaRealG = roundTo(resolverAlturaRealConsumoPadrao(config.tipoDebrum) * gramaturaTecido)

  return {
    gramaturaTecidoGm: gramaturaTecido,
    gramaturaLinearGm: roundTo(gramaturaTecido),
    pecasPorPlaca,
    pesoPlacaRealG,
    pesoUnitarioTecnicoG: roundTo(pesoPlacaRealG / pecasPorPlaca)
  }
}

/** Calcula o preview de UM Viés (modo Tecido/comprimento) a partir das dimensões e do total de peças do risco. */
function calcularPreviewVies(
  config: DebrumBlocoConfig,
  totalPecas: number
): DebrumPreviewVies | null {
  const larguraPlaca = parsePositiveNumber(config.larguraPlacaM) // comprimento da placa enviesada
  const larguraVies = parsePositiveNumber(config.larguraViesM)
  const comprimentoViesPeca = parsePositiveNumber(config.comprimentoViesPecaM)
  if (!larguraPlaca || !larguraVies || !comprimentoViesPeca || totalPecas <= 0) {
    return null
  }

  const tirasPorPlaca = floorDivisaoOperacional(ALTURA_PLACA_OPERACIONAL_M, larguraVies)
  const pecasPorTira = floorDivisaoOperacional(larguraPlaca, comprimentoViesPeca)
  const pecasPorPlaca = tirasPorPlaca * pecasPorTira
  if (pecasPorPlaca <= 0) return null

  const placasNecessarias = totalPecas / pecasPorPlaca
  const placasParaConsumo = arredondarPlacasMeia(placasNecessarias)
  const metragemTotalM = roundTo(placasParaConsumo * METRAGEM_VIES_POR_PLACA_M + METRAGEM_VIES_MARGEM_FIXA_M)

  return {
    tirasPorPlaca,
    pecasPorTira,
    pecasPorPlaca,
    placasParaConsumo,
    metragemTotalM,
    // Valor técnico: comprimento da placa ÷ rendimento do corte. Não depende do lote.
    metragemPorPecaM: Number((METRAGEM_VIES_POR_PLACA_M / pecasPorPlaca).toFixed(4))
  }
}

interface BlocoGramaturaCardProps {
  bloco: BlocoGramatura
  /** Índice 1-based exibido no cabeçalho (ex.: "Média 1 / 3"). */
  indice: number
  totalBlocos: number
  /** Total de peças do risco — usado só na prévia do Viés (modo Tecido). */
  totalPecas: number
  temMultiplosModelos: boolean
  modelosDetectados: Array<{ modelo_base: string; quantidade_paginas: number }>
  /** Indica se o bloco passa na validação atual (controla classe visual). */
  isValido: boolean
  onAlterarNome: (valor: string) => void
  onAlterarCalculationMode: (modo: CalculationMode) => void
  onAlterarModo: (modo: 'same' | 'different') => void
  onAlterarGramaturaInput: (valor: string) => void
  onAlterarGramaturaDeModelo: (modeloBase: string, valor: string) => void
  onRemover?: () => void
  onAlterarDebruns: (configs: DebrumBlocoConfig[]) => void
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
  totalPecas,
  temMultiplosModelos,
  modelosDetectados,
  isValido,
  onAlterarNome,
  onAlterarCalculationMode,
  onAlterarModo,
  onAlterarGramaturaInput,
  onAlterarGramaturaDeModelo,
  onRemover,
  onAlterarDebruns
}: BlocoGramaturaCardProps): React.JSX.Element {
  const { nomeArquivo } = useRiscoCorte()
  const debruns = normalizarDebrunsDoBloco(bloco)
  const [debrumOpen, setDebrumOpen] = useState(debruns.length > 0)

  const nomeFinalPreview = montarNomeFinal(bloco.nome, nomeArquivo)
  const idGramatura = `gramatura-${bloco.id}`
  const idNome = `nome-${bloco.id}`
  const podeRemover = totalBlocos > 1 && !!onRemover
  const gramaturaTecido = parsePositiveNumber(bloco.gramaturaInput)
  const isLengthMode = bloco.calculationMode === 'length'
  const previewIndisponivel = temMultiplosModelos && bloco.gramaturaMode === 'different'

  const previews: Array<DebrumPreview | null> = isLengthMode
    ? debruns.map(() => null)
    : previewIndisponivel
    ? debruns.map(() => null)
    : debruns.map(config => calcularPreviewDebrum(gramaturaTecido, config))

  const previewsVies: Array<DebrumPreviewVies | null> = isLengthMode
    ? debruns.map(config => calcularPreviewVies(config, totalPecas))
    : debruns.map(() => null)

  // Round da soma (regra de negócio): o acréscimo na média é round(Σ pesos técnicos),
  // arredondado UMA vez sobre o total — ex: 3,4 + 3,4 = 6,8 → +7g (e não 3+3=6g).
  const previewsValidos = previews.filter((p): p is DebrumPreview => p !== null)
  const somaDebrunsG =
    previewsValidos.length > 0
      ? roundTo(previewsValidos.reduce((acc, p) => acc + p.pesoUnitarioTecnicoG, 0))
      : null
  const acrescimoArredondadoG = somaDebrunsG !== null ? Math.round(somaDebrunsG) : null

  const previewsViesValidos = previewsVies.filter((p): p is DebrumPreviewVies => p !== null)
  const somaMetragemPorPecaM =
    previewsViesValidos.length > 0
      ? Number(previewsViesValidos.reduce((acc, p) => acc + p.metragemPorPecaM, 0).toFixed(4))
      : null

  const atualizarDebrum = (index: number, patch: Partial<DebrumBlocoConfig>): void => {
    const novos = debruns.map((d, i) => (i === index ? { ...d, ...patch, enabled: true } : d))
    onAlterarDebruns(novos)
  }

  const adicionarDebrum = (): void => {
    onAlterarDebruns([...debruns, criarDebrumConfigVazio(isLengthMode ? 'vies' : 'aberto')])
  }

  const removerDebrum = (index: number): void => {
    onAlterarDebruns(debruns.filter((_, i) => i !== index))
  }

  const limparDebruns = (): void => {
    onAlterarDebruns([])
    setDebrumOpen(false)
  }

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

        <div className="gramatura-mode-toggle">
          <label className="gramatura-mode-label">Tipo de cálculo:</label>
          <div className="gramatura-mode-options">
            <label className={`gramatura-mode-option ${!isLengthMode ? 'active' : ''}`}>
              <input
                type="radio"
                name={`calculationMode-${bloco.id}`}
                value="weight"
                checked={!isLengthMode}
                onChange={() => onAlterarCalculationMode('weight')}
              />
              Malha
            </label>
            <label className={`gramatura-mode-option ${isLengthMode ? 'active' : ''}`}>
              <input
                type="radio"
                name={`calculationMode-${bloco.id}`}
                value="length"
                checked={isLengthMode}
                onChange={() => onAlterarCalculationMode('length')}
              />
              Tecido
            </label>
          </div>
        </div>

        {isLengthMode && (
          <div className="info-box info-box-compact">
            Tecido calcula o consumo diretamente em metros. A margem atual é
            +3 cm por folha e +1 cm por peça.
          </div>
        )}

        {!isLengthMode && temMultiplosModelos && modelosDetectados.length > 0 && (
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

        {!isLengthMode && (!temMultiplosModelos || bloco.gramaturaMode === 'same') && (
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

        {!isLengthMode && temMultiplosModelos && bloco.gramaturaMode === 'different' && (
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

      {/* ──── Seção Debrum/Viés (mesmo tecido) — suporta N debruns por peça ──── */}
      <div className="bloco-debrum-section">
        <button
          type="button"
          className={`bloco-debrum-toggle ${debrumOpen ? 'open' : ''}`}
          onClick={() => {
            const next = !debrumOpen
            setDebrumOpen(next)
            if (next && debruns.length === 0) {
              onAlterarDebruns([criarDebrumConfigVazio(isLengthMode ? 'vies' : 'aberto')])
            }
          }}
        >
          <span className="bloco-debrum-toggle-icon" aria-hidden="true">
            {debrumOpen ? <FiChevronDown /> : <FiChevronRight />}
          </span>
          {isLengthMode ? 'Viés' : 'Debrum / Viés'}{' '}
          <span className="form-label-optional">(mesmo tecido)</span>
          {debrumOpen && !isLengthMode && somaDebrunsG !== null && (
            <span className="bloco-debrum-preview">
              +{somaDebrunsG} g/peça
              {debruns.length > 1 && ` (${previewsValidos.length} debruns)`}
            </span>
          )}
          {debrumOpen && !isLengthMode && somaDebrunsG === null && previewIndisponivel && (
            <span className="bloco-debrum-preview is-neutral">calculado por referência</span>
          )}
          {debrumOpen && isLengthMode && somaMetragemPorPecaM !== null && (
            <span className="bloco-debrum-preview">
              +{somaMetragemPorPecaM} m/peça
              {debruns.length > 1 && ` (${previewsViesValidos.length} viés)`}
            </span>
          )}
        </button>

        {debruns.length > 0 && (
          <button
            type="button"
            className="bloco-debrum-clear"
            onClick={limparDebruns}
            title="Remover todos os debruns desta media"
            aria-label="Remover todos os debruns desta media"
          >
            <FiX aria-hidden="true" />
          </button>
        )}

        {debrumOpen && (
          <div className="bloco-debrum-body">
            {debruns.map((debrum, idx) => {
              const preview = previews[idx]
              const previewVies = previewsVies[idx]
              const tituloDebrum = debrum.nome?.trim() || `Debrum ${idx + 1}`
              const tipoDebrum = debrum.tipoDebrum ?? 'aberto'
              const isRibana = tipoDebrum === 'ribana'
              return (
                <div className="bloco-debrum-item" key={`debrum-${bloco.id}-${idx}`}>
                  <div className="bloco-debrum-item-header">
                    <div className="bloco-debrum-item-title-group">
                      <span className="bloco-debrum-item-titulo">{tituloDebrum}</span>
                      <span
                        className={`bloco-debrum-type-pill ${isLengthMode ? 'vies' : isRibana ? 'ribana' : 'aberto'}`}
                      >
                        {isLengthMode ? 'Viés' : isRibana ? 'Ribana' : 'Aberto'}
                      </span>
                    </div>
                    {debruns.length > 1 && (
                      <button
                        type="button"
                        className="btn-remover-bloco bloco-debrum-remove"
                        onClick={() => removerDebrum(idx)}
                        aria-label={`Remover ${tituloDebrum}`}
                        title={`Remover ${tituloDebrum}`}
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  {!isLengthMode && (
                    <div className="gramatura-mode-toggle">
                      <label className="gramatura-mode-label">Tipo de debrum:</label>
                      <div className="gramatura-mode-options">
                        <label className={`gramatura-mode-option ${!isRibana ? 'active' : ''}`}>
                          <input
                            type="radio"
                            name={`tipoDebrum-${bloco.id}-${idx}`}
                            value="aberto"
                            checked={!isRibana}
                            onChange={() => atualizarDebrum(idx, { tipoDebrum: 'aberto' })}
                          />
                          Aberto
                        </label>
                        <label className={`gramatura-mode-option ${isRibana ? 'active' : ''}`}>
                          <input
                            type="radio"
                            name={`tipoDebrum-${bloco.id}-${idx}`}
                            value="ribana"
                            checked={isRibana}
                            onChange={() => atualizarDebrum(idx, { tipoDebrum: 'ribana' })}
                          />
                          Ribana
                        </label>
                      </div>
                    </div>
                  )}

                  <div className="bloco-debrum-row">
                    <div className="form-group">
                      <label htmlFor={`dv-nome-${bloco.id}-${idx}`}>
                        Nome <span className="form-label-optional">(opcional)</span>
                      </label>
                      <input
                        id={`dv-nome-${bloco.id}-${idx}`}
                        type="text"
                        value={debrum.nome ?? ''}
                        onChange={e => atualizarDebrum(idx, { nome: e.target.value })}
                        placeholder="Ex: gola, punho"
                        maxLength={60}
                      />
                    </div>

                    <div className="form-group">
                      <label htmlFor={`dv-placa-${bloco.id}-${idx}`}>
                        {isLengthMode
                          ? 'Comprimento da placa enviesada (m)'
                          : isRibana
                            ? 'Largura da ribana (m)'
                            : 'Largura da placa (m)'}
                      </label>
                      <div className="gramatura-input-wrapper">
                        <input
                          id={`dv-placa-${bloco.id}-${idx}`}
                          type="number"
                          step="0.01"
                          min="0"
                          value={debrum.larguraPlacaM}
                          onChange={e => atualizarDebrum(idx, { larguraPlacaM: e.target.value })}
                          placeholder="Ex: 1.60"
                        />
                        <span className="gramatura-unit">m</span>
                      </div>
                    </div>

                    <div className="form-group">
                      <label htmlFor={`dv-larg-${bloco.id}-${idx}`}>
                        {isRibana ? 'Largura do debrum (m)' : 'Largura do viés (m)'}
                      </label>
                      <div className="gramatura-input-wrapper">
                        <input
                          id={`dv-larg-${bloco.id}-${idx}`}
                          type="number"
                          step="0.001"
                          min="0"
                          value={debrum.larguraViesM}
                          onChange={e => atualizarDebrum(idx, { larguraViesM: e.target.value })}
                          placeholder="Ex: 0.032"
                        />
                        <span className="gramatura-unit">m</span>
                      </div>
                    </div>

                    <div className="form-group">
                      <label htmlFor={`dv-compr-${bloco.id}-${idx}`}>
                        {isRibana ? 'Comprimento da tira (m)' : 'Comprimento viés/peça (m)'}
                      </label>
                      <div className="gramatura-input-wrapper">
                        <input
                          id={`dv-compr-${bloco.id}-${idx}`}
                          type="number"
                          step="0.01"
                          min="0"
                          value={debrum.comprimentoViesPecaM}
                          onChange={e =>
                            atualizarDebrum(idx, { comprimentoViesPecaM: e.target.value })
                          }
                          placeholder="Ex: 0.50"
                        />
                        <span className="gramatura-unit">m</span>
                      </div>
                    </div>
                  </div>

                  {preview && (
                    <div className="bloco-debrum-summary-grid">
                      <div className="bloco-debrum-summary-item">
                        <span>Gramatura do tecido</span>
                        <strong>{preview.gramaturaTecidoGm} g/m</strong>
                      </div>
                      <div className="bloco-debrum-summary-item">
                        <span>Altura op. / consumo</span>
                        <strong>1,15 m / {resolverAlturaRealConsumoPadrao(tipoDebrum).toFixed(2)} m</strong>
                      </div>
                      <div className="bloco-debrum-summary-item">
                        <span>Peças por placa</span>
                        <strong>{preview.pecasPorPlaca}</strong>
                      </div>
                      <div className="bloco-debrum-summary-item highlight">
                        <span>Peso técnico</span>
                        <strong>{preview.pesoUnitarioTecnicoG} g/peça</strong>
                      </div>
                    </div>
                  )}

                  {previewVies && (
                    <div className="bloco-debrum-summary-grid">
                      <div className="bloco-debrum-summary-item">
                        <span>Sequência</span>
                        <strong>
                          {previewVies.tirasPorPlaca} × {previewVies.pecasPorTira} ={' '}
                          {previewVies.pecasPorPlaca} peças/placa
                        </strong>
                      </div>
                      <div className="bloco-debrum-summary-item">
                        <span>Placas para consumo</span>
                        <strong>{previewVies.placasParaConsumo}</strong>
                      </div>
                      <div className="bloco-debrum-summary-item">
                        <span>Metragem total</span>
                        <strong>{previewVies.metragemTotalM} m</strong>
                      </div>
                      <div className="bloco-debrum-summary-item highlight">
                        <span>Metragem por peça</span>
                        <strong>{previewVies.metragemPorPecaM} m/peça</strong>
                      </div>
                    </div>
                  )}
                </div>
              )
            })}

            <button
              type="button"
              className="btn-adicionar-media bloco-debrum-add"
              onClick={adicionarDebrum}
            >
              <FiPlus aria-hidden="true" />
              {isLengthMode ? 'Adicionar viés' : 'Adicionar debrum'}
            </button>

            <div className="bloco-debrum-summary">
              {isLengthMode ? (
                somaMetragemPorPecaM !== null ? (
                  <>
                    {debruns.length > 1 && (
                      <div className="bloco-debrum-summary-grid">
                        <div className="bloco-debrum-summary-item highlight">
                          <span>Soma da metragem</span>
                          <strong>{somaMetragemPorPecaM} m/peça</strong>
                        </div>
                      </div>
                    )}
                    <p className="bloco-debrum-note">
                      O viés usa o mesmo tecido desta média. A média soma a metragem por peça de
                      todos os viés informados; a metragem por placas fica para a auditoria e o
                      fechamento da distribuição.
                    </p>
                  </>
                ) : (
                  <p className="bloco-debrum-note">
                    Preencha o comprimento da placa enviesada, a largura do viés e o comprimento
                    por peça para ver o acréscimo na média.
                  </p>
                )
              ) : somaDebrunsG !== null ? (
                <>
                  {debruns.length > 1 && (
                    <div className="bloco-debrum-summary-grid">
                      <div className="bloco-debrum-summary-item highlight">
                        <span>Soma dos debruns</span>
                        <strong>{somaDebrunsG} g/peça</strong>
                      </div>
                      <div className="bloco-debrum-summary-item highlight">
                        <span>Acréscimo na média (arredondado)</span>
                        <strong>+{acrescimoArredondadoG} g</strong>
                      </div>
                    </div>
                  )}
                  <p className="bloco-debrum-note">
                    O viés usa o mesmo tecido desta média. A média soma o peso técnico de todos
                    os debruns e arredonda uma única vez sobre o total; o consumo por placas
                    fica para a auditoria e o fechamento da distribuição.
                  </p>
                </>
              ) : (
                <p className="bloco-debrum-note">
                  {previewIndisponivel
                    ? 'Os debruns serão calculados individualmente por referência após o cálculo, usando a gramatura resolvida de cada modelo.'
                    : 'Preencha largura da placa, largura do viés e comprimento por peça para ver o acréscimo de cada debrum neste bloco.'}
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
