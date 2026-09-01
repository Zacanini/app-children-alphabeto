import React, { useEffect, useState } from 'react'
import distribuicaoService from '../../../services/distribuicao.service'
import type { DistribuicaoResponse } from '../../../types/distribuicao.types'
import { ordenarTamanhos, obterVariantesResultado } from '../utils'
import { isRecursoIlimitado } from '../../../utils/consumoFormato'

interface PainelResultadoBlocoProps {
  resultado: DistribuicaoResponse
  blocoNome: string
  rollQuantity: string
  taraCalculada: number
  onRedistribuirSobra: () => void
  isRedistributing: boolean
  /**
   * Distribuicao coordenada passa `false`: la a sobra de cada referencia nao
   * tem significado isolado (quem administra sobra e o conjunto), entao o CTA
   * de redistribuir nao pode aparecer por referencia.
   */
  permitirRedistribuirSobra?: boolean
}

export function PainelResultadoBloco({
  resultado,
  blocoNome,
  rollQuantity,
  taraCalculada,
  onRedistribuirSobra,
  isRedistributing,
  permitirRedistribuirSobra = true,
}: PainelResultadoBlocoProps): React.JSX.Element {
  const [activeVariantIndex, setActiveVariantIndex] = useState(0)
  const [collapsedPlanoCorte, setCollapsedPlanoCorte] = useState(true)
  const consolidado = resultado.consolidado_final

  const isLength = resultado.calculation_mode === 'length'
  const unit = resultado.resource_unit ?? (isLength ? 'm' : 'kg')
  const unitLabel = isLength ? 'Metros' : 'Kg'
  const avgUnit = isLength ? 'm/peça' : 'g/peça'
  const formatarMedia = (valor: number): string => (isLength ? valor.toFixed(4) : valor.toFixed(1))

  useEffect(() => {
    setActiveVariantIndex(0)
    setCollapsedPlanoCorte(true)
  }, [resultado])

  const variantes = obterVariantesResultado(resultado)
  const indiceVarianteAtiva = Math.min(activeVariantIndex, variantes.length - 1)
  const varianteAtiva = variantes[indiceVarianteAtiva]

  const percentualUtilizado = distribuicaoService.calcularPercentualViabilidade(
    varianteAtiva.kg_gasto,
    varianteAtiva.kg_ajustado
  )

  const isApertado = distribuicaoService.isDistribuicaoApertada(
    varianteAtiva.kg_gasto,
    varianteAtiva.kg_ajustado
  )

  const totalDemandado = Object.values(varianteAtiva.demanda_original).reduce((sum, q) => sum + q, 0)
  const comparacaoItems = ordenarTamanhos(Object.keys(varianteAtiva.demanda_original))
    .map((tamanho) => {
      const demandado = varianteAtiva.demanda_original[tamanho]
      const possivel = varianteAtiva.distribuicao_final[tamanho] || 0
      const planoCorte = varianteAtiva.producao_plano_corte[tamanho] || 0
      const percentualMix = totalDemandado > 0 ? (demandado / totalDemandado) * 100 : 0
      const diferenca = planoCorte - demandado
      const possivelAtende = possivel >= demandado
      const planoAtende = planoCorte >= demandado

      return {
        tamanho,
        demandado,
        possivel,
        planoCorte,
        percentualMix,
        diferenca,
        possivelAtende,
        planoAtende
      }
    })

  const totalPossivel = Object.values(varianteAtiva.distribuicao_final).reduce((sum, q) => sum + q, 0)
  const totalPlanoCorte = Object.values(varianteAtiva.producao_plano_corte).reduce((sum, q) => sum + q, 0)
  const metodoBadge = (() => {
    if (varianteAtiva.metodo_calculo === 'consumo_folha' || varianteAtiva.metodo_calculo === 'gramatura_real') {
      return {
        className: 'metodo-folha',
        background: 'var(--success-bg, #d4edda)',
        color: 'var(--success, #28a745)',
        label: '✓ Consumo por Folha'
      }
    }

    return {
      className: 'metodo-media',
      background: 'var(--info-bg, #e2e8f0)',
      color: 'var(--text-secondary, #6c757d)',
      label: 'Média Global (sem dados de página)'
    }
  })()
  const exibeConsumoReal = varianteAtiva.consumo_total_real != null
  // Produção à vontade não tem limite, logo não tem sobra nem aproveitamento:
  // esses campos são ocultados em vez de mostrar zero sem significado.
  const ilimitado = isRecursoIlimitado(resultado)
  const podeRedistribuirSobra =
    permitirRedistribuirSobra &&
    !ilimitado && resultado.kg_sobrando > 0 && !resultado.has_surplus_variant
  const mediaReferenciaSobra = resultado.media_real_gramatura ?? resultado.gramatura_peca_real
  const estimativaPecasSobra = mediaReferenciaSobra
    ? Math.floor(
        isLength
          ? resultado.kg_sobrando / mediaReferenciaSobra
          : (resultado.kg_sobrando * 1000) / mediaReferenciaSobra
      )
    : null

  const estadoVisual = (() => {
    const metodo = varianteAtiva.metodo_calculo
    const viavel = varianteAtiva.viavel
    if (metodo === 'consumo_folha' || metodo === 'gramatura_real') {
      return viavel
        ? { tag: 'Cenário A', titulo: 'Suficiente (consumo por folha)', cor: 'var(--success, #28a745)' }
        : { tag: 'Cenário B', titulo: 'Insuficiente — redistribuição aplicada', cor: 'var(--warning, #ffc107)' }
    }
    return viavel
      ? { tag: 'Cenário E', titulo: 'Suficiente (média global)', cor: 'var(--success, #28a745)' }
      : { tag: 'Cenário F', titulo: 'Insuficiente (média global)', cor: 'var(--warning, #ffc107)' }
  })()

  return (
    <div className="painel-resultado-bloco">
      <div className="painel-bloco-header">
        <div>
          <span className="bloco-distribuicao-kicker">Resultado ativo</span>
          <h3>{blocoNome}</h3>
        </div>
      </div>

      {consolidado && resultado.has_surplus_variant ? (
        <div className="resumo-consumo resumo-consumo-consolidado" style={{ marginBottom: '1.5rem' }}>
          <h4>Resultado Oficial — Base + Sobra</h4>
          <div className="resumo-grid">
            <div className="resumo-item resumo-item-destaque">
              <span className="resumo-label">Total de Peças:</span>
              <span className="resumo-value highlight">
                {Object.values(consolidado.producao_plano_corte_total).reduce((s, v) => s + v, 0).toLocaleString('pt-BR')}
              </span>
            </div>
            <div className="resumo-item resumo-item-destaque">
              <span className="resumo-label">{unitLabel} Gasto Total:</span>
              <span className="resumo-value highlight">{consolidado.kg_gasto_total.toFixed(2)} {unit}</span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">{unitLabel} Sobrando Final:</span>
              <span className="resumo-value">{consolidado.kg_sobrando_total.toFixed(2)} {unit}</span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Folhas Totais:</span>
              <span className="resumo-value">{consolidado.total_chapas_total}</span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Utilização:</span>
              <span className="resumo-value">{consolidado.percentual_utilizacao_total.toFixed(1)}%</span>
            </div>
          </div>
          <div className="tabela-wrapper" style={{ marginTop: '1rem' }}>
            <table className="tabela-comparativa tabela-transposta">
              <thead>
                <tr>
                  <th className="col-metrica">Tamanho</th>
                  {ordenarTamanhos(Object.keys(consolidado.producao_total)).map((t) => (
                    <th key={t} className="col-tamanho">{t}</th>
                  ))}
                  <th className="col-total">Total</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="col-metrica"><strong>Demanda</strong></td>
                  {ordenarTamanhos(Object.keys(resultado.demanda_original)).map((t) => (
                    <td key={t} className="col-valor">{resultado.demanda_original[t]}</td>
                  ))}
                  <td className="col-total"><strong>{Object.values(resultado.demanda_original).reduce((s, v) => s + v, 0)}</strong></td>
                </tr>
                <tr>
                  <td className="col-metrica"><strong>Possível</strong></td>
                  {ordenarTamanhos(Object.keys(consolidado.producao_total)).map((t) => (
                    <td key={t} className="col-valor">{consolidado.producao_total[t]}</td>
                  ))}
                  <td className="col-total"><strong>{Object.values(consolidado.producao_total).reduce((s, v) => s + v, 0)}</strong></td>
                </tr>
                <tr>
                  <td className="col-metrica"><strong>Plano de Corte</strong></td>
                  {ordenarTamanhos(Object.keys(consolidado.producao_plano_corte_total)).map((t) => (
                    <td key={t} className="col-valor">{consolidado.producao_plano_corte_total[t]}</td>
                  ))}
                  <td className="col-total"><strong>{Object.values(consolidado.producao_plano_corte_total).reduce((s, v) => s + v, 0)}</strong></td>
                </tr>
                <tr>
                  <td className="col-metrica"><strong>Diferença</strong></td>
                  {ordenarTamanhos(Object.keys(resultado.demanda_original)).map((t) => {
                    const diferenca = (consolidado.producao_plano_corte_total[t] || 0) - (resultado.demanda_original[t] || 0)
                    return (
                      <td key={t} className="col-valor">
                        {diferenca > 0 && '+'}{diferenca}
                      </td>
                    )
                  })}
                  <td className="col-total">
                    <strong>
                      {(() => {
                        const diferencaTotal = Object.keys(resultado.demanda_original).reduce(
                          (sum, tamanho) => sum + ((consolidado.producao_plano_corte_total[tamanho] || 0) - (resultado.demanda_original[tamanho] || 0)),
                          0
                        )
                        return <>{diferencaTotal > 0 && '+'}{diferencaTotal}</>
                      })()}
                    </strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className={`viabilidade-status ${varianteAtiva.viavel ? 'viavel' : 'inviavel'}`} style={{ marginBottom: '1.5rem' }}>
          <div className="status-icon">{varianteAtiva.viavel ? '✓' : '⚠'}</div>
          <div className="status-content">
            <h3>{varianteAtiva.viavel ? 'Tecido Suficiente' : 'Tecido Insuficiente — Redistribuição Aplicada'}</h3>
            <p style={{ margin: '0.25rem 0' }}>
              <strong>{totalPlanoCorte.toLocaleString('pt-BR')}</strong> peças no plano
              {' · '}<strong>{varianteAtiva.kg_gasto.toFixed(2)}</strong> {unit} gastos
              {!ilimitado && (
                <>
                  {' · '}<strong>{varianteAtiva.kg_sobrando.toFixed(2)}</strong> {unit} sobrando
                  {' · '}{percentualUtilizado}% utilização
                </>
              )}
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
              <span
                className={`metodo-badge ${metodoBadge.className}`}
                style={{
                  display: 'inline-block',
                  padding: '0.25rem 0.75rem',
                  borderRadius: '12px',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  background: metodoBadge.background,
                  color: metodoBadge.color,
                }}
              >
                {metodoBadge.label}
              </span>
              <span
                style={{
                  display: 'inline-block',
                  padding: '0.25rem 0.75rem',
                  borderRadius: '12px',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                  background: 'var(--bg-secondary, #f0f0f0)',
                  color: estadoVisual.cor,
                }}
              >
                {estadoVisual.tag}: {estadoVisual.titulo}
              </span>
            </div>
          </div>
        </div>
      )}

      {podeRedistribuirSobra && (
        <div className="surplus-cta-card">
          <div>
            <h4>{resultado.viavel ? 'Redistribuir a sobra de tecido' : 'Reaproveitar saldo restante'}</h4>
            <p>
              {resultado.viavel
                ? <>A distribuição base deixou <strong>{resultado.kg_sobrando.toFixed(2)} {unit}</strong> disponíveis.</>
                : <>Mesmo após a redistribuição proporcional, restaram <strong>{resultado.kg_sobrando.toFixed(2)} {unit}</strong> de tecido.</>}
              {estimativaPecasSobra != null && estimativaPecasSobra > 0 && (
                <>
                  {' '}Pela média ponderada atual, isso equivale a cerca de <strong>{estimativaPecasSobra}</strong> peças extras,
                  preservando o mix original da demanda.
                </>
              )}
            </p>
            <small>
              {resultado.viavel
                ? 'Ao redistribuir, o sistema calcula uma segunda variante completa e salva ambas no histórico.'
                : 'O sistema tentará produzir peças adicionais com o saldo, usando a mesma proporção de tamanhos.'}
            </small>
          </div>
          <button type="button" className="btn btn-primary" onClick={onRedistribuirSobra} disabled={isRedistributing}>
            {isRedistributing ? 'Redistribuindo...' : resultado.viavel ? 'Redistribuir Sobra' : 'Reaproveitar Saldo'}
          </button>
        </div>
      )}

      {variantes.length > 1 && (
        <div className="variant-tabs" style={{ display: 'flex', gap: '0', borderBottom: '2px solid var(--border-color, #dee2e6)', marginBottom: '1.5rem' }}>
          {variantes.map((variante, index) => (
            <button
              key={`${variante.variant_kind}-${index}`}
              type="button"
              onClick={() => setActiveVariantIndex(index)}
              style={{
                padding: '0.75rem 1.25rem',
                border: 'none',
                borderBottom: index === indiceVarianteAtiva ? '3px solid var(--primary-color, #ff8a65)' : '3px solid transparent',
                background: index === indiceVarianteAtiva ? 'var(--bg-secondary, #f8f9fa)' : 'transparent',
                fontWeight: index === indiceVarianteAtiva ? 700 : 400,
                color: index === indiceVarianteAtiva ? 'var(--text-primary, #212529)' : 'var(--text-secondary, #6c757d)',
                cursor: 'pointer',
                fontSize: '0.9rem',
                transition: 'all 0.2s',
              }}
            >
              {variante.title}
              <span style={{ display: 'block', fontSize: '0.75rem', fontWeight: 400, color: 'var(--text-secondary, #6c757d)' }}>
                {Object.values(variante.producao_plano_corte).reduce((s, v) => s + v, 0)} peças no plano · {variante.kg_gasto.toFixed(2)} {unit}
              </span>
            </button>
          ))}
        </div>
      )}

      {variantes.length > 1 && (
        <div className="variant-header-card">
          <div>
            <h3>{varianteAtiva.title}</h3>
            {varianteAtiva.description && <p>{varianteAtiva.description}</p>}
          </div>
          <div className="variant-header-badges">
            <span className={`badge ${varianteAtiva.viavel ? 'badge-success' : 'badge-warning'}`}>
              {varianteAtiva.viavel ? 'Viável' : 'Ajustada'}
            </span>
            {varianteAtiva.variant_kind === 'surplus' && <span className="badge badge-info">Sobra</span>}
            <span
              className={`metodo-badge ${metodoBadge.className}`}
              style={{
                padding: '0.2rem 0.6rem',
                borderRadius: '12px',
                fontSize: '0.75rem',
                fontWeight: 600,
                background: metodoBadge.background,
                color: metodoBadge.color,
              }}
            >
              {metodoBadge.label}
            </span>
          </div>
        </div>
      )}

      <div className="comparacao-producao-nova">
        <h4>{variantes.length > 1 ? 'Demanda vs Produção da Variante' : 'Demanda vs Produção'}</h4>
        <div className="tabela-wrapper">
          <table className="tabela-comparativa tabela-transposta">
            <thead>
              <tr>
                <th className="col-metrica">Métrica</th>
                {comparacaoItems.map((item) => (
                  <th key={item.tamanho} className="col-tamanho">{item.tamanho}</th>
                ))}
                <th className="col-total">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="col-metrica"><strong>Desejado</strong></td>
                {comparacaoItems.map((item) => <td key={item.tamanho} className="col-valor">{item.demandado}</td>)}
                <td className="col-total"><strong>{totalDemandado}</strong></td>
              </tr>
              <tr>
                <td className="col-metrica"><strong>Mix %</strong></td>
                {comparacaoItems.map((item) => <td key={item.tamanho} className="col-valor">{item.percentualMix.toFixed(1)}%</td>)}
                <td className="col-total"><strong>100%</strong></td>
              </tr>
              <tr className={comparacaoItems.some((item) => !item.possivelAtende) ? 'row-nao-atendido' : ''}>
                <td className="col-metrica"><strong>Possível</strong></td>
                {comparacaoItems.map((item) => (
                  <td key={item.tamanho} className={`col-valor ${!item.possivelAtende ? 'valor-reduzido' : 'valor-ok'}`}>
                    {item.possivel}
                    {!item.possivelAtende && <span className="reducao-icon" title="Quantidade reduzida por falta de tecido">⚠️</span>}
                  </td>
                ))}
                <td className={`col-total ${totalPossivel < totalDemandado ? 'valor-reduzido' : 'valor-ok'}`}><strong>{totalPossivel}</strong></td>
              </tr>
              <tr className={comparacaoItems.some((item) => !item.planoAtende) ? 'row-nao-atendido' : ''}>
                <td className="col-metrica"><strong>Plano de corte</strong></td>
                {comparacaoItems.map((item) => (
                  <td key={item.tamanho} className={`col-valor ${!item.planoAtende ? 'valor-reduzido' : 'valor-ok'}`}>
                    {item.planoCorte}
                    {!item.planoAtende && <span className="reducao-icon" title="Produção real do plano abaixo do desejado">⚠️</span>}
                  </td>
                ))}
                <td className={`col-total ${totalPlanoCorte < totalDemandado ? 'valor-reduzido' : 'valor-ok'}`}><strong>{totalPlanoCorte}</strong></td>
              </tr>
              <tr>
                <td className="col-metrica"><strong>Diferença</strong></td>
                {comparacaoItems.map((item) => (
                  <td key={item.tamanho} className={`col-valor ${item.diferenca < 0 ? 'diferenca-negativa' : 'diferenca-positiva'}`}>
                    {item.diferenca > 0 && '+'}{item.diferenca}
                  </td>
                ))}
                <td className={`col-total ${(totalPlanoCorte - totalDemandado) < 0 ? 'diferenca-negativa' : 'diferenca-positiva'}`}>
                  <strong>
                    {totalPlanoCorte - totalDemandado > 0 && '+'}
                    {totalPlanoCorte - totalDemandado}
                  </strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {!varianteAtiva.viavel && (
          <div className="alerta-redistribuicao">
            <div className="alerta-icon">⚠️</div>
            <div className="alerta-content">
              <strong>Redistribuição Proporcional Aplicada</strong>
              <p>
                O sistema manteve o mix original na linha &quot;Possível&quot; e a linha &quot;Plano de corte&quot;
                mostra a produção real que cabe no tecido disponível.
              </p>
            </div>
          </div>
        )}
      </div>

      <div className="resumo-consumo">
        <h4>Resumo de Consumo</h4>
        <div className="resumo-grid">
          {!ilimitado && (
            <div className="resumo-item">
              <span className="resumo-label">{unitLabel} Disponível Inicial:</span>
              <span className="resumo-value">{varianteAtiva.kg_disponivel_inicial.toFixed(2)} {unit}</span>
            </div>
          )}
          {!ilimitado && taraCalculada > 0 && (
            <div className="resumo-item">
              <span className="resumo-label">Tara ({parseInt(rollQuantity || '0')} rolos):</span>
              <span className="resumo-value">{taraCalculada.toFixed(2)} {unit}</span>
            </div>
          )}
          {!ilimitado && (
            <div className="resumo-item">
              <span className="resumo-label">{unitLabel} Ajustado (após tara):</span>
              <span className="resumo-value">{varianteAtiva.kg_ajustado.toFixed(2)} {unit}</span>
            </div>
          )}
          <div className="resumo-item">
            <span className="resumo-label">{unitLabel} Gasto:</span>
            <span className="resumo-value highlight">{varianteAtiva.kg_gasto.toFixed(2)} {unit}</span>
          </div>
          {!ilimitado && (
            <div className="resumo-item">
              <span className="resumo-label">{unitLabel} Sobrando:</span>
              <span className="resumo-value">{varianteAtiva.kg_sobrando.toFixed(2)} {unit}</span>
            </div>
          )}
          <div className="resumo-item">
            <span className="resumo-label">Folhas:</span>
            <span className="resumo-value">
              {varianteAtiva.total_chapas}
              {varianteAtiva.plano_corte_aproximado && <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}> (aprox.)</span>}
            </span>
          </div>
          {!ilimitado && (
            <div className="resumo-item">
              <span className="resumo-label">Utilização:</span>
              <span className={`resumo-value ${isApertado ? 'text-warning' : ''}`}>
                {percentualUtilizado}%
                {isApertado && ' ⚠'}
              </span>
            </div>
          )}
          {varianteAtiva.gramatura_peca_real != null && (
            <div className="resumo-item resumo-item-destaque">
              <span className="resumo-label">Média ponderada (produção):</span>
              <span className="resumo-value">{formatarMedia(varianteAtiva.gramatura_peca_real)} {avgUnit}</span>
            </div>
          )}
          {varianteAtiva.pecas_possiveis_media != null && (
            <div className="resumo-item">
              <span className="resumo-label">Máx. peças pela média inicial:</span>
              <span className="resumo-value">
                {varianteAtiva.pecas_possiveis_media.toLocaleString('pt-BR')} peças
                {varianteAtiva.gramatura_peca_inicial && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginLeft: '6px' }}>
                    ({varianteAtiva.gramatura_peca_inicial} {avgUnit})
                  </span>
                )}
              </span>
            </div>
          )}
        </div>
      </div>

      {exibeConsumoReal && (
        <div className="consumo-real-section">
          <h4>Consumo Real do Plano</h4>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            O cálculo final foi fechado por consumo de folha.
          </p>
          <div className="resumo-grid consumo-real-dupla-grid">
            <div className="resumo-item resumo-item-destaque">
              <span className="resumo-label">Consumo Total Real:</span>
              <span className="resumo-value highlight">{varianteAtiva.consumo_total_real!.toFixed(2)} {unit}</span>
            </div>
            {varianteAtiva.media_real_gramatura != null && (
              <div className="resumo-item resumo-item-destaque">
                <span className="resumo-label">Média Real (ponderada):</span>
                <span className="resumo-value">{formatarMedia(varianteAtiva.media_real_gramatura)} {avgUnit}</span>
              </div>
            )}
            <div className="resumo-item">
              <span className="resumo-label">Método:</span>
              <span className="resumo-value">Consumo por folha</span>
            </div>
          </div>
        </div>
      )}

      <div className="riscos-detalhes">
        <button
          type="button"
          className="section-toggle"
          onClick={() => setCollapsedPlanoCorte((prev) => !prev)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            padding: '0.5rem 0',
            width: '100%',
            textAlign: 'left',
          }}
        >
          <span style={{ transition: 'transform 0.2s', transform: collapsedPlanoCorte ? 'rotate(-90deg)' : 'rotate(0deg)' }}>▼</span>
          <h4 style={{ margin: 0 }}>Plano de Corte — Riscos Utilizados ({varianteAtiva.riscos_utilizados.length})</h4>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginLeft: 'auto' }}>
            {collapsedPlanoCorte ? 'Expandir' : 'Recolher'}
          </span>
        </button>
        {!collapsedPlanoCorte && (
          <>
            <p className="riscos-ordem-info">
              Ordem de processamento: páginas duplas primeiro (maior tamanho), depois simples (maior tamanho)
            </p>
            <div className="riscos-detalhes-grid">
              {varianteAtiva.riscos_utilizados.map((risco, index) => (
                <div key={index} className="risco-card risco-card-simplificado">
                  <div className="risco-card-header-simples">
                    <span className="risco-numero">{index + 1}.</span>
                    <span className="risco-pagina-simples">Página {risco.numero_pagina}</span>
                    {risco.eh_distribuicao_dupla && <span className="risco-badge-dupla-simples">Dupla</span>}
                  </div>

                  <table className="risco-tabela-simples">
                    <thead>
                      <tr>
                        <th>Tamanho</th>
                        <th>Peças/Folha</th>
                        <th>Produzidas</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(risco.distribuicao_produzida)
                        .sort(([a], [b]) => parseInt(a) - parseInt(b))
                        .map(([tamanho, quantidade]) => (
                          <tr key={tamanho}>
                            <td className="tam-destaque">{tamanho}</td>
                            <td>{risco.tamanhos_na_pagina[tamanho] || '—'}x</td>
                            <td className="pecas-destaque">{quantidade}</td>
                          </tr>
                        ))}
                    </tbody>
                  </table>

                  <div className="risco-stats-footer">
                    <div className="stat-pill">
                      <span className="stat-label">Folhas</span>
                      <span className="stat-valor">{risco.quantidade_chapas}</span>
                    </div>
                    <div className="stat-pill">
                      <span className="stat-label">{unitLabel} Utilizado</span>
                      <span className="stat-valor">{risco.kg_utilizado.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  )
}