/**
 * Indicador de progresso de wizard, para qualquer número de etapas.
 *
 * A estrutura importa: o CSS espera `step` e `progress-line` INTERCALADOS —
 * é a linha (com `flex: 1`) que espaça os círculos. Sem ela, o container
 * `justify-content: center` amontoa tudo no meio.
 */

import React from 'react'

export interface PassoWizard {
  chave: string
  rotulo: string
}

interface WizardProgressProps {
  passos: readonly PassoWizard[]
  passoAtual: string
}

export function WizardProgress({ passos, passoAtual }: WizardProgressProps): React.JSX.Element {
  const indiceAtual = passos.findIndex((passo) => passo.chave === passoAtual)

  return (
    <div className="progress-indicator">
      {passos.map((passo, indice) => {
        const concluido = indice < indiceAtual
        const ativo = indice === indiceAtual

        return (
          <React.Fragment key={passo.chave}>
            {indice > 0 && (
              <div className="progress-line">
                <div className={`progress-fill ${indice <= indiceAtual ? 'active' : ''}`} />
              </div>
            )}
            <div className={`step ${ativo ? 'active' : concluido ? 'completed' : ''}`}>
              {/* O número fica sempre; o ✓ do passo concluído vem do
                  `::after` no CSS, igual à distribuição normal. */}
              <div className="step-number">{indice + 1}</div>
              <div className="step-label">{passo.rotulo}</div>
            </div>
          </React.Fragment>
        )
      })}
    </div>
  )
}
