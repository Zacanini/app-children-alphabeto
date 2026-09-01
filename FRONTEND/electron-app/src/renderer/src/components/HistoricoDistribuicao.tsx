/**
 * Componente para visualizar o histórico de distribuições de tecido
 */

import React, { useState, useEffect, useCallback } from 'react'
import distribuicaoService from '../services/distribuicao.service'
import type {
  CalculationMode,
  DistribuicaoHistoricoListItem,
  DistribuicaoHistoricoResponse,
  DistribuicaoVariante
} from '../types/distribuicao.types'
import { FiltrosHistorico, useHistoricoFiltros } from '../hooks/useHistoricoFiltros'
import { HistoricoFiltrosBar } from './HistoricoFiltrosBar'
import { quebrarNomeRisco } from './distribuicao/utils'
import { formatarRecurso, formatarMedia, isModoComprimento, labelRecurso } from '../utils/consumoFormato'
import '../styles/components/HistoricoDistribuicao.css'

const ORDEM_TAMANHOS: Record<string, number> = {
  PP: 1, P: 2, M: 3, G: 4, GG: 5, XGG: 6, EX: 7, EXG: 8, EXGG: 9,
}

const ordenarTamanhos = (tamanhos: string[]): string[] => {
  return [...tamanhos].sort((a, b) => {
    const aNum = parseInt(a)
    const bNum = parseInt(b)
    if (!isNaN(aNum) && !isNaN(bNum)) {
      return aNum - bNum
    }
    const aOrdem = ORDEM_TAMANHOS[a.toUpperCase()]
    const bOrdem = ORDEM_TAMANHOS[b.toUpperCase()]
    if (aOrdem !== undefined && bOrdem !== undefined) {
      return aOrdem - bOrdem
    }
    if (aOrdem !== undefined) return -1
    if (bOrdem !== undefined) return 1
    return a.localeCompare(b)
  })
}

const parseProducaoStr = (texto: string): Record<string, number> => {
  const resultado: Record<string, number> = {}
  texto.split(',').forEach((parte) => {
    const [tamanho, quantidade] = parte.split(':').map((valor) => valor?.trim())
    const qtd = parseInt(quantidade || '')
    if (tamanho && !isNaN(qtd)) {
      resultado[tamanho] = qtd
    }
  })
  return resultado
}

const parseTamanhosStr = (texto: string): Record<string, number> => {
  const resultado: Record<string, number> = {}
  texto.split(',').forEach((parte) => {
    const match = parte.trim().match(/^(.*?)\s*\((\d+)x\)$/)
    if (match) {
      resultado[match[1].trim()] = parseInt(match[2])
    }
  })
  return resultado
}

const extrairRotulosUnicos = (valores: Array<string | null | undefined>): string[] => {
  const vistos = new Set<string>()
  const resultado: string[] = []

  valores.forEach((valor) => {
    const limpo = valor?.trim()
    if (!limpo) return

    const chave = limpo.toLocaleLowerCase('pt-BR')
    if (vistos.has(chave)) return

    vistos.add(chave)
    resultado.push(limpo)
  })

  return resultado
}

const renderArquivoCell = (
  item: Pick<DistribuicaoHistoricoListItem, 'nome_arquivo_risco'>
): React.JSX.Element => {
  const { arquivo, referencia } = quebrarNomeRisco(item.nome_arquivo_risco)

  return (
    <div className="arquivo-cell-stack" title={item.nome_arquivo_risco}>
      <strong>{arquivo}</strong>
      {referencia && <small>{referencia}</small>}
    </div>
  )
}

const renderCorCell = (item: Pick<DistribuicaoHistoricoListItem, 'color_name'>): React.JSX.Element => {
  const colorName = item.color_name?.trim()
  return colorName ? (
    <span className="badge badge-secondary" title={colorName}>{colorName}</span>
  ) : (
    <span className="cell-empty">—</span>
  )
}

const renderTecidoCell = (item: Pick<DistribuicaoHistoricoListItem, 'fabric_name'>): React.JSX.Element => {
  const fabricName = item.fabric_name?.trim()
  return fabricName ? (
    <span className="badge badge-info" title={fabricName}>{fabricName}</span>
  ) : (
    <span className="cell-empty">—</span>
  )
}

const criarVarianteHistoricoBase = (
  item: DistribuicaoHistoricoResponse
): DistribuicaoVariante => ({
  calculation_mode: item.calculation_mode,
  resource_unit: item.resource_unit,
  average_unit: item.average_unit,
  variant_kind: 'base',
  display_order: 1,
  title: 'Distribuição Inicial',
  description: 'Variante base sintetizada no histórico para compatibilidade.',
  viavel: item.viabilidade,
  kg_disponivel_inicial: item.kg_disponivel_inicial,
  perda_tecido: item.perda_tecido,
  kg_ajustado: item.kg_ajustado,
  kg_gasto: item.kg_gasto,
  kg_sobrando: item.kg_sobrando,
  distribuicao_final: item.producao_tamanhos,
  producao_plano_corte: item.producao_plano_corte_tamanhos ?? item.producao_tamanhos,
  demanda_original: item.demanda_tamanhos,
  riscos_utilizados: item.riscos_detalhados.map((risco) => ({
    calculation_mode: risco.calculation_mode ?? item.calculation_mode,
    resource_unit: risco.resource_unit ?? item.resource_unit,
    numero_pagina: risco.numero_pagina,
    tamanhos_na_pagina: parseTamanhosStr(risco.tamanhos_str),
    eh_distribuicao_dupla: risco.eh_distribuicao_dupla,
    quantidade_chapas: risco.quantidade_chapas,
    distribuicao_produzida: parseProducaoStr(risco.producao_str),
    kg_utilizado: risco.kg_utilizado,
    gramatura_real: risco.gramatura_real ?? 0.01
  })),
  total_chapas: item.total_chapas,
  consumo_total_real: item.consumo_total_real,
  metodo_calculo: item.metodo_calculo,
  media_real_gramatura: item.media_real_gramatura,
  tem_pagina_dupla: item.tem_pagina_dupla
})

const obterVariantesHistorico = (
  item: DistribuicaoHistoricoResponse
): DistribuicaoVariante[] => {
  if (item.variantes && item.variantes.length > 0) {
    return [...item.variantes].sort((a, b) => a.display_order - b.display_order)
  }

  return [criarVarianteHistoricoBase(item)]
}

function HistoricoDistribuicao(): React.JSX.Element {
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [selectedItem, setSelectedItem] = useState<DistribuicaoHistoricoResponse | null>(null)
  const [showModal, setShowModal] = useState(false)
  const [loadingDetalhes, setLoadingDetalhes] = useState(false)
  const [downloadingId, setDownloadingId] = useState<number | null>(null)
  const [activeVariantIndex, setActiveVariantIndex] = useState(0)

  const buscarPagina = useCallback(
    async (
      filtros: FiltrosHistorico,
      limite: number,
      offset: number,
      signal: AbortSignal
    ): Promise<DistribuicaoHistoricoListItem[]> =>
      distribuicaoService.listarHistorico(
        limite,
        offset,
        {
          q: filtros.q.trim() || undefined,
          mode: filtros.tipo || undefined,
          data_inicio: filtros.dataInicio || undefined,
          data_fim: filtros.dataFim || undefined
        },
        signal
      ),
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
  } = useHistoricoFiltros<DistribuicaoHistoricoListItem>(buscarPagina)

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

    try {
      const dados = await distribuicaoService.buscarHistoricoPorId(id)
      setSelectedItem(dados)
      setActiveVariantIndex(0)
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
    setActiveVariantIndex(0)
  }

  const deletarRegistro = async (id: number): Promise<void> => {
    if (!confirm('Tem certeza que deseja deletar este registro de distribuição?')) {
      return
    }

    try {
      await distribuicaoService.deletarHistorico(id)
      setSuccessMessage('Registro deletado com sucesso')
      
      // Atualizar lista
      setHistorico(historico.filter(r => r.id !== id))
      
      // Fechar modal se estiver aberto
      if (selectedItem?.id === id) {
        fecharModal()
      }
    } catch (err: any) {
      setError(err.message || 'Erro ao deletar registro')
    }
  }

  const baixarCorte = async (id: number): Promise<void> => {
    setDownloadingId(id)
    setError('')

    try {
      await distribuicaoService.downloadCortePdf(id)
    } catch (err: any) {
      setError(err.message || 'Erro ao baixar PDF do corte')
    } finally {
      setDownloadingId(null)
    }
  }

  const [downloadingGroupId, setDownloadingGroupId] = useState<string | null>(null)
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set())
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())

  const baixarCorteConsolidado = async (ids: number[], groupId: string): Promise<void> => {
    setDownloadingGroupId(groupId)
    setError('')
    try {
      await distribuicaoService.downloadCorteConsolidado(ids)
    } catch (err: any) {
      setError(err.message || 'Erro ao baixar PDF consolidado')
    } finally {
      setDownloadingGroupId(null)
    }
  }

  const toggleGroup = (gid: string, items: DistribuicaoHistoricoListItem[]): void => {
    const isOpen = expandedGroups.has(gid)
    setExpandedGroups(prev => {
      const next = new Set(prev)
      if (next.has(gid)) next.delete(gid)
      else next.add(gid)
      return next
    })
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (isOpen) {
        items.forEach(i => next.delete(i.id))
      } else {
        items.forEach(i => next.add(i.id))
      }
      return next
    })
  }

  const toggleSelectItem = (id: number): void => {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const toggleSelectGroup = (items: DistribuicaoHistoricoListItem[]): void => {
    const allSelected = items.every(i => selectedIds.has(i.id))
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (allSelected) items.forEach(i => next.delete(i.id))
      else items.forEach(i => next.add(i.id))
      return next
    })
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

  const formatKg = (kg: number, calculationMode?: CalculationMode): string =>
    formatarRecurso(kg, calculationMode)

  const formatarMetodoCalculo = (
    metodo?: DistribuicaoHistoricoResponse['metodo_calculo']
  ): string => {
    if (metodo === 'gramatura_real' || metodo === 'consumo_folha') {
      return 'Consumo por folha'
    }

    return 'Média global'
  }

  const variantesDetalhe = selectedItem ? obterVariantesHistorico(selectedItem) : []
  const indiceVarianteAtiva = variantesDetalhe.length > 0
    ? Math.min(activeVariantIndex, variantesDetalhe.length - 1)
    : 0
  const varianteAtiva = variantesDetalhe.length > 0 ? variantesDetalhe[indiceVarianteAtiva] : null
  const totalDemandadoDetalhe = varianteAtiva
    ? Object.values(varianteAtiva.demanda_original).reduce((sum, quantidade) => sum + quantidade, 0)
    : 0
  const comparacaoDetalhe = varianteAtiva
    ? ordenarTamanhos(Object.keys(varianteAtiva.demanda_original)).map((tamanho) => {
        const demandado = varianteAtiva.demanda_original[tamanho] || 0
        const possivel = varianteAtiva.distribuicao_final[tamanho] || 0
        const planoCorte = varianteAtiva.producao_plano_corte[tamanho] || 0
        return {
          tamanho,
          demandado,
          possivel,
          planoCorte,
          percentualMix: totalDemandadoDetalhe > 0 ? (demandado / totalDemandadoDetalhe) * 100 : 0,
          diferenca: planoCorte - demandado
        }
      })
    : []
  const totalPossivelDetalhe = comparacaoDetalhe.reduce((sum, item) => sum + item.possivel, 0)
  const totalPlanoCorteDetalhe = comparacaoDetalhe.reduce((sum, item) => sum + item.planoCorte, 0)
  const totalDiferencaDetalhe = comparacaoDetalhe.reduce((sum, item) => sum + item.diferenca, 0)

  // Agrupar historico em grupos colapsáveis vs linhas simples
  type GroupRenderRow = { type: 'group'; group_id: string; items: DistribuicaoHistoricoListItem[] }
  type SingleRenderRow = { type: 'single'; item: DistribuicaoHistoricoListItem }
  type RenderRow = GroupRenderRow | SingleRenderRow
  const renderRows: RenderRow[] = (() => {
    const counts: Record<string, number> = {}
    historico.forEach(h => { if (h.group_id) counts[h.group_id] = (counts[h.group_id] ?? 0) + 1 })
    const rows: RenderRow[] = []
    const processed = new Set<string>()
    historico.forEach(item => {
      const gid = item.group_id
      if (gid && counts[gid] > 1) {
        if (!processed.has(gid)) {
          processed.add(gid)
          rows.push({ type: 'group', group_id: gid, items: historico.filter(h => h.group_id === gid) })
        }
      } else {
        rows.push({ type: 'single', item })
      }
    })
    return rows
  })()

  return (
    <div className="historico-distribuicao">
      <div className="historico-header">
        <h2>Histórico de Distribuições</h2>
        <button onClick={recarregar} className="btn-refresh" disabled={loading}>
          {loading ? 'Carregando...' : 'Atualizar'}
        </button>
      </div>

      <HistoricoFiltrosBar
        filtros={filtros}
        setFiltro={setFiltro}
        limparFiltros={limparFiltros}
        temFiltrosAtivos={temFiltrosAtivos}
        placeholder="Buscar por risco, tecido ou cor..."
        tipoOptions={[
          { value: 'weight', label: 'Malha' },
          { value: 'length', label: 'Tecido' }
        ]}
      />

      {successMessage && (
        <div className="success-message" style={{ background: 'var(--color-success-bg, #d4edda)', color: 'var(--color-success-text, #155724)', padding: '12px 16px', borderRadius: '8px', marginBottom: '16px', fontWeight: 500 }}>
          {successMessage}
        </div>
      )}

      {(error || fetchError) && (
        <div className="error-message">
          {error || fetchError}
        </div>
      )}

      {loading && !historico.length ? (
        <div className="loading-state">
          <p>Carregando histórico...</p>
        </div>
      ) : historico.length === 0 ? (
        <div className="empty-state">
          {temFiltrosAtivos ? (
            <p>Nenhuma distribuição encontrada com esses filtros.</p>
          ) : (
            <>
              <p>Nenhuma distribuição salva ainda.</p>
              <p>Use o módulo "Distribuição de Tecido" para calcular e salvar uma distribuição.</p>
            </>
          )}
        </div>
      ) : (
        <div className="historico-table-container">
          <table className="historico-table">
            <colgroup>
              <col className="col-id" />
              <col className="col-risco" />
              <col className="col-cor" />
              <col className="col-tecido" />
              <col className="col-data" />
              <col className="col-kg" />
              <col className="col-kg" />
              <col className="col-kg" />
              <col className="col-folhas" />
              <col className="col-estrategia" />
              <col className="col-viabilidade" />
              <col className="col-utilizacao" />
              <col className="col-acoes" />
            </colgroup>
            <thead>
              <tr>
                <th>ID</th>
                <th>Risco</th>
                <th>Cor</th>
                <th>Tecido</th>
                <th>Data</th>
                <th>Disp.</th>
                <th>Gasto</th>
                <th>Sobra</th>
                <th>Folhas</th>
                <th>Estratégia</th>
                <th>Viabil.</th>
                <th>Util.</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {renderRows.map(row => {
                if (row.type === 'group') {
                  const { group_id: gid, items: groupItems } = row
                  const isOpen = expandedGroups.has(gid)
                  const groupSelectedIds = groupItems.filter(i => selectedIds.has(i.id)).map(i => i.id)
                  const allSelected = groupItems.every(i => selectedIds.has(i.id))
                  const someSelected = groupItems.some(i => selectedIds.has(i.id))
                  const groupColorNames = extrairRotulosUnicos(groupItems.map((item) => item.color_name))
                  const groupFabricNames = extrairRotulosUnicos(groupItems.map((item) => item.fabric_name))
                  // Coordenado: as N execucoes sao REFERENCIAS diferentes (riscos
                  // diferentes), nao cores do mesmo risco. Mostrar so o nome do
                  // primeiro risco esconderia as outras tres.
                  const ehCoordenado = groupItems.some((item) => !!item.risk_cut_set_id)
                  const tituloGrupo = ehCoordenado
                    ? (groupItems.find((item) => item.fabric_name)?.fabric_name ?? 'Conjunto coordenado')
                    : groupItems[0].nome_arquivo_risco
                  const rotuloContagem = ehCoordenado
                    ? `${groupItems.length} referências`
                    : `${groupItems.length} cores`

                  return (
                    <React.Fragment key={`group-${gid}`}>
                      {/* Linha cabeçalho do grupo */}
                      <tr className="group-header-row" onClick={() => toggleGroup(gid, groupItems)}>
                        <td colSpan={13}>
                          <div className="group-header-content">
                            {/* Lado esquerdo: info do grupo */}
                            <div className="group-header-left">
                              <span className="group-toggle-icon">{isOpen ? '▼' : '▶'}</span>
                              <strong className="group-risco-nome">{tituloGrupo}</strong>
                              {ehCoordenado && (
                                <span className="badge badge-info group-fabric-badge">🧩 Coordenado</span>
                              )}
                              <span className="group-data-text">{formatarData(groupItems[0].data_criacao)}</span>
                              <span className="group-cor-badges">
                                {!ehCoordenado && groupColorNames.map((colorName) => (
                                  <span key={colorName} className="badge badge-secondary group-cor-badge">{colorName}</span>
                                ))}
                              </span>
                              {!ehCoordenado && groupFabricNames.length > 0 && (
                                <span className="group-fabric-badges">
                                  {groupFabricNames.map((fabricName) => (
                                    <span key={fabricName} className="badge badge-info group-fabric-badge">{fabricName}</span>
                                  ))}
                                </span>
                              )}
                              <span className="group-count-label">{rotuloContagem}</span>
                            </div>
                            {/* Lado direito: ações (stopPropagation para não colapsar) */}
                            <div className="group-actions" onClick={e => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                className="group-select-checkbox"
                                checked={allSelected}
                                ref={(el) => { if (el) el.indeterminate = someSelected && !allSelected }}
                                onChange={() => toggleSelectGroup(groupItems)}
                                title="Selecionar/deselecionar todas as cores"
                              />
                              {someSelected && (
                                <button
                                  className="btn-consolidado"
                                  disabled={downloadingGroupId === gid}
                                  onClick={() => baixarCorteConsolidado(groupSelectedIds, gid)}
                                  title={downloadingGroupId === gid ? 'Gerando PDF...' : `Baixar PDF Consolidado com ${groupSelectedIds.length} cor(es) selecionada(s)`}
                                >
                                  <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                                    <polyline points="7 10 12 15 17 10"/>
                                    <line x1="12" y1="15" x2="12" y2="3"/>
                                  </svg>
                                  {downloadingGroupId === gid
                                    ? <span className="btn-consolidado-count">...</span>
                                    : <span className="btn-consolidado-count">{groupSelectedIds.length}</span>
                                  }
                                  <span>PDF Consolidado</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                      {/* Linhas filhas (visíveis quando expandido) */}
                      {isOpen && groupItems.map(item => (
                        <tr key={item.id} className="group-child-row">
                          <td>
                            <div className="cell-id-with-check">
                              <input
                                type="checkbox"
                                checked={selectedIds.has(item.id)}
                                onChange={() => toggleSelectItem(item.id)}
                              />
                              <span>{item.id}</span>
                            </div>
                          </td>
                          <td className="arquivo-cell">
                            {renderArquivoCell(item)}
                          </td>
                          <td className="cor-cell">{renderCorCell(item)}</td>
                          <td className="tecido-cell">{renderTecidoCell(item)}</td>
                          <td>{formatarData(item.data_criacao)}</td>
                          <td>{item.recurso_ilimitado ? '' : formatKg(item.kg_disponivel_inicial, item.calculation_mode)}</td>
                          <td>{formatKg(item.kg_gasto, item.calculation_mode)}</td>
                          <td>{item.recurso_ilimitado ? '' : formatKg(item.kg_sobrando, item.calculation_mode)}</td>
                          <td>{item.total_chapas}</td>
                          <td>
                            <span className={`badge ${(item.has_surplus_variant || item.selected_strategy === 'base_plus_surplus') ? 'badge-info' : 'badge-secondary'}`}>
                              {(item.has_surplus_variant || item.selected_strategy === 'base_plus_surplus') ? 'Base + Sobra' : 'Base'}
                            </span>
                          </td>
                          <td>
                            <span className={`badge ${item.viabilidade ? 'badge-success' : 'badge-danger'}`}>
                              {item.viabilidade ? 'Viável' : 'Inviável'}
                            </span>
                          </td>
                          <td>
                            {item.percentual_utilizacao != null && (
                              <span className={`badge ${item.percentual_utilizacao >= 90 ? 'badge-warning' : 'badge-info'}`}>
                                {item.percentual_utilizacao}%
                              </span>
                            )}
                          </td>
                          <td className="acoes-cell">
                            <button
                              onClick={() => baixarCorte(item.id)}
                              className="btn-action btn-download-pro"
                              disabled={downloadingId === item.id}
                              title="Baixar PDF individual com anotações de corte"
                            >
                              <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                                <polyline points="7 10 12 15 17 10"/>
                                <line x1="12" y1="15" x2="12" y2="3"/>
                              </svg>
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
                            </button>
                            <button
                              onClick={() => deletarRegistro(item.id)}
                              className="btn-action btn-deletar-pro"
                              title="Excluir este registro"
                            >
                              <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <polyline points="3 6 5 6 21 6"/>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                              </svg>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </React.Fragment>
                  )
                }

                // Linha simples (sem group_id ou grupo de 1)
                const { item } = row
                return (
                  <tr key={item.id}>
                    <td>{item.id}</td>
                    <td className="arquivo-cell">
                      {renderArquivoCell(item)}
                    </td>
                    <td className="cor-cell">{renderCorCell(item)}</td>
                    <td className="tecido-cell">{renderTecidoCell(item)}</td>
                    <td>{formatarData(item.data_criacao)}</td>
                    <td>{item.recurso_ilimitado ? '' : formatKg(item.kg_disponivel_inicial, item.calculation_mode)}</td>
                    <td>{formatKg(item.kg_gasto, item.calculation_mode)}</td>
                    <td>{item.recurso_ilimitado ? '' : formatKg(item.kg_sobrando, item.calculation_mode)}</td>
                    <td>{item.total_chapas}</td>
                    <td>
                      <span className={`badge ${(item.has_surplus_variant || item.selected_strategy === 'base_plus_surplus') ? 'badge-info' : 'badge-secondary'}`}>
                        {(item.has_surplus_variant || item.selected_strategy === 'base_plus_surplus') ? 'Base + Sobra' : 'Base'}
                      </span>
                    </td>
                    <td>
                      <span className={`badge ${item.viabilidade ? 'badge-success' : 'badge-danger'}`}>
                        {item.viabilidade ? 'Viável' : 'Inviável'}
                      </span>
                    </td>
                    <td>
                      {item.percentual_utilizacao != null && (
                        <span className={`badge ${item.percentual_utilizacao >= 90 ? 'badge-warning' : 'badge-info'}`}>
                          {item.percentual_utilizacao}%
                        </span>
                      )}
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
                      </button>
                      <button
                        onClick={() => deletarRegistro(item.id)}
                        className="btn-action btn-deletar-pro"
                        title="Excluir este registro"
                      >
                        <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                          <polyline points="3 6 5 6 21 6"/>
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                        </svg>
                      </button>
                    </td>
                  </tr>
                )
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
      {showModal && selectedItem && varianteAtiva && (
        <div className="modal-overlay" onClick={fecharModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Detalhes da Distribuição #{selectedItem.id}</h3>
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
                    <span className="info-label">Total Folhas:</span>
                    <span className="info-value">{selectedItem.total_chapas}</span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Viabilidade:</span>
                    <span className={`info-value ${selectedItem.viabilidade ? 'text-success' : 'text-danger'}`}>
                      {selectedItem.viabilidade ? 'Produção Viável' : 'Tecido Insuficiente'}
                    </span>
                  </div>
                  <div className="info-item">
                    <span className="info-label">Estratégia:</span>
                    <span className="info-value">
                      {selectedItem.has_surplus_variant || selectedItem.selected_strategy === 'base_plus_surplus'
                        ? 'Base + Sobra'
                        : 'Base'}
                    </span>
                  </div>
                  {(varianteAtiva.metodo_calculo || selectedItem.metodo_calculo) && (
                    <div className="info-item">
                      <span className="info-label">Método:</span>
                      <span className="info-value">{formatarMetodoCalculo(varianteAtiva.metodo_calculo || selectedItem.metodo_calculo)}</span>
                    </div>
                  )}
                  {(varianteAtiva.tem_pagina_dupla ?? selectedItem.tem_pagina_dupla) != null && (
                    <div className="info-item">
                      <span className="info-label">Página Dupla:</span>
                      <span className="info-value">{(varianteAtiva.tem_pagina_dupla ?? selectedItem.tem_pagina_dupla) ? 'Sim' : 'Não'}</span>
                    </div>
                  )}
                </div>
              </section>

              {variantesDetalhe.length > 1 && (
                <section className="modal-section">
                  <div className="variant-carousel">
                    <button
                      type="button"
                      className="variant-carousel-nav"
                      onClick={() => setActiveVariantIndex((indiceVarianteAtiva - 1 + variantesDetalhe.length) % variantesDetalhe.length)}
                    >
                      ←
                    </button>
                    <div className="variant-carousel-track">
                      {variantesDetalhe.map((variante, index) => (
                        <button
                          key={`${variante.variant_kind}-${index}`}
                          type="button"
                          className={`variant-pill ${index === indiceVarianteAtiva ? 'active' : ''}`}
                          onClick={() => setActiveVariantIndex(index)}
                        >
                          <span className="variant-pill-title">{variante.title}</span>
                          <span className="variant-pill-meta">{formatKg(variante.kg_gasto, variante.calculation_mode)} • {variante.total_chapas} folhas</span>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      className="variant-carousel-nav"
                      onClick={() => setActiveVariantIndex((indiceVarianteAtiva + 1) % variantesDetalhe.length)}
                    >
                      →
                    </button>
                  </div>
                  <div className="variant-header-card">
                    <div>
                      <h3>{varianteAtiva.title}</h3>
                      {varianteAtiva.description && <p>{varianteAtiva.description}</p>}
                    </div>
                    <div className="variant-header-badges">
                      <span className={`badge ${varianteAtiva.viavel ? 'badge-success' : 'badge-warning'}`}>
                        {varianteAtiva.viavel ? 'Variante Viável' : 'Variante Ajustada'}
                      </span>
                    </div>
                  </div>
                </section>
              )}

              {/* Resumo de Tecido - Design Melhorado */}
              <section className="modal-section destaque">
                <h4>Resumo de Consumo da Variante</h4>
                <div className="consumo-visual">
                  {/* Barra de Progresso Visual — sem limite não há denominador. */}
                  {!varianteAtiva.recurso_ilimitado && <div className="consumo-barra-container">
                    <div className="consumo-barra-labels">
                      <span>0 {labelRecurso(varianteAtiva.calculation_mode)}</span>
                      <span>{formatKg(varianteAtiva.kg_disponivel_inicial, varianteAtiva.calculation_mode)}</span>
                    </div>
                    <div className="consumo-barra">
                      <div
                        className="consumo-barra-gasto"
                        style={{ width: `${Math.min(distribuicaoService.calcularPercentualViabilidade(varianteAtiva.kg_gasto, varianteAtiva.kg_ajustado), 100)}%` }}
                        title={`Consumido: ${formatKg(varianteAtiva.kg_gasto, varianteAtiva.calculation_mode)}`}
                      >
                        <span className="barra-texto">Utilizado: {distribuicaoService.calcularPercentualViabilidade(varianteAtiva.kg_gasto, varianteAtiva.kg_ajustado)}%</span>
                      </div>
                      {varianteAtiva.kg_sobrando > 0 && (
                        <div
                          className="consumo-barra-sobrando"
                          style={{ width: `${(varianteAtiva.kg_sobrando / varianteAtiva.kg_disponivel_inicial) * 100}%` }}
                          title={`Sobrando: ${formatKg(varianteAtiva.kg_sobrando, varianteAtiva.calculation_mode)}`}
                        />
                      )}
                    </div>
                  </div>}

                  {/* Cards de métricas */}
                  <div className="consumo-metricas">
                    {!varianteAtiva.recurso_ilimitado && <div className="metrica-card metrica-disponivel">
                      <svg className="metrica-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <rect x="2" y="7" width="20" height="14" rx="2" ry="2"/>
                        <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
                      </svg>
                      <div className="metrica-info">
                        <span className="metrica-valor">{formatKg(varianteAtiva.kg_disponivel_inicial, varianteAtiva.calculation_mode)}</span>
                        <span className="metrica-label">Disponível Inicial</span>
                      </div>
                    </div>}

                    <div className="metrica-card metrica-perda">
                      <svg className="metrica-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M12 2L2 7l10 5 10-5-10-5z"/>
                        <path d="M2 17l10 5 10-5"/>
                        <path d="M2 12l10 5 10-5"/>
                      </svg>
                      <div className="metrica-info">
                        <span className="metrica-valor">-{formatKg(varianteAtiva.perda_tecido, varianteAtiva.calculation_mode)}</span>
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
                        <span className="metrica-valor">{formatKg(varianteAtiva.kg_gasto, varianteAtiva.calculation_mode)}</span>
                        <span className="metrica-label">Consumido</span>
                      </div>
                    </div>

                    {!varianteAtiva.recurso_ilimitado && <div className="metrica-card metrica-sobra">
                      <svg className="metrica-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
                        <polyline points="22 4 12 14.01 9 11.01"/>
                      </svg>
                      <div className="metrica-info">
                        <span className="metrica-valor">{formatKg(varianteAtiva.kg_sobrando, varianteAtiva.calculation_mode)}</span>
                        <span className="metrica-label">Sobrando</span>
                      </div>
                    </div>}
                  </div>

                  {(varianteAtiva.consumo_total_real != null || varianteAtiva.tem_pagina_dupla) && (
                    <div className="info-grid info-grid-consumo-real">
                      <div className="info-item">
                        <span className="info-label">Consumo Total Real</span>
                        <span className="info-value">{formatKg(varianteAtiva.consumo_total_real ?? varianteAtiva.kg_gasto, varianteAtiva.calculation_mode)}</span>
                      </div>
                      {varianteAtiva.media_real_gramatura != null && (
                        <div className="info-item">
                          <span className="info-label">Média Real Final</span>
                          <span className="info-value">{formatarMedia(varianteAtiva.media_real_gramatura, varianteAtiva.calculation_mode)}</span>
                        </div>
                      )}
                    </div>
                  )}

                  {selectedItem.consolidado_final && varianteAtiva.variant_kind === 'surplus' && (
                    <section className="modal-section destaque">
                      <h4>Consolidado Final da Estratégia</h4>
                      <div className="info-grid">
                            <div className="info-item">
                              <span className="info-label">Peças no Plano:</span>
                              <span className="info-value">
                                {Object.values(selectedItem.consolidado_final.producao_plano_corte_total).reduce((sum, quantidade) => sum + quantidade, 0)}
                              </span>
                            </div>
                        <div className="info-item">
                          <span className="info-label">Gasto Total:</span>
                          <span className="info-value">{formatKg(selectedItem.consolidado_final.kg_gasto_total, selectedItem.consolidado_final.calculation_mode ?? selectedItem.calculation_mode)}</span>
                        </div>
                        <div className="info-item">
                          <span className="info-label">Sobrando Final:</span>
                          <span className="info-value">{formatKg(selectedItem.consolidado_final.kg_sobrando_total, selectedItem.consolidado_final.calculation_mode ?? selectedItem.calculation_mode)}</span>
                        </div>
                        <div className="info-item">
                          <span className="info-label">Folhas Totais:</span>
                          <span className="info-value">{selectedItem.consolidado_final.total_chapas_total}</span>
                        </div>
                        <div className="info-item">
                          <span className="info-label">Utilização Consolidada:</span>
                          <span className="info-value">{selectedItem.consolidado_final.percentual_utilizacao_total.toFixed(2)}%</span>
                        </div>
                      </div>
                    </section>
                  )}
                </div>
              </section>

              <section className="modal-section comparacao-section">
                <h4>Demanda vs Produção da Variante</h4>
                <div className="tabela-transposta-container">
                  <table className="tabela-transposta">
                    <tbody>
                      <tr>
                        <td className="col-metrica">Tamanho</td>
                        {comparacaoDetalhe.map((item) => (
                          <td key={item.tamanho} className="col-tamanho">{item.tamanho}</td>
                        ))}
                        <td className="col-total">TOTAL</td>
                      </tr>
                      <tr>
                        <td className="col-metrica">Desejado</td>
                        {comparacaoDetalhe.map((item) => (
                          <td key={item.tamanho}>{item.demandado}</td>
                        ))}
                        <td className="col-total">
                          {totalDemandadoDetalhe}
                        </td>
                      </tr>
                      <tr>
                        <td className="col-metrica">Mix %</td>
                        {comparacaoDetalhe.map((item) => (
                          <td key={item.tamanho}>{item.percentualMix.toFixed(1)}%</td>
                        ))}
                        <td className="col-total">
                          100%
                        </td>
                      </tr>
                      <tr>
                        <td className="col-metrica">Possível</td>
                        {comparacaoDetalhe.map((item) => (
                          <td key={item.tamanho} className={item.possivel < item.demandado ? 'text-warning' : 'text-success'}>
                            {item.possivel}
                          </td>
                        ))}
                        <td className="col-total">
                          {totalPossivelDetalhe}
                        </td>
                      </tr>
                      <tr>
                        <td className="col-metrica">Plano de corte</td>
                        {comparacaoDetalhe.map((item) => (
                          <td key={item.tamanho} className={item.planoCorte < item.demandado ? 'text-warning' : 'text-success'}>
                            {item.planoCorte}
                          </td>
                        ))}
                        <td className="col-total">
                          {totalPlanoCorteDetalhe}
                        </td>
                      </tr>
                      <tr className="row-diferenca">
                        <td className="col-metrica">Diferença</td>
                        {comparacaoDetalhe.map((item) => (
                          <td key={item.tamanho} className={item.diferenca < 0 ? 'text-danger' : 'text-success'}>
                            {item.diferenca >= 0 ? '+' : ''}{item.diferenca}
                          </td>
                        ))}
                        <td className="col-total">
                          <span className={totalDiferencaDetalhe < 0 ? 'text-danger' : 'text-success'}>
                            {totalDiferencaDetalhe >= 0 ? '+' : ''}{totalDiferencaDetalhe}
                          </span>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="modal-section">
                <h4>Riscos Utilizados na Variante</h4>
                <p className="riscos-ordem-info">
                  Os riscos são exibidos conforme a variante ativa selecionada no carrossel.
                </p>
                <div className="riscos-lista-modal">
                  {varianteAtiva.riscos_utilizados.map((risco, index) => (
                    <div key={index} className="risco-card-modal">
                      <div className="risco-card-header-modal">
                        <span className="risco-ordem-badge">{index + 1}</span>
                        <strong>Página {risco.numero_pagina}</strong>
                        {risco.eh_distribuicao_dupla && (
                          <span className="badge badge-info">Dist. Dupla</span>
                        )}
                      </div>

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
                          {ordenarTamanhos(Object.keys(risco.distribuicao_produzida)).map((tamanho) => (
                            <div key={tamanho} className="producao-item-modal">
                              <div className="producao-tam-label">
                                <span className="tam-key">Tam:</span>
                                <span className="tam-value">{tamanho}</span>
                              </div>
                              <div className="producao-qtd-label">
                                <span className="qtd-key">Qtd:</span>
                                <span className="qtd-value">{risco.distribuicao_produzida[tamanho]}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="risco-corte-info-modal">
                        <div className="corte-header-modal">
                          <svg className="corte-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <circle cx="6" cy="6" r="3"/>
                            <circle cx="6" cy="18" r="3"/>
                            <line x1="20" y1="4" x2="8.12" y2="15.88"/>
                            <line x1="14.47" y1="14.48" x2="20" y2="20"/>
                            <line x1="8.12" y1="8.12" x2="12" y2="12"/>
                          </svg>
                          <span>PEÇAS POR FOLHA:</span>
                        </div>
                        <div className="corte-tamanhos">
                          {ordenarTamanhos(Object.keys(risco.tamanhos_na_pagina)).map((tamanho) => (
                            <span key={tamanho}>{tamanho} ({risco.tamanhos_na_pagina[tamanho]}x) </span>
                          ))}
                        </div>
                      </div>

                      <div className="risco-info-grid-modal">
                        <div className="risco-info-item-modal">
                          <svg className="info-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                            <rect x="2" y="3" width="20" height="14" rx="2" ry="2"/>
                            <line x1="8" y1="21" x2="16" y2="21"/>
                            <line x1="12" y1="17" x2="12" y2="21"/>
                          </svg>
                          <div className="info-content">
                            <span className="risco-label">Folhas</span>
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
                            <span className="risco-label">Utilizado</span>
                            <span className="risco-value">{formatKg(risco.kg_utilizado, risco.calculation_mode ?? varianteAtiva.calculation_mode)}</span>
                          </div>
                        </div>
                        {risco.gramatura_real != null && (
                          <div className="risco-info-item-modal">
                            <svg className="info-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                              <path d="M12 2L2 7l10 5 10-5-10-5z"/>
                              <path d="M2 17l10 5 10-5"/>
                              <path d="M2 12l10 5 10-5"/>
                            </svg>
                            <div className="info-content">
                              <span className="risco-label">
                                {isModoComprimento(risco.calculation_mode ?? varianteAtiva.calculation_mode) ? 'Metragem' : 'Gramatura'}
                              </span>
                              <span className="risco-value">{formatarMedia(risco.gramatura_real, risco.calculation_mode ?? varianteAtiva.calculation_mode)}</span>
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
              <button onClick={fecharModal} className="btn-footer btn-footer-secondary">
                <svg className="btn-footer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18"/>
                  <line x1="6" y1="6" x2="18" y2="18"/>
                </svg>
                <span>Fechar</span>
              </button>
              <button
                onClick={() => baixarCorte(selectedItem.id)}
                className="btn-footer btn-footer-primary"
                disabled={downloadingId === selectedItem.id}
              >
                <svg className="btn-footer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                  <polyline points="7 10 12 15 17 10"/>
                  <line x1="12" y1="15" x2="12" y2="3"/>
                </svg>
                <span>{downloadingId === selectedItem.id ? 'Baixando...' : 'Baixar Corte PDF'}</span>
              </button>
              <button
                onClick={() => deletarRegistro(selectedItem.id)}
                className="btn-footer btn-footer-danger"
              >
                <svg className="btn-footer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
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
