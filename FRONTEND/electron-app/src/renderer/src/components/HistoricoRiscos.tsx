/**
 * Componente para visualizar o histórico de riscos de corte calculados
 */

import React, { useState, useEffect, useCallback } from 'react'
import { isAxiosError } from 'axios'
import api from '../services/api.service'
import { RiscoCorteListItem, RiscoCorteResponse } from '../contexts/RiscoCorteContext'
import { FiltrosHistorico, useHistoricoFiltros } from '../hooks/useHistoricoFiltros'
import { HistoricoFiltrosBar } from './HistoricoFiltrosBar'
import { quebrarNomeRisco } from './distribuicao/utils'
import '../styles/components/HistoricoRiscos.css'

const renderArquivoCell = (nomeArquivo: string): React.JSX.Element => {
  const { arquivo, referencia } = quebrarNomeRisco(nomeArquivo)



  return (
    <div className="arquivo-cell-stack" title={nomeArquivo}>
      <strong>{arquivo}</strong>
      {referencia && <small>{referencia}</small>}
    </div>
  )
}

function HistoricoRiscos(): React.JSX.Element {
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [selectedRisco, setSelectedRisco] = useState<RiscoCorteResponse | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [loadingDetalhes, setLoadingDetalhes] = useState(false)
  const [loadingPdf, setLoadingPdf] = useState(false)
  const [pdfBase64, setPdfBase64] = useState<string | null>(null)
  const [showPdfViewer, setShowPdfViewer] = useState(false)
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [conjuntosAbertos, setConjuntosAbertos] = useState<number[]>([])
  const [isDeleting, setIsDeleting] = useState(false)

  const buscarPagina = useCallback(
    async (
      filtros: FiltrosHistorico,
      limite: number,
      offset: number,
      signal: AbortSignal
    ): Promise<RiscoCorteListItem[]> => {
      const response = await api.get<RiscoCorteListItem[]>('/api/riscos-corte/historico', {
        params: {
          limite,
          offset,
          q: filtros.q.trim() || undefined,
          mode: filtros.tipo || undefined,
          data_inicio: filtros.dataInicio || undefined,
          data_fim: filtros.dataFim || undefined
        },
        signal
      })
      return response.data
    },
    []
  )

  const {
    itens: historico,
    setItens: setHistorico,
    loading,
    error: fetchError,
    filtros,
    setFiltro,
    limparFiltros,
    temFiltrosAtivos,
    temMais,
    carregandoMais,
    carregarMais,
    recarregar
  } = useHistoricoFiltros<RiscoCorteListItem>(buscarPagina)

  /** Uma linha de risco. `dentroDeConjunto` recua a linha sob o cabeçalho do grupo. */
  const renderLinhaRisco = (
    risco: RiscoCorteListItem,
    dentroDeConjunto: boolean
  ): React.JSX.Element => (
                <tr
        key={risco.id}
        className={`${selectedIds.includes(risco.id) ? 'row-selected' : ''} ${dentroDeConjunto ? 'row-do-conjunto' : ''}`}
      >
                  <td className="checkbox-col">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(risco.id)}
                      onChange={() => toggleSelectId(risco.id)}
                    />
                  </td>
                  <td>{risco.id}</td>
                  <td className="arquivo-cell">{renderArquivoCell(risco.nome_arquivo)}</td>
                  <td>{risco.calculation_mode === 'length' ? 'Tecido' : 'Malha'}</td>
                  <td>{formatarData(risco.data_criacao)}</td>
                  <td>{risco.calculation_mode === 'length' ? '—' : risco.gramatura_metro}</td>
                  <td>{risco.quantidade_total_pecas}</td>
                  <td className="peso-cell">
                    {risco.peso_medio_gramas_peca}
                    {risco.calculation_mode === 'length' ? ' m' : 'g'}
                  </td>
                  <td className="pdf-cell">
                    {risco.has_pdf ? (
                      <button
                        onClick={() => carregarPdf(risco.id)}
                        className="btn-pdf"
                        disabled={loadingPdf}
                      >
                        {loadingPdf ? 'Abrindo...' : 'PDF'}
                      </button>
                    ) : (
                      <span className="pdf-missing">—</span>
                    )}
                  </td>
                  <td className="acoes-cell">
                    <button
                      onClick={() => abrirDetalhes(risco.id)}
                      className="btn-ver"
                      disabled={loadingDetalhes}
                    >
                      Ver
                    </button>
                    <button onClick={() => deletarRisco(risco.id)} className="btn-deletar">
                      Deletar
                    </button>
                  </td>
                </tr>
  )

  /**
   * Agrupa referências do mesmo conjunto coordenado numa linha colapsável, como
   * o histórico de distribuição já faz para as cores do mesmo lote. Riscos sem
   * conjunto continuam como linha simples.
   */
  const linhasAgrupadas = React.useMemo(() => {
    type Linha =
      | { tipo: 'risco'; risco: RiscoCorteListItem }
      | { tipo: 'conjunto'; conjuntoId: number; nome: string; itens: RiscoCorteListItem[] }

    const linhas: Linha[] = []
    const jaAdicionados = new Set<number>()

    for (const risco of historico) {
      if (jaAdicionados.has(risco.id)) continue

      const conjuntoId = risco.risk_cut_set_id
      if (!conjuntoId) {
        linhas.push({ tipo: 'risco', risco })
        continue
      }

      const itens = historico.filter((outro) => outro.risk_cut_set_id === conjuntoId)
      itens.forEach((item) => jaAdicionados.add(item.id))
      linhas.push({
        tipo: 'conjunto',
        conjuntoId,
        nome: risco.risk_cut_set_name || `Conjunto #${conjuntoId}`,
        itens
      })
    }

    return linhas
  }, [historico])

  useEffect(() => {
    if (successMessage) {
      const timer = setTimeout(() => setSuccessMessage(''), 4000)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [successMessage])

  const abrirDetalhes = async (id: number): Promise<void> => {
    setLoadingDetalhes(true)
    setError('')
    setPdfBase64(null)

    try {
      const response = await api.get<RiscoCorteResponse>(`/api/riscos-corte/${id}`)
      setSelectedRisco(response.data)
      setShowModal(true)
    } catch (err) {
      if (isAxiosError(err)) {
        setError(err.response?.data?.detail || 'Erro ao carregar detalhes')
      } else {
        setError('Erro desconhecido ao carregar detalhes')
      }
    } finally {
      setLoadingDetalhes(false)
    }
  }

  const carregarPdf = async (id: number): Promise<void> => {
    setLoadingPdf(true)
    setError('')
    try {
      const response = await api.get<{ id: number; pdf_base64: string }>(
        `/api/riscos-corte/${id}/pdf`
      )
      setPdfBase64(response.data.pdf_base64)
      setShowPdfViewer(true)
    } catch (err) {
      if (isAxiosError(err)) {
        setError(err.response?.data?.detail || 'Erro ao carregar PDF')
      } else {
        setError('Erro desconhecido ao carregar PDF')
      }
    } finally {
      setLoadingPdf(false)
    }
  }

  const fecharModal = (): void => {
    setShowModal(false)
    setSelectedRisco(null)
  }

  const fecharPdf = (): void => {
    setShowPdfViewer(false)
    setPdfBase64(null)
  }

  const deletarRisco = async (id: number): Promise<void> => {
    if (!confirm('Tem certeza que deseja deletar este risco?')) {
      return
    }

    try {
      await api.delete(`/api/riscos-corte/${id}`)
      setSuccessMessage('Risco deletado com sucesso')

      // Atualizar lista
      setHistorico(historico.filter((r) => r.id !== id))

      // Fechar modal se estiver aberto
      if (selectedRisco?.id === id) {
        fecharModal()
      }
    } catch (err) {
      if (isAxiosError(err)) {
        setError(err.response?.data?.detail || 'Erro ao deletar risco')
      } else {
        setError('Erro desconhecido ao deletar risco')
      }
    }
  }

  const toggleSelectId = (id: number): void => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]))
  }

  const toggleSelectAll = (): void => {
    if (selectedIds.length === historico.length) {
      setSelectedIds([])
    } else {
      setSelectedIds(historico.map((r) => r.id))
    }
  }

  const deletarSelecionados = async (): Promise<void> => {
    if (selectedIds.length === 0) return

    if (!confirm(`Tem certeza que deseja deletar ${selectedIds.length} risco(s) selecionado(s)?`)) {
      return
    }

    setIsDeleting(true)
    try {
      for (const id of selectedIds) {
        await api.delete(`/api/riscos-corte/${id}`)
      }
      setSuccessMessage(`${selectedIds.length} risco(s) deletado(s) com sucesso`)
      setHistorico(historico.filter((r) => !selectedIds.includes(r.id)))
      setSelectedIds([])

      if (selectedRisco && selectedIds.includes(selectedRisco.id)) {
        fecharModal()
      }
    } catch (err) {
      if (isAxiosError(err)) {
        setError(err.response?.data?.detail || 'Erro ao deletar riscos')
      } else {
        setError('Erro desconhecido ao deletar riscos')
      }
    } finally {
      setIsDeleting(false)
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

  const formatarPeso = (valor: number, casasDecimais = 2): string =>
    valor.toLocaleString('pt-BR', {
      minimumFractionDigits: 0,
      maximumFractionDigits: casasDecimais
    })

  const formatarMetro = (valor: number, casasDecimais = 2): string =>
    valor.toLocaleString('pt-BR', {
      minimumFractionDigits: casasDecimais,
      maximumFractionDigits: casasDecimais
    })

  const pesoDebrumSelecionado = selectedRisco?.calculos_intermediarios.peso_debrum_g_peca ?? 0
  const pesoRoupaSelecionado = selectedRisco
    ? (selectedRisco.calculos_intermediarios.peso_roupa_g_peca ??
      Math.max(selectedRisco.peso_medio_gramas_peca - Math.round(pesoDebrumSelecionado), 0))
    : 0
  const debrunsIntegradosSelecionados = (() => {
    const calculos = selectedRisco?.calculos_intermediarios
    if (!calculos) return []
    if (calculos.debruns_integrados && calculos.debruns_integrados.length > 0) {
      return calculos.debruns_integrados
    }
    return calculos.debrum_integrado ? [calculos.debrum_integrado] : []
  })()

  return (
    <div className="historico-riscos">
      <div className="historico-header">
        <h2>Histórico de Riscos de Corte</h2>
        <div className="header-actions">
          {selectedIds.length > 0 && (
            <button
              onClick={deletarSelecionados}
              className="btn-deletar-multiplos"
              disabled={isDeleting}
            >
              {isDeleting ? 'Deletando...' : `Deletar ${selectedIds.length} selecionado(s)`}
            </button>
          )}
          <button onClick={recarregar} className="btn-refresh" disabled={loading}>
            {loading ? 'Carregando...' : 'Atualizar'}
          </button>
        </div>
      </div>

      {successMessage && (
        <div
          className="success-message"
          style={{
            background: 'var(--color-success-bg, #d4edda)',
            color: 'var(--color-success-text, #155724)',
            padding: '12px 16px',
            borderRadius: '8px',
            marginBottom: '16px',
            fontWeight: 500
          }}
        >
          {successMessage}
        </div>
      )}

      {(error || fetchError) && <div className="error-message">{error || fetchError}</div>}

      <HistoricoFiltrosBar
        filtros={filtros}
        setFiltro={setFiltro}
        limparFiltros={limparFiltros}
        temFiltrosAtivos={temFiltrosAtivos}
        placeholder="Buscar pelo nome do arquivo..."
        tipoOptions={[
          { value: 'weight', label: 'Malha' },
          { value: 'length', label: 'Tecido' }
        ]}
      />

      {loading && !historico.length ? (
        <div className="loading-state">
          <p>Carregando histórico...</p>
        </div>
      ) : historico.length === 0 ? (
        <div className="empty-state">
          {temFiltrosAtivos ? (
            <p>Nenhum registro encontrado com esses filtros.</p>
          ) : (
            <>
              <p>Nenhum risco de corte calculado ainda.</p>
              <p>Use o módulo Cálculo Médio por Peça para criar seu primeiro registro.</p>
            </>
          )}
        </div>
      ) : (
        <div className="historico-table-container">
          <table className="historico-table">
            <thead>
              <tr>
                <th className="checkbox-col">
                  <input
                    type="checkbox"
                    checked={selectedIds.length === historico.length && historico.length > 0}
                    onChange={toggleSelectAll}
                  />
                </th>
                <th>ID</th>
                <th>Arquivo</th>
                <th>Tipo</th>
                <th>Data</th>
                <th>Gramatura</th>
                <th>Qtd Peças</th>
                <th>Média/Peça</th>
                <th>PDF</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {linhasAgrupadas.map((linha) => {
                if (linha.tipo === 'conjunto') {
                  const aberto = conjuntosAbertos.includes(linha.conjuntoId)
                  return (
                    <React.Fragment key={`conjunto-${linha.conjuntoId}`}>
                      <tr
                        className="group-header-row"
                        onClick={() =>
                          setConjuntosAbertos((prev) =>
                            prev.includes(linha.conjuntoId)
                              ? prev.filter((id) => id !== linha.conjuntoId)
                              : [...prev, linha.conjuntoId]
                          )
                        }
                      >
                        <td colSpan={10}>
                          <div className="group-header-content">
                            <div className="group-header-left">
                              <span className="group-toggle-icon">{aberto ? '▼' : '▶'}</span>
                              <strong className="group-risco-nome">{linha.nome}</strong>
                              <span className="badge badge-info group-fabric-badge">
                                🧩 Conjunto coordenado
                              </span>
                              <span className="group-data-text">
                                {formatarData(linha.itens[0].data_criacao)}
                              </span>
                              <span className="group-count-label">
                                {linha.itens.length}{' '}
                                {linha.itens.length === 1 ? 'referência' : 'referências'}
                              </span>
                            </div>
                          </div>
                        </td>
                      </tr>
                      {aberto && linha.itens.map((risco) => renderLinhaRisco(risco, true))}
                    </React.Fragment>
                  )
                }
                return renderLinhaRisco(linha.risco, false)
              })}
            </tbody>
          </table>
          {temMais && (
            <button
              type="button"
              className="historico-carregar-mais"
              onClick={carregarMais}
              disabled={carregandoMais}
            >
              {carregandoMais ? 'Carregando...' : 'Carregar mais'}
            </button>
          )}
        </div>
      )}

      {/* Modal de Detalhes */}
      {showModal && selectedRisco && (
        <div className="modal-overlay" onClick={fecharModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Detalhes do Risco #{selectedRisco.id}</h3>
              <button onClick={fecharModal} className="btn-close">
                ✕
              </button>
            </div>

            <div className="modal-body">
              {/* Informações Principais */}
              <section className="modal-section">
                <h4>Informações Gerais</h4>
                <div className="info-grid">
                  <div className="info-item">
                    <span className="info-label">Arquivo:</span>
                    <span className="info-value">{selectedRisco.nome_arquivo}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Data:</span>
                    <span className="info-value">{formatarData(selectedRisco.data_criacao)}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Tipo:</span>
                    <span className="info-value">
                      {selectedRisco.calculation_mode === 'length' ? 'Tecido' : 'Malha'}
                    </span>
                  </div>
                  {selectedRisco.calculation_mode !== 'length' && (
                    <div className="info-item">
                      <span className="info-label">Gramatura:</span>
                      <span className="info-value">{selectedRisco.gramatura_metro} g/m</span>
                    </div>
                  )}
                  <div className="info-item">
                    <span className="info-label">Páginas:</span>
                    <span className="info-value">{selectedRisco.medidas_por_pagina.length}</span>
                  </div>
                </div>
              </section>

              {/* Resultado Destaque */}
              <section className="modal-section destaque">
                <div className="resultado-principal">
                  <h4>
                    {selectedRisco.calculation_mode === 'length'
                      ? 'Consumo Médio por Peça'
                      : 'Peso Médio por Peça'}
                  </h4>
                  <div className="peso-grande">
                    {selectedRisco.peso_medio_gramas_peca}
                    {selectedRisco.calculation_mode === 'length' ? ' m' : 'g'}
                  </div>
                </div>
                {selectedRisco.calculation_mode !== 'length' && (
                <div className="peso-breakdown-grid">
                  <div className="peso-breakdown-card">
                    <span>Roupa</span>
                    <strong>{formatarPeso(pesoRoupaSelecionado)}g</strong>
                    <small>Base do risco sem o acréscimo do debrum</small>
                  </div>
                  <div className="peso-breakdown-card">
                    <span>Debrum técnico</span>
                    <strong>{formatarPeso(pesoDebrumSelecionado)}g</strong>
                    <small>
                      {debrunsIntegradosSelecionados.length > 1
                        ? `Soma de ${debrunsIntegradosSelecionados.length} debruns (arredondada uma vez)`
                        : debrunsIntegradosSelecionados.length === 1
                          ? 'Reidratado do histórico salvo'
                          : 'Sem debrum integrado neste risco'}
                    </small>
                  </div>
                  <div className="peso-breakdown-card total">
                    <span>Total salvo</span>
                    <strong>{formatarPeso(selectedRisco.peso_medio_gramas_peca)}g</strong>
                    <small>Peso médio final utilizado nas contas</small>
                  </div>
                </div>
                )}
              </section>

              {/* Cálculos Intermediários */}
              <section className="modal-section">
                <h4>Detalhes do Cálculo</h4>
                <div className="info-grid">
                  <div className="info-item">
                    <span className="info-label">Comprimento Total:</span>
                    <span className="info-value">
                      {selectedRisco.largura_total_cm.toFixed(2)} cm
                    </span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">
                      {selectedRisco.calculation_mode === 'length' ? 'Metragem Total:' : 'Peso Total:'}
                    </span>
                    <span className="info-value">
                      {selectedRisco.peso_total_kg.toFixed(3)}{' '}
                      {selectedRisco.calculation_mode === 'length' ? 'm' : 'kg'}
                    </span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Quantidade Total:</span>
                    <span className="info-value">{selectedRisco.quantidade_total_pecas} peças</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">
                      {selectedRisco.calculation_mode === 'length' ? 'Metragem Média Sem Segurança:' : 'Peso Médio Sem Segurança:'}
                    </span>
                    <span className="info-value">
                      {selectedRisco.calculos_intermediarios.peso_medio_sem_seguranca.toFixed(2)}
                      {selectedRisco.calculation_mode === 'length' ? ' m' : 'g'}
                    </span>
                  </div>
                </div>
              </section>

              {debrunsIntegradosSelecionados.map((debrumItem, debrumIdx) => {
                const isVies = debrumItem.tipo_debrum === 'vies'
                return (
                <section
                  className="modal-section"
                  key={debrumItem.debrum_run_id ?? `debrum-${debrumIdx}`}
                >
                  <h4>
                    {debrunsIntegradosSelecionados.length > 1
                      ? `${isVies ? 'Viés Integrado' : 'Debrum Integrado'} — ${debrumItem.nome || `Debrum ${debrumIdx + 1}`}`
                      : isVies ? 'Viés Integrado' : 'Debrum Integrado'}
                  </h4>
                  <div className="info-grid">
                    <div className="info-item">
                      <span className="info-label">Histórico Debrum:</span>
                      <span className="info-value">
                        {debrumItem.debrum_run_id
                          ? `Registro #${debrumItem.debrum_run_id}`
                          : 'Registro automático'}
                      </span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Placa:</span>
                      <span className="info-value">
                        {formatarMetro(debrumItem.altura_placa_m)} ×{' '}
                        {formatarMetro(debrumItem.largura_placa_m)} m
                      </span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Largura do viés:</span>
                      <span className="info-value">
                        {formatarMetro(debrumItem.largura_vies_m, 3)} m
                      </span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Comprimento por peça:</span>
                      <span className="info-value">
                        {formatarMetro(debrumItem.comprimento_vies_peca_m)} m
                      </span>
                    </div>
                    {!isVies && (
                      <>
                        <div className="info-item">
                          <span className="info-label">Gramatura do tecido:</span>
                          <span className="info-value">
                            {formatarPeso(debrumItem.gramatura_tecido_g_m ?? 0)} g/m
                          </span>
                        </div>
                        <div className="info-item">
                          <span className="info-label">Gramatura linear:</span>
                          <span className="info-value">
                            {formatarPeso(
                              debrumItem.gramatura_linear_g_m ??
                                debrumItem.gramatura_vies_g_m2 ??
                                0
                            )} g/m
                          </span>
                        </div>
                      </>
                    )}
                    <div className="info-item">
                      <span className="info-label">Placas consumo:</span>
                      <span className="info-value">
                        {debrumItem.placas_para_consumo !== null
                          ? `${debrumItem.placas_para_consumo} × ${formatarMetro(debrumItem.altura_placa_real_m)} m`
                          : 'Aguardando distribuição'}
                      </span>
                    </div>
                    {!isVies && typeof debrumItem.peso_total_placas_g === 'number' && (
                      <div className="info-item">
                        <span className="info-label">Peso placas:</span>
                        <span className="info-value">
                          {formatarPeso(debrumItem.peso_total_placas_g)} g
                        </span>
                      </div>
                    )}
                    {!isVies && (
                      <>
                        <div className="info-item">
                          <span className="info-label">Debrum técnico:</span>
                          <span className="info-value">
                            {formatarPeso(debrumItem.peso_unitario_tecnico_g ?? 0)} g/peça
                          </span>
                        </div>
                        <div className="info-item">
                          <span className="info-label">Rateio do lote:</span>
                          <span className="info-value">
                            {debrumItem.gramatura_por_peca_g !== null &&
                            debrumItem.gramatura_por_peca_g !== undefined
                              ? `${formatarPeso(debrumItem.gramatura_por_peca_g)} g/peça`
                              : 'Aguardando distribuição'}
                          </span>
                        </div>
                      </>
                    )}
                    {isVies && (
                      <>
                        <div className="info-item">
                          <span className="info-label">Metragem total:</span>
                          <span className="info-value">
                            {typeof debrumItem.metragem_total_vies_m === 'number'
                              ? `${formatarPeso(debrumItem.metragem_total_vies_m)} m`
                              : 'Aguardando distribuição'}
                          </span>
                        </div>
                        <div className="info-item">
                          <span className="info-label">Metragem por peça:</span>
                          <span className="info-value">
                            {typeof debrumItem.metragem_por_peca_vies_m === 'number'
                              ? `${formatarPeso(debrumItem.metragem_por_peca_vies_m, 4)} m/peça`
                              : 'Aguardando distribuição'}
                          </span>
                        </div>
                      </>
                    )}
                    <div className="info-item">
                      <span className="info-label">Produção:</span>
                      <span className="info-value">
                        {debrumItem.pecas_produzidas_exatas !== null &&
                        debrumItem.pecas_produzidas_sugeridas !== null
                          ? `${formatarPeso(debrumItem.pecas_produzidas_exatas, 2)} exatas / ${debrumItem.pecas_produzidas_sugeridas} sugeridas`
                          : 'Aguardando distribuição'}
                      </span>
                    </div>
                    <div className="info-item">
                      <span className="info-label">Sequência:</span>
                      <span className="info-value">
                        {debrumItem.tiras_por_placa} ×{' '}
                        {debrumItem.pecas_por_tira} ={' '}
                        {debrumItem.pecas_por_placa} peças por placa
                      </span>
                    </div>
                  </div>
                </section>
                )
              })}

              {/* Medidas por Página */}
              <section className="modal-section">
                <h4>Medidas por Página</h4>
                <div className="medidas-lista">
                  {selectedRisco.medidas_por_pagina.map((medida) => (
                    <div key={medida.pagina} className="medida-card">
                      <div className="medida-header">
                        <strong>Página {medida.pagina}</strong>
                        <span className="medida-codigo">{medida.M}</span>
                      </div>
                      <div className="medida-body">
                        <span>Largura: {medida.LARGURA}cm</span>
                        <span>Comprimento: {medida.COMPRIMENTO}cm</span>
                        <span>Tamanho: {medida.T}</span>
                        <span>Peças: {medida.P}</span>
                      </div>
                      {medida.comprimento_arredondado && (
                        <div className="medida-footer">
                          <small>Comprimento arredondado: {medida.comprimento_arredondado}cm</small>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <div className="modal-footer">
              <button onClick={fecharModal} className="btn-secondary">
                Fechar
              </button>
              {selectedRisco.has_pdf && (
                <button
                  onClick={() => carregarPdf(selectedRisco.id)}
                  className="btn-ver"
                  disabled={loadingPdf}
                >
                  {loadingPdf ? 'Abrindo PDF...' : 'Abrir PDF'}
                </button>
              )}
              <button onClick={() => deletarRisco(selectedRisco.id)} className="btn-danger">
                Deletar Risco
              </button>
            </div>
          </div>
        </div>
      )}

      {showPdfViewer && pdfBase64 && (
        <div className="modal-overlay pdf-overlay" onClick={fecharPdf}>
          <div className="modal-content modal-pdf" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>PDF do Risco</h3>
              <button onClick={fecharPdf} className="btn-close">
                ✕
              </button>
            </div>
            <div className="modal-body pdf-body">
              <embed
                type="application/pdf"
                src={`data:application/pdf;base64,${pdfBase64}#toolbar=1&navpanes=1&scrollbar=1&view=FitH`}
                className="pdf-frame"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default HistoricoRiscos
