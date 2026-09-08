/**
 * Distribuição Coordenada — N referências dividindo o MESMO tecido/malha.
 *
 * A decisão "cabe ou não cabe" é tomada pelo consumo REAL medido no plano de
 * corte, não pela soma das estimativas por média. A conta pela média continua
 * visível (é a que o operador confere na mão) e o sistema avisa quando as duas
 * discordam.
 */

import React from 'react'

import { useDistribuicaoCoordenada } from './hooks/useDistribuicaoCoordenada'
import { ConjuntoPicker } from './components/ConjuntoPicker'
import { MessageBanner, PainelResultadoBloco } from '../distribuicao/components'
import { WizardProgress } from '../shared/WizardProgress'
import '../../styles/components/Distribuicao.css'
import '../../styles/components/DistribuicaoCoordenada.css'

const PASSOS = [
  { chave: 'selecao-conjunto', rotulo: 'Conjunto e material' },
  { chave: 'entrada-dados', rotulo: 'Grades' },
  { chave: 'resultado', rotulo: 'Resultado' },
] as const

function formatar(valor: number, casas = 2): string {
  return valor.toLocaleString('pt-BR', {
    minimumFractionDigits: casas,
    maximumFractionDigits: casas,
  })
}

function DistribuicaoCoordenada(): React.JSX.Element {
  const wizard = useDistribuicaoCoordenada()
  const {
    passo,
    conjuntos,
    conjuntoSelecionado,
    tamanhosPorReferencia,
    materialDisponivel,
    setMaterialDisponivel,
    quantidadeRolos,
    setQuantidadeRolos,
    grades,
    resultado,
    referenciaAtiva,
    setReferenciaAtiva,
    isCarregando,
    isCalculando,
    isSalvando,
    erro,
    sucesso,
    resourceUnit,
    isLengthMode,
    taraPorRolo,
    taraTotal,
    materialLiquido,
    selecionarConjunto,
    alterarGrade,
    totalPecasDaReferencia,
    totalPecasDoConjunto,
    avancarParaGrades,
    voltar,
    calcular,
    salvarNoHistorico,
    reiniciar,
  } = wizard

  // Mesma regra da distribuição normal: cada bloco precisa de pelo menos um
  // tamanho preenchido para o botão de calcular liberar.
  const todasReferenciasComGrade = (conjuntoSelecionado?.referencias ?? []).every((referencia) =>
    Object.values(grades[referencia.risk_cut_id] ?? {}).some(
      (valor) => (parseInt(valor) || 0) > 0
    )
  )

  const referenciaExibida =
    resultado?.referencias.find((r) => r.risco_corte_id === referenciaAtiva) ??
    resultado?.referencias[0]

  return (
    <div className="distribuicao-container">
      <div className="distribuicao-header">
        <div className="header-content">
          <h1>🧩 Distribuição Coordenada</h1>
          <p className="subtitle">
            Várias referências cortadas do mesmo tecido ou malha
          </p>
        </div>
      </div>

      <WizardProgress passos={PASSOS} passoAtual={passo} />

      <MessageBanner successMessage={sucesso} errorMessage={erro} />

      {/* ============================================================ */}
      {/* ETAPA 1 — conjunto + UM bloco de material                     */}
      {/* ============================================================ */}
      {passo === 'selecao-conjunto' && (
        <div className="step-content">
          <h3>1. Escolha o conjunto coordenado</h3>
          <p className="step-description">
            O conjunto agrupa as referências que serão cortadas do mesmo material.
            Crie conjuntos no módulo de Cálculo Médio.
          </p>

          <ConjuntoPicker
            conjuntos={conjuntos}
            conjuntoSelecionado={conjuntoSelecionado}
            onSelecionar={(id) => {
              const alvo = id === null ? null : conjuntos.find((c) => c.id === id) ?? null
              void selecionarConjunto(alvo)
            }}
            isCarregando={isCarregando}
          />

          {conjuntoSelecionado && (
            <section className="bloco-distribuicao-card coordenada-material">
              <div className="demanda-bloco-header">
                <div>
                  <span className="bloco-distribuicao-kicker">Material do conjunto</span>
                  <h3>Um bloco só para todas as referências</h3>
                  <p>
                    A tara é descontada uma vez — as referências dividem o mesmo rolo.
                  </p>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group">
                  <label htmlFor="material-disponivel">
                    {resourceUnit === 'm' ? 'Metragem' : 'Kg'} disponível
                  </label>
                  <input
                    id="material-disponivel"
                    type="number"
                    min="0"
                    step="0.01"
                    value={materialDisponivel}
                    onChange={(e) => setMaterialDisponivel(e.target.value)}
                    placeholder="0,00"
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="quantidade-rolos">Quantidade de rolos</label>
                  <input
                    id="quantidade-rolos"
                    type="number"
                    min="0"
                    step="1"
                    value={quantidadeRolos}
                    onChange={(e) => setQuantidadeRolos(e.target.value)}
                    placeholder="0"
                  />
                </div>
              </div>

              <div className="bloco-meta-grid">
                <div className="bloco-meta-item">
                  <span className="bloco-meta-label">Regra de tara</span>
                  <strong>
                    {quantidadeRolos || '0'} × {formatar(taraPorRolo)} {resourceUnit}
                  </strong>
                </div>
                <div className="bloco-meta-item">
                  <span className="bloco-meta-label">Tara total</span>
                  <strong>
                    {formatar(taraTotal)} {resourceUnit}
                  </strong>
                </div>
                <div className="bloco-meta-item destaque">
                  <span className="bloco-meta-label">Disponível líquido</span>
                  <strong>
                    {formatar(materialLiquido)} {resourceUnit}
                  </strong>
                </div>
              </div>
            </section>
          )}

          <div className="button-group">
            <button
              className="btn btn-primary"
              onClick={avancarParaGrades}
              disabled={!conjuntoSelecionado || isCarregando}
            >
              Próximo →
            </button>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* ETAPA 2 — N grades, uma por referência                        */}
      {/* ============================================================ */}
      {passo === 'entrada-dados' && conjuntoSelecionado && (
        <div className="distribuicao-etapa fade-in">
          <div className="etapa-header">
            <h2>Etapa 2: Grade por Referência</h2>
            <p className="etapa-description">
              Informe a quantidade desejada de peças para cada tamanho, em cada referência
            </p>
          </div>

          <div className="demanda-summary">
            <div className="summary-item">
              <span className="summary-label">Conjunto:</span>
              <span className="summary-value">{conjuntoSelecionado.nome}</span>
            </div>
            <div className="summary-item">
              <span className="summary-label">Referências:</span>
              <span className="summary-value highlight">
                {conjuntoSelecionado.quantidade_referencias}
              </span>
            </div>
            <div className="summary-item">
              <span className="summary-label">Material líquido:</span>
              <span className="summary-value">
                {formatar(materialLiquido)} {resourceUnit}
              </span>
            </div>
            {!isLengthMode && (
              <div className="summary-item">
                <span className="summary-label">Gramatura:</span>
                <span className="summary-value">{conjuntoSelecionado.gramatura_metro} g/m</span>
              </div>
            )}
          </div>

          <div className="form-group">
            <label className="form-label-required">
              Demanda por Tamanho e Referência:
              <span
                className="tooltip-icon"
                title="Quantidade de peças que você deseja produzir em cada tamanho de cada referência"
              >
                ℹ️
              </span>
            </label>

            <div className="blocos-distribuicao-lista">
              {conjuntoSelecionado.referencias.map((referencia, indice) => {
                const tamanhos = tamanhosPorReferencia[referencia.risk_cut_id] ?? []
                const totalDaReferencia = totalPecasDaReferencia(referencia.risk_cut_id)

                return (
                  <section key={referencia.risk_cut_id} className="demanda-bloco-card">
                    <div className="demanda-bloco-header">
                      <div>
                        <span className="bloco-distribuicao-kicker">Referência {indice + 1}</span>
                        <h3>{referencia.nome_arquivo}</h3>
                        <p>
                          Média própria: {referencia.peso_medio_gramas_peca}{' '}
                          {referencia.average_unit === 'm/peca' ? 'm/peça' : 'g/peça'}
                        </p>
                      </div>

                      <div className="demanda-bloco-resumo">
                        <span>{tamanhos.length} tamanhos</span>
                        <span>{totalDaReferencia.toLocaleString('pt-BR')} peças</span>
                      </div>
                    </div>

                    <div className="tamanhos-grid">
                      {tamanhos.map((tamanho) => {
                        const valor = grades[referencia.risk_cut_id]?.[tamanho] ?? ''
                        const qtd = parseInt(valor || '0') || 0
                        const id = `grade-${referencia.risk_cut_id}-${tamanho}`

                        return (
                          <div key={tamanho} className="tamanho-input-card">
                            <label htmlFor={id} className="tamanho-label">
                              Tamanho {tamanho}
                            </label>
                            <input
                              id={id}
                              type="text"
                              value={valor}
                              onChange={(e) =>
                                alterarGrade(referencia.risk_cut_id, tamanho, e.target.value)
                              }
                              onFocus={(e) => e.target.select()}
                              className={`form-control ${qtd > 0 ? 'has-value' : ''}`}
                              placeholder="0"
                            />
                            {qtd > 0 && (
                              <span className="tamanho-badge">
                                {qtd} pç{qtd !== 1 ? 's' : ''}
                              </span>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </section>
                )
              })}
            </div>

            {!todasReferenciasComGrade && (
              <div className="alert-warning">
                ⚠️ Informe a quantidade para pelo menos um tamanho em cada referência
              </div>
            )}

            {todasReferenciasComGrade && totalPecasDoConjunto > 0 && (
              <div className="alert-info">
                ℹ️ Atalho: Use Tab para navegar entre os campos rapidamente
              </div>
            )}
          </div>

          <div className={`total-counter ${totalPecasDoConjunto > 0 ? 'active' : ''}`}>
            <div className="counter-icon">📦</div>
            <div className="counter-content">
              <span className="counter-label">Total de Peças do Conjunto</span>
              <span className="counter-value">
                {totalPecasDoConjunto.toLocaleString('pt-BR')}
              </span>
            </div>
          </div>

          <div className="button-group">
            <button onClick={voltar} className="btn btn-secondary">
              ← Voltar
            </button>
            <button
              onClick={() => void calcular()}
              disabled={isCalculando || totalPecasDoConjunto === 0 || !todasReferenciasComGrade}
              className="btn btn-primary btn-large"
            >
              {isCalculando ? (
                <>
                  <span className="spinner-small"></span>
                  Calculando...
                </>
              ) : (
                'Calcular Distribuição Coordenada →'
              )}
            </button>
          </div>
        </div>
      )}

      {passo === 'resultado' && resultado && (
        <div className="step-content">
          <h3>3. Resultado do conjunto</h3>

          {/* A decisão: os dois números lado a lado. Sem isso o operador acha
              que o sistema errou quando a conta dele dá diferente. */}
          <section className="coordenada-decisao">
            <div className="coordenada-decisao-numeros">
              <div className="coordenada-numero">
                <span className="coordenada-numero-label">
                  Consumo estimado pela média
                </span>
                <strong>
                  {formatar(resultado.consumo_estimado_pela_media)} {resourceUnit}
                </strong>
                <small>a conta conferida na mão · informativo</small>
              </div>

              <div className="coordenada-numero destaque">
                <span className="coordenada-numero-label">Consumo real medido</span>
                <strong>
                  {formatar(resultado.consumo_real_medido)} {resourceUnit}
                </strong>
                <small>medido no plano de corte · decidiu o resultado</small>
              </div>

              <div className="coordenada-numero">
                <span className="coordenada-numero-label">Disponível</span>
                <strong>
                  {formatar(resultado.disponivel_ajustado)} {resourceUnit}
                </strong>
                <small>líquido de tara</small>
              </div>
            </div>

            {resultado.estimativa_divergiu && (
              <div className="coordenada-aviso">
                ⚠️ A conta pela média discordou do plano de corte real. O resultado
                seguiu o plano real, que é o consumo que vai acontecer na mesa.
              </div>
            )}

            <div className="coordenada-veredito">
              {resultado.coube_direto ? (
                <span className="badge badge-success">
                  ✔ As grades cheias couberam — sem rateio
                </span>
              ) : (
                <span className="badge badge-warning">
                  Material rateado proporcionalmente ao consumo das{' '}
                  {resultado.referencias.length} referências
                </span>
              )}
            </div>
          </section>

          <div className="bloco-meta-grid coordenada-consolidado">
            <div className="bloco-meta-item">
              <span className="bloco-meta-label">Consumo total</span>
              <strong>
                {formatar(resultado.consumo_total)} {resourceUnit}
              </strong>
            </div>
            <div className="bloco-meta-item">
              <span className="bloco-meta-label">Sobrando</span>
              <strong>
                {formatar(resultado.sobrando)} {resourceUnit}
              </strong>
            </div>
            <div className="bloco-meta-item">
              <span className="bloco-meta-label">Total de chapas</span>
              <strong>{resultado.total_chapas}</strong>
            </div>
            <div className="bloco-meta-item">
              <span className="bloco-meta-label">Aproveitamento</span>
              <strong>{formatar(resultado.percentual_utilizacao)}%</strong>
            </div>
          </div>

          {/* Abas por referência */}
          <div className="blocos-resultado-tabs">
            {resultado.referencias.map((referencia) => (
              <button
                key={referencia.risco_corte_id}
                type="button"
                className={`tab-bloco-btn ${
                  referenciaExibida?.risco_corte_id === referencia.risco_corte_id
                    ? 'active'
                    : ''
                }`}
                onClick={() => setReferenciaAtiva(referencia.risco_corte_id)}
              >
                {referencia.nome_risco}
                <span
                  className={`tab-bloco-status ${
                    referencia.fechou_grade ? 'ok' : 'parcial'
                  }`}
                >
                  {referencia.fechou_grade ? '✔' : '~'}
                </span>
              </button>
            ))}
          </div>

          {referenciaExibida && (
            <section className="coordenada-referencia">
              <div className="coordenada-referencia-resumo">
                <span className="bloco-distribuicao-kicker">
                  Referência {referenciaExibida.display_order}
                </span>
                <span>
                  Fatia recebida: <strong>{formatar(referenciaExibida.fatia_recebida)} {resourceUnit}</strong>
                </span>
                {/* Os dois números que permitem refazer o rateio na mão:
                    fatia = disponível x (consumo desta ÷ consumo do conjunto). */}
                <span>
                  Consumo da grade cheia:{' '}
                  <strong>
                    {formatar(referenciaExibida.consumo_grade_cheia)} {resourceUnit}
                  </strong>{' '}
                  · <strong>{formatar(referenciaExibida.percentual_do_conjunto)}%</strong> do
                  consumo do conjunto
                </span>
                <span>
                  {referenciaExibida.fechou_grade
                    ? 'Grade atendida'
                    : 'Grade reduzida proporcionalmente por falta de material'}
                </span>
              </div>

              {/* Mesmo painel da distribuição normal: tabela comparativa,
                  status de viabilidade e o plano de corte com as chapas.
                  O CTA de redistribuir sobra fica escondido — no coordenado
                  quem administra a sobra é o conjunto, não a referência. */}
              <PainelResultadoBloco
                resultado={referenciaExibida.resultado}
                blocoNome={referenciaExibida.nome_risco}
                rollQuantity={quantidadeRolos}
                taraCalculada={taraTotal}
                onRedistribuirSobra={() => undefined}
                isRedistributing={false}
                permitirRedistribuirSobra={false}
              />
            </section>
          )}

          <details className="coordenada-mensagens">
            <summary>Detalhes do cálculo ({resultado.mensagens.length})</summary>
            <ul>
              {resultado.mensagens.map((mensagem, indice) => (
                <li key={indice}>{mensagem}</li>
              ))}
            </ul>
          </details>

          <div className="button-group">
            <button className="btn btn-secondary" onClick={voltar}>
              ← Ajustar grades
            </button>
            <button className="btn btn-secondary" onClick={reiniciar}>
              Nova distribuição coordenada
            </button>
            <button
              className="btn btn-primary"
              onClick={() => void salvarNoHistorico()}
              disabled={isSalvando}
            >
              {isSalvando ? 'Salvando…' : '💾 Salvar no histórico'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default DistribuicaoCoordenada
