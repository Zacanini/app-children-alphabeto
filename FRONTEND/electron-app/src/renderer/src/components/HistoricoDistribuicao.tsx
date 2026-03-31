/**
 * Componente para visualizar o histórico de distribuições de tecido
 */

import React, { useState, useEffect } from 'react'
import distribuicaoService from '../services/distribuicao.service'
import type {
  DistribuicaoHistoricoListItem,
  DistribuicaoHistoricoResponse
} from '../types/distribuicao.types'
import '../styles/components/HistoricoDistribuicao.css'

function HistoricoDistribuicao(): React.JSX.Element {
  const [historico, setHistorico] = useState<DistribuicaoHistoricoListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedItem, setSelectedItem] = useState<DistribuicaoHistoricoResponse | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [loadingDetalhes, setLoadingDetalhes] = useState(false)
  const [downloadingId, setDownloadingId] = useState<number | null>(null)

  // Carregar histórico ao montar componente
  useEffect(() => {
    carregarHistorico()
  }, [])

  const carregarHistorico = async (): Promise<void> => {
    setLoading(true)
    setError('')

    try {
      const dados = await distribuicaoService.listarHistorico()
      setHistorico(dados)
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar histórico')
    } finally {
      setLoading(false)
    }
  }

  const abrirDetalhes = async (id: number): Promise<void> => {
    setLoadingDetalhes(true)
    setError('')

    try {
      const dados = await distribuicaoService.buscarHistoricoPorId(id)
      setSelectedItem(dados)
      setShowModal(true)
    } catch (err: any) {
      setError(err.message || 'Erro ao carregar detalhes')
    } finally {
      setLoadingDetalhes(false)
    }
  }

  const fecharModal = (): void => {
    setShowModal(false)
    setSelectedItem(null)
  }

  const deletarRegistro = async (id: number): Promise<void> => {
    if (!confirm('Tem certeza que deseja deletar este registro de distribuição?')) {
      return
    }

    try {
      await distribuicaoService.deletarHistorico(id)
      alert('Registro deletado com sucesso')
      
      // Atualizar lista
      setHistorico(historico.filter(r => r.id !== id))
      
      // Fechar modal se estiver aberto
      if (selectedItem?.id === id) {
        fecharModal()
      }
    } catch (err: any) {
      alert(err.message || 'Erro ao deletar registro')
    }
  }

  const baixarCorte = async (id: number): Promise<void> => {
    setDownloadingId(id)
    setError('')

    try {
      await distribuicaoService.downloadCortePdf(id)
    } catch (err: any) {
      setError(err.message || 'Erro ao baixar PDF do corte')
      alert(err.message || 'Erro ao baixar PDF do corte')
    } finally {
      setDownloadingId(null)
    }
  }

  const formatarData = (dataISO: string): string => {
    const data = new Date(dataISO)
    return data.toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  const formatKg = (kg: number): string => {
    return kg.toFixed(2) + ' kg'
  }

  const formatarMetodoCalculo = (
    metodo?: DistribuicaoHistoricoResponse['metodo_calculo']
  ): string => {
    if (metodo === 'gramatura_real') {
      return 'Gramatura real por tamanho'
    }

    if (metodo === 'consumo_folha') {
      return 'Consumo por folha'
    }

    return 'Média global'
  }

  return (
    <div className="historico-distribuicao">
      <div className="historico-header">
        <h2>📦 Histórico de Distribuições</h2>
        <button onClick={carregarHistorico} className="btn-refresh" disabled={loading}>
          {loading ? 'Carregando...' : 'Atualizar'}
        </button>
      </div>

      {error && (
        <div className="error-message">
          {error}
        </div>
      )}

      {loading && !historico.length ? (
        <div className="loading-state">
          <p>Carregando histórico...</p>
        </div>
      ) : historico.length === 0 ? (
        <div className="empty-state">
          <p>Nenhuma distribuição salva ainda.</p>
          <p>Use o módulo "Distribuição de Tecido" para calcular e salvar uma distribuição.</p>
        </div>
      ) : (
        <div className="historico-table-container">
          <table className="historico-table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Risco</th>
                <th>Data</th>
                <th>Kg Disponível</th>
                <th>Kg Gasto</th>
                <th>Kg Sobrando</th>
                <th>Chapas</th>
                <th>Viabilidade</th>
                <th>Utilização</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {historico.map((item) => (
                <tr key={item.id}>
                  <td>{item.id}</td>
                  <td className="arquivo-cell">{item.nome_arquivo_risco}</td>
                  <td>{formatarData(item.data_criacao)}</td>
                  <td>{formatKg(item.kg_disponivel_inicial)}</td>
                  <td>{formatKg(item.kg_gasto)}</td>
                  <td>{formatKg(item.kg_sobrando)}</td>
                  <td>{item.total_chapas}</td>
                  <td>
                    <span className={`badge ${item.viabilidade ? 'badge-success' : 'badge-danger'}`}>
                      {item.viabilidade ? 'Viável' : 'Inviável'}
                    </span>
                  </td>
                  <td>
                    <span className={`badge ${item.percentual_utilizacao >= 90 ? 'badge-warning' : 'badge-info'}`}>
                      {item.percentual_utilizacao}%
                    </span>
                  </td>
                  <td className="acoes-cell">
                    <button
                      onClick={() => baixarCorte(item.id)}
                      className="btn-action btn-download-pro"
                      disabled={downloadingId === item.id}
                      title="Baixar PDF com anotações de corte"
                    >
                      <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                        <polyline points="7 10 12 15 17 10"/>
                        <line x1="12" y1="15" x2="12" y2="3"/>
                      </svg>
                      <span>{downloadingId === item.id ? 'Baixando...' : 'Corte'}</span>
                    </button>
                    <button
                      onClick={() => abrirDetalhes(item.id)}
                      className="btn-action btn-ver-pro"
                      disabled={loadingDetalhes}
                      title="Ver detalhes da distribuição"
                    >
                      <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
                        <circle cx="12" cy="12" r="3"/>
                      </svg>
                      <span>Detalhes</span>
                    </button>
                    <button
                      onClick={() => deletarRegistro(item.id)}
                      className="btn-action btn-deletar-pro"
                      title="Deletar este registro"
                    >
                      <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <polyline points="3 6 5 6 21 6"/>
                        <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                      </svg>
                      <span>Excluir</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal de Detalhes */}
      {showModal && selectedItem && (
        <div className="modal-overlay" onClick={fecharModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>📦 Detalhes da Distribuição #{selectedItem.id}</h3>
              <button onClick={fecharModal} className="btn-close">✕</button>
            </div>

            <div className="modal-body">
              {/* Informações Principais */}
              <section className="modal-section">
                <h4>Informações Gerais</h4>
                <div className="info-grid">
                  <div className="info-item">
                    <span className="info-label">Risco:</span>
                    <span className="info-value">{selectedItem.nome_arquivo_risco}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Data:</span>
                    <span className="info-value">{formatarData(selectedItem.data_criacao)}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Total Chapas:</span>
                    <span className="info-value">{selectedItem.total_chapas}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Viabilidade:</span>
                    <span className={`info-value ${selectedItem.viabilidade ? 'text-success' : 'text-danger'}`}>
                      {selectedItem.viabilidade ? '✅ Produção Viável' : '❌ Tecido Insuficiente para produção desejada'}
                    </span>
                  </div>
                  {selectedItem.metodo_calculo && (
                    <div className="info-item">
                      <span className="info-label">Método:</span>
                      <span className="info-value">{formatarMetodoCalculo(selectedItem.metodo_calculo)}</span>
                    </div>
                  )}
                  {selectedItem.tem_pagina_dupla != null && (
                    <div className="info-item">
                      <span className="info-label">Página Dupla:</span>
                      <span className="info-value">{selectedItem.tem_pagina_dupla ? 'Sim' : 'Não'}</span>
                    </div>
                  )}
                </div>
              </section>

              {/* Resumo de Tecido - Design Melhorado */}
              <section className="modal-section destaque">
                <h4>📊 Resumo de Consumo</h4>
                <div className="consumo-visual">
                  {/* Barra de Progresso Visual */}
                  <div className="consumo-barra-container">
                    <div className="consumo-barra-labels">
                      <span>0 kg</span>
                      <span>{formatKg(selectedItem.kg_disponivel_inicial)}</span>
                    </div>
                    <div className="consumo-barra">
                      <div 
                        className="consumo-barra-gasto" 
                        style={{ width: `${Math.min(selectedItem.percentual_utilizacao, 100)}%` }}
                        title={`Consumido: ${formatKg(selectedItem.kg_gasto)}`}
                      >
                        <span className="barra-texto">Utilizado: {selectedItem.percentual_utilizacao}%</span>
                      </div>
                      {selectedItem.kg_sobrando > 0 && (
                        <div 
                          className="consumo-barra-sobrando"
                          style={{ width: `${(selectedItem.kg_sobrando / selectedItem.kg_disponivel_inicial) * 100}%` }}
                          title={`Sobrando: ${formatKg(selectedItem.kg_sobrando)}`}
                        />
                      )}
                    </div>
                  </div>
                  
                  {/* Cards de métricas */}
                  <div className="consumo-metricas">
                    <div className="metrica-card metrica-disponivel">
                      <svg className="metrica-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="2" y="7" width="20" height="14" rx="2" ry="2"/>
                        <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
                      </svg>
                      <div className="metrica-info">
                        <span className="metrica-valor">{formatKg(selectedItem.kg_disponivel_inicial)}</span>
                        <span className="metrica-label">Disponível Inicial</span>
                      </div>
                    </div>
                    
                    <div className="metrica-card metrica-perda">
                      <svg className="metrica-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 2L2 7l10 5 10-5-10-5z"/>
                        <path d="M2 17l10 5 10-5"/>
                        <path d="M2 12l10 5 10-5"/>
                      </svg>
                      <div className="metrica-info">
                        <span className="metrica-valor">-{formatKg(selectedItem.perda_tecido)}</span>
                        <span className="metrica-label">Perda de Tecido</span>
                      </div>
                    </div>
                    
                    <div className="metrica-card metrica-gasto">
                      <svg className="metrica-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"/>
                        <line x1="16" y1="8" x2="2" y2="22"/>
                        <line x1="17.5" y1="15" x2="9" y2="15"/>
                      </svg>
                      <div className="metrica-info">
                        <span className="metrica-valor">{formatKg(selectedItem.kg_gasto)}</span>
                        <span className="metrica-label">Kg Consumido</span>
                      </div>
                    </div>
                    
                    <div className="metrica-card metrica-sobra">
                      <svg className="metrica-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                        <polyline points="22 4 12 14.01 9 11.01"/>
                      </svg>
                      <div className="metrica-info">
                        <span className="metrica-valor">{formatKg(selectedItem.kg_sobrando)}</span>
                        <span className="metrica-label">Kg Sobrando</span>
                      </div>
                    </div>
                  </div>

                  {(selectedItem.consumo_total_real != null || selectedItem.tem_pagina_dupla) && (
                    <div className="info-grid info-grid-consumo-real">
                      <div className="info-item">
                        <span className="info-label">Consumo Total Real</span>
                        <span className="info-value">{formatKg(selectedItem.consumo_total_real ?? selectedItem.kg_gasto)}</span>
                      </div>
                      {selectedItem.media_real_gramatura != null && (
                        <div className="info-item">
                          <span className="info-label">Média Real Final</span>
                          <span className="info-value">{selectedItem.media_real_gramatura.toFixed(1)} g/peça</span>
                        </div>
                      )}
                      {selectedItem.tem_pagina_dupla && (
                        <div className="info-item">
                          <span className="info-label">Regra Aplicada</span>
                          <span className="info-value">Sem gramatura real por tamanho</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* Demanda vs Produção - Tabela Transposta */}
              <section className="modal-section">
                <h4>📈 Demanda vs Produção</h4>
                <div className="tabela-transposta-container">
                  <table className="tabela-transposta">
                    <tbody>
                      {/* Linha de Tamanhos */}
                      <tr>
                        <td className="col-metrica">Tamanho</td>
                        {Object.keys(selectedItem.demanda_tamanhos).map((tamanho) => (
                          <td key={tamanho} className="col-tamanho">{tamanho}</td>
                        ))}
                        <td className="col-total">TOTAL</td>
                      </tr>
                      {/* Linha de Demanda */}
                      <tr>
                        <td className="col-metrica">Demandado</td>
                        {Object.keys(selectedItem.demanda_tamanhos).map((tamanho) => (
                          <td key={tamanho}>{selectedItem.demanda_tamanhos[tamanho]}</td>
                        ))}
                        <td className="col-total">
                          {Object.values(selectedItem.demanda_tamanhos).reduce((a, b) => a + b, 0)}
                        </td>
                      </tr>
                      {/* Linha de Produção */}
                      <tr>
                        <td className="col-metrica">Produzido</td>
                        {Object.keys(selectedItem.demanda_tamanhos).map((tamanho) => {
                          const produzido = selectedItem.producao_tamanhos[tamanho] || 0
                          const demandado = selectedItem.demanda_tamanhos[tamanho]
                          return (
                            <td key={tamanho} className={produzido < demandado ? 'text-warning' : ''}>
                              {produzido}
                            </td>
                          )
                        })}
                        <td className="col-total">
                          {Object.values(selectedItem.producao_tamanhos).reduce((a, b) => a + b, 0)}
                        </td>
                      </tr>
                      {/* Linha de Diferença */}
                      <tr className="row-diferenca">
                        <td className="col-metrica">Diferença</td>
                        {Object.keys(selectedItem.demanda_tamanhos).map((tamanho) => {
                          const produzido = selectedItem.producao_tamanhos[tamanho] || 0
                          const diferenca = produzido - selectedItem.demanda_tamanhos[tamanho]
                          return (
                            <td key={tamanho} className={diferenca < 0 ? 'text-danger' : 'text-success'}>
                              {diferenca >= 0 ? '+' : ''}{diferenca}
                            </td>
                          )
                        })}
                        <td className="col-total">
                          {(() => {
                            const totalDemandado = Object.values(selectedItem.demanda_tamanhos).reduce((a, b) => a + b, 0)
                            const totalProduzido = Object.values(selectedItem.producao_tamanhos).reduce((a, b) => a + b, 0)
                            const dif = totalProduzido - totalDemandado
                            return <span className={dif < 0 ? 'text-danger' : 'text-success'}>{dif >= 0 ? '+' : ''}{dif}</span>
                          })()}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Riscos Utilizados - Design Melhorado */}
              <section className="modal-section">
                <h4>📋 Riscos Utilizados</h4>
                <p className="riscos-ordem-info">
                  Os riscos são processados na ordem de prioridade definida. Riscos no início da lista são utilizados primeiro.
                </p>
                <div className="riscos-lista-modal">
                  {selectedItem.riscos_detalhados.map((risco, index) => (
                    <div key={index} className="risco-card-modal">
                      <div className="risco-card-header-modal">
                        <span className="risco-ordem-badge">{index + 1}</span>
                        <strong>Página {risco.numero_pagina}</strong>
                        {risco.eh_distribuicao_dupla && (
                          <span className="badge badge-info">🔄 Dist. Dupla</span>
                        )}
                      </div>
                      
                      {/* Produção em Destaque */}
                      <div className="risco-producao-destaque-modal">
                        <div className="producao-header-modal">
                          <svg className="producao-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>
                            <circle cx="8.5" cy="7" r="4"/>
                            <path d="M20 8v6M23 11h-6"/>
                          </svg>
                          <span>PRODUÇÃO CALCULADA</span>
                        </div>
                        <div className="producao-items-modal">
                          {risco.producao_str.split(', ').map((prod, i) => {
                            const [tam, qtd] = prod.split(': ')
                            return (
                              <div key={i} className="producao-item-modal">
                                <div className="producao-tam-label">
                                  <span className="tam-key">Tam:</span>
                                  <span className="tam-value">{tam}</span>
                                </div>
                                <div className="producao-qtd-label">
                                  <span className="qtd-key">Qtd:</span>
                                  <span className="qtd-value">{qtd}</span>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                      
                      {/* Info do Corte Original */}
                      <div className="risco-corte-info-modal">
                        <div className="corte-header-modal">
                          <svg className="corte-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="6" cy="6" r="3"/>
                            <circle cx="6" cy="18" r="3"/>
                            <line x1="20" y1="4" x2="8.12" y2="15.88"/>
                            <line x1="14.47" y1="14.48" x2="20" y2="20"/>
                            <line x1="8.12" y1="8.12" x2="12" y2="12"/>
                          </svg>
                          <span>PEÇAS POR CHAPA:</span>
                        </div>
                        <div className="corte-tamanhos">
                          {risco.tamanhos_str}
                        </div>
                      </div>
                      
                      {/* Info Grid */}
                      <div className="risco-info-grid-modal">
                        <div className="risco-info-item-modal">
                          <svg className="info-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
                            <line x1="8" y1="21" x2="16" y2="21"/>
                            <line x1="12" y1="17" x2="12" y2="21"/>
                          </svg>
                          <div className="info-content">
                            <span className="risco-label">Chapas</span>
                            <span className="risco-value">{risco.quantidade_chapas}</span>
                          </div>
                        </div>
                        <div className="risco-info-item-modal">
                          <svg className="info-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="12" cy="12" r="10"/>
                            <line x1="12" y1="8" x2="12" y2="12"/>
                            <line x1="12" y1="16" x2="12.01" y2="16"/>
                          </svg>
                          <div className="info-content">
                            <span className="risco-label">Kg Utilizado</span>
                            <span className="risco-value">{formatKg(risco.kg_utilizado)}</span>
                          </div>
                        </div>
                        {!selectedItem.tem_pagina_dupla && risco.gramatura_real != null && (
                          <div className="risco-info-item-modal">
                            <svg className="info-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M12 2L2 7l10 5 10-5-10-5z"/>
                              <path d="M2 17l10 5 10-5"/>
                              <path d="M2 12l10 5 10-5"/>
                            </svg>
                            <div className="info-content">
                              <span className="risco-label">Gramatura</span>
                              <span className="risco-value">{risco.gramatura_real.toFixed(2)} g/peça</span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <div className="modal-footer">
              <button onClick={fecharModal} className="btn-action btn-secondary-pro">
                <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
                <span>Fechar</span>
              </button>
              <button
                onClick={() => baixarCorte(selectedItem.id)}
                className="btn-action btn-primary-pro"
                disabled={downloadingId === selectedItem.id}
              >
                <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="7 10 12 15 17 10"/>
                  <line x1="12" y1="15" x2="12" y2="3"/>
                </svg>
                <span>{downloadingId === selectedItem.id ? 'Baixando...' : 'Baixar Corte PDF'}</span>
              </button>
              <button
                onClick={() => deletarRegistro(selectedItem.id)}
                className="btn-action btn-danger-pro"
              >
                <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="3 6 5 6 21 6"/>
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                </svg>
                <span>Deletar Registro</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default HistoricoDistribuicao
