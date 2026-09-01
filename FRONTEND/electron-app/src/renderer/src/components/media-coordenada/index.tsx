/**
 * Média Coordenada — calcula a média de N referências de uma vez e salva as N
 * agrupadas como um conjunto.
 *
 * As referências de um conjunto serão cortadas do MESMO rolo, então gramatura
 * e modo de cálculo são únicos para todas. Cada referência mantém a média dela.
 */

import React, { useState } from 'react'
import { FiFileText, FiTrash2, FiUploadCloud } from 'react-icons/fi'

import { MessageBanner } from '../distribuicao/components'
import { WizardProgress } from '../shared/WizardProgress'
import { DebrumDaReferencia } from './components/DebrumDaReferencia'
import { useMediaCoordenada } from './hooks/useMediaCoordenada'
import '../../styles/components/Distribuicao.css'
import '../../styles/components/MediaCoordenada.css'

const PASSOS = [
  { chave: 'arquivos', rotulo: 'Arquivos' },
  { chave: 'conjunto', rotulo: 'Conjunto' },
  { chave: 'resultado', rotulo: 'Resultado' }
] as const

function MediaCoordenada(): React.JSX.Element {
  const wizard = useMediaCoordenada()
  const {
    passo,
    arquivos,
    arquivoAtivo,
    arquivoAtivoId,
    totalPecasDoArquivoAtivo,
    setArquivoAtivoId,
    setCalculationMode,
    gramaturaInput,
    setGramaturaInput,
    isLengthMode,
    nomeConjunto,
    setNomeConjunto,
    referencias,
    isCalculando,
    erro,
    sucesso,
    adicionarArquivos,
    removerArquivo,
    alternarPaginaExcluida,
    restaurarPaginas,
    alterarDebruns,
    calcularConjunto,
    avancar,
    voltar,
    reiniciar
  } = wizard

  const [arrastando, setArrastando] = useState(false)

  const aoSoltar = (evento: React.DragEvent<HTMLDivElement>): void => {
    evento.preventDefault()
    evento.stopPropagation()
    setArrastando(false)
    if (evento.dataTransfer.files?.length) void adicionarArquivos(evento.dataTransfer.files)
  }

  return (
    <div className="distribuicao-container">
      <div className="distribuicao-header">
        <div className="header-content">
          <h1>🧩 Média Coordenada</h1>
          <p className="subtitle">
            Calcule a média de várias referências de uma vez e salve como um conjunto
          </p>
        </div>
      </div>

      <WizardProgress passos={PASSOS} passoAtual={passo} />

      <MessageBanner successMessage={sucesso} errorMessage={erro} />

      {/* ============================================================ */}
      {/* ETAPA 1 — vários PDFs de uma vez                              */}
      {/* ============================================================ */}
      {passo === 'arquivos' && (
        <div className="step-content">
          <h3>1. Envie os PDFs das referências</h3>
          <p className="step-description">
            Selecione ou arraste todos de uma vez. Cada PDF vira uma referência do conjunto —
            e um PDF com mais de um modelo vira uma referência por modelo.
          </p>

          <div
            className={`upload-area ${arrastando ? 'dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setArrastando(true)
            }}
            onDragLeave={(e) => {
              e.preventDefault()
              e.stopPropagation()
              setArrastando(false)
            }}
            onDrop={aoSoltar}
          >
            <div className="upload-icon">
              <FiUploadCloud />
            </div>
            <div className="upload-text">
              <p className="upload-main-text">Arraste vários PDFs aqui</p>
              <p className="upload-sub-text">ou</p>
            </div>
            <label className="upload-button">
              <input
                type="file"
                accept=".pdf"
                multiple
                onChange={(e) => {
                  if (e.target.files?.length) void adicionarArquivos(e.target.files)
                  e.target.value = ''
                }}
              />
              Escolher arquivos
            </label>
          </div>

          {arquivos.length > 0 && (
            <ul className="coord-arquivo-lista">
              {arquivos.map((arquivo, indice) => (
                <li key={arquivo.id} className={`coord-arquivo ${arquivo.status}`}>
                  <span className="coord-arquivo-ordem">{indice + 1}</span>
                  <FiFileText className="coord-arquivo-icone" />
                  <div className="coord-arquivo-info">
                    <strong>{arquivo.nome}</strong>
                    <span>
                      {arquivo.status === 'inspecionando' && 'Lendo…'}
                      {arquivo.status === 'pronto' && `${arquivo.totalPaginasOriginal} páginas`}
                      {arquivo.status === 'erro' && (arquivo.erro ?? 'Erro ao ler')}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="coord-arquivo-remover"
                    onClick={() => removerArquivo(arquivo.id)}
                    title="Remover"
                  >
                    <FiTrash2 />
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="button-group">
            <button className="btn btn-primary" onClick={avancar} disabled={arquivos.length < 2}>
              Próximo →
            </button>
          </div>
        </div>
      )}

      {/* ============================================================ */}
      {/* ETAPA 2 — tipo de pano PRIMEIRO, depois os ajustes por referência */}
      {/* ============================================================ */}
      {passo === 'conjunto' && (
        <div className="step-content">
          <h3>2. Defina o conjunto</h3>
          <p className="step-description">
            As {arquivos.length} referências vão ser cortadas do mesmo material, então o tipo de
            pano e a gramatura valem para todas. Depois revise cada referência abaixo.
          </p>

          {/* O tipo de pano vem ANTES da revisão de propósito: é ele que decide
              se cada referência configura debrum (malha) ou viés (tecido). */}
          <section className="bloco-distribuicao-card">
            <div className="form-group">
              <label htmlFor="conjunto-nome">Nome do conjunto</label>
              <input
                id="conjunto-nome"
                type="text"
                value={nomeConjunto}
                onChange={(e) => setNomeConjunto(e.target.value)}
                placeholder="Ex.: Coordenado Verão"
              />
            </div>

            <div className="form-group">
              <label>Tipo de cálculo</label>
              <div className="blocos-resultado-tabs">
                <button
                  type="button"
                  className={`tab-bloco-btn tab-bloco-btn-sm ${!isLengthMode ? 'active' : ''}`}
                  onClick={() => setCalculationMode('weight')}
                >
                  Malha (kg)
                </button>
                <button
                  type="button"
                  className={`tab-bloco-btn tab-bloco-btn-sm ${isLengthMode ? 'active' : ''}`}
                  onClick={() => setCalculationMode('length')}
                >
                  Tecido (metros)
                </button>
              </div>
              <small className="form-hint">
                {isLengthMode
                  ? 'Tecido: cada referência pode ter viés integrado.'
                  : 'Malha: cada referência pode ter debrum integrado.'}
              </small>
            </div>

            {!isLengthMode && (
              <div className="form-group">
                <label htmlFor="conjunto-gramatura">Gramatura do tecido (g/m)</label>
                <input
                  id="conjunto-gramatura"
                  type="number"
                  step="0.01"
                  min="0"
                  value={gramaturaInput}
                  onChange={(e) => setGramaturaInput(e.target.value)}
                  placeholder="Ex.: 180"
                />
              </div>
            )}
          </section>

          <h4 className="coord-secao-titulo">Referências do conjunto</h4>

          <div className="blocos-resultado-tabs">
            {arquivos.map((arquivo, indice) => (
              <button
                key={arquivo.id}
                type="button"
                className={`tab-bloco-btn ${arquivoAtivoId === arquivo.id ? 'active' : ''}`}
                onClick={() => setArquivoAtivoId(arquivo.id)}
              >
                {indice + 1}. {arquivo.nome}
              </button>
            ))}
          </div>

          {arquivoAtivo && (
            <section className="coord-revisao">
              <div className="coord-revisao-header">
                <div>
                  <h4>{arquivoAtivo.nome}</h4>
                  <p>
                    {arquivoAtivo.totalPaginasOriginal - arquivoAtivo.paginasExcluidas.length} de{' '}
                    {arquivoAtivo.totalPaginasOriginal} páginas serão calculadas
                  </p>
                </div>
                {arquivoAtivo.paginasExcluidas.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => restaurarPaginas(arquivoAtivo.id)}
                  >
                    Restaurar todas
                  </button>
                )}
              </div>

              <div className="coord-paginas-grid">
                {Array.from({ length: arquivoAtivo.totalPaginasOriginal }, (_, i) => i + 1).map(
                  (pagina) => {
                    const excluida = arquivoAtivo.paginasExcluidas.includes(pagina)
                    return (
                      <button
                        key={pagina}
                        type="button"
                        className={`coord-pagina ${excluida ? 'excluida' : ''}`}
                        onClick={() => alternarPaginaExcluida(arquivoAtivo.id, pagina)}
                        title={excluida ? 'Página descartada' : 'Clique para descartar'}
                      >
                        {pagina}
                      </button>
                    )
                  }
                )}
              </div>

              <DebrumDaReferencia
                idPrefixo={arquivoAtivo.id}
                configs={arquivoAtivo.debruns}
                onChange={(configs) => alterarDebruns(arquivoAtivo.id, configs)}
                isLengthMode={isLengthMode}
                gramatura={parseFloat(gramaturaInput) || 0}
                totalPecas={totalPecasDoArquivoAtivo}
              />
            </section>
          )}

          <div className="button-group">
            <button className="btn btn-secondary" onClick={voltar} disabled={isCalculando}>
              ← Voltar
            </button>
            <button
              className="btn btn-primary"
              onClick={() => void calcularConjunto()}
              disabled={isCalculando}
            >
              {isCalculando ? 'Calculando…' : `Calcular e salvar ${arquivos.length} referências`}
            </button>
          </div>
        </div>
      )}

      {passo === 'resultado' && (
        <div className="step-content">
          <h3>✅ Conjunto salvo</h3>
          <p className="step-description">
            Já pode usar este conjunto em <strong>Distribuição Coordenada</strong>.
          </p>

          <div className="coord-resultado-grid">
            {referencias.map((referencia, indice) => (
              <div key={referencia.riskCutId} className="coord-resultado-card">
                <span className="coord-arquivo-ordem">{indice + 1}</span>
                <strong>{referencia.nomeArquivo}</strong>
                <span className="coord-resultado-media">
                  {referencia.mediaPorPeca} {referencia.unidadeMedia}
                </span>
                <span className="coord-resultado-meta">
                  {referencia.totalPecas.toLocaleString('pt-BR')} peças no risco
                </span>
              </div>
            ))}
          </div>

          <div className="button-group">
            <button className="btn btn-primary" onClick={reiniciar}>
              Novo conjunto
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default MediaCoordenada
