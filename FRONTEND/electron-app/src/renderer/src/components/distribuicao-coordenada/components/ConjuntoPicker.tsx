/**
 * Seletor de conjunto coordenado.
 *
 * Usa exatamente as mesmas classes do `RiskPicker` da distribuição normal
 * (`risk-picker-*`, `risk-option-*`, `risk-chip`), para as duas telas ficarem
 * visualmente idênticas. O que muda é só o conteúdo de cada item: um conjunto
 * mostra quantas referências tem e quais são, em vez de páginas e gramatura.
 */

import React, { useEffect, useMemo, useRef, useState } from 'react'

import type { ConjuntoCoordenado } from '../../../types/distribuicao.types'

interface ConjuntoPickerProps {
  conjuntos: ConjuntoCoordenado[]
  conjuntoSelecionado: ConjuntoCoordenado | null
  onSelecionar: (conjuntoId: number | null) => void
  isCarregando?: boolean
}

const rotuloModo = (conjunto: ConjuntoCoordenado): string =>
  conjunto.calculation_mode === 'length' ? 'Tecido (m)' : 'Malha (kg)'

const rotuloReferencias = (conjunto: ConjuntoCoordenado): string =>
  `${conjunto.quantidade_referencias} ${conjunto.quantidade_referencias === 1 ? 'referência' : 'referências'}`

const nomesDasReferencias = (conjunto: ConjuntoCoordenado): string =>
  conjunto.referencias.map((referencia) => referencia.nome_arquivo).join(' · ')

export function ConjuntoPicker({
  conjuntos,
  conjuntoSelecionado,
  onSelecionar,
  isCarregando = false
}: ConjuntoPickerProps): React.JSX.Element {
  const [aberto, setAberto] = useState(false)
  const [busca, setBusca] = useState('')
  const containerRef = useRef<HTMLDivElement | null>(null)

  // Fecha ao clicar fora, igual ao seletor de risco.
  useEffect(() => {
    if (!aberto) return undefined
    const aoClicarFora = (evento: MouseEvent): void => {
      if (containerRef.current && !containerRef.current.contains(evento.target as Node)) {
        setAberto(false)
      }
    }
    document.addEventListener('mousedown', aoClicarFora)
    return () => document.removeEventListener('mousedown', aoClicarFora)
  }, [aberto])

  const filtrados = useMemo(() => {
    const termo = busca.trim().toLowerCase()
    if (!termo) return conjuntos
    return conjuntos.filter((conjunto) =>
      `${conjunto.nome} ${nomesDasReferencias(conjunto)} ${rotuloModo(conjunto)}`
        .toLowerCase()
        .includes(termo)
    )
  }, [conjuntos, busca])

  const selecionar = (conjuntoId: number | null): void => {
    onSelecionar(conjuntoId)
    setAberto(false)
    setBusca('')
  }

  return (
    <div className="form-group">
      <label className="form-label-required">
        Selecione o Conjunto Coordenado:
        <span className="tooltip-icon" title="Conjuntos são criados no módulo de Média Coordenada">
          ℹ️
        </span>
      </label>

      <div className="risk-picker" ref={containerRef}>
        <button
          type="button"
          className={`risk-picker-trigger ${conjuntoSelecionado ? 'has-selection' : ''} ${aberto ? 'is-open' : ''}`}
          onClick={() => setAberto(!aberto)}
          aria-expanded={aberto}
          aria-haspopup="listbox"
        >
          <div className="risk-picker-trigger-content">
            {conjuntoSelecionado ? (
              <>
                <span className="risk-picker-kicker">Conjunto selecionado</span>
                <strong className="risk-picker-title">{conjuntoSelecionado.nome}</strong>
                <span className="risk-picker-subtitle">
                  {nomesDasReferencias(conjuntoSelecionado)}
                </span>
                <div className="risk-picker-meta">
                  <span className="risk-chip accent">{rotuloReferencias(conjuntoSelecionado)}</span>
                  <span className="risk-chip">{rotuloModo(conjuntoSelecionado)}</span>
                  {conjuntoSelecionado.calculation_mode !== 'length' && (
                    <span className="risk-chip">{conjuntoSelecionado.gramatura_metro} g/m</span>
                  )}
                </div>
              </>
            ) : (
              <>
                <span className="risk-picker-kicker">Escolha o conjunto que alimenta a distribuição</span>
                <strong className="risk-picker-title">Selecione um conjunto</strong>
                <span className="risk-picker-subtitle">
                  {isCarregando
                    ? 'Carregando conjuntos…'
                    : `${conjuntos.length} ${conjuntos.length === 1 ? 'conjunto disponível' : 'conjuntos disponíveis'}`}
                </span>
              </>
            )}
          </div>
          <span className="risk-picker-chevron">{aberto ? '▴' : '▾'}</span>
        </button>

        {aberto && (
          <div className="risk-picker-panel">
            <div className="risk-picker-search-row">
              <input
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar por conjunto ou referência"
                className="form-control risk-picker-search"
                autoFocus
              />
            </div>

            <div className="risk-picker-list" role="listbox" aria-label="Lista de conjuntos coordenados">
              <button
                type="button"
                className={`risk-option ${!conjuntoSelecionado ? 'selected' : ''}`}
                onClick={() => selecionar(null)}
              >
                <div className="risk-option-main">
                  <strong className="risk-option-title">Sem conjunto selecionado</strong>
                  <span className="risk-option-subtitle">Volta o campo para o estado inicial</span>
                </div>
              </button>

              {filtrados.length > 0 ? (
                filtrados.map((conjunto) => {
                  const selecionado = conjuntoSelecionado?.id === conjunto.id
                  return (
                    <button
                      key={conjunto.id}
                      type="button"
                      className={`risk-option ${selecionado ? 'selected' : ''}`}
                      onClick={() => selecionar(conjunto.id)}
                    >
                      <div className="risk-option-main">
                        <div className="risk-option-header">
                          <strong className="risk-option-title">{conjunto.nome}</strong>
                          {selecionado && <span className="risk-option-badge">Selecionado</span>}
                        </div>
                        <span className="risk-option-subtitle">{nomesDasReferencias(conjunto)}</span>
                        <div className="risk-option-meta">
                          <span className="risk-chip accent">{rotuloReferencias(conjunto)}</span>
                          <span className="risk-chip">{rotuloModo(conjunto)}</span>
                          {conjunto.calculation_mode !== 'length' && (
                            <span className="risk-chip">{conjunto.gramatura_metro} g/m</span>
                          )}
                        </div>
                      </div>
                    </button>
                  )
                })
              ) : (
                <div className="risk-picker-empty">
                  {conjuntos.length === 0
                    ? 'Nenhum conjunto criado ainda. Crie um em Média Coordenada.'
                    : `Nenhum conjunto encontrado para "${busca}".`}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <small className="form-hint">
        Os conjuntos são criados no módulo de Média Coordenada, subindo os PDFs das referências.
      </small>
    </div>
  )
}
