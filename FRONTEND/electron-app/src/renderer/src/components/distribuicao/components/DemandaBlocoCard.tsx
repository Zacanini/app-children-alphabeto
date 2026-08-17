import React from 'react'
import type { BlocoDistribuicao, CalculationMode } from '../../../types/distribuicao.types'
import { montarNomeFinal } from '../../../utils/nome-arquivo'
import { calcularTaraMeiaMalhaPorRolo, calcularTaraPorRolo } from '../utils'

interface DemandaBlocoCardProps {
  bloco: BlocoDistribuicao
  index: number
  nomeRisco: string
  gramaturaMetro?: number
  calculationMode?: CalculationMode
  tamanhos: string[]
  onChangeDemanda: (tamanho: string, value: string) => void
}

export function DemandaBlocoCard({
  bloco,
  index,
  nomeRisco,
  gramaturaMetro,
  calculationMode = 'weight',
  tamanhos,
  onChangeDemanda,
}: DemandaBlocoCardProps): React.JSX.Element {
  const rollNumero = parseInt(bloco.rollQuantity || '0') || 0
  const kgNumero = parseFloat(bloco.kgDisponivel) || 0
  const isLengthMode = calculationMode === 'length'
  const resourceUnit = isLengthMode ? 'm' : 'kg'
  const taraPorRolo = isLengthMode
    ? calcularTaraMeiaMalhaPorRolo()
    : gramaturaMetro
      ? calcularTaraPorRolo(gramaturaMetro)
      : 0
  const taraTotal = rollNumero * taraPorRolo
  const kgLiquido = kgNumero - taraTotal
  const totalDemanda = Object.values(bloco.demandaTamanhos).reduce((soma, qtd) => soma + (parseInt(qtd) || 0), 0)

  return (
    <section className="demanda-bloco-card">
      <div className="demanda-bloco-header">
        <div>
          <span className="bloco-distribuicao-kicker">Demanda {index}</span>
          <h3>{bloco.nome.trim() || `Cor ${index}`}</h3>
          <p>{montarNomeFinal(bloco.nome, nomeRisco)}</p>
          {bloco.nomeTecido.trim() ? <p>Tecido: {bloco.nomeTecido.trim()}</p> : null}
        </div>

        <div className="demanda-bloco-resumo">
          {/* À vontade não informa material nem rolos: só o total de peças faz sentido. */}
          {!bloco.recursoIlimitado && (
            <>
              <span>{kgLiquido.toFixed(2)} {resourceUnit} líquidos</span>
              <span>{rollNumero} rolo{rollNumero === 1 ? '' : 's'}</span>
            </>
          )}
          {bloco.recursoIlimitado && <span>Produção à vontade</span>}
          <span>{totalDemanda.toLocaleString('pt-BR')} peças</span>
        </div>
      </div>

      <div className="tamanhos-grid">
        {tamanhos.map((tamanho) => {
          const qtd = parseInt(bloco.demandaTamanhos[tamanho] || '0')
          return (
            <div key={`${bloco.id}-${tamanho}`} className="tamanho-input-card">
              <label htmlFor={`demanda-${bloco.id}-${tamanho}`} className="tamanho-label">
                Tamanho {tamanho}
              </label>
              <input
                id={`demanda-${bloco.id}-${tamanho}`}
                type="text"
                value={bloco.demandaTamanhos[tamanho] || '0'}
                onChange={(event) => onChangeDemanda(tamanho, event.target.value)}
                onFocus={(event) => event.target.select()}
                className={`form-control ${qtd > 0 ? 'has-value' : ''}`}
                placeholder="0"
              />
              {qtd > 0 && (
                <span className="tamanho-badge">{qtd} pç{qtd !== 1 ? 's' : ''}</span>
              )}
            </div>
          )
        })}
      </div>
    </section>
  )
}

