import React from 'react'

interface ModalAjudaProps {
  showHelp: boolean
  onClose: () => void
}

export function ModalAjuda({ showHelp, onClose }: ModalAjudaProps): React.JSX.Element | null {
  if (!showHelp) return null

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>📖 Guia Rápido - Distribuição de Tecido</h3>
          <button className="modal-close" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="modal-body">
          <div className="help-section">
            <h4>🎯 Objetivo</h4>
            <p>
              Este módulo calcula se há tecido suficiente para produzir a demanda desejada
              e otimiza a distribuição para maximizar o aproveitamento.
            </p>
          </div>

          <div className="help-section">
            <h4>📋 Como usar</h4>
            <ol>
              <li>
                <strong>Etapa 1:</strong> Selecione um risco de corte validado e informe a
                quantidade de tecido disponível em kg
              </li>
              <li>
                <strong>Etapa 2:</strong> Informe a quantidade desejada para cada tamanho
              </li>
              <li>
                <strong>Etapa 3:</strong> Visualize o resultado e decida se prossegue com a
                produção
              </li>
            </ol>
          </div>

          <div className="help-section">
            <h4>💡 Dicas</h4>
            <ul>
              <li>
                <strong>Perda de tecido:</strong> É calculada automaticamente usando a fórmula
                (kg/18) × gramatura
              </li>
              <li>
                <strong>Páginas duplas:</strong> São priorizadas na otimização por serem mais
                eficientes
              </li>
              <li>
                <strong>Tecido insuficiente:</strong> O sistema redistribui proporcionalmente
                quando não há tecido para toda demanda
              </li>
              <li>
                <strong>Utilização acima de 90%:</strong> Indica que o tecido está no limite -
                considere adicionar margem de segurança
              </li>
            </ul>
          </div>

          <div className="help-section">
            <h4>⚙️ Regras de Cálculo</h4>
            <ul>
              <li>Perda sempre arredondada: &lt; 0.5kg = 0.5kg, ≥ 0.5kg = 1.0kg</li>
              <li>Prioridade: Páginas com distribuição dupla &gt; Tamanhos maiores</li>
              <li>
                Redistribuição: Mantém proporções originais quando tecido insuficiente
              </li>
            </ul>
          </div>
        </div>
        <div className="modal-footer">
          <button className="btn btn-primary" onClick={onClose}>
            Entendi
          </button>
        </div>
      </div>
    </div>
  )
}
