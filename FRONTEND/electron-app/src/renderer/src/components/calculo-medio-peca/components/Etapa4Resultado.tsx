import React from 'react'
import {
  CalculoIntermediario,
  useRiscoCorte
} from '../../../contexts/RiscoCorteContext'
import { useCalculo, useGramatura } from '../hooks'
import { montarNomeFinal } from '../../../utils/nome-arquivo'

interface Etapa4ResultadoProps {
  // Mantidos para compat com a composição em `index.tsx`. Os hooks ainda são
  // injetados via props mesmo que apenas alguns campos sejam consumidos aqui.
  gramaturaHook: ReturnType<typeof useGramatura>
  calculoHook: ReturnType<typeof useCalculo>
}

function formatNumber(value: number, decimals = 2): string {
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })
}

function isLengthCalculation(calculos: CalculoIntermediario): boolean {
  return calculos.calculation_mode === 'length' || calculos.resource_unit === 'm'
}

function formatAverage(value: number, calculos: CalculoIntermediario): string {
  return isLengthCalculation(calculos)
    ? `${formatNumber(value, 3)} m`
    : `${formatNumber(value, 0)} g`
}

function formatResource(value: number, calculos: CalculoIntermediario): string {
  return isLengthCalculation(calculos)
    ? `${formatNumber(value, 3)} m`
    : `${formatNumber(value, 3)} kg`
}

function getPesoRoupa(calculos: CalculoIntermediario): number {
  if (typeof calculos.peso_roupa_g_peca === 'number') {
    return calculos.peso_roupa_g_peca
  }

  const pesoDebrum = Math.round(calculos.peso_debrum_g_peca ?? 0)
  return calculos.peso_medio_final - pesoDebrum
}

function renderBreakdownPesos(calculos: CalculoIntermediario): React.JSX.Element {
  if (isLengthCalculation(calculos)) {
    return (
      <div className="resultado-breakdown-grid">
        <div className="resultado-breakdown-item">
          <span className="resultado-breakdown-label">Média sem margem</span>
          <strong className="resultado-breakdown-value">
            {formatAverage(calculos.peso_medio_sem_seguranca, calculos)}
          </strong>
        </div>
        <div className="resultado-breakdown-item">
          <span className="resultado-breakdown-label">Margem final</span>
          <strong className="resultado-breakdown-value">
            +{formatNumber(calculos.margem_final_por_peca ?? 0.02, 2)} m
          </strong>
        </div>
        <div className="resultado-breakdown-item is-total">
          <span className="resultado-breakdown-label">Total usado</span>
          <strong className="resultado-breakdown-value">
            {formatAverage(calculos.peso_medio_final, calculos)}
          </strong>
        </div>
      </div>
    )
  }

  const pesoRoupa = getPesoRoupa(calculos)
  const pesoDebrum = calculos.peso_debrum_g_peca ?? 0

  return (
    <div className="resultado-breakdown-grid">
      <div className="resultado-breakdown-item">
        <span className="resultado-breakdown-label">Roupa</span>
        <strong className="resultado-breakdown-value">{pesoRoupa} g</strong>
      </div>
      <div className="resultado-breakdown-item">
        <span className="resultado-breakdown-label">Debrum técnico</span>
        <strong className="resultado-breakdown-value">+{formatNumber(pesoDebrum)} g</strong>
      </div>
      <div className="resultado-breakdown-item is-total">
        <span className="resultado-breakdown-label">Total usado</span>
        <strong className="resultado-breakdown-value">{calculos.peso_medio_final} g</strong>
      </div>
    </div>
  )
}

/** Lista de debruns do cálculo, com fallback para o campo singular legado. */
function getDebrunsIntegrados(calculos: CalculoIntermediario): CalculoIntermediario['debruns_integrados'] {
  if (calculos.debruns_integrados && calculos.debruns_integrados.length > 0) {
    return calculos.debruns_integrados
  }
  return calculos.debrum_integrado ? [calculos.debrum_integrado] : []
}

function renderDebrumInfo(calculos: CalculoIntermediario): React.JSX.Element | null {
  const debruns = getDebrunsIntegrados(calculos) ?? []
  if (debruns.length === 0) return null

  const somaTecnica = debruns.reduce((acc, d) => acc + (d.peso_unitario_tecnico_g ?? 0), 0)

  return (
    <div className="resultado-debrum-meta">
      {debruns.map((debrum, idx) => {
        const gramaturaLinear = debrum.gramatura_linear_g_m ?? debrum.gramatura_vies_g_m2
        const consumoFechado =
          debrum.placas_necessarias !== null && debrum.placas_para_consumo !== null
        const isRibana = debrum.tipo_debrum === 'ribana'
        const titulo = debrum.nome || `Debrum ${idx + 1}`

        return (
          <div className="resultado-debrum-item" key={debrum.debrum_run_id ?? `debrum-${idx}`}>
            <p className="resultado-debrum-titulo">
              {debruns.length > 1 && <strong>{titulo} · </strong>}
              <span className={`debrum-badge ${isRibana ? 'debrum-badge-ribana' : 'debrum-badge-aberto'}`}>
                {isRibana ? 'Ribana' : 'Aberto'}
              </span>
            </p>
            <p>
              <strong>{isRibana ? 'Placa:' : 'Placa:'}</strong>{' '}
              {formatNumber(debrum.altura_placa_m)} m operacional /{' '}
              {formatNumber(debrum.altura_placa_real_m)} m consumo x {formatNumber(debrum.largura_placa_m)} m{' '}
              {isRibana ? '(largura ribana)' : ''}
            </p>
            <p>
              <strong>{isRibana ? 'Debrum:' : 'Viés:'}</strong> {formatNumber(debrum.largura_vies_m, 3)} m x{' '}
              {formatNumber(debrum.comprimento_vies_peca_m)} m{isRibana ? '/tira' : '/peça'}
            </p>
            <p>
              <strong>Gramatura linear:</strong> {formatNumber(gramaturaLinear)} g/m
            </p>
            <p>
              <strong>Peças por placa:</strong> {debrum.pecas_por_placa}{' '}
              {consumoFechado
                ? `(${formatNumber(debrum.placas_necessarias ?? 0)} exatas / ${debrum.placas_para_consumo} consumo)`
                : '(aguardando distribuição)'}
            </p>
            <p>
              <strong>Peso técnico:</strong> {formatNumber(debrum.peso_unitario_tecnico_g)} g/peça
            </p>
            {typeof debrum.gramatura_por_peca_g === 'number' && (
              <p>
                <strong>Rateio do lote:</strong> {formatNumber(debrum.gramatura_por_peca_g)} g/peça
              </p>
            )}
            {typeof debrum.peso_total_placas_g === 'number' && (
              <p>
                <strong>Peso das placas:</strong> {formatNumber(debrum.peso_total_placas_g)} g
              </p>
            )}
          </div>
        )
      })}
      {debruns.length > 1 && (
        <p className="resultado-debrum-soma">
          <strong>Soma dos debruns:</strong> {formatNumber(somaTecnica)} g/peça → acréscimo de{' '}
          <strong>+{Math.round(somaTecnica)} g</strong> na média (arredondado uma vez sobre o total)
        </p>
      )}
    </div>
  )
}

/**
 * Etapa 4 — Resultado.
 *
 * Itera sobre `resultadosPorBloco` (1 entrada por bloco/cor da Etapa 2). Cada
 * bloco é renderizado como uma seção independente:
 *  - Cabeçalho com o nome final salvo (ex.: `amarelo_63737_2ref`).
 *  - 1 card por modelo (no caso multi-modelo) OU 1 card único.
 *
 * O total de registros é a soma dos modelos de cada bloco (cada modelo dentro
 * de um bloco vira 1 linha em `risk_cut`).
 */
export function Etapa4Resultado({
  calculoHook
}: Etapa4ResultadoProps): React.JSX.Element | null {
  const { blocosGramatura, resultadosPorBloco, nomeArquivo } = useRiscoCorte()
  const { handleSalvarResultado, handleDescartarResultado } = calculoHook

  const blocosComResultado = blocosGramatura.filter(b => !!resultadosPorBloco[b.id])
  if (blocosComResultado.length === 0) return null

  // Total de registros = soma de modelos por bloco (ou 1 por bloco no caso
  // single-modelo).
  const totalRegistros = blocosComResultado.reduce((acc, b) => {
    const r = resultadosPorBloco[b.id]
    if (!r) return acc
    if (r.kind === 'multiplos') return acc + r.data.quantidade_modelos
    return acc + 1
  }, 0)

  const haMultiplosBlocos = blocosComResultado.length > 1

  return (
    <div className="step-content">
      <h3>✅ Cálculo Concluído</h3>

      {haMultiplosBlocos && (
        <div className="multiplos-resultados-header">
          <div className="header-icon">🎨</div>
          <div className="header-content">
            <strong>
              {blocosComResultado.length} médias calculadas — {totalRegistros}{' '}
              registro(s) gerado(s)
            </strong>
            <p>
              Cada cor é salva como registro independente no histórico. Você
              pode descartar todas ou confirmá-las.
            </p>
          </div>
        </div>
      )}

      <div className="resultados-blocos-lista">
        {blocosComResultado.map(bloco => {
          const r = resultadosPorBloco[bloco.id]
          if (!r) return null
          const nomeFinal = montarNomeFinal(bloco.nome, nomeArquivo)

          return (
            <section key={bloco.id} className="resultado-bloco-secao">
              <header className="resultado-bloco-header">
                <span className="resultado-bloco-icon">🎨</span>
                <div className="resultado-bloco-titulo">
                  <strong>{bloco.nome.trim() || 'Padrão'}</strong>
                  <small className="resultado-bloco-nome-final">
                    Salvo como <code>{nomeFinal}</code>
                  </small>
                </div>
              </header>

              {r.kind === 'multiplos' ? (
                <div className="resultados-grid">
                  {r.data.resultados.map(res => (
                    <div
                      key={`${bloco.id}-${res.modelo_base}`}
                      className="resultado-modelo-card"
                    >
                      <div className="modelo-header">
                        <span className="modelo-icon">📦</span>
                        <h4>{res.modelo_base}</h4>
                      </div>

                      <div className="peso-medio-destaque">
                        <div className="peso-valor">
                          {formatAverage(res.average_piece_consumption ?? res.peso_medio_gramas_peca, res.calculos_intermediarios)}
                        </div>
                        <p className="peso-label">peso médio/peça</p>
                        {renderBreakdownPesos(res.calculos_intermediarios)}
                      </div>

                      <div className="modelo-detalhes">
                        <p>
                          <strong>Comprimento total:</strong>{' '}
                          {(
                            res.calculos_intermediarios?.largura_total_cm ?? 0
                          ).toFixed(2)}{' '}
                          cm
                        </p>
                        <p>
                          <strong>Peso total:</strong>{' '}
                          {formatResource(
                            res.total_resource_consumption ??
                              res.calculos_intermediarios?.total_resource_consumption ??
                              res.calculos_intermediarios?.peso_total_kg ??
                              0,
                            res.calculos_intermediarios
                          )}
                        </p>
                        <p>
                          <strong>Qtd peças:</strong>{' '}
                          {res.quantidade_total_pecas}
                        </p>
                        <p>
                          <strong>Peso roupa:</strong>{' '}
                          {getPesoRoupa(res.calculos_intermediarios)} g
                        </p>
                        <p>
                          <strong>Peso Debrum técnico:</strong>{' '}
                          +{formatNumber(res.calculos_intermediarios.peso_debrum_g_peca ?? 0)} g
                        </p>
                      </div>

                      {renderDebrumInfo(res.calculos_intermediarios)}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="resultado-destaque">
                  <div className="peso-medio-card">
                    <h4>Peso Final por Peça</h4>
                    <div className="peso-valor">
                      {formatAverage(r.data.average_piece_consumption ?? r.data.peso_medio_gramas_peca, r.data.calculos_intermediarios)}
                    </div>
                    <p className="peso-descricao">
                      Valor final usado na distribuição: roupa + debrum
                    </p>
                    {renderBreakdownPesos(r.data.calculos_intermediarios)}
                  </div>

                  <div className="resultado-detalhes">
                    <div className="detalhe-card">
                      <h5>Informações do Cálculo</h5>
                      <p>
                        <strong>Comprimento total:</strong>{' '}
                        {r.data.largura_total_cm.toFixed(2)} cm
                      </p>
                      <p>
                        <strong>Peso total:</strong>{' '}
                        {formatResource(r.data.total_resource_consumption ?? r.data.peso_total_kg, r.data.calculos_intermediarios)}
                      </p>
                      <p>
                        <strong>Quantidade de peças:</strong>{' '}
                        {r.data.quantidade_total_pecas}
                      </p>
                      <p>
                        <strong>Gramatura utilizada:</strong>{' '}
                        {r.data.gramatura_metro} g/m
                      </p>
                      <p>
                        <strong>Peso roupa:</strong>{' '}
                        {getPesoRoupa(r.data.calculos_intermediarios)} g
                      </p>
                      <p>
                        <strong>Peso Debrum técnico:</strong>{' '}
                        +{formatNumber(r.data.calculos_intermediarios.peso_debrum_g_peca ?? 0)} g
                      </p>
                    </div>

                    <div className="detalhe-card">
                      <h5>Cálculos Intermediários</h5>
                      <p>
                        <strong>Peso médio sem segurança:</strong>{' '}
                        {r.data.calculos_intermediarios.peso_medio_sem_seguranca.toFixed(
                          2
                        )}{' '}
                        g
                      </p>
                      <p>
                        <strong>Margem de segurança:</strong> +1g
                      </p>
                      <p>
                        <strong>Peso final (média):</strong>{' '}
                        {r.data.calculos_intermediarios.peso_medio_final} g
                      </p>
                    </div>

                    <div className="detalhe-card">
                      <h5>Debrum Integrado</h5>
                      {renderDebrumInfo(r.data.calculos_intermediarios) ?? (
                        <p>Sem debrum integrado neste cálculo.</p>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>
          )
        })}
      </div>

      <div className="wizard-actions final">
        <button onClick={handleDescartarResultado} className="btn-danger">
          Descartar{totalRegistros > 1 ? ' Todos' : ''}
        </button>
        <button onClick={handleSalvarResultado} className="btn-success">
          Confirmar e Salvar
          {totalRegistros > 1 ? ` (${totalRegistros} registros)` : ''}
        </button>
      </div>

      <p className="resultado-info">
        {totalRegistros > 1
          ? `Os ${totalRegistros} resultados foram automaticamente salvos no histórico. Você pode descartá-los ou confirmá-los.`
          : 'O resultado foi automaticamente salvo no histórico. Você pode descartá-lo ou confirmá-lo para continuar.'}
      </p>
    </div>
  )
}

