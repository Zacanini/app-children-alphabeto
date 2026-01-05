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
                      className="btn-download"
                      disabled={downloadingId === item.id}
                      title="Baixar PDF com anotações de corte"
                    >
                      {downloadingId === item.id ? '⬇️...' : '⬇️ Corte'}
                    </button>
                    <button
                      onClick={() => abrirDetalhes(item.id)}
                      className="btn-ver"
                      disabled={loadingDetalhes}
                    >
                      Ver
                    </button>
                    <button
                      onClick={() => deletarRegistro(item.id)}
                      className="btn-deletar"
                    >
                      Deletar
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
                      {selectedItem.viabilidade ? '✅ Produção Viável' : '❌ Tecido Insuficiente'}
                    </span>
                  </div>
                </div>
              </section>

              {/* Resumo de Tecido */}
              <section className="modal-section destaque">
                <h4>Resumo de Consumo</h4>
                <div className="info-grid">
                  <div className="info-item">
                    <span className="info-label">Kg Disponível Inicial:</span>
                    <span className="info-value">{formatKg(selectedItem.kg_disponivel_inicial)}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Perda de Tecido:</span>
                    <span className="info-value text-warning">{formatKg(selectedItem.perda_tecido)}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Kg Ajustado (após perda):</span>
                    <span className="info-value">{formatKg(selectedItem.kg_ajustado)}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Kg Gasto:</span>
                    <span className="info-value text-primary">{formatKg(selectedItem.kg_gasto)}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Kg Sobrando:</span>
                    <span className="info-value text-success">{formatKg(selectedItem.kg_sobrando)}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Utilização:</span>
                    <span className={`info-value ${selectedItem.percentual_utilizacao >= 90 ? 'text-warning' : ''}`}>
                      {selectedItem.percentual_utilizacao}%
                    </span>
                  </div>
                </div>
              </section>

              {/* Demanda vs Produção */}
              <section className="modal-section">
                <h4>Demanda vs Produção</h4>
                <table className="resultado-table">
                  <thead>
                    <tr>
                      <th>Tamanho</th>
                      <th>Demandado</th>
                      <th>Produzido</th>
                      <th>Diferença</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.keys(selectedItem.demanda_tamanhos).map((tamanho) => {
                      const demandado = selectedItem.demanda_tamanhos[tamanho]
                      const produzido = selectedItem.producao_tamanhos[tamanho] || 0
                      const diferenca = produzido - demandado
                      
                      return (
                        <tr key={tamanho}>
                          <td>{tamanho}</td>
                          <td>{demandado}</td>
                          <td className={produzido < demandado ? 'text-warning' : ''}>
                            {produzido}
                          </td>
                          <td className={diferenca < 0 ? 'text-danger' : 'text-success'}>
                            {diferenca >= 0 ? '+' : ''}{diferenca}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </section>

              {/* Riscos Utilizados */}
              <section className="modal-section">
                <h4>Riscos Utilizados</h4>
                <div className="riscos-lista">
                  {selectedItem.riscos_detalhados.map((risco, index) => (
                    <div key={index} className="risco-card">
                      <div className="risco-header">
                        <strong>Página {risco.numero_pagina}</strong>
                        {risco.eh_distribuicao_dupla && (
                          <span className="badge badge-info">🔄 Distribuição Dupla</span>
                        )}
                      </div>
                      <div className="risco-body">
                        <div className="risco-item">
                          <span className="risco-label">Chapas:</span>
                          <span className="risco-value">{risco.quantidade_chapas}</span>
                        </div>
                        <div className="risco-item">
                          <span className="risco-label">Tamanhos:</span>
                          <span className="risco-value">{risco.tamanhos_str}</span>
                        </div>
                        <div className="risco-item">
                          <span className="risco-label">Produção:</span>
                          <span className="risco-value">{risco.producao_str}</span>
                        </div>
                        <div className="risco-item">
                          <span className="risco-label">Kg Utilizado:</span>
                          <span className="risco-value">{formatKg(risco.kg_utilizado)}</span>
                        </div>
                        <div className="risco-item">
                          <span className="risco-label">Gramatura Real:</span>
                          <span className="risco-value">{risco.gramatura_real.toFixed(2)} g/m</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <div className="modal-footer">
              <button onClick={fecharModal} className="btn-secondary">
                Fechar
              </button>
              <button
                onClick={() => baixarCorte(selectedItem.id)}
                className="btn-primary"
                disabled={downloadingId === selectedItem.id}
              >
                {downloadingId === selectedItem.id ? '⬇️ Baixando...' : '⬇️ Baixar Corte PDF'}
              </button>
              <button
                onClick={() => deletarRegistro(selectedItem.id)}
                className="btn-danger"
              >
                Deletar Registro
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default HistoricoDistribuicao
