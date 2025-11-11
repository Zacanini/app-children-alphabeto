/**
 * Módulo de Cálculos de Produção Têxtil
 * Interface principal para gerenciamento de riscos e simulações
 */

import React, { useState, useEffect } from 'react'
import { useCalculo } from '../contexts/CalculoContext'
import RiscoForm from './RiscoForm'
import { SimularProducao } from './SimularProducao'
import '../styles/components/Calculos.css'

function Calculos(): React.JSX.Element {
  const {
    isLoading,
    error,
    carregarRiscos,
    limparErro
  } = useCalculo()

  const [viewMode, setViewMode] = useState<'lista' | 'criar' | 'simular'>('lista')

  // Carregar riscos ao montar componente
  useEffect(() => {
    carregarRiscos().catch((err) => {
      console.error('Erro ao carregar riscos:', err)
    })
  }, [carregarRiscos])

  return (
    <div className="calculos-container">
      {/* Header com navegação */}
      <div className="calculos-header">
        <div className="calculos-title">
          <h1>📐 Cálculos de Produção</h1>
          <p className="calculos-subtitle">
            Gerencie riscos, calcule metragens e simule produções
          </p>
        </div>

        <div className="calculos-actions">
          <button
            className={`btn ${viewMode === 'lista' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setViewMode('lista')}
          >
            📋 Lista de Riscos
          </button>
          <button
            className={`btn ${viewMode === 'criar' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setViewMode('criar')}
          >
            ➕ Novo Risco
          </button>
          <button
            className={`btn ${viewMode === 'simular' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setViewMode('simular')}
          >
            🎯 Simular Produção
          </button>
        </div>
      </div>

      {/* Mensagens de erro */}
      {error && (
        <div className="alert alert-error">
          <span>{error}</span>
          <button onClick={limparErro} className="btn-close">
            ✕
          </button>
        </div>
      )}

      {/* Loading state */}
      {isLoading && (
        <div className="calculos-loading">
          <div className="spinner"></div>
          <p>Carregando...</p>
        </div>
      )}

      {/* Conteúdo principal */}
      <div className="calculos-content">
        {viewMode === 'lista' && <ListaRiscos />}
        {viewMode === 'criar' && <CriarRisco onSuccess={() => setViewMode('lista')} />}
        {viewMode === 'simular' && <SimularProducao onVoltar={() => setViewMode('lista')} />}
      </div>
    </div>
  )
}

// ============================================
// SUB-COMPONENTE: LISTA DE RISCOS
// ============================================

function ListaRiscos(): React.JSX.Element {
  const { riscos, selecionarRisco, riscoAtivo, deletarRisco } = useCalculo()
  const [filtro, setFiltro] = useState('')

  const riscosFiltrados = riscos.filter((r) =>
    r.nome_modelo.toLowerCase().includes(filtro.toLowerCase())
  )

  const handleDeletar = async (riscoId: string, nomeModelo: string): Promise<void> => {
    if (confirm(`Deseja realmente deletar o risco "${nomeModelo}"?`)) {
      try {
        await deletarRisco(riscoId)
      } catch (err) {
        console.error('Erro ao deletar:', err)
      }
    }
  }

  const getStatusBadge = (status: string): string => {
    const badges: Record<string, string> = {
      estimativa: '🟡 Estimativa',
      validacao_catalogo: '🔵 Validação',
      aprovado_diretoria: '🟢 Aprovado',
      em_producao: '🟠 Produção',
      finalizado: '⚫ Finalizado'
    }
    return badges[status] || status
  }

  return (
    <div className="lista-riscos">
      {/* Filtro */}
      <div className="lista-riscos-filter">
        <input
          type="text"
          placeholder="🔍 Buscar por nome do modelo..."
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
          className="input-search"
        />
        <span className="lista-riscos-count">{riscosFiltrados.length} riscos encontrados</span>
      </div>

      {/* Tabela */}
      {riscosFiltrados.length === 0 ? (
        <div className="empty-state">
          <p>📭 Nenhum risco cadastrado</p>
          <p className="text-muted">Crie um novo risco para começar</p>
        </div>
      ) : (
        <div className="riscos-table-wrapper">
          <table className="riscos-table">
            <thead>
              <tr>
                <th>Modelo</th>
                <th>Consumo Ativo</th>
                <th>Status</th>
                <th>Tamanhos</th>
                <th>Criado em</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {riscosFiltrados.map((risco) => (
                <tr
                  key={risco.id}
                  className={riscoAtivo?.id === risco.id ? 'selected' : ''}
                  onClick={() => selecionarRisco(risco)}
                >
                  <td>
                    <strong>{risco.nome_modelo}</strong>
                  </td>
                  <td>{risco.consumo_ativo_cm} cm</td>
                  <td>
                    <span className="badge">{getStatusBadge(risco.status)}</span>
                  </td>
                  <td>{risco.grade_tamanhos.length} tamanhos</td>
                  <td>{new Date(risco.criado_em).toLocaleDateString('pt-BR')}</td>
                  <td>
                    <div className="table-actions">
                      <button
                        className="btn btn-sm btn-primary"
                        onClick={(e) => {
                          e.stopPropagation()
                          selecionarRisco(risco)
                        }}
                        title="Selecionar"
                      >
                        ✓
                      </button>
                      <button
                        className="btn btn-sm btn-danger"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleDeletar(risco.id, risco.nome_modelo)
                        }}
                        title="Deletar"
                      >
                        🗑️
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ============================================
// SUB-COMPONENTE: CRIAR RISCO
// ============================================

interface CriarRiscoProps {
  onSuccess: () => void
}

function CriarRisco({ onSuccess }: CriarRiscoProps): React.JSX.Element {
  return (
    <div className="criar-risco">
      <RiscoForm onSuccess={onSuccess} onCancel={onSuccess} />
    </div>
  )
}

// ============================================
// SUB-COMPONENTE: SIMULAR PRODUÇÃO (PLACEHOLDER)
// ============================================

export default Calculos
