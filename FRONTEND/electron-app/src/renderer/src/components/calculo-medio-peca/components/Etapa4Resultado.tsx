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

/** Rótulos que trocam de "peso" para "metragem" no modo de cálculo por metro. */
function labelTotal(calculos: CalculoIntermediario): string {
  return isLengthCalculation(calculos) ? 'Metragem total' : 'Peso total'
}

function labelMedia(calculos: CalculoIntermediario): string {
  return isLengthCalculation(calculos) ? 'metragem média/peça' : 'peso médio/peça'
}

function getPesoRoupa(calculos: CalculoIntermediario): number {
  if (typeof calculos.peso_roupa_g_peca === 'number') {
    return calculos.peso_roupa_g_peca
  }

  const pesoDebrum = Math.round(calculos.peso_debrum_g_peca ?? 0)
  return calculos.peso_medio_final - pesoDebrum
}

/** Lista de debruns do cálculo, com fallback para o campo singular legado. */
function getDebrunsIntegrados(calculos: CalculoIntermediario): CalculoIntermediario['debruns_integrados'] {
  if (calculos.debruns_integrados && calculos.debruns_integrados.length > 0) {
    return calculos.debruns_integrados
  }
  return calculos.debrum_integrado ? [calculos.debrum_integrado] : []
}

/** Equação `parcela + parcela = total` exibida como chips numa linha. */
function EquacaoChips({ calculos }: { calculos: CalculoIntermediario }): React.JSX.Element {
  if (isLengthCalculation(calculos)) {
    const metragemVies = calculos.peso_debrum_g_peca ?? 0

    return (
      <div className="resultado-equacao">
        <span className="equacao-chip">
          média <strong>{formatAverage(calculos.peso_medio_sem_seguranca, calculos)}</strong>
        </span>
        <span className="equacao-operador">+</span>
        <span className="equacao-chip">
          margem <strong>{formatNumber(calculos.margem_final_por_peca ?? 0.01, 2)} m</strong>
        </span>
        {metragemVies > 0 && (
          <>
            <span className="equacao-operador">+</span>
            <span className="equacao-chip">
              viés <strong>{formatNumber(metragemVies, 4)} m</strong>
            </span>
          </>
        )}
        <span className="equacao-operador">=</span>
        <span className="equacao-chip is-total">
          total <strong>{formatAverage(calculos.peso_medio_final, calculos)}</strong>
        </span>
      </div>
    )
  }

  const pesoDebrum = calculos.peso_debrum_g_peca ?? 0

  return (
    <div className="resultado-equacao">
      <span className="equacao-chip">
        roupa <strong>{getPesoRoupa(calculos)} g</strong>
      </span>
      <span className="equacao-operador">+</span>
      <span className="equacao-chip">
        debrum <strong>{formatNumber(pesoDebrum)} g</strong>
      </span>
      <span className="equacao-operador">=</span>
      <span className="equacao-chip is-total">
        total <strong>{calculos.peso_medio_final} g</strong>
      </span>
    </div>
  )
}

function tituloTipoDebrum(tipo: string): string {
  if (tipo === 'vies') return 'Viés'
  if (tipo === 'ribana') return 'Ribana'
  return 'Aberto'
}

function DebrumDetails({ calculos }: { calculos: CalculoIntermediario }): React.JSX.Element | null {
  const debruns = getDebrunsIntegrados(calculos) ?? []
  if (debruns.length === 0) return null

  const isLength = isLengthCalculation(calculos)
  const somaTecnica = debruns.reduce((acc, d) => acc + (d.peso_unitario_tecnico_g ?? 0), 0)
  const somaMetragem = debruns.reduce((acc, d) => acc + (d.metragem_por_peca_vies_m ?? 0), 0)

  const resumo = isLength
    ? `${debruns.length > 1 ? `${debruns.length} viés` : 'Viés'} · ${formatNumber(somaMetragem, 4)} m/peça`
    : debruns.length === 1
      ? `${tituloTipoDebrum(debruns[0].tipo_debrum)} · ${formatNumber(somaTecnica)} g/peça`
      : `${debruns.length} debruns · ${formatNumber(somaTecnica)} g/peça`

  return (
    <details className="resultado-debrum-details">
      <summary>{isLength ? 'Viés integrado' : 'Debrum integrado'} — {resumo}</summary>
      <div className="resultado-debrum-meta">
        {debruns.map((debrum, idx) => {
          const gramaturaLinear = debrum.gramatura_linear_g_m ?? debrum.gramatura_vies_g_m2
          const consumoFechado =
            debrum.placas_necessarias !== null && debrum.placas_para_consumo !== null
          const isRibana = debrum.tipo_debrum === 'ribana'
          const isVies = debrum.tipo_debrum === 'vies'
          const titulo = debrum.nome || `Debrum ${idx + 1}`

          return (
            <div className="resultado-debrum-item" key={debrum.debrum_run_id ?? `debrum-${idx}`}>
              <p className="resultado-debrum-titulo">
                {debruns.length > 1 && <strong>{titulo} · </strong>}
                <span
                  className={`debrum-badge ${
                    isVies ? 'debrum-badge-vies' : isRibana ? 'debrum-badge-ribana' : 'debrum-badge-aberto'
                  }`}
                >
                  {tituloTipoDebrum(debrum.tipo_debrum)}
                </span>
              </p>
              <div className="resultado-fatos-grid">
                <div className="fato">
                  <span className="fato-label">Placa</span>
                  <strong>
                    {formatNumber(debrum.altura_placa_m)} × {formatNumber(debrum.largura_placa_m)} m
                    {isRibana ? ' (ribana)' : ''}
                  </strong>
                </div>
                {!isVies && (
                  <div className="fato">
                    <span className="fato-label">Altura consumo</span>
                    <strong>{formatNumber(debrum.altura_placa_real_m)} m</strong>
                  </div>
                )}
                <div className="fato">
                  <span className="fato-label">{isRibana ? 'Debrum' : 'Viés'}</span>
                  <strong>
                    {formatNumber(debrum.largura_vies_m, 3)} m × {formatNumber(debrum.comprimento_vies_peca_m)} m
                    {isRibana ? '/tira' : '/peça'}
                  </strong>
                </div>
                {!isVies && (
                  <div className="fato">
                    <span className="fato-label">Gramatura linear</span>
                    <strong>{formatNumber(gramaturaLinear ?? 0)} g/m</strong>
                  </div>
                )}
                <div className="fato">
                  <span className="fato-label">Peças por placa</span>
                  <strong>{debrum.pecas_por_placa}</strong>
                </div>
                <div className="fato">
                  <span className="fato-label">Placas p/ consumo</span>
                  <strong>
                    {consumoFechado
                      ? `${debrum.placas_para_consumo} de ${formatNumber(debrum.placas_necessarias ?? 0)}`
                      : 'aguardando distribuição'}
                  </strong>
                </div>
                {!isVies && (
                  <div className="fato">
                    <span className="fato-label">Peso técnico</span>
                    <strong>{formatNumber(debrum.peso_unitario_tecnico_g ?? 0)} g/peça</strong>
                  </div>
                )}
                {isVies && typeof debrum.metragem_total_vies_m === 'number' && (
                  <div className="fato">
                    <span className="fato-label">Metragem total</span>
                    <strong>{formatNumber(debrum.metragem_total_vies_m)} m</strong>
                  </div>
                )}
                {isVies && typeof debrum.metragem_por_peca_vies_m === 'number' && (
                  <div className="fato">
                    <span className="fato-label">Metragem por peça</span>
                    <strong>{formatNumber(debrum.metragem_por_peca_vies_m, 4)} m/peça</strong>
                  </div>
                )}
                {!isVies && typeof debrum.gramatura_por_peca_g === 'number' && (
                  <div className="fato">
                    <span className="fato-label">Rateio do lote</span>
                    <strong>{formatNumber(debrum.gramatura_por_peca_g)} g/peça</strong>
                  </div>
                )}
                {!isVies && typeof debrum.peso_total_placas_g === 'number' && (
                  <div className="fato">
                    <span className="fato-label">Peso das placas</span>
                    <strong>{formatNumber(debrum.peso_total_placas_g)} g</strong>
                  </div>
                )}
              </div>
            </div>
          )
        })}
        {debruns.length > 1 && (
          isLength ? (
            <p className="resultado-debrum-soma">
              <strong>Soma dos viés:</strong> {formatNumber(somaMetragem, 4)} m/peça na média
            </p>
          ) : (
            <p className="resultado-debrum-soma">
              <strong>Soma dos debruns:</strong> {formatNumber(somaTecnica)} g/peça → acréscimo de{' '}
              <strong>+{Math.round(somaTecnica)} g</strong> na média (arredondado uma vez sobre o total)
            </p>
          )
        )}
      </div>
    </details>
  )
}

interface ResultadoCardProps {
  titulo: string
  calculos: CalculoIntermediario
  media: number
  total: number
  comprimentoCm: number
  qtdPecas: number
  gramaturaMetro?: number
}

/**
 * Card compacto de resultado, compartilhado entre os modos single e
 * multi-modelo. Três zonas: cabeçalho (referência + tipo + peças), valor hero
 * com a equação `parcela + parcela = total`, e grade de fatos. Debrum aparece
 * como linha expansível apenas quando existe.
 */
function ResultadoCard({
  titulo,
  calculos,
  media,
  total,
  comprimentoCm,
  qtdPecas,
  gramaturaMetro
}: ResultadoCardProps): React.JSX.Element {
  const isLength = isLengthCalculation(calculos)

  return (
    <div className="resultado-card">
      <div className="resultado-card-header">
        <div className="resultado-card-id">
          <span className="modelo-icon">📦</span>
          <h4>{titulo}</h4>
          <span className={`resultado-tipo-badge ${isLength ? 'is-tecido' : 'is-malha'}`}>
            {isLength
              ? 'Tecido'
              : `Malha${gramaturaMetro ? ` · ${gramaturaMetro} g/m` : ''}`}
          </span>
        </div>
        <span className="resultado-card-pecas">{qtdPecas} peças</span>
      </div>

      <div className="resultado-hero">
        <span className="resultado-hero-valor">{formatAverage(media, calculos)}</span>
        <span className="resultado-hero-label">
          {labelMedia(calculos)}
        </span>
      </div>

      <EquacaoChips calculos={calculos} />

      <div className="resultado-fatos-grid com-divisor">
        <div className="fato">
          <span className="fato-label">Comprimento</span>
          <strong>{formatNumber(comprimentoCm)} cm</strong>
        </div>
        <div className="fato">
          <span className="fato-label">{labelTotal(calculos)}</span>
          <strong>{formatResource(total, calculos)}</strong>
        </div>
        {!isLength && (
          <div className="fato">
            <span className="fato-label">Peso roupa</span>
            <strong>{getPesoRoupa(calculos)} g</strong>
          </div>
        )}
      </div>

      <DebrumDetails calculos={calculos} />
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
                    <ResultadoCard
                      key={`${bloco.id}-${res.modelo_base}`}
                      titulo={res.modelo_base}
                      calculos={res.calculos_intermediarios}
                      media={res.average_piece_consumption ?? res.peso_medio_gramas_peca}
                      total={
                        res.total_resource_consumption ??
                        res.calculos_intermediarios?.total_resource_consumption ??
                        res.calculos_intermediarios?.peso_total_kg ??
                        0
                      }
                      comprimentoCm={res.calculos_intermediarios?.largura_total_cm ?? 0}
                      qtdPecas={res.quantidade_total_pecas}
                    />
                  ))}
                </div>
              ) : (
                <ResultadoCard
                  titulo={bloco.nome.trim() || nomeArquivo || 'Resultado'}
                  calculos={r.data.calculos_intermediarios}
                  media={r.data.average_piece_consumption ?? r.data.peso_medio_gramas_peca}
                  total={r.data.total_resource_consumption ?? r.data.peso_total_kg}
                  comprimentoCm={r.data.largura_total_cm}
                  qtdPecas={r.data.quantidade_total_pecas}
                  gramaturaMetro={r.data.gramatura_metro}
                />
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
