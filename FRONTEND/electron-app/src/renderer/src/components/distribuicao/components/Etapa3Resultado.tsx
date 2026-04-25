import React, { useEffect } from 'react'
import { useDistribuicao } from '../../../contexts/DistribuicaoContext'
import { useDistribuicaoCalculo } from '../hooks'
import { montarNomeFinal } from '../../../utils/nome-arquivo'
import { PainelResultadoBloco } from './PainelResultadoBloco'

export function Etapa3Resultado(): React.JSX.Element {
  const {
    activeBlocoId,
    blocosDistribuicao,
    isRedistributingSurplus,
    resultadosDistribuicaoPorBloco,
    riscoSelecionado,
    setActiveBlocoId,
    taraCalculadaPorBloco,
  } = useDistribuicao()

  const {
    isSaving,
    handleSalvarDistribuicao,
    handleRedistribuirSobra,
    handleNovoCalculo,
  } = useDistribuicaoCalculo()

  const blocosComResultado = blocosDistribuicao.filter((bloco) => resultadosDistribuicaoPorBloco[bloco.id])

  useEffect(() => {
    if (blocosComResultado.length === 0) {
      return
    }

    if (!activeBlocoId || !blocosComResultado.some((bloco) => bloco.id === activeBlocoId)) {
      setActiveBlocoId(blocosComResultado[0].id)
    }
  }, [activeBlocoId, blocosComResultado, setActiveBlocoId])

  if (blocosComResultado.length === 0) {
    return <div className="distribuicao-etapa fade-in">Nenhum resultado disponível</div>
  }

  const blocoAtivo = blocosComResultado.find((bloco) => bloco.id === activeBlocoId) ?? blocosComResultado[0]
  const resultadoAtivo = resultadosDistribuicaoPorBloco[blocoAtivo.id]
  const nomeAtivo = montarNomeFinal(blocoAtivo.nome, riscoSelecionado?.nome || '')

  return (
    <div className="distribuicao-etapa fade-in">
      <div className="etapa-header">
        <h2>Etapa 3: Resultado da Distribuição</h2>
        <p className="etapa-description">
          Análise completa do cálculo por cor, com um painel independente para cada distribuição
        </p>
      </div>

      <div className="blocos-resultado-tabs">
        {blocosComResultado.map((bloco, index) => {
          const nomeTab = bloco.nome.trim() || `Cor ${index + 1}`
          const ativo = bloco.id === blocoAtivo.id
          return (
            <button
              key={bloco.id}
              type="button"
              className={`tab-bloco-btn ${ativo ? 'active' : ''}`}
              onClick={() => setActiveBlocoId(bloco.id)}
            >
              {nomeTab}
            </button>
          )
        })}
      </div>

      <PainelResultadoBloco
        resultado={resultadoAtivo}
        blocoNome={nomeAtivo}
        rollQuantity={blocoAtivo.rollQuantity}
        taraCalculada={taraCalculadaPorBloco[blocoAtivo.id] || 0}
        onRedistribuirSobra={() => handleRedistribuirSobra(blocoAtivo.id)}
        isRedistributing={isRedistributingSurplus}
      />

      <div className="button-group">
        <button
          onClick={handleSalvarDistribuicao}
          disabled={isSaving}
          className="btn btn-success"
        >
          {isSaving ? (
            <>
              <span className="spinner-small"></span>
              Salvando...
            </>
          ) : (
            blocosComResultado.length > 1
              ? `💾 Salvar ${blocosComResultado.length} Distribuições`
              : '💾 Salvar Distribuição'
          )}
        </button>
        <button onClick={handleNovoCalculo} className="btn btn-primary">
          Novo Cálculo
        </button>
      </div>
    </div>
  )
}
