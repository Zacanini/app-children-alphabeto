import React from 'react'
import type { DebrumRunResponse } from '../../../types/debrum.types'

interface DebrumCutDiagramProps {
  item: DebrumRunResponse
}

const VIEWBOX_WIDTH = 160
const VIEWBOX_HEIGHT = 138
const DRAWING_X = 28
const DRAWING_Y = 18
const DRAWING_WIDTH = 106
const DRAWING_HEIGHT = 82

function criarSequencia(total: number): number[] {
  return Array.from({ length: Math.max(total, 0) }, (_, index) => index)
}

function formatarMetro(valor: number, casasDecimais: number): string {
  return `${valor.toFixed(casasDecimais)} m`
}

export function DebrumCutDiagram({ item }: DebrumCutDiagramProps): React.JSX.Element {
  // Ribana (tubular) não tem peças por tira; o diagrama mostra apenas as tiras,
  // sem a subdivisão vertical por peça. `pecas_por_tira` vem null nesse caso.
  const isRibana = item.tipo_debrum === 'ribana'
  // Fio reto: a geometria é a mesma (faixas × divisões), muda só o vocabulário —
  // as faixas são as tiras na largura do tecido e as divisões são as fileiras.
  const isFioReto = item.tipo_debrum === 'fio_reto'
  const pecasPorTira = item.pecas_por_tira ?? 0
  const tirasRenderizadas = Math.min(item.tiras_por_placa, 40)
  const pecasRenderizadas = isRibana ? 0 : Math.min(pecasPorTira, 12)
  const deveCompactarTiras = item.tiras_por_placa > tirasRenderizadas
  const deveCompactarPecas = !isRibana && pecasPorTira > pecasRenderizadas
  const proporcaoPlaca = item.largura_placa_m / item.altura_placa_m
  const proporcaoArea = DRAWING_WIDTH / DRAWING_HEIGHT
  const larguraPlaca = proporcaoPlaca >= proporcaoArea
    ? DRAWING_WIDTH
    : DRAWING_HEIGHT * proporcaoPlaca
  const alturaPlaca = proporcaoPlaca >= proporcaoArea
    ? DRAWING_WIDTH / proporcaoPlaca
    : DRAWING_HEIGHT
  const placaX = DRAWING_X + (DRAWING_WIDTH - larguraPlaca) / 2
  const placaY = DRAWING_Y + (DRAWING_HEIGHT - alturaPlaca) / 2
  const alturaTira = alturaPlaca / Math.max(tirasRenderizadas, 1)
  const larguraPeca = larguraPlaca / Math.max(pecasRenderizadas, 1)
  const linhaCotaHorizontalY = placaY + alturaPlaca + 16
  const linhaCotaVerticalX = placaX - 14
  const linhaCotaViesX = placaX + larguraPlaca + 12
  const linhaCotaPecaY = placaY - 10

  return (
    <figure className="debrum-cut-diagram">
      <div className="debrum-cut-diagram-frame">
        <svg
          className="debrum-cut-svg"
          viewBox={`0 0 ${VIEWBOX_WIDTH} ${VIEWBOX_HEIGHT}`}
          role="img"
        >
          <title>
            {isRibana
              ? `Diagrama técnico do corte: ${item.tiras_por_placa} tiras por placa (ribana tubular)`
              : isFioReto
                ? `Diagrama técnico do corte no fio reto: ${item.tiras_por_placa} tiras na largura do tecido e ${pecasPorTira} fileiras no comprimento`
                : `Diagrama técnico do corte${item.tipo_debrum === 'vies' ? ' enviesado' : ''}: ${item.tiras_por_placa} tiras por placa e ${pecasPorTira} peças por tira`}
          </title>
          <defs>
            <marker
              id="debrum-cut-arrow"
              markerWidth="6"
              markerHeight="6"
              refX="3"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L6,3 L0,6 z" className="debrum-cut-arrowhead" />
            </marker>
          </defs>

          <line className="debrum-cut-extension" x1={placaX} y1={placaY + alturaPlaca} x2={placaX} y2={linhaCotaHorizontalY - 3} />
          <line className="debrum-cut-extension" x1={placaX + larguraPlaca} y1={placaY + alturaPlaca} x2={placaX + larguraPlaca} y2={linhaCotaHorizontalY - 3} />
          <line
            className="debrum-cut-dimension"
            x1={placaX}
            y1={linhaCotaHorizontalY}
            x2={placaX + larguraPlaca}
            y2={linhaCotaHorizontalY}
            markerStart="url(#debrum-cut-arrow)"
            markerEnd="url(#debrum-cut-arrow)"
          />
          <text
            className="debrum-cut-dimension-text"
            x={placaX + larguraPlaca / 2}
            y={linhaCotaHorizontalY + 8}
            textAnchor="middle"
          >
            {isFioReto ? 'Comprimento a cortar' : 'Largura da placa'}{' '}
            {formatarMetro(item.largura_placa_m, 2)}
          </text>

          <line className="debrum-cut-extension" x1={placaX} y1={placaY} x2={linhaCotaVerticalX + 3} y2={placaY} />
          <line className="debrum-cut-extension" x1={placaX} y1={placaY + alturaPlaca} x2={linhaCotaVerticalX + 3} y2={placaY + alturaPlaca} />
          <line
            className="debrum-cut-dimension"
            x1={linhaCotaVerticalX}
            y1={placaY}
            x2={linhaCotaVerticalX}
            y2={placaY + alturaPlaca}
            markerStart="url(#debrum-cut-arrow)"
            markerEnd="url(#debrum-cut-arrow)"
          />
          <text
            className="debrum-cut-dimension-text"
            x={linhaCotaVerticalX - 6}
            y={placaY + alturaPlaca / 2}
            textAnchor="middle"
            transform={`rotate(-90 ${linhaCotaVerticalX - 6} ${placaY + alturaPlaca / 2})`}
          >
            {isFioReto ? 'Largura do tecido' : 'Altura da placa'}{' '}
            {formatarMetro(item.altura_placa_m, 2)}
          </text>

          {!isRibana && (
            <>
              <line className="debrum-cut-extension" x1={placaX} y1={placaY} x2={placaX} y2={linhaCotaPecaY + 3} />
              <line className="debrum-cut-extension" x1={placaX + larguraPeca} y1={placaY} x2={placaX + larguraPeca} y2={linhaCotaPecaY + 3} />
              <line
                className="debrum-cut-dimension"
                x1={placaX}
                y1={linhaCotaPecaY}
                x2={placaX + larguraPeca}
                y2={linhaCotaPecaY}
                markerStart="url(#debrum-cut-arrow)"
                markerEnd="url(#debrum-cut-arrow)"
              />
              <text
                className="debrum-cut-dimension-text"
                x={placaX + larguraPeca / 2}
                y={linhaCotaPecaY - 3}
                textAnchor="middle"
              >
                {isFioReto ? 'Tira' : 'Peça'} {formatarMetro(item.comprimento_vies_peca_m, 2)}
              </text>
            </>
          )}

          <line className="debrum-cut-extension" x1={placaX + larguraPlaca} y1={placaY} x2={linhaCotaViesX - 3} y2={placaY} />
          <line className="debrum-cut-extension" x1={placaX + larguraPlaca} y1={placaY + alturaTira} x2={linhaCotaViesX - 3} y2={placaY + alturaTira} />
          <line
            className="debrum-cut-dimension"
            x1={linhaCotaViesX}
            y1={placaY}
            x2={linhaCotaViesX}
            y2={placaY + alturaTira}
            markerStart="url(#debrum-cut-arrow)"
            markerEnd="url(#debrum-cut-arrow)"
          />
          <text
            className="debrum-cut-dimension-text"
            x={linhaCotaViesX + 6}
            y={placaY + alturaTira / 2}
            textAnchor="middle"
            transform={`rotate(-90 ${linhaCotaViesX + 6} ${placaY + alturaTira / 2})`}
          >
            {isFioReto ? 'Tira' : 'Viés'} {formatarMetro(item.largura_vies_m, 3)}
          </text>

          <rect className="debrum-cut-plate" x={placaX} y={placaY} width={larguraPlaca} height={alturaPlaca} rx="2.4" />

          {criarSequencia(tirasRenderizadas).map(indiceTira => (
            <g key={`tira-${indiceTira}`}>
              <rect
                className={indiceTira % 2 === 0 ? 'debrum-cut-strip' : 'debrum-cut-strip alternate'}
                x={placaX}
                y={placaY + indiceTira * alturaTira}
                width={larguraPlaca}
                height={alturaTira}
              />
            </g>
          ))}

          {criarSequencia(tirasRenderizadas + 1).map(indiceLinha => (
            <line
              key={`linha-h-${indiceLinha}`}
              className="debrum-cut-gridline"
              x1={placaX}
              y1={placaY + indiceLinha * alturaTira}
              x2={placaX + larguraPlaca}
              y2={placaY + indiceLinha * alturaTira}
            />
          ))}

          {!isRibana && criarSequencia(pecasRenderizadas + 1).map(indiceLinha => (
            <line
              key={`linha-v-${indiceLinha}`}
              className="debrum-cut-piece-line"
              x1={placaX + indiceLinha * larguraPeca}
              y1={placaY}
              x2={placaX + indiceLinha * larguraPeca}
              y2={placaY + alturaPlaca}
            />
          ))}

          <rect
            className="debrum-cut-highlight-strip"
            x={placaX}
            y={placaY}
            width={larguraPlaca}
            height={alturaTira}
          />
          {!isRibana && (
            <rect
              className="debrum-cut-highlight-piece"
              x={placaX}
              y={placaY}
              width={larguraPeca}
              height={alturaTira}
            />
          )}
        </svg>
      </div>

      <figcaption className="debrum-cut-caption">
        <span>
          {item.tiras_por_placa} tiras {isFioReto ? 'por fileira' : 'no total'}
        </span>
        {!isRibana && (
          <span>
            {pecasPorTira} {isFioReto ? 'fileiras' : 'peças por tira'}
          </span>
        )}
        <span>
          {isFioReto
            ? `${item.pecas_por_placa} tiras no total`
            : `${item.pecas_por_placa} peças por placa`}
        </span>
        <span>
          {isRibana
            ? 'Ribana tubular: tiras sem subdivisão por peça'
            : isFioReto
              ? 'Primeira tira e primeira fileira destacam as cotas técnicas'
              : 'Primeira tira e primeira peça destacam as cotas técnicas'}
        </span>
      </figcaption>

      {(deveCompactarTiras || deveCompactarPecas) && (
        <p className="debrum-cut-note">
          O desenho foi compactado para manter a leitura; os totais reais aparecem nas métricas.
        </p>
      )}

      <p className="debrum-cut-legend">
        {isFioReto
          ? 'As cotas externas mostram a largura do tecido, a largura da tira e o comprimento de cada tira; a margem de segurança de 0,10 m está incluída no comprimento a cortar.'
          : 'As cotas externas mostram as medidas reais da placa, do viés e do comprimento por peça; o retângulo interno mostra a ocupação proporcional do corte.'}
      </p>
    </figure>
  )
}