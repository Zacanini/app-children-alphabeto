import React from 'react'
import { useRiscoCorte } from '../../../contexts/RiscoCorteContext'
import { useCalculo, useGramatura } from '../hooks'
import { montarNomeFinal } from '../../../utils/nome-arquivo'

interface Etapa4ResultadoProps {
  // Mantidos para compat com a composição em `index.tsx`. Os hooks ainda são
  // injetados via props mesmo que apenas alguns campos sejam consumidos aqui.
  gramaturaHook: ReturnType<typeof useGramatura>
  calculoHook: ReturnType<typeof useCalculo>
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
                          {res.peso_medio_gramas_peca} g
                        </div>
                        <p className="peso-label">peso médio/peça</p>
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
                          {(
                            res.calculos_intermediarios?.peso_total_kg ?? 0
                          ).toFixed(3)}{' '}
                          kg
                        </p>
                        <p>
                          <strong>Qtd peças:</strong>{' '}
                          {res.quantidade_total_pecas}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="resultado-destaque">
                  <div className="peso-medio-card">
                    <h4>Peso Médio por Peça</h4>
                    <div className="peso-valor">
                      {r.data.peso_medio_gramas_peca} g
                    </div>
                    <p className="peso-descricao">
                      Peso individual estimado para cada peça produzida
                    </p>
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
                        {r.data.peso_total_kg.toFixed(3)} kg
                      </p>
                      <p>
                        <strong>Quantidade de peças:</strong>{' '}
                        {r.data.quantidade_total_pecas}
                      </p>
                      <p>
                        <strong>Gramatura utilizada:</strong>{' '}
                        {r.data.gramatura_metro} g/m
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
