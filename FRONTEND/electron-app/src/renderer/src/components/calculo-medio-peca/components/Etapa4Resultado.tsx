import React from 'react'
import { useRiscoCorte } from '../../../contexts/RiscoCorteContext'
import { useGramatura, useCalculo } from '../hooks'

interface Etapa4ResultadoProps {
  gramaturaHook: ReturnType<typeof useGramatura>
  calculoHook: ReturnType<typeof useCalculo>
}

export function Etapa4Resultado({ gramaturaHook, calculoHook }: Etapa4ResultadoProps): React.JSX.Element | null {
  const { resultado } = useRiscoCorte()

  const { temMultiplosModelos, resultadosMultiplos } = gramaturaHook
  const { handleSalvarResultado, handleDescartarResultado } = calculoHook

  if (!resultado && resultadosMultiplos.length === 0) return null

  return (
    <div className="step-content">
      <h3>✅ Cálculo Concluído</h3>

      {temMultiplosModelos && resultadosMultiplos.length > 0 ? (
        <>
          <div className="multiplos-resultados-header">
            <div className="header-icon">📊</div>
            <div className="header-content">
              <strong>{resultadosMultiplos.length} modelos calculados</strong>
              <p>Cada modelo terá seu peso médio salvo separadamente no histórico.</p>
            </div>
          </div>

          <div className="resultados-grid">
            {resultadosMultiplos.map((res) => (
              <div key={res.modelo_base} className="resultado-modelo-card">
                <div className="modelo-header">
                  <span className="modelo-icon">📦</span>
                  <h4>{res.modelo_base}</h4>
                </div>

                <div className="peso-medio-destaque">
                  <div className="peso-valor">{res.resultado.peso_medio_gramas_peca} g</div>
                  <p className="peso-label">peso médio/peça</p>
                </div>

                <div className="modelo-detalhes">
                  <p><strong>Comprimento total:</strong> {res.resultado.largura_total_cm.toFixed(2)} cm</p>
                  <p><strong>Peso total:</strong> {res.resultado.peso_total_kg.toFixed(3)} kg</p>
                  <p><strong>Qtd peças:</strong> {res.resultado.quantidade_total_pecas}</p>
                </div>
              </div>
            ))}
          </div>
        </>
      ) : resultado ? (
        <>
          <div className="resultado-destaque">
            <div className="peso-medio-card">
              <h4>Peso Médio por Peça</h4>
              <div className="peso-valor">
                {resultado.peso_medio_gramas_peca} g
              </div>
              <p className="peso-descricao">
                Peso individual estimado para cada peça produzida
              </p>
            </div>
          </div>

          <div className="resultado-detalhes">
            <div className="detalhe-card">
              <h5>Informações do Cálculo</h5>
              <p><strong>Comprimento total:</strong> {resultado.largura_total_cm.toFixed(2)} cm</p>
              <p><strong>Peso total:</strong> {resultado.peso_total_kg.toFixed(3)} kg</p>
              <p><strong>Quantidade de peças:</strong> {resultado.quantidade_total_pecas}</p>
              <p><strong>Gramatura utilizada:</strong> {resultado.gramatura_metro} g/m</p>
            </div>

            <div className="detalhe-card">
              <h5>Cálculos Intermediários</h5>
              <p><strong>Peso médio sem segurança:</strong> {resultado.calculos_intermediarios.peso_medio_sem_seguranca.toFixed(2)} g</p>
              <p><strong>Margem de segurança:</strong> +1g</p>
              <p><strong>Peso final (média):</strong> {resultado.calculos_intermediarios.peso_medio_final} g</p>
            </div>
          </div>
        </>
      ) : null}

      <div className="wizard-actions final">
        <button onClick={handleDescartarResultado} className="btn-danger">
          Descartar{temMultiplosModelos && resultadosMultiplos.length > 1 ? ' Todos' : ''}
        </button>
        <button onClick={handleSalvarResultado} className="btn-success">
          Confirmar e Salvar{temMultiplosModelos && resultadosMultiplos.length > 1 ? ` (${resultadosMultiplos.length} registros)` : ''}
        </button>
      </div>

      <p className="resultado-info">
        {temMultiplosModelos && resultadosMultiplos.length > 0
          ? `Os ${resultadosMultiplos.length} resultados foram automaticamente salvos no histórico. Você pode descartá-los ou confirmá-los.`
          : 'O resultado foi automaticamente salvo no histórico. Você pode descartá-lo ou confirmá-lo para continuar.'
        }
      </p>
    </div>
  )
}
