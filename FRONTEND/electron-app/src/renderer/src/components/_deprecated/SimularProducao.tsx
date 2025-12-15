/**
 * Componente de Simulação de Produção
 * Permite simular a produção com base em um risco selecionado
 */

import React, { useState, useEffect } from 'react'
import { useCalculo } from '../contexts/CalculoContext'
import { calculoService } from '../services/calculo.service'
import type { SimulacaoResponse } from '../services/calculo.service'
import '../styles/components/SimularProducao.css'

interface SimularProducaoProps {
  onVoltar: () => void
}

export const SimularProducao: React.FC<SimularProducaoProps> = ({ onVoltar }) => {
  const { riscoAtivo, riscos } = useCalculo()
  
  // Estado do formulário
  const [riscoId, setRiscoId] = useState<string>('')
  const [metragemTotal, setMetragemTotal] = useState<string>('')
  const [numeroRolos, setNumeroRolos] = useState<string>('1')
  const [perdaPorRolo, setPerdaPorRolo] = useState<string>('1.0')
  const [quantidadePedida, setQuantidadePedida] = useState<string>('')
  
  // Estado da simulação
  const [simulacao, setSimulacao] = useState<SimulacaoResponse | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  // Inicializar com risco ativo
  useEffect(() => {
    if (riscoAtivo) {
      setRiscoId(riscoAtivo.id!.toString())
    }
  }, [riscoAtivo])

  // Validação
  const validarFormulario = (): string[] => {
    const erros: string[] = []
    
    if (!riscoId) {
      erros.push('Selecione um risco para simular')
    }
    
    if (!metragemTotal || parseFloat(metragemTotal) <= 0) {
      erros.push('Informe a metragem total disponível')
    }
    
    if (!numeroRolos || parseInt(numeroRolos) <= 0) {
      erros.push('Número de rolos deve ser maior que zero')
    }
    
    if (!perdaPorRolo || parseFloat(perdaPorRolo) < 0) {
      erros.push('Perda por rolo não pode ser negativa')
    }
    
    return erros
  }

  // Simular produção
  const handleSimular = async () => {
    setErro(null)
    const errosValidacao = validarFormulario()
    
    if (errosValidacao.length > 0) {
      setErro(errosValidacao.join('. '))
      return
    }
    
    setIsLoading(true)
    try {
      const resultado = await calculoService.simularProducao({
        risco_id: riscoId!,
        tecido_disponivel: {
          metragem_total: parseFloat(metragemTotal),
          numero_rolos: parseInt(numeroRolos),
          perda_por_rolo: parseFloat(perdaPorRolo)
        },
        quantidade_pedida: quantidadePedida ? parseInt(quantidadePedida) : undefined
      })
      
      setSimulacao(resultado)
    } catch (error) {
      setErro('Erro ao simular produção: ' + (error as Error).message)
    } finally {
      setIsLoading(false)
    }
  }

  // Limpar simulação
  const handleLimpar = () => {
    setSimulacao(null)
    setMetragemTotal('')
    setNumeroRolos('1')
    setPerdaPorRolo('1.0')
    setQuantidadePedida('')
  }

  return (
    <div className="simulacao-container">
      <div className="simulacao-header">
        <h2>🎯 Simulador de Produção</h2>
        <button onClick={onVoltar} className="btn btn-secondary">
          ← Voltar
        </button>
      </div>

      {/* Formulário de Simulação */}
      <div className="simulacao-form">
        <div className="form-section">
          <h3 className="form-section-title">Parâmetros da Simulação</h3>
          
          <div className="form-row">
            <div className="form-group">
              <label htmlFor="risco">
                Risco (Modelo) <span className="required">*</span>
              </label>
              <select
                id="risco"
                value={riscoId || ''}
                onChange={(e) => setRiscoId(e.target.value)}
                disabled={isLoading}
              >
                <option value="">Selecione um risco...</option>
                {riscos.map((risco) => (
                  <option key={risco.id} value={risco.id}>
                    {risco.nome_modelo} - {risco.consumo_ativo_cm}cm
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="metragem">
                Metragem Total (m) <span className="required">*</span>
              </label>
              <input
                type="number"
                id="metragem"
                value={metragemTotal}
                onChange={(e) => setMetragemTotal(e.target.value)}
                placeholder="Ex: 100.5"
                step="0.1"
                min="0"
                disabled={isLoading}
              />
              <span className="help-text">Metragem total de tecido disponível</span>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="rolos">
                Número de Rolos <span className="required">*</span>
              </label>
              <input
                type="number"
                id="rolos"
                value={numeroRolos}
                onChange={(e) => setNumeroRolos(e.target.value)}
                placeholder="Ex: 5"
                min="1"
                disabled={isLoading}
              />
              <span className="help-text">Quantidade de rolos de tecido</span>
            </div>

            <div className="form-group">
              <label htmlFor="perda">
                Perda por Rolo (m) <span className="required">*</span>
              </label>
              <input
                type="number"
                id="perda"
                value={perdaPorRolo}
                onChange={(e) => setPerdaPorRolo(e.target.value)}
                placeholder="Ex: 1.0"
                step="0.1"
                min="0"
                disabled={isLoading}
              />
              <span className="help-text">Perda típica: 1m por rolo</span>
            </div>

            <div className="form-group">
              <label htmlFor="quantidade">
                Quantidade Pedida (opcional)
              </label>
              <input
                type="number"
                id="quantidade"
                value={quantidadePedida}
                onChange={(e) => setQuantidadePedida(e.target.value)}
                placeholder="Ex: 100"
                min="1"
                disabled={isLoading}
              />
              <span className="help-text">Se informado, valida se é possível produzir</span>
            </div>
          </div>

          {erro && (
            <div className="alert alert-error">
              ⚠️ {erro}
            </div>
          )}

          <div className="form-actions">
            <button
              onClick={handleLimpar}
              className="btn btn-secondary"
              disabled={isLoading}
            >
              Limpar
            </button>
            <button
              onClick={handleSimular}
              className="btn btn-primary"
              disabled={isLoading}
            >
              {isLoading ? 'Simulando...' : '▶️ Simular Produção'}
            </button>
          </div>
        </div>
      </div>

      {/* Resultados da Simulação */}
      {simulacao && (
        <div className="simulacao-resultados">
          <div className="resultado-header">
            <h3>📊 Resultados da Simulação</h3>
            <span className="resultado-badge">
              {simulacao.nome_modelo}
            </span>
          </div>

          {/* Cards de Métricas */}
          <div className="metricas-grid">
            <div className="metrica-card">
              <div className="metrica-label">Metragem Útil</div>
              <div className="metrica-valor">{simulacao.metragem_util.toFixed(2)}m</div>
              <div className="metrica-detalhe">
                Total: {simulacao.metragem_total}m - Perdas: {simulacao.perda_total}m
              </div>
            </div>

            <div className="metrica-card destaque">
              <div className="metrica-label">Peças Possíveis</div>
              <div className="metrica-valor">{simulacao.pecas_possiveis}</div>
              <div className="metrica-detalhe">
                Com consumo de {simulacao.consumo_por_peca_cm}cm/peça
              </div>
            </div>

            <div className="metrica-card">
              <div className="metrica-label">Aproveitamento</div>
              <div className="metrica-valor">{simulacao.percentual_aproveitamento.toFixed(1)}%</div>
              <div className="metrica-detalhe">
                Sobra: {simulacao.metragem_sobra.toFixed(2)}m
              </div>
            </div>
          </div>

          {/* Distribuição por Tamanhos */}
          <div className="distribuicao-section">
            <h4>👕 Distribuição por Tamanhos</h4>
            <div className="distribuicao-grid">
              {simulacao.distribuicao_tamanhos.map((dist, index) => (
                <div key={index} className="distribuicao-item">
                  <div className="tamanho-badge">{dist.tamanho}</div>
                  <div className="tamanho-info">
                    <div className="tamanho-quantidade">{dist.quantidade_real} peças</div>
                    <div className="tamanho-proporcao">{dist.proporcao_percentual.toFixed(1)}%</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Detalhes Técnicos */}
          <div className="detalhes-tecnicos">
            <h4>🔧 Detalhes Técnicos</h4>
            <div className="detalhes-grid">
              <div className="detalhe-item">
                <span className="detalhe-label">Consumo Ativo:</span>
                <span className="detalhe-valor">{simulacao.consumo_por_peca_cm}cm</span>
              </div>
              <div className="detalhe-item">
                <span className="detalhe-label">Número de Rolos:</span>
                <span className="detalhe-valor">{simulacao.numero_rolos}</span>
              </div>
              <div className="detalhe-item">
                <span className="detalhe-label">Perda Total:</span>
                <span className="detalhe-valor">{simulacao.perda_total}m</span>
              </div>
              <div className="detalhe-item">
                <span className="detalhe-label">Variação Total:</span>
                <span className="detalhe-valor">±10%</span>
              </div>
            </div>
          </div>

          {/* Validação de Pedido */}
          {simulacao.quantidade_pedida && (
            <div className={`validacao-pedido ${simulacao.status_producao === 'completo' ? 'atende' : 'nao-atende'}`}>
              {simulacao.status_producao === 'completo' ? (
                <>
                  <span className="validacao-icone">✅</span>
                  <div className="validacao-texto">
                    <strong>Pedido Atendido!</strong>
                    <p>É possível produzir as {simulacao.quantidade_pedida} peças solicitadas.</p>
                  </div>
                </>
              ) : (
                <>
                  <span className="validacao-icone">❌</span>
                  <div className="validacao-texto">
                    <strong>Pedido Não Atendido</strong>
                    <p>
                      Solicitado: {simulacao.quantidade_pedida} peças | 
                      Possível: {simulacao.pecas_possiveis} peças |
                      Diferença: {simulacao.diferenca_pedido} peças
                    </p>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Observações */}
          <div className="observacoes-section">
            <h4>📝 Observações</h4>
            <ul>
              <li>A simulação considera variação de ±10% do fornecedor automaticamente</li>
              <li>Perda de {perdaPorRolo}m por rolo está incluída no cálculo</li>
              <li>Distribuição proporcional baseada na grade de tamanhos do risco</li>
              <li>Aproveitamento calculado sobre a metragem útil total</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  )
}
