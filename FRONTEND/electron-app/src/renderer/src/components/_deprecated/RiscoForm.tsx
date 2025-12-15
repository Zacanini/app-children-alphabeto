/**
 * Formulário Completo para Criação e Edição de Riscos
 */

import React, { useState, useEffect } from 'react'
import { useCalculo } from '../contexts/CalculoContext'
import { usePdfData } from '../contexts/PdfDataContext'
import type { GradeTamanho } from '../services/calculo.service'
import '../styles/components/RiscoForm.css'

interface RiscoFormProps {
  onSuccess: () => void
  onCancel: () => void
}

interface GradeItem extends GradeTamanho {
  id: string
}

export default function RiscoForm({ onSuccess, onCancel }: RiscoFormProps): React.JSX.Element {
  const { criarRisco, isLoading, error } = useCalculo()
  const { pdfData, clearPdfData } = usePdfData()

  // Estados do formulário
  const [nomeModelo, setNomeModelo] = useState('')
  const [estimativaConsumo, setEstimativaConsumo] = useState('')
  const [consumoValidado, setConsumoValidado] = useState('')
  const [consumoFinal, setConsumoFinal] = useState('')
  const [gramatura, setGramatura] = useState('')
  const [observacoes, setObservacoes] = useState('')

  // Grade de tamanhos
  const [gradeTamanhos, setGradeTamanhos] = useState<GradeItem[]>([
    { id: '1', tamanho: 'P', proporcao_percentual: 20 },
    { id: '2', tamanho: 'M', proporcao_percentual: 30 },
    { id: '3', tamanho: 'G', proporcao_percentual: 30 },
    { id: '4', tamanho: 'GG', proporcao_percentual: 20 }
  ])

  // Preencher dados do PDF se disponíveis
  useEffect(() => {
    if (pdfData) {
      // Nome do modelo a partir do código M
      if (pdfData.M) {
        setNomeModelo(pdfData.M)
      }
      
      // Se tiver comprimento como estimativa de consumo (em cm)
      if (pdfData.COMPRIMENTO) {
        setEstimativaConsumo(pdfData.COMPRIMENTO)
      }
      
      // Observações com todas as medidas
      const obs: string[] = []
      if (pdfData.M) obs.push(`Código: ${pdfData.M}`)
      if (pdfData.COMPRIMENTO) obs.push(`Comprimento do Risco: ${pdfData.COMPRIMENTO}cm`)
      if (pdfData.LARGURA) obs.push(`Largura do Risco: ${pdfData.LARGURA}cm`)
      if (pdfData.N) obs.push(`Qtd Itens no Risco: ${pdfData.N}`)
      if (pdfData.raw) obs.push(`Dados originais: ${pdfData.raw}`)
      setObservacoes(obs.join(' | '))
      
      // Se tiver T (tamanho) e P (quantidade de peças), criar grade
      if (pdfData.T && pdfData.P) {
        const novaGrade: GradeItem[] = [{
          id: Date.now().toString(),
          tamanho: pdfData.T,
          proporcao_percentual: 100  // 100% para um único tamanho
        }]
        
        setGradeTamanhos(novaGrade)
      }
      
      // Limpar dados do PDF após uso
      clearPdfData()
    }
  }, [pdfData, clearPdfData])

  // Erros de validação
  const [erros, setErros] = useState<Record<string, string>>({})

  // Calcular total de proporções
  const totalProporcao = gradeTamanhos.reduce((sum, item) => sum + item.proporcao_percentual, 0)
  const proporcaoValida = Math.abs(totalProporcao - 100) < 0.01

  // Adicionar novo tamanho
  const adicionarTamanho = (): void => {
    setGradeTamanhos([
      ...gradeTamanhos,
      {
        id: Date.now().toString(),
        tamanho: '',
        proporcao_percentual: 0
      }
    ])
  }

  // Remover tamanho
  const removerTamanho = (id: string): void => {
    if (gradeTamanhos.length > 1) {
      setGradeTamanhos(gradeTamanhos.filter((item) => item.id !== id))
    }
  }

  // Atualizar tamanho
  const atualizarTamanho = (id: string, campo: keyof GradeItem, valor: string | number): void => {
    setGradeTamanhos(
      gradeTamanhos.map((item) => (item.id === id ? { ...item, [campo]: valor } : item))
    )
  }

  // Distribuir proporções igualmente
  const distribuirIgualmente = (): void => {
    const proporcao = 100 / gradeTamanhos.length
    setGradeTamanhos(
      gradeTamanhos.map((item) => ({
        ...item,
        proporcao_percentual: parseFloat(proporcao.toFixed(2))
      }))
    )
  }

  // Validar formulário
  const validarFormulario = (): boolean => {
    const novosErros: Record<string, string> = {}

    if (!nomeModelo.trim()) {
      novosErros.nomeModelo = 'Nome do modelo é obrigatório'
    }

    if (!estimativaConsumo || parseFloat(estimativaConsumo) <= 0) {
      novosErros.estimativaConsumo = 'Estimativa de consumo deve ser maior que 0'
    }

    if (consumoValidado && parseFloat(consumoValidado) <= 0) {
      novosErros.consumoValidado = 'Consumo validado deve ser maior que 0'
    }

    if (consumoFinal && parseFloat(consumoFinal) <= 0) {
      novosErros.consumoFinal = 'Consumo final deve ser maior que 0'
    }

    if (gramatura && parseFloat(gramatura) <= 0) {
      novosErros.gramatura = 'Gramatura deve ser maior que 0'
    }

    // Validar grade de tamanhos
    const tamanhosDuplicados = new Set<string>()
    gradeTamanhos.forEach((item) => {
      if (!item.tamanho.trim()) {
        novosErros.grade = 'Todos os tamanhos devem ter um nome'
      }
      if (tamanhosDuplicados.has(item.tamanho.toUpperCase())) {
        novosErros.grade = 'Tamanhos duplicados não são permitidos'
      }
      tamanhosDuplicados.add(item.tamanho.toUpperCase())
    })

    if (!proporcaoValida) {
      novosErros.proporcao = `A soma das proporções deve ser 100% (atual: ${totalProporcao.toFixed(2)}%)`
    }

    setErros(novosErros)
    return Object.keys(novosErros).length === 0
  }

  // Submeter formulário
  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()

    if (!validarFormulario()) {
      return
    }

    try {
      await criarRisco({
        nome_modelo: nomeModelo.trim(),
        estimativa_consumo_cm: parseFloat(estimativaConsumo),
        consumo_validado_cm: consumoValidado ? parseFloat(consumoValidado) : undefined,
        consumo_final_cm: consumoFinal ? parseFloat(consumoFinal) : undefined,
        gramatura_tecido: gramatura ? parseFloat(gramatura) : undefined,
        observacoes: observacoes.trim() || undefined,
        grade_tamanhos: gradeTamanhos.map((item) => ({
          tamanho: item.tamanho.trim(),
          proporcao_percentual: item.proporcao_percentual
        }))
      })

      onSuccess()
    } catch (err) {
      console.error('Erro ao criar risco:', err)
    }
  }

  return (
    <div className="risco-form-container">
      <div className="risco-form-header">
        <h2>🆕 Criar Novo Risco</h2>
        <p className="text-muted">
          Preencha os dados do modelo e defina a distribuição de tamanhos
        </p>
      </div>

      {error && (
        <div className="alert alert-error">
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="risco-form">
        {/* Seção: Informações Básicas */}
        <div className="form-section">
          <h3 className="form-section-title">📋 Informações Básicas</h3>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="nomeModelo">
                Nome do Modelo <span className="required">*</span>
              </label>
              <input
                type="text"
                id="nomeModelo"
                value={nomeModelo}
                onChange={(e) => setNomeModelo(e.target.value)}
                placeholder="Ex: Vestido Infantil, Calça Jeans..."
                className={erros.nomeModelo ? 'input-error' : ''}
              />
              {erros.nomeModelo && <span className="error-message">{erros.nomeModelo}</span>}
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="estimativaConsumo">
                Estimativa de Consumo (cm) <span className="required">*</span>
              </label>
              <input
                type="number"
                id="estimativaConsumo"
                value={estimativaConsumo}
                onChange={(e) => setEstimativaConsumo(e.target.value)}
                placeholder="Ex: 75"
                step="0.01"
                min="0"
                className={erros.estimativaConsumo ? 'input-error' : ''}
              />
              {erros.estimativaConsumo && (
                <span className="error-message">{erros.estimativaConsumo}</span>
              )}
              <span className="help-text">Estimativa inicial antes do catálogo</span>
            </div>

            <div className="form-group">
              <label htmlFor="gramatura">Gramatura do Tecido (g/m²)</label>
              <input
                type="number"
                id="gramatura"
                value={gramatura}
                onChange={(e) => setGramatura(e.target.value)}
                placeholder="Ex: 180"
                step="0.01"
                min="0"
                className={erros.gramatura ? 'input-error' : ''}
              />
              {erros.gramatura && <span className="error-message">{erros.gramatura}</span>}
              <span className="help-text">Opcional - para conversão kg ↔ metros</span>
            </div>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="consumoValidado">Consumo Validado (cm)</label>
              <input
                type="number"
                id="consumoValidado"
                value={consumoValidado}
                onChange={(e) => setConsumoValidado(e.target.value)}
                placeholder="Ex: 78"
                step="0.01"
                min="0"
                className={erros.consumoValidado ? 'input-error' : ''}
              />
              {erros.consumoValidado && (
                <span className="error-message">{erros.consumoValidado}</span>
              )}
              <span className="help-text">Após validação no catálogo</span>
            </div>

            <div className="form-group">
              <label htmlFor="consumoFinal">Consumo Final (cm)</label>
              <input
                type="number"
                id="consumoFinal"
                value={consumoFinal}
                onChange={(e) => setConsumoFinal(e.target.value)}
                placeholder="Ex: 79"
                step="0.01"
                min="0"
                className={erros.consumoFinal ? 'input-error' : ''}
              />
              {erros.consumoFinal && <span className="error-message">{erros.consumoFinal}</span>}
              <span className="help-text">Consumo oficial após risco</span>
            </div>
          </div>
        </div>

        {/* Seção: Grade de Tamanhos */}
        <div className="form-section">
          <div className="form-section-header">
            <h3 className="form-section-title">📏 Grade de Tamanhos</h3>
            <div className="form-section-actions">
              <button
                type="button"
                className="btn btn-sm btn-secondary"
                onClick={distribuirIgualmente}
              >
                ⚖️ Distribuir Igualmente
              </button>
              <button type="button" className="btn btn-sm btn-primary" onClick={adicionarTamanho}>
                ➕ Adicionar Tamanho
              </button>
            </div>
          </div>

          {erros.grade && (
            <div className="alert alert-warning">
              <span>{erros.grade}</span>
            </div>
          )}

          <div className="grade-tamanhos-list">
            {gradeTamanhos.map((item, index) => (
              <div key={item.id} className="grade-tamanho-item">
                <div className="grade-tamanho-number">{index + 1}</div>
                <div className="grade-tamanho-fields">
                  <input
                    type="text"
                    placeholder="Tamanho"
                    value={item.tamanho}
                    onChange={(e) => atualizarTamanho(item.id, 'tamanho', e.target.value)}
                    className="input-tamanho"
                  />
                  <input
                    type="number"
                    placeholder="Proporção %"
                    value={item.proporcao_percentual}
                    onChange={(e) =>
                      atualizarTamanho(item.id, 'proporcao_percentual', parseFloat(e.target.value) || 0)
                    }
                    step="0.01"
                    min="0"
                    max="100"
                    className="input-proporcao"
                  />
                  <span className="proporcao-label">%</span>
                </div>
                {gradeTamanhos.length > 1 && (
                  <button
                    type="button"
                    className="btn-remove-tamanho"
                    onClick={() => removerTamanho(item.id)}
                    title="Remover tamanho"
                  >
                    🗑️
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className={`proporcao-total ${proporcaoValida ? 'valida' : 'invalida'}`}>
            <span>Total: {totalProporcao.toFixed(2)}%</span>
            {proporcaoValida ? (
              <span className="status-badge success">✓ Válido</span>
            ) : (
              <span className="status-badge error">✗ Deve ser 100%</span>
            )}
          </div>

          {erros.proporcao && (
            <div className="alert alert-warning">
              <span>{erros.proporcao}</span>
            </div>
          )}
        </div>

        {/* Seção: Observações */}
        <div className="form-section">
          <h3 className="form-section-title">📝 Observações</h3>
          <div className="form-group">
            <textarea
              id="observacoes"
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              placeholder="Observações adicionais sobre o modelo..."
              rows={3}
              maxLength={500}
            />
            <span className="help-text">{observacoes.length}/500 caracteres</span>
          </div>
        </div>

        {/* Botões de Ação */}
        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={isLoading}>
            Cancelar
          </button>
          <button type="submit" className="btn btn-primary" disabled={isLoading || !proporcaoValida}>
            {isLoading ? '⏳ Criando...' : '✓ Criar Risco'}
          </button>
        </div>
      </form>
    </div>
  )
}
