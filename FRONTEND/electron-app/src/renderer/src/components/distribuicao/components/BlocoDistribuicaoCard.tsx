import React, { useMemo, useState } from 'react'
import type { BlocoDistribuicao, CalculationMode } from '../../../types/distribuicao.types'
import { montarNomeFinal } from '../../../utils/nome-arquivo'
import { calcularTaraMeiaMalhaPorRolo, calcularTaraPorRolo } from '../utils'

interface BlocoDistribuicaoCardProps {
  bloco: BlocoDistribuicao
  index: number
  totalBlocos: number
  nomeRisco: string
  gramaturaMetro?: number
  calculationMode?: CalculationMode
  onUpdate: (patch: Partial<BlocoDistribuicao>) => void
  onRemover: () => void
  kgInputRef?: React.RefObject<HTMLInputElement | null>
}

function formatarKg(valor: number): string {
  return Number.isFinite(valor) ? valor.toFixed(3) : '0.000'
}

export function BlocoDistribuicaoCard({
  bloco,
  index,
  totalBlocos,
  nomeRisco,
  gramaturaMetro,
  calculationMode = 'weight',
  onUpdate,
  onRemover,
  kgInputRef,
}: BlocoDistribuicaoCardProps): React.JSX.Element {
  const [kgTouched, setKgTouched] = useState(false)
  const [rollTouched, setRollTouched] = useState(false)

  const kgNumero = parseFloat(bloco.kgDisponivel)
  const rollNumero = parseInt(bloco.rollQuantity || '0')
  const isLengthMode = calculationMode === 'length'
  const resourceUnit = isLengthMode ? 'm' : 'kg'
  const resourceLabel = isLengthMode ? 'Metragem disponível' : 'Kg disponível'
  const liquidLabel = isLengthMode ? 'Metragem líquida' : 'Kg líquido'
  const taraPorRolo = isLengthMode
    ? calcularTaraMeiaMalhaPorRolo()
    : gramaturaMetro
      ? calcularTaraPorRolo(gramaturaMetro)
      : 0
  const taraTotal = (Number.isNaN(rollNumero) ? 0 : rollNumero) * taraPorRolo
  const kgLiquido = (Number.isNaN(kgNumero) ? 0 : kgNumero) - taraTotal
  const nomeFinal = useMemo(
    () => montarNomeFinal(bloco.nome, nomeRisco),
    [bloco.nome, nomeRisco]
  )

  const ilimitado = bloco.recursoIlimitado
  const kgValido = bloco.kgDisponivel !== '' && !Number.isNaN(kgNumero) && kgNumero > 0 && kgNumero <= 10000
  const rollValido = bloco.rollQuantity !== '' && !Number.isNaN(rollNumero) && rollNumero > 0 && rollNumero <= 1000
  // À vontade não pede material nem rolos: sem isto o card ficaria sempre pendente.
  const blocoValido = ilimitado || (kgValido && rollValido && kgLiquido > 0)

  const handleAlterarKg = (value: string): void => {
    if (value === '' || /^\d*\.?\d*$/.test(value)) {
      onUpdate({ kgDisponivel: value })
    }
  }

  const handleAlterarRolos = (value: string): void => {
    if (value === '' || /^\d+$/.test(value)) {
      onUpdate({ rollQuantity: value })
    }
  }

  return (
    <div className={`bloco-distribuicao-card ${blocoValido ? 'is-valid' : 'is-pending'}`}>
      <div className="bloco-distribuicao-card-header">
        <div>
          <span className="bloco-distribuicao-kicker">Distribuição {index}</span>
          <h3 className="bloco-distribuicao-title">{bloco.nome.trim() || `Cor ${index}`}</h3>
        </div>

        {totalBlocos > 1 && (
          <button type="button" className="btn-remover-bloco-dist" onClick={onRemover}>
            Remover
          </button>
        )}
      </div>

      {/* Produção limitada = fluxo de sempre. À vontade = tecido sem limite:
          esconde material/rolos e calcula só o consumo da grade completa.
          Reusa o pill laranja `.tab-bloco-btn` já usado nas abas de resultado. */}
      <div className="bloco-distribuicao-modo">
        <span className="bloco-distribuicao-modo-label">Tipo de produção:</span>
        <div className="blocos-resultado-tabs bloco-distribuicao-modo-options">
          <button
            type="button"
            className={`tab-bloco-btn tab-bloco-btn-sm ${!ilimitado ? 'active' : ''}`}
            aria-pressed={!ilimitado}
            onClick={() => onUpdate({ recursoIlimitado: false })}
          >
            Limitada
          </button>
          <button
            type="button"
            className={`tab-bloco-btn tab-bloco-btn-sm ${ilimitado ? 'active' : ''}`}
            aria-pressed={ilimitado}
            onClick={() => onUpdate({ recursoIlimitado: true })}
          >
            À vontade
          </button>
        </div>
      </div>

      <div className="bloco-distribuicao-grid">
        <div className="form-group bloco-distribuicao-field">
          <label htmlFor={`bloco-nome-${bloco.id}`}>Nome desta distribuição</label>
          <input
            id={`bloco-nome-${bloco.id}`}
            type="text"
            value={bloco.nome}
            onChange={(event) => onUpdate({ nome: event.target.value })}
            placeholder="Ex: amarelo"
            className="form-control"
          />
          {nomeRisco && (
            <small className="form-hint">Nome final salvo: {nomeFinal}</small>
          )}
        </div>

        <div className="form-group bloco-distribuicao-field">
          <label htmlFor={`bloco-tecido-${bloco.id}`}>Nome do tecido</label>
          <input
            id={`bloco-tecido-${bloco.id}`}
            type="text"
            value={bloco.nomeTecido}
            onChange={(event) => onUpdate({ nomeTecido: event.target.value })}
            placeholder="Ex: Suplex Premium"
            className="form-control"
          />
          <small className="form-hint">Usado no dashboard e nos históricos para agrupar consumo por tecido.</small>
        </div>

        {!ilimitado && <div className="form-group bloco-distribuicao-field">
          <label htmlFor={`bloco-kg-${bloco.id}`} className="form-label-required">{resourceLabel}</label>
          <input
            id={`bloco-kg-${bloco.id}`}
            ref={kgInputRef}
            type="text"
            inputMode="decimal"
            value={bloco.kgDisponivel}
            onChange={(event) => handleAlterarKg(event.target.value)}
            onBlur={() => setKgTouched(true)}
            placeholder="Ex: 30.5"
            className={`form-control ${kgTouched ? (kgValido ? 'is-valid' : 'is-invalid') : ''}`}
          />
          {kgTouched && !kgValido && (
            <span className="validation-error">Informe um valor entre 0 e 10000 {resourceUnit}</span>
          )}
        </div>}

        {!ilimitado && <div className="form-group bloco-distribuicao-field">
          <label htmlFor={`bloco-roll-${bloco.id}`} className="form-label-required">Quantidade de rolos</label>
          <input
            id={`bloco-roll-${bloco.id}`}
            type="text"
            inputMode="numeric"
            value={bloco.rollQuantity}
            onChange={(event) => handleAlterarRolos(event.target.value)}
            onBlur={() => setRollTouched(true)}
            placeholder="Ex: 3"
            className={`form-control ${rollTouched ? (rollValido ? 'is-valid' : 'is-invalid') : ''}`}
          />
          {rollTouched && !rollValido && (
            <span className="validation-error">Informe um inteiro entre 1 e 1000</span>
          )}
        </div>}
      </div>

      {ilimitado ? (
        <div className="bloco-distribuicao-meta">
          <div className="bloco-meta-item bloco-meta-item-muted">
            <span>
              Sem limite de material ou rolos: o cálculo mostra apenas quanto esta grade consome.
            </span>
          </div>
        </div>
      ) : (
      <div className="bloco-distribuicao-meta">
        <div className="bloco-meta-item">
          <span className="bloco-meta-label">Tara total</span>
          <strong>{formatarKg(taraTotal)} {resourceUnit}</strong>
        </div>
        <div className="bloco-meta-item">
          <span className="bloco-meta-label">{liquidLabel}</span>
          <strong className={kgLiquido > 0 ? '' : 'text-warning'}>{formatarKg(kgLiquido)} {resourceUnit}</strong>
        </div>
        {(isLengthMode || gramaturaMetro) ? (
          <div className="bloco-meta-item">
            <span className="bloco-meta-label">Regra de tara</span>
            <strong>{bloco.rollQuantity || '0'} x {formatarKg(taraPorRolo)} {resourceUnit}</strong>
          </div>
        ) : (
          <div className="bloco-meta-item bloco-meta-item-muted">
            <span>Selecione um risco para calcular a tara deste bloco</span>
          </div>
        )}
      </div>
      )}
    </div>
  )
}

