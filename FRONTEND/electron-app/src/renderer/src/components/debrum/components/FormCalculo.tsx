import React, { type RefObject } from 'react'
import { RiskPicker } from '../../distribuicao/components/RiskPicker'
import { DistributionPicker } from './DistributionPicker'
import {
  ALTURA_PLACA_PADRAO_M,
  FIO_RETO_MARGEM_SEGURANCA_M,
  LARGURA_TECIDO_PADRAO_M,
} from '../hooks/useDebrumCalculo'
import type { DebrumInput, DebrumResultado, TipoDebrum } from '../../../types/debrum.types'
import type {
  DistribuicaoHistoricoListItem,
  RiscoCorteOption,
} from '../../../types/distribuicao.types'

interface RiskPickerState {
  riscosDisponiveis: RiscoCorteOption[]
  riscoSelecionado: RiscoCorteOption | null
  riscoSelecionadoResumo: { arquivo: string; referencia: string | null } | null
  isOpen: boolean
  setIsOpen: (open: boolean) => void
  search: string
  setSearch: (search: string) => void
  pickerRef: RefObject<HTMLDivElement | null>
  filtered: RiscoCorteOption[]
  onSelect: (riscoId: number | null) => void
}

interface DistributionPickerState {
  distribuicoesDisponiveis: DistribuicaoHistoricoListItem[]
  distribuicaoSelecionada: DistribuicaoHistoricoListItem | null
  producaoRealTotal: number | null
  isOpen: boolean
  setIsOpen: (open: boolean) => void
  search: string
  setSearch: (search: string) => void
  pickerRef: RefObject<HTMLDivElement | null>
  filtered: DistribuicaoHistoricoListItem[]
  onSelect: (distributionId: number | null) => void
}

interface FormCalculoProps {
  modo: 'debrum' | 'vies'
  input: DebrumInput
  resultado: DebrumResultado | null
  isSaving: boolean
  isLoadingLinks: boolean
  riskPicker: RiskPickerState
  distributionPicker: DistributionPickerState
  onChangeInput: (patch: Partial<DebrumInput>) => void
  onSalvar: () => void
}

/**
 * Comprimento a cortar acima do qual a placa fica difícil de manusear na mesa
 * de corte. Só dispara um aviso — o cálculo continua válido.
 */
const FIO_RETO_LIMITE_MANUSEIO_M = 10

/** Labels dos campos dimensionais por tipo de debrum. */
const LABELS_CAMPOS: Record<
  TipoDebrum,
  { altura: string; larguraVies: string; largura: string; comprVies: string }
> = {
  aberto: {
    altura: 'Altura da placa',
    larguraVies: 'Largura do viés',
    largura: 'Largura da placa',
    comprVies: 'Comprimento por peça',
  },
  ribana: {
    altura: 'Comprimento da placa',
    larguraVies: 'Largura do debrum',
    largura: 'Largura da ribana',
    comprVies: 'Comprimento da tira',
  },
  vies: {
    altura: 'Altura da placa',
    larguraVies: 'Largura do viés',
    largura: 'Comprimento da placa enviesada',
    comprVies: 'Comprimento de viés por peça',
  },
  // No fio reto a altura vira a largura do tecido e o comprimento da placa é
  // resultado, não entrada (o label de `largura` só aparece no resultado).
  fio_reto: {
    altura: 'Largura do tecido',
    larguraVies: 'Largura da tira',
    largura: 'Comprimento a cortar',
    comprVies: 'Comprimento da tira',
  },
}

export function FormCalculo({
  modo,
  input,
  resultado,
  isSaving,
  isLoadingLinks,
  riskPicker,
  distributionPicker,
  onChangeInput,
  onSalvar,
}: FormCalculoProps): React.JSX.Element {
  const num = (value: string): string => (value === '' ? '' : value)
  const isRibana = input.tipoDebrum === 'ribana'
  const isVies = modo === 'vies'
  const isFioReto = input.tipoDebrum === 'fio_reto'
  const labels = LABELS_CAMPOS[input.tipoDebrum]
  const comprimentoACortar = resultado?.comprimentoPlacaM ?? null
  const excedeManuseio =
    comprimentoACortar !== null && comprimentoACortar > FIO_RETO_LIMITE_MANUSEIO_M

  /**
   * Troca o tipo de corte dentro do domínio Viés. A altura muda de significado
   * junto (placa de 1,15 m no enviesado, largura do tecido no fio reto), então
   * o valor precisa acompanhar o toggle.
   */
  const trocarTipoVies = (tipo: TipoDebrum): void => {
    if (tipo === input.tipoDebrum) return
    onChangeInput({
      tipoDebrum: tipo,
      alturaPlacaM: tipo === 'fio_reto' ? LARGURA_TECIDO_PADRAO_M : ALTURA_PLACA_PADRAO_M,
    })
  }
  const placasSugeridas = resultado?.placasParaConsumo ?? null
  const totalPecasSolicitadas = input.totalPecas.trim() !== '' ? Number(input.totalPecas) : null
  const sobraProgramada =
    totalPecasSolicitadas !== null &&
    Number.isFinite(totalPecasSolicitadas) &&
    resultado?.pecasProduzidasSugeridas !== null &&
    resultado?.pecasProduzidasSugeridas !== undefined
      ? resultado.pecasProduzidasSugeridas - totalPecasSolicitadas
      : null
  const temRiscoSelecionado = Boolean(riskPicker.riscoSelecionado)
  const diferencaProducaoDistribuicao =
    distributionPicker.producaoRealTotal !== null &&
    totalPecasSolicitadas !== null &&
    Number.isFinite(totalPecasSolicitadas)
      ? totalPecasSolicitadas - distributionPicker.producaoRealTotal
      : null
  const renderMetric = (value: number | null, formatter?: (current: number) => string): string => {
    if (value === null) return '--'
    return formatter ? formatter(value) : String(value)
  }
  const podeSalvar = Boolean(
    resultado &&
      resultado.placasNecessarias !== null &&
      resultado.pecasPorPlaca !== null &&
      resultado.pecasPorPlaca > 0 &&
      // No fio reto o comprimento derivado faz parte do que será persistido.
      (!isFioReto || resultado.comprimentoPlacaM !== null)
  )

  return (
    <div className="debrum-form-shell">
      <div className="debrum-form-main">
        <section className="debrum-surface-card debrum-parameters-card">
          <div className="debrum-compact-card-header">
            <div>
              <span className="debrum-card-kicker">Parâmetros</span>
              <h3 className="debrum-card-title">Corte e demanda</h3>
            </div>
            <span className="debrum-method-chip">
              {isFioReto ? 'Comprimento derivado da demanda' : 'Altura operacional 1,15 m'}
            </span>
          </div>

          {isVies && (
            <div className="debrum-submode-row">
              <span className="debrum-submode-label">Tipo de corte:</span>
              <div className="debrum-submode-options">
                <button
                  type="button"
                  className={`debrum-mode-tab debrum-mode-tab-sm ${!isFioReto ? 'active' : ''}`}
                  aria-pressed={!isFioReto}
                  onClick={() => trocarTipoVies('vies')}
                >
                  Enviesado
                </button>
                <button
                  type="button"
                  className={`debrum-mode-tab debrum-mode-tab-sm ${isFioReto ? 'active' : ''}`}
                  aria-pressed={isFioReto}
                  onClick={() => trocarTipoVies('fio_reto')}
                >
                  Fio reto
                </button>
              </div>
            </div>
          )}

          {!isVies && (
            <div className="gramatura-mode-toggle">
              <label className="gramatura-mode-label">Tipo de debrum:</label>
              <div className="gramatura-mode-options">
                <label className={`gramatura-mode-option ${!isRibana ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="debrum-tipo"
                    value="aberto"
                    checked={!isRibana}
                    onChange={() => onChangeInput({ tipoDebrum: 'aberto' })}
                  />
                  Aberto
                </label>
                <label className={`gramatura-mode-option ${isRibana ? 'active' : ''}`}>
                  <input
                    type="radio"
                    name="debrum-tipo"
                    value="ribana"
                    checked={isRibana}
                    onChange={() => onChangeInput({ tipoDebrum: 'ribana' })}
                  />
                  Ribana
                </label>
              </div>
            </div>
          )}

          <div className="debrum-parameter-grid">
            <div className="form-group">
              <label htmlFor="debrum-altura">{labels.altura}</label>
              <div className="debrum-input-wrapper">
                <input
                  id="debrum-altura"
                  type="number"
                  step="0.01"
                  min="0"
                  value={num(input.alturaPlacaM)}
                  placeholder={isFioReto ? 'Ex: 1.60' : 'Ex: 1.15'}
                  onChange={
                    isFioReto
                      ? (event) => onChangeInput({ alturaPlacaM: event.target.value })
                      : undefined
                  }
                  /* Só o fio reto edita este campo: a largura do tecido varia
                     por rolo, enquanto a placa é sempre de 1,15 m. */
                  readOnly={!isFioReto}
                />
                <span className="debrum-unit">m</span>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="debrum-largura-vies">{labels.larguraVies}</label>
              <div className="debrum-input-wrapper">
                <input
                  id="debrum-largura-vies"
                  type="number"
                  step="0.001"
                  min="0"
                  value={num(input.larguraViesM)}
                  onChange={event => onChangeInput({ larguraViesM: event.target.value })}
                  placeholder="Ex: 0.032"
                />
                <span className="debrum-unit">m</span>
              </div>
            </div>

            {/* No fio reto o comprimento é resultado, não entrada. */}
            {!isFioReto && (
              <div className="form-group">
                <label htmlFor="debrum-largura">{labels.largura}</label>
                <div className="debrum-input-wrapper">
                  <input
                    id="debrum-largura"
                    type="number"
                    step="0.01"
                    min="0"
                    value={num(input.larguraPlacaM)}
                    onChange={event => onChangeInput({ larguraPlacaM: event.target.value })}
                    placeholder="Ex: 1.65"
                  />
                  <span className="debrum-unit">m</span>
                </div>
              </div>
            )}

            <div className="form-group">
              <label htmlFor="debrum-compr-vies">{labels.comprVies}</label>
              <div className="debrum-input-wrapper">
                <input
                  id="debrum-compr-vies"
                  type="number"
                  step="0.01"
                  min="0"
                  value={num(input.comprimentoViesPecaM)}
                  onChange={event =>
                    onChangeInput({ comprimentoViesPecaM: event.target.value })
                  }
                  placeholder="Ex: 0.50"
                />
                <span className="debrum-unit">m</span>
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="debrum-total-pecas">Total de peças</label>
              <input
                id="debrum-total-pecas"
                type="number"
                step="1"
                min="1"
                value={num(input.totalPecas)}
                onChange={event => onChangeInput({ totalPecas: event.target.value })}
                placeholder="Ex: 600"
              />
            </div>

            {!isVies && (
              <div className="form-group">
                <label htmlFor="debrum-gramatura">
                  Gramatura linear
                  <span className="form-label-optional"> opcional</span>
                </label>
                <div className="debrum-input-wrapper">
                  <input
                    id="debrum-gramatura"
                    type="number"
                    step="0.1"
                    min="0"
                    value={num(input.gramaturaLinearGM)}
                    onChange={event => onChangeInput({ gramaturaLinearGM: event.target.value })}
                    placeholder="Ex: 300"
                  />
                  <span className="debrum-unit">g/m</span>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="debrum-surface-card debrum-links-card debrum-links-card-compact">
          <div className="debrum-compact-card-header">
            <div>
              <span className="debrum-card-kicker">Contexto</span>
              <h3 className="debrum-card-title">Vínculos</h3>
            </div>

            {isLoadingLinks && (
              <div className="debrum-inline-status">Carregando vínculos…</div>
            )}
          </div>

          <div className="debrum-link-grid">
            <RiskPicker
              riscosDisponiveis={riskPicker.riscosDisponiveis}
              riscoSelecionado={riskPicker.riscoSelecionado}
              riscoSelecionadoResumo={riskPicker.riscoSelecionadoResumo}
              isRiskPickerOpen={riskPicker.isOpen}
              setIsRiskPickerOpen={riskPicker.setIsOpen}
              riskSearch={riskPicker.search}
              setRiskSearch={riskPicker.setSearch}
              riskPickerRef={riskPicker.pickerRef}
              riscosFiltrados={riskPicker.filtered}
              onSelecionarRisco={riskPicker.onSelect}
              label="Risco de corte"
              helpTitle="Selecione o risco ao qual este cálculo de debrum pertence"
              emptyKicker="Risco"
              emptyTitle="Selecionar risco"
              emptySubtitle={`${riskPicker.riscosDisponiveis.length} riscos disponíveis`}
              selectedKicker="Risco vinculado"
              clearOptionTitle="Sem risco vinculado"
              clearOptionSubtitle="Mantém o cálculo salvo sem referência a um risco específico."
              searchPlaceholder="Buscar por arquivo, referência, gramatura ou média por peça"
              hintText="Filtra distribuições compatíveis."
            />

            <DistributionPicker
              distribuicoesDisponiveis={distributionPicker.distribuicoesDisponiveis}
              distribuicaoSelecionada={distributionPicker.distribuicaoSelecionada}
              isDistributionPickerOpen={distributionPicker.isOpen}
              setIsDistributionPickerOpen={distributionPicker.setIsOpen}
              distributionSearch={distributionPicker.search}
              setDistributionSearch={distributionPicker.setSearch}
              distributionPickerRef={distributionPicker.pickerRef}
              distribuicoesFiltradas={distributionPicker.filtered}
              onSelecionarDistribuicao={distributionPicker.onSelect}
              disabled={!temRiscoSelecionado}
            />

            {distributionPicker.distribuicaoSelecionada && distributionPicker.producaoRealTotal !== null && (
              <div className="debrum-inline-status debrum-field-full">
                Produção real do plano: <strong>{distributionPicker.producaoRealTotal} peças</strong>.
                {diferencaProducaoDistribuicao === 0
                  ? ' Total do cálculo alinhado com a distribuição.'
                  : ` Diferença atual: ${diferencaProducaoDistribuicao ?? 0} peças.`}
              </div>
            )}

            <details className="debrum-notes-details debrum-field-full">
              <summary>Observações</summary>
              <div className="form-group">
                <label htmlFor="debrum-obs">Observações do registro</label>
                <textarea
                  id="debrum-obs"
                  rows={2}
                  maxLength={500}
                  value={input.observacoes}
                  onChange={event => onChangeInput({ observacoes: event.target.value })}
                  placeholder="Referências do pedido, cor do viés, observações de produção..."
                />
              </div>
            </details>
          </div>
        </section>
      </div>

      <aside className={`debrum-result-panel ${resultado ? 'has-result' : 'is-empty'}`}>
        <div className="debrum-result-header">
          <div>
            <span className="debrum-card-kicker">Resultado</span>
            <h3 className="debrum-card-title">Projeção</h3>
          </div>
        </div>

        {resultado ? (
          <>
            <div className="debrum-result-sequence">
              <span>{isRibana ? 'Rendimento' : 'Sequência'}</span>
              <strong>
                {isFioReto ? (
                  <>
                    {renderMetric(resultado.tirasPorPlaca)} tiras/fileira ×{' '}
                    {renderMetric(resultado.pecasPorTira)} fileiras ={' '}
                    {renderMetric(resultado.pecasPorPlaca)} tiras
                  </>
                ) : isRibana ? (
                  <>
                    {renderMetric(resultado.tirasPorPlaca)} tiras → {renderMetric(resultado.pecasPorPlaca)}{' '}
                    peças/placa
                  </>
                ) : (
                  <>
                    {renderMetric(resultado.tirasPorPlaca)} × {renderMetric(resultado.pecasPorTira)} ={' '}
                    {renderMetric(resultado.pecasPorPlaca)} peças/placa
                  </>
                )}
              </strong>
            </div>

            <div className="debrum-resultado-grid debrum-resultado-grid-compact">
              {/* Fio reto: corte contínuo. Em vez de placas, o que interessa é
                  o comprimento a cortar e de onde ele saiu. */}
              {isFioReto ? (
                <div className="debrum-resultado-item debrum-resultado-destaque">
                  <span className="debrum-resultado-label">Comprimento a cortar</span>
                  <strong className="debrum-resultado-valor">
                    {renderMetric(comprimentoACortar, current => `${current.toFixed(2)} m`)}
                  </strong>
                  <small className="debrum-resultado-sub">
                    {resultado.comprimentoUtilM !== null
                      ? `${resultado.comprimentoUtilM.toFixed(2)} + ${FIO_RETO_MARGEM_SEGURANCA_M.toFixed(2)} de margem`
                      : 'aguardando fileiras'}
                  </small>
                </div>
              ) : (
                <>
                  <div className="debrum-resultado-item debrum-resultado-destaque">
                    <span className="debrum-resultado-label">Placas exatas</span>
                    <strong className="debrum-resultado-valor">
                      {renderMetric(resultado.placasNecessarias, current => current.toFixed(2))}
                    </strong>
                  </div>

                  <div className="debrum-resultado-item">
                    <span className="debrum-resultado-label">Consumo</span>
                    <strong className="debrum-resultado-valor">{renderMetric(placasSugeridas)}</strong>
                    <small className="debrum-resultado-sub">placas</small>
                  </div>
                </>
              )}

              <div className="debrum-resultado-item">
                <span className="debrum-resultado-label">{isFioReto ? 'Tiras' : 'Produção'}</span>
                <strong className="debrum-resultado-valor">
                  {renderMetric(resultado.pecasProduzidasSugeridas)}
                </strong>
                <small className="debrum-resultado-sub">
                  {sobraProgramada !== null
                    ? `${sobraProgramada} acima da demanda`
                    : 'sugerida'}
                </small>
              </div>

              {!isVies && (
                <>
                  <div className="debrum-resultado-item debrum-resultado-destaque">
                    <span className="debrum-resultado-label">Peso técnico</span>
                    <strong className="debrum-resultado-valor">
                      {renderMetric(resultado.pesoUnitarioTecnicoG, current => `${current.toFixed(2)} g`)}
                    </strong>
                  </div>

                  <div className="debrum-resultado-item debrum-resultado-destaque">
                    <span className="debrum-resultado-label">Peso placas</span>
                    <strong className="debrum-resultado-valor">
                      {renderMetric(resultado.pesoTotalPlacasG, current => `${current.toFixed(2)} g`)}
                    </strong>
                    <small className="debrum-resultado-sub">
                      {resultado.gramaturaLinearGM !== null && resultado.placasParaConsumo !== null
                        ? `${resultado.placasParaConsumo} × ${resultado.alturaPlacaRealM.toFixed(2)} m`
                        : 'gramatura pendente' }
                    </small>
                  </div>
                </>
              )}

              {isVies && !isFioReto && (
                <div className="debrum-resultado-item debrum-resultado-destaque">
                  <span className="debrum-resultado-label">Metragem total</span>
                  <strong className="debrum-resultado-valor">
                    {renderMetric(resultado.metragemTotalM, current => `${current.toFixed(2)} m`)}
                  </strong>
                  <small className="debrum-resultado-sub">
                    {resultado.placasParaConsumo !== null
                      ? `${resultado.placasParaConsumo} × 2 + 3`
                      : 'aguardando placas'}
                  </small>
                </div>
              )}

              {isFioReto && (
                <div className="debrum-resultado-item">
                  <span className="debrum-resultado-label">Fileiras</span>
                  <strong className="debrum-resultado-valor">
                    {renderMetric(resultado.pecasPorTira)}
                  </strong>
                  <small className="debrum-resultado-sub">
                    {input.comprimentoViesPecaM.trim() !== ''
                      ? `de ${input.comprimentoViesPecaM} m`
                      : 'conjuntos de tiras'}
                  </small>
                </div>
              )}
            </div>

            {!isVies && resultado.gramaturaPorPecaG !== null && (
              <div className="debrum-highlight-chip">
                Consumo rateado do lote: <strong>{resultado.gramaturaPorPecaG} g/peça</strong>
              </div>
            )}

            {isVies && resultado.metragemPorPecaM !== null && (
              <div className="debrum-highlight-chip">
                Metragem por peça: <strong>{resultado.metragemPorPecaM} m/peça</strong>
              </div>
            )}

            {excedeManuseio && (
              <div className="debrum-inline-status debrum-inline-status-warning">
                Peça de tecido com mais de {FIO_RETO_LIMITE_MANUSEIO_M} m fica difícil de
                manusear na mesa. Considere dividir a demanda em mais de um corte.
              </div>
            )}
          </>
        ) : (
          <div className="debrum-empty-result debrum-empty-result-compact">
            <p className="debrum-empty-result-title">Aguardando parâmetros</p>
            <div className="debrum-empty-formulas">
              <span className="debrum-formula-pill">Sequência</span>
              <span className="debrum-formula-pill">{isFioReto ? 'Comprimento' : 'Placas'}</span>
              {!isVies && <span className="debrum-formula-pill">Peso técnico</span>}
              {isVies && <span className="debrum-formula-pill">Metragem</span>}
            </div>
          </div>
        )}

        <div className="debrum-form-actions">
          <button
            type="button"
            className="btn btn-primary debrum-save-button"
            onClick={onSalvar}
            disabled={!podeSalvar || isSaving}
          >
            {isSaving ? 'Salvando…' : 'Salvar no histórico'}
          </button>
        </div>
      </aside>
    </div>
  )
}