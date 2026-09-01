/**
 * Painel de debrum/viés de UMA referência do conjunto.
 *
 * A matemática vem de `utils/debrum-preview` — a mesma que o módulo comum usa,
 * porque as constantes foram validadas com o cliente e não podem divergir.
 * Só o desenho é próprio daqui, e é mais simples que o do módulo comum: no
 * coordenado não existe "gramatura diferente por modelo", então o preview
 * nunca fica indisponível.
 */

import React from 'react'
import { FiPlus, FiX } from 'react-icons/fi'

import type { DebrumBlocoConfig } from '../../../types/debrum.types'
import {
  calcularPreviewDebrum,
  calcularPreviewVies,
  criarDebrumConfigVazio
} from '../../../utils/debrum-preview'

interface DebrumDaReferenciaProps {
  idPrefixo: string
  configs: DebrumBlocoConfig[]
  onChange: (configs: DebrumBlocoConfig[]) => void
  isLengthMode: boolean
  /** g/m do tecido; usada só no preview do modo Malha. */
  gramatura: number
  /** Total de peças do risco; usado só no preview do Viés. */
  totalPecas: number
}

export function DebrumDaReferencia({
  idPrefixo,
  configs,
  onChange,
  isLengthMode,
  gramatura,
  totalPecas
}: DebrumDaReferenciaProps): React.JSX.Element {
  const atualizar = (indice: number, patch: Partial<DebrumBlocoConfig>): void => {
    onChange(configs.map((c, i) => (i === indice ? { ...c, ...patch, enabled: true } : c)))
  }

  const adicionar = (): void => {
    onChange([...configs, criarDebrumConfigVazio(isLengthMode ? 'vies' : 'aberto')])
  }

  const remover = (indice: number): void => {
    onChange(configs.filter((_, i) => i !== indice))
  }

  return (
    <div className="coord-debrum">
      <div className="coord-debrum-header">
        <h4>{isLengthMode ? 'Viés integrado' : 'Debrum integrado'}</h4>
        <span className="coord-debrum-dica">
          Opcional — acrescenta consumo à média desta referência
        </span>
      </div>

      {configs.map((config, indice) => {
        const previewPeso = isLengthMode ? null : calcularPreviewDebrum(gramatura || null, config)
        const previewVies = isLengthMode ? calcularPreviewVies(config, totalPecas) : null
        const isRibana = !isLengthMode && config.tipoDebrum === 'ribana'
        const titulo = config.nome?.trim() || `${isLengthMode ? 'Viés' : 'Debrum'} ${indice + 1}`

        return (
          <div className="coord-debrum-item" key={`${idPrefixo}-debrum-${indice}`}>
            <div className="coord-debrum-item-header">
              <strong>{titulo}</strong>
              <button
                type="button"
                className="coord-debrum-remover"
                onClick={() => remover(indice)}
                title="Remover"
              >
                <FiX />
              </button>
            </div>

            <div className="coord-debrum-campos">
              <div className="form-group">
                <label htmlFor={`${idPrefixo}-nome-${indice}`}>Nome (opcional)</label>
                <input
                  id={`${idPrefixo}-nome-${indice}`}
                  type="text"
                  value={config.nome ?? ''}
                  onChange={(e) => atualizar(indice, { nome: e.target.value })}
                  placeholder="gola, punho…"
                />
              </div>

              {!isLengthMode && (
                <div className="form-group">
                  <label htmlFor={`${idPrefixo}-tipo-${indice}`}>Tipo</label>
                  <select
                    id={`${idPrefixo}-tipo-${indice}`}
                    value={config.tipoDebrum ?? 'aberto'}
                    onChange={(e) =>
                      atualizar(indice, { tipoDebrum: e.target.value as DebrumBlocoConfig['tipoDebrum'] })
                    }
                  >
                    <option value="aberto">Tecido aberto</option>
                    <option value="ribana">Ribana (tubular)</option>
                  </select>
                </div>
              )}

              <div className="form-group">
                <label htmlFor={`${idPrefixo}-placa-${indice}`}>
                  {isLengthMode ? 'Comprimento da placa (m)' : 'Largura da placa (m)'}
                </label>
                <input
                  id={`${idPrefixo}-placa-${indice}`}
                  type="number"
                  step="0.01"
                  min="0"
                  value={config.larguraPlacaM}
                  onChange={(e) => atualizar(indice, { larguraPlacaM: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label htmlFor={`${idPrefixo}-largura-${indice}`}>
                  {isRibana ? 'Largura do debrum (m)' : 'Largura do viés (m)'}
                </label>
                <input
                  id={`${idPrefixo}-largura-${indice}`}
                  type="number"
                  step="0.001"
                  min="0"
                  value={config.larguraViesM}
                  onChange={(e) => atualizar(indice, { larguraViesM: e.target.value })}
                />
              </div>

              <div className="form-group">
                <label htmlFor={`${idPrefixo}-comp-${indice}`}>Comprimento por peça (m)</label>
                <input
                  id={`${idPrefixo}-comp-${indice}`}
                  type="number"
                  step="0.01"
                  min="0"
                  value={config.comprimentoViesPecaM}
                  onChange={(e) => atualizar(indice, { comprimentoViesPecaM: e.target.value })}
                />
              </div>
            </div>

            {previewPeso && (
              <div className="coord-debrum-preview">
                <span>{previewPeso.pecasPorPlaca} peças/placa</span>
                <span>Placa: {previewPeso.pesoPlacaRealG} g</span>
                <strong>+{previewPeso.pesoUnitarioTecnicoG} g/peça</strong>
              </div>
            )}

            {previewVies && (
              <div className="coord-debrum-preview">
                <span>{previewVies.pecasPorPlaca} peças/placa</span>
                <span>{previewVies.placasParaConsumo} placas</span>
                <span>{previewVies.metragemTotalM} m no total</span>
                <strong>+{previewVies.metragemPorPecaM} m/peça</strong>
              </div>
            )}

            {!previewPeso && !previewVies && (
              <p className="coord-debrum-nota">
                Preencha as três medidas para ver o acréscimo na média.
                {isLengthMode ? '' : ' O preview também depende da gramatura informada na etapa seguinte.'}
              </p>
            )}
          </div>
        )
      })}

      <button type="button" className="btn-adicionar-distribuicao" onClick={adicionar}>
        <FiPlus /> {isLengthMode ? 'Adicionar viés' : 'Adicionar debrum'}
      </button>
    </div>
  )
}
