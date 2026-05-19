import React, { type RefObject } from 'react'
import { RiskPicker } from '../../distribuicao/components/RiskPicker'
import { DistributionPicker } from './DistributionPicker'
import type { DebrumInput, DebrumResultado } from '../../../types/debrum.types'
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
  isOpen: boolean
  setIsOpen: (open: boolean) => void
  search: string
  setSearch: (search: string) => void
  pickerRef: RefObject<HTMLDivElement | null>
  filtered: DistribuicaoHistoricoListItem[]
  onSelect: (distributionId: number | null) => void
}

interface FormCalculoProps {
  input: DebrumInput
  resultado: DebrumResultado | null
  isSaving: boolean
  isLoadingLinks: boolean
  riskPicker: RiskPickerState
  distributionPicker: DistributionPickerState
  onChangeInput: (patch: Partial<DebrumInput>) => void
  onSalvar: () => void
}

export function FormCalculo({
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
  const placasSugeridas = resultado?.placasNecessarias !== null && resultado?.placasNecessarias !== undefined
    ? Math.ceil(resultado.placasNecessarias)
    : null
  const totalPecasSolicitadas = input.totalPecas.trim() !== '' ? Number(input.totalPecas) : null
  const sobraProgramada =
    totalPecasSolicitadas !== null &&
    Number.isFinite(totalPecasSolicitadas) &&
    resultado?.pecasProduzidasSugeridas !== null &&
    resultado?.pecasProduzidasSugeridas !== undefined
      ? resultado.pecasProduzidasSugeridas - totalPecasSolicitadas
      : null
  const temRiscoSelecionado = Boolean(riskPicker.riscoSelecionado)
  const renderMetric = (value: number | null, formatter?: (current: number) => string): string => {
    if (value === null) return '--'
    return formatter ? formatter(value) : String(value)
  }
  const podeSalvar = Boolean(
    resultado && resultado.placasNecessarias !== null && resultado.pecasPorPlaca !== null && resultado.pecasPorPlaca > 0
  )

  return (
    <div className="debrum-form-shell">
      <div className="debrum-form-main">
        <div className="debrum-section-grid">
          <section className="debrum-surface-card debrum-card-base debrum-card-step">
            <div className="debrum-card-header">
              <span className="debrum-card-kicker">Passo 1</span>
              <h3 className="debrum-card-title">Tiras de viés na placa</h3>
              <p className="debrum-card-description">
                Altura fixa de 1,15 m dividida pela largura de cada viés.
              </p>
            </div>

            <div className="debrum-input-grid debrum-input-grid-2">
              <div className="form-group">
                <label htmlFor="debrum-altura">Altura da placa (m)</label>
                <div className="debrum-input-wrapper">
                  <input
                    id="debrum-altura"
                    type="number"
                    step="0.01"
                    min="0"
                    value={num(input.alturaPlacaM)}
                    placeholder="Ex: 1.15"
                    readOnly
                  />
                  <span className="debrum-unit">m</span>
                </div>
                <small className="form-hint">Valor fixo do método real de corte.</small>
              </div>

              <div className="form-group">
                <label htmlFor="debrum-largura-vies">Largura do viés (m)</label>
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
            </div>

            <div className="debrum-step-hint">1,15 ÷ largura do viés = tiras possíveis por placa</div>
          </section>

          <section className="debrum-surface-card debrum-card-consumo debrum-card-step">
            <div className="debrum-card-header">
              <span className="debrum-card-kicker">Passo 2</span>
              <h3 className="debrum-card-title">Peças por tira</h3>
              <p className="debrum-card-description">
                Largura da placa dividida pelo comprimento do viés por peça.
              </p>
            </div>

            <div className="debrum-input-grid debrum-input-grid-2">
              <div className="form-group">
                <label htmlFor="debrum-largura">Largura da placa (m)</label>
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

              <div className="form-group">
                <label htmlFor="debrum-compr-vies">Comprimento de viés por peça (m)</label>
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
            </div>

            <div className="debrum-step-hint">largura da placa ÷ comprimento do viés = peças por tira</div>
          </section>

          <section className="debrum-surface-card debrum-card-demanda debrum-card-step">
            <div className="debrum-card-header">
              <span className="debrum-card-kicker">Passo 3</span>
              <h3 className="debrum-card-title">Peças por placa e demanda</h3>
              <p className="debrum-card-description">
                Aqui entram a demanda total e a gramatura opcional do tecido do viés.
              </p>
            </div>

            <div className="debrum-input-grid debrum-input-grid-2">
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

              <div className="form-group">
                <label htmlFor="debrum-gramatura">
                  Gramatura do tecido de viés (g/m²)
                  <span className="form-label-optional"> opcional</span>
                </label>
                <div className="debrum-input-wrapper">
                  <input
                    id="debrum-gramatura"
                    type="number"
                    step="0.1"
                    min="0"
                    value={num(input.gramaturaViesGm2)}
                    onChange={event => onChangeInput({ gramaturaViesGm2: event.target.value })}
                    placeholder="Ex: 180"
                  />
                  <span className="debrum-unit">g/m²</span>
                </div>
                <small className="form-hint">
                  Quando preenchida, a tela também calcula quantos gramas de viés entram em cada peça.
                </small>
              </div>
            </div>

            <div className="debrum-step-hint">tiras de viés × peças por tira = peças por placa; total ÷ peças por placa = placas</div>
          </section>
        </div>

        <section className="debrum-surface-card debrum-links-card">
          <div className="debrum-card-header">
            <span className="debrum-card-kicker">Contexto do Registro</span>
            <h3 className="debrum-card-title">Vínculos inteligentes</h3>
            <p className="debrum-card-description">
              Em vez de digitar IDs, selecione o risco e a distribuição a partir do histórico do sistema.
            </p>
          </div>

          {isLoadingLinks && (
            <div className="debrum-inline-status">Carregando opções de vínculo…</div>
          )}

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
              label="Vincular ao Risco de Corte:"
              helpTitle="Selecione o risco ao qual este cálculo de debrum pertence"
              emptyKicker="Escolha o risco que dá contexto ao cálculo"
              emptyTitle="Selecionar risco"
              emptySubtitle={`${riskPicker.riscosDisponiveis.length} riscos prontos para vinculação`}
              selectedKicker="Risco vinculado"
              clearOptionTitle="Sem risco vinculado"
              clearOptionSubtitle="Mantém o cálculo salvo sem referência a um risco específico."
              searchPlaceholder="Buscar por arquivo, referência, gramatura ou média por peça"
              hintText="O risco define o contexto do cálculo e habilita o filtro do histórico de distribuições."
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

            <div className="form-group debrum-field-full">
              <label htmlFor="debrum-obs">Observações</label>
              <textarea
                id="debrum-obs"
                rows={3}
                maxLength={500}
                value={input.observacoes}
                onChange={event => onChangeInput({ observacoes: event.target.value })}
                placeholder="Referências do pedido, cor do viés, observações de produção..."
              />
            </div>
          </div>
        </section>
      </div>

      <aside className={`debrum-result-panel ${resultado ? 'has-result' : 'is-empty'}`}>
        <div className="debrum-card-header">
          <span className="debrum-card-kicker">Resultado em Tempo Real</span>
          <h3 className="debrum-card-title">Projeção de corte</h3>
          <p className="debrum-card-description">
            O painel segue a ordem operacional: tiras, peças por tira, peças por placa e placas.
          </p>
        </div>

        {resultado ? (
          <>
            <div className="debrum-resultado-grid">
              <div className="debrum-resultado-item">
                <span className="debrum-resultado-label">1. Tiras de viés</span>
                <strong className="debrum-resultado-valor">{renderMetric(resultado.tirasPorPlaca)}</strong>
              </div>
              <div className="debrum-resultado-item">
                <span className="debrum-resultado-label">2. Peças por tira</span>
                <strong className="debrum-resultado-valor">{renderMetric(resultado.pecasPorTira)}</strong>
              </div>
              <div className="debrum-resultado-item">
                <span className="debrum-resultado-label">3. Peças por placa</span>
                <strong className="debrum-resultado-valor">{renderMetric(resultado.pecasPorPlaca)}</strong>
              </div>
              <div className="debrum-resultado-item debrum-resultado-destaque">
                <span className="debrum-resultado-label">4. Placas exatas</span>
                <strong className="debrum-resultado-valor">
                  {renderMetric(resultado.placasNecessarias, current => current.toFixed(2))}
                </strong>
                <small className="debrum-resultado-sub">
                  {placasSugeridas !== null
                    ? `${placasSugeridas} placas sugeridas para programação do corte`
                    : 'Preencha a demanda total para calcular as placas'}
                </small>
              </div>

              <div className="debrum-resultado-item">
                <span className="debrum-resultado-label">5. Produção com placas exatas</span>
                <strong className="debrum-resultado-valor">
                  {renderMetric(resultado.pecasProduzidasExatas, current => current.toFixed(2))}
                </strong>
                <small className="debrum-resultado-sub">
                  Usa a mesma quantidade fracionada de placas exibida ao operador.
                </small>
              </div>

              <div className="debrum-resultado-item debrum-resultado-destaque">
                <span className="debrum-resultado-label">6. Produção com placas sugeridas</span>
                <strong className="debrum-resultado-valor">
                  {renderMetric(resultado.pecasProduzidasSugeridas)}
                </strong>
                <small className="debrum-resultado-sub">
                  {sobraProgramada !== null
                    ? `${sobraProgramada} peças acima da demanda na programação inteira`
                    : 'Arredonda para a programação inteira sugerida'}
                </small>
              </div>
            </div>

            {resultado.gramaturaPorPecaG !== null && (
              <div className="debrum-highlight-chip">
                Gramatura adicional de viés: <strong>{resultado.gramaturaPorPecaG} g/peça</strong>
              </div>
            )}
          </>
        ) : (
          <div className="debrum-empty-result">
            <p className="debrum-empty-result-title">Use metros nos campos variáveis para ver a projeção.</p>
            <div className="debrum-empty-formulas">
              <span className="debrum-formula-pill">1. Tiras = altura da placa ÷ largura do viés</span>
              <span className="debrum-formula-pill">2. Peças/tira = largura da placa ÷ comprimento por peça</span>
              <span className="debrum-formula-pill">3. Peças/placa = tiras de viés × peças por tira</span>
              <span className="debrum-formula-pill">4. Placas = total de peças ÷ peças por placa</span>
              <span className="debrum-formula-pill">5. Produção exata = placas exibidas × peças por placa</span>
              <span className="debrum-formula-pill">6. Produção sugerida = placas inteiras sugeridas × peças por placa</span>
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