import React from 'react'
import distribuicaoService from '../../../services/distribuicao.service'
import { useDistribuicao } from '../../../contexts/DistribuicaoContext'
import { useDistribuicaoCalculo } from '../hooks'
import { ordenarTamanhos, obterVariantesResultado } from '../utils'

export function Etapa3Resultado(): React.JSX.Element {
  const {
    resultado,
    rollQuantity,
    activeVariantIndex, setActiveVariantIndex,
    isRedistributingSurplus,
    taraCalculada,
    collapsedSections,
    toggleSection,
  } = useDistribuicao()

  const {
    isSaving,
    handleSalvarDistribuicao,
    handleRedistribuirSobra,
    handleNovoCalculo,
  } = useDistribuicaoCalculo()

  if (!resultado) return <div>Nenhum resultado disponível</div>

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
  const podeRedistribuirSobra = resultado.kg_sobrando > 0 && !resultado.has_surplus_variant
  const mediaReferenciaSobra = resultado.media_real_gramatura ?? resultado.gramatura_peca_real
  const estimativaPecasSobra = mediaReferenciaSobra
    ? Math.floor((resultado.kg_sobrando * 1000) / mediaReferenciaSobra)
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
    <div className="distribuicao-etapa fade-in">
      <div className="etapa-header">
        <h2>Etapa 3: Resultado da Distribuição</h2>
        <p className="etapa-description">
          Análise completa do cálculo de distribuição de tecido
        </p>
      </div>

      {/* BLOCO 1 — CONSOLIDADO OFICIAL */}
      {resultado.consolidado_final && resultado.has_surplus_variant ? (
        <div className="resumo-consumo resumo-consumo-consolidado" style={{ marginBottom: '1.5rem' }}>
          <h4>Resultado Oficial — Base + Sobra</h4>
          <div className="resumo-grid">
            <div className="resumo-item resumo-item-destaque">
              <span className="resumo-label">Total de Peças:</span>
              <span className="resumo-value highlight">
                {Object.values(resultado.consolidado_final.producao_plano_corte_total).reduce((s, v) => s + v, 0).toLocaleString('pt-BR')}
              </span>
            </div>
            <div className="resumo-item resumo-item-destaque">
              <span className="resumo-label">Kg Gasto Total:</span>
              <span className="resumo-value highlight">{resultado.consolidado_final.kg_gasto_total.toFixed(2)} kg</span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Kg Sobrando Final:</span>
              <span className="resumo-value">{resultado.consolidado_final.kg_sobrando_total.toFixed(2)} kg</span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Chapas Totais:</span>
              <span className="resumo-value">{resultado.consolidado_final.total_chapas_total}</span>
            </div>
            <div className="resumo-item">
              <span className="resumo-label">Utilização:</span>
              <span className="resumo-value">{resultado.consolidado_final.percentual_utilizacao_total.toFixed(1)}%</span>
            </div>
          </div>
          {/* Tabela consolidada de produção */}
          <div className="tabela-wrapper" style={{ marginTop: '1rem' }}>
            <table className="tabela-comparativa tabela-transposta">
              <thead>
                <tr>
                  <th className="col-metrica">Tamanho</th>
                  {ordenarTamanhos(Object.keys(resultado.consolidado_final.producao_total)).map(t => (
                    <th key={t} className="col-tamanho">{t}</th>
                  ))}
                  <th className="col-total">Total</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="col-metrica"><strong>Demanda</strong></td>
                  {ordenarTamanhos(Object.keys(resultado.demanda_original)).map(t => (
                    <td key={t} className="col-valor">{resultado.demanda_original[t]}</td>
                  ))}
                  <td className="col-total"><strong>{Object.values(resultado.demanda_original).reduce((s, v) => s + v, 0)}</strong></td>
                </tr>
                <tr>
                  <td className="col-metrica"><strong>Possível</strong></td>
                  {ordenarTamanhos(Object.keys(resultado.consolidado_final.producao_total)).map(t => (
                    <td key={t} className="col-valor">{resultado.consolidado_final!.producao_total[t]}</td>
                  ))}
                  <td className="col-total"><strong>{Object.values(resultado.consolidado_final.producao_total).reduce((s, v) => s + v, 0)}</strong></td>
                </tr>
                <tr>
                  <td className="col-metrica"><strong>Plano de Corte</strong></td>
                  {ordenarTamanhos(Object.keys(resultado.consolidado_final.producao_plano_corte_total)).map(t => (
                    <td key={t} className="col-valor">{resultado.consolidado_final!.producao_plano_corte_total[t]}</td>
                  ))}
                  <td className="col-total"><strong>{Object.values(resultado.consolidado_final.producao_plano_corte_total).reduce((s, v) => s + v, 0)}</strong></td>
                </tr>
                <tr>
                  <td className="col-metrica"><strong>Diferença</strong></td>
                  {ordenarTamanhos(Object.keys(resultado.demanda_original)).map(t => {
                    const diferenca = (resultado.consolidado_final?.producao_plano_corte_total[t] || 0) - (resultado.demanda_original[t] || 0)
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
                          (sum, tamanho) => sum + ((resultado.consolidado_final?.producao_plano_corte_total[tamanho] || 0) - (resultado.demanda_original[tamanho] || 0)),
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
          <div className="status-icon">
            {varianteAtiva.viavel ? '✓' : '⚠'}
          </div>
          <div className="status-content">
            <h3>{varianteAtiva.viavel ? 'Tecido Suficiente' : 'Tecido Insuficiente — Redistribuição Aplicada'}</h3>
            <p style={{ margin: '0.25rem 0' }}>
              <strong>{totalPlanoCorte.toLocaleString('pt-BR')}</strong> peças no plano
              {' · '}<strong>{varianteAtiva.kg_gasto.toFixed(2)}</strong> kg gastos
              {' · '}<strong>{varianteAtiva.kg_sobrando.toFixed(2)}</strong> kg sobrando
              {' · '}{percentualUtilizado}% utilização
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

      {/* CTA REDISTRIBUIR SOBRA */}
      {podeRedistribuirSobra && (
        <div className="surplus-cta-card">
          <div>
            <h4>
              {resultado.viavel
                ? 'Redistribuir a sobra de tecido'
                : 'Reaproveitar saldo restante'}
            </h4>
            <p>
              {resultado.viavel
                ? <>A distribuição base deixou <strong>{resultado.kg_sobrando.toFixed(2)} kg</strong> disponíveis.</>
                : <>Mesmo após a redistribuição proporcional, restaram <strong>{resultado.kg_sobrando.toFixed(2)} kg</strong> de tecido.</>}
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
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleRedistribuirSobra}
            disabled={isRedistributingSurplus}
          >
            {isRedistributingSurplus ? 'Redistribuindo...' : resultado.viavel ? 'Redistribuir Sobra' : 'Reaproveitar Saldo'}
          </button>
        </div>
      )}

      {/* TABS DE VARIANTES */}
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
                {Object.values(variante.producao_plano_corte).reduce((s, v) => s + v, 0)} peças no plano · {variante.kg_gasto.toFixed(2)} kg
              </span>
            </button>
          ))}
        </div>
      )}

      {/* HEADER + VIABILIDADE DA VARIANTE ATIVA */}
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
            {varianteAtiva.variant_kind === 'surplus' && (
              <span className="badge badge-info">Sobra</span>
            )}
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

      {/* TABELA COMPARATIVA Demanda vs Produção */}
      <div className="comparacao-producao-nova">
        <h4>{variantes.length > 1 ? 'Demanda vs Produção da Variante' : 'Demanda vs Produção'}</h4>
        <div className="tabela-wrapper">
          <table className="tabela-comparativa tabela-transposta">
            <thead>
              <tr>
                <th className="col-metrica">Métrica</th>
                {comparacaoItems.map((item) => (
                  <th key={item.tamanho} className="col-tamanho">
                    {item.tamanho}
                  </th>
                ))}
                <th className="col-total">Total</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="col-metrica"><strong>Desejado</strong></td>
                {comparacaoItems.map((item) => (
                  <td key={item.tamanho} className="col-valor">{item.demandado}</td>
                ))}
                <td className="col-total"><strong>{totalDemandado}</strong></td>
              </tr>
              <tr>
                <td className="col-metrica"><strong>Mix %</strong></td>
                {comparacaoItems.map((item) => (
                  <td key={item.tamanho} className="col-valor">{item.percentualMix.toFixed(1)}%</td>
                ))}
                <td className="col-total"><strong>100%</strong></td>
              </tr>
              <tr className={comparacaoItems.some(item => !item.possivelAtende) ? 'row-nao-atendido' : ''}>
                <td className="col-metrica"><strong>Possível</strong></td>
                {comparacaoItems.map((item) => (
                  <td
                    key={item.tamanho}
                    className={`col-valor ${!item.possivelAtende ? 'valor-reduzido' : 'valor-ok'}`}
                  >
                    {item.possivel}
                    {!item.possivelAtende && (
                      <span className="reducao-icon" title="Quantidade reduzida por falta de tecido">⚠️</span>
                    )}
                  </td>
                ))}
                <td className={`col-total ${totalPossivel < totalDemandado ? 'valor-reduzido' : 'valor-ok'}`}>
                  <strong>{totalPossivel}</strong>
                </td>
              </tr>
              <tr className={comparacaoItems.some(item => !item.planoAtende) ? 'row-nao-atendido' : ''}>
                <td className="col-metrica"><strong>Plano de corte</strong></td>
                {comparacaoItems.map((item) => (
                  <td
                    key={item.tamanho}
                    className={`col-valor ${!item.planoAtende ? 'valor-reduzido' : 'valor-ok'}`}
                  >
                    {item.planoCorte}
                    {!item.planoAtende && (
                      <span className="reducao-icon" title="Produção real do plano abaixo do desejado">⚠️</span>
                    )}
                  </td>
                ))}
                <td className={`col-total ${totalPlanoCorte < totalDemandado ? 'valor-reduzido' : 'valor-ok'}`}>
                  <strong>{totalPlanoCorte}</strong>
                </td>
              </tr>
              <tr>
                <td className="col-metrica"><strong>Diferença</strong></td>
                {comparacaoItems.map((item) => (
                  <td
                    key={item.tamanho}
                    className={`col-valor ${item.diferenca < 0 ? 'diferenca-negativa' : 'diferenca-positiva'}`}
                  >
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

      {/* RESUMO DE CONSUMO */}
      <div className="resumo-consumo">
        <h4>Resumo de Consumo</h4>
        <div className="resumo-grid">
          <div className="resumo-item">
            <span className="resumo-label">Kg Disponível Inicial:</span>
            <span className="resumo-value">{varianteAtiva.kg_disponivel_inicial.toFixed(2)} kg</span>
          </div>
          {taraCalculada > 0 && (
            <div className="resumo-item">
              <span className="resumo-label">Tara ({parseInt(rollQuantity || '0')} rolos):</span>
              <span className="resumo-value">{taraCalculada.toFixed(2)} kg</span>
            </div>
          )}
          <div className="resumo-item">
            <span className="resumo-label">Kg Ajustado (após tara):</span>
            <span className="resumo-value">{varianteAtiva.kg_ajustado.toFixed(2)} kg</span>
          </div>
          <div className="resumo-item">
            <span className="resumo-label">Kg Gasto:</span>
            <span className="resumo-value highlight">{varianteAtiva.kg_gasto.toFixed(2)} kg</span>
          </div>
          <div className="resumo-item">
            <span className="resumo-label">Kg Sobrando:</span>
            <span className="resumo-value">{varianteAtiva.kg_sobrando.toFixed(2)} kg</span>
          </div>
          <div className="resumo-item">
            <span className="resumo-label">Chapas:</span>
            <span className="resumo-value">
              {varianteAtiva.total_chapas}
              {varianteAtiva.plano_corte_aproximado && <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}> (aprox.)</span>}
            </span>
          </div>
          <div className="resumo-item">
            <span className="resumo-label">Utilização:</span>
            <span className={`resumo-value ${isApertado ? 'text-warning' : ''}`}>
              {percentualUtilizado}%
              {isApertado && ' ⚠'}
            </span>
          </div>
          {varianteAtiva.gramatura_peca_real != null && (
            <div className="resumo-item resumo-item-destaque">
              <span className="resumo-label">Média ponderada (produção):</span>
              <span className="resumo-value">
                {varianteAtiva.gramatura_peca_real.toFixed(1)} g/peça
              </span>
            </div>
          )}
          {varianteAtiva.pecas_possiveis_media != null && (
            <div className="resumo-item">
              <span className="resumo-label">Máx. peças pela média inicial:</span>
              <span className="resumo-value">
                {varianteAtiva.pecas_possiveis_media.toLocaleString('pt-BR')} peças
                {varianteAtiva.gramatura_peca_inicial && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginLeft: '6px' }}>
                    ({varianteAtiva.gramatura_peca_inicial}g/peça)
                  </span>
                )}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* CONSUMO REAL DO PLANO */}
      {exibeConsumoReal && (
        <div className="consumo-real-section">
          <h4>Consumo Real do Plano</h4>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: '1rem' }}>
            O cálculo final foi fechado por consumo de folha.
          </p>
          <div className="resumo-grid consumo-real-dupla-grid">
            <div className="resumo-item resumo-item-destaque">
              <span className="resumo-label">Consumo Total Real:</span>
              <span className="resumo-value highlight">{varianteAtiva.consumo_total_real!.toFixed(2)} kg</span>
            </div>
            {varianteAtiva.media_real_gramatura != null && (
              <div className="resumo-item resumo-item-destaque">
                <span className="resumo-label">Média Real (ponderada):</span>
                <span className="resumo-value">{varianteAtiva.media_real_gramatura.toFixed(1)} g/peça</span>
              </div>
            )}
            <div className="resumo-item">
              <span className="resumo-label">Método:</span>
              <span className="resumo-value">Consumo por folha</span>
            </div>
          </div>
        </div>
      )}

      {/* PLANO DE CORTE (colapsável) */}
      <div className="riscos-detalhes">
        <button
          type="button"
          className="section-toggle"
          onClick={() => toggleSection('planoCorte')}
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
          <span style={{ transition: 'transform 0.2s', transform: collapsedSections.planoCorte ? 'rotate(-90deg)' : 'rotate(0deg)' }}>▼</span>
          <h4 style={{ margin: 0 }}>Plano de Corte — Riscos Utilizados ({varianteAtiva.riscos_utilizados.length})</h4>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginLeft: 'auto' }}>
            {collapsedSections.planoCorte ? 'Expandir' : 'Recolher'}
          </span>
        </button>
        {!collapsedSections.planoCorte && (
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
                    {risco.eh_distribuicao_dupla && (
                      <span className="risco-badge-dupla-simples">Dupla</span>
                    )}
                  </div>

                  <table className="risco-tabela-simples">
                    <thead>
                      <tr>
                        <th>Tamanho</th>
                        <th>Peças/Chapa</th>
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

                  <div className="risco-resumo-simples">
                    <div className="resumo-stat">
                      <span className="stat-label">Chapas</span>
                      <span className="stat-valor">{risco.quantidade_chapas}</span>
                    </div>
                    <div className="resumo-stat">
                      <span className="stat-label">Kg Utilizado</span>
                      <span className="stat-valor">{risco.kg_utilizado.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* BOTÕES DE AÇÃO */}
      <div className="button-group">
        <button
          onClick={handleSalvarDistribuicao}
          disabled={isSaving}
          className="btn btn-success"
        >
          {isSaving ? (
            <>
              <span className="spinner-small"></span>
              Salvando...
            </>
          ) : (
            resultado.has_surplus_variant ? '💾 Salvar Distribuições' : '💾 Salvar Distribuição'
          )}
        </button>
        <button onClick={handleNovoCalculo} className="btn btn-primary">
          Novo Cálculo
        </button>
      </div>
    </div>
  )
}
