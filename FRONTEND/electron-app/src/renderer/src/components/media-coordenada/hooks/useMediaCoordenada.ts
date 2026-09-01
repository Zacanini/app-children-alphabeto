/**
 * Estado do wizard de Média Coordenada.
 *
 * Diferença estrutural para o módulo comum: aqui o estado é uma LISTA de
 * arquivos, e gramatura/modo de cálculo são ÚNICOS para o conjunto inteiro —
 * as referências vão dividir o mesmo rolo, então não faz sentido variar.
 * É justamente o que o wizard comum permite variar, e por isso os dois não
 * cabem confortavelmente na mesma tela.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'

import api from '../../../services/api.service'
import distribuicaoService from '../../../services/distribuicao.service'
import { RiscoPdfError, processarPdf } from '../../../services/risco-pdf.service'
import type {
  RiscoCorteMultiplosResponse,
  RiscoCorteResponse
} from '../../../contexts/RiscoCorteContext'
import type { CalculationMode } from '../../calculo-medio-peca/types'
import type { DebrumBlocoConfig } from '../../../types/debrum.types'
import {
  montarPayloadCalculo,
  montarPayloadCalculoMultiplos
} from '../../../utils/risco-calculo-payload'
import { agruparMedidasPorModelo, calcularTotalPecas } from '../../calculo-medio-peca/utils'
import {
  criarArquivoCoordenado,
  lerArquivoComoBase64,
  type ArquivoCoordenado,
  type PassoMediaCoordenada,
  type ReferenciaCalculada
} from '../types'

const MINIMO_REFERENCIAS = 2

/** Contrato do hook — segue o padrão `UseXReturn` do resto do projeto. */
interface UseMediaCoordenadaReturn {
  passo: PassoMediaCoordenada
  arquivos: ArquivoCoordenado[]
  arquivoAtivo: ArquivoCoordenado | null
  arquivoAtivoId: string | null
  totalPecasDoArquivoAtivo: number
  setArquivoAtivoId: (id: string | null) => void
  calculationMode: CalculationMode
  setCalculationMode: (modo: CalculationMode) => void
  gramaturaInput: string
  setGramaturaInput: (valor: string) => void
  isLengthMode: boolean
  nomeConjunto: string
  setNomeConjunto: (nome: string) => void
  referencias: ReferenciaCalculada[]
  conjuntoId: number | null
  isCalculando: boolean
  erro: string
  setErro: (msg: string) => void
  sucesso: string
  adicionarArquivos: (lista: FileList | File[]) => Promise<void>
  removerArquivo: (id: string) => void
  alternarPaginaExcluida: (id: string, pagina: number) => void
  restaurarPaginas: (id: string) => void
  alterarDebruns: (id: string, debruns: DebrumBlocoConfig[]) => void
  calcularConjunto: () => Promise<void>
  avancar: () => void
  voltar: () => void
  reiniciar: () => void
}

export function useMediaCoordenada(): UseMediaCoordenadaReturn {
  const [passo, setPasso] = useState<PassoMediaCoordenada>('arquivos')
  const [arquivos, setArquivos] = useState<ArquivoCoordenado[]>([])
  const [arquivoAtivoId, setArquivoAtivoId] = useState<string | null>(null)

  const [calculationMode, setCalculationMode] = useState<CalculationMode>('weight')
  const [gramaturaInput, setGramaturaInput] = useState('')
  const [nomeConjunto, setNomeConjunto] = useState('')

  const [referencias, setReferencias] = useState<ReferenciaCalculada[]>([])
  const [conjuntoId, setConjuntoId] = useState<number | null>(null)

  const [isCalculando, setIsCalculando] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')

  const isLengthMode = calculationMode === 'length'

  useEffect(() => {
    if (!arquivoAtivoId && arquivos.length > 0) setArquivoAtivoId(arquivos[0].id)
    if (arquivoAtivoId && !arquivos.some((a) => a.id === arquivoAtivoId)) {
      setArquivoAtivoId(arquivos[0]?.id ?? null)
    }
  }, [arquivos, arquivoAtivoId])

  useEffect(() => {
    if (!sucesso) return undefined
    const timer = setTimeout(() => setSucesso(''), 5000)
    return () => clearTimeout(timer)
  }, [sucesso])

  const atualizarArquivo = useCallback((id: string, patch: Partial<ArquivoCoordenado>): void => {
    setArquivos((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)))
  }, [])

  // ------------------------------------------------------------------
  // Etapa 1 — vários arquivos de uma vez
  // ------------------------------------------------------------------

  const adicionarArquivos = useCallback(
    async (lista: FileList | File[]): Promise<void> => {
      const todos = Array.from(lista)
      const pdfs = todos.filter((f) => f.type === 'application/pdf')
      const rejeitados = todos.length - pdfs.length

      setErro(rejeitados > 0 ? `${rejeitados} arquivo(s) ignorado(s): apenas PDF é aceito` : '')
      if (pdfs.length === 0) return

      const novos = pdfs.map(criarArquivoCoordenado)
      setArquivos((prev) => [...prev, ...novos])

      // Inspeciona todos em paralelo — cada card resolve por conta própria.
      await Promise.all(
        novos.map(async (arquivo) => {
          try {
            // Processa de uma vez (em vez de só inspecionar): assim a etapa de
            // revisão já mostra as medidas lidas e o preview do viés consegue
            // usar o total de peças do risco. O cálculo final reprocessa com as
            // páginas descartadas, então isto aqui é só para exibir.
            const [processado, base64] = await Promise.all([
              processarPdf(arquivo.file),
              lerArquivoComoBase64(arquivo.file)
            ])
            atualizarArquivo(arquivo.id, {
              status: 'pronto',
              totalPaginasOriginal: processado.totalPaginasOriginal,
              medidas: processado.medidas,
              modelosInfo: processado.modelosInfo,
              pdfBase64: processado.pdfBase64Efetivo ?? base64
            })
          } catch (e) {
            atualizarArquivo(arquivo.id, {
              status: 'erro',
              erro: e instanceof RiscoPdfError ? e.message : 'Erro ao ler o PDF'
            })
          }
        })
      )
    },
    [atualizarArquivo]
  )

  const removerArquivo = useCallback((id: string): void => {
    setArquivos((prev) => prev.filter((a) => a.id !== id))
    setErro('')
  }, [])

  // ------------------------------------------------------------------
  // Etapa 2 — ajustes por referência
  // ------------------------------------------------------------------

  const alternarPaginaExcluida = useCallback((id: string, pagina: number): void => {
    setArquivos((prev) =>
      prev.map((arquivo) => {
        if (arquivo.id !== id) return arquivo

        const jaExcluida = arquivo.paginasExcluidas.includes(pagina)
        const proximas = jaExcluida
          ? arquivo.paginasExcluidas.filter((p) => p !== pagina)
          : [...arquivo.paginasExcluidas, pagina].sort((a, b) => a - b)

        // Precisa sobrar ao menos uma página, senão não há o que calcular.
        if (proximas.length >= arquivo.totalPaginasOriginal) {
          setErro(`"${arquivo.nome}": ao menos uma página precisa permanecer`)
          return arquivo
        }

        setErro('')
        return { ...arquivo, paginasExcluidas: proximas }
      })
    )
  }, [])

  const restaurarPaginas = useCallback(
    (id: string): void => atualizarArquivo(id, { paginasExcluidas: [] }),
    [atualizarArquivo]
  )

  const alterarDebruns = useCallback(
    (id: string, debruns: DebrumBlocoConfig[]): void => atualizarArquivo(id, { debruns }),
    [atualizarArquivo]
  )

  // ------------------------------------------------------------------
  // Etapa 3 — calcular todas e criar o conjunto
  // ------------------------------------------------------------------

  const gramatura = useMemo(() => parseFloat(gramaturaInput) || 0, [gramaturaInput])

  const calcularConjunto = useCallback(async (): Promise<void> => {
    setErro('')

    if (arquivos.length < MINIMO_REFERENCIAS) {
      setErro(`Um conjunto precisa de pelo menos ${MINIMO_REFERENCIAS} referências`)
      return
    }
    if (!nomeConjunto.trim()) {
      setErro('Dê um nome ao conjunto')
      return
    }
    if (!isLengthMode && gramatura <= 0) {
      setErro('Informe a gramatura do tecido')
      return
    }

    setIsCalculando(true)

    try {
      const calculadas: ReferenciaCalculada[] = []
      const unidadeMedia = isLengthMode ? 'm/peça' : 'g/peça'

      for (const arquivo of arquivos) {
        atualizarArquivo(arquivo.id, { status: 'processando' })

        const processado = await processarPdf(arquivo.file, arquivo.paginasExcluidas)
        const base = {
          nomeArquivo: arquivo.nome.replace(/\.pdf$/i, ''),
          calculationMode,
          gramatura,
          pdfBase64: processado.pdfBase64Efetivo ?? arquivo.pdfBase64,
          debruns: arquivo.debruns,
          auditoria: {
            paginasExcluidas: arquivo.paginasExcluidas,
            paginasOriginaisMantidas: processado.paginasOriginaisMantidas,
            totalPaginasOriginal: arquivo.totalPaginasOriginal
          }
        }

        if (processado.modelosInfo?.tem_multiplos_modelos) {
          // Cada modelo do PDF vira uma referência independente do conjunto.
          const grupos = agruparMedidasPorModelo(processado.medidas, processado.modelosInfo)
          const { data } = await api.post<RiscoCorteMultiplosResponse>(
            '/api/riscos-corte/calcular-multiplos',
            montarPayloadCalculoMultiplos({ ...base, modelosAgrupados: grupos })
          )
          data.resultados.forEach((item) =>
            calculadas.push({
              riskCutId: item.id,
              nomeArquivo: item.nome_arquivo_completo,
              mediaPorPeca: item.peso_medio_gramas_peca,
              unidadeMedia,
              totalPecas: item.quantidade_total_pecas
            })
          )
        } else {
          const { data } = await api.post<RiscoCorteResponse>(
            '/api/riscos-corte/calcular',
            montarPayloadCalculo({ ...base, medidas: processado.medidas })
          )
          calculadas.push({
            riskCutId: data.id,
            nomeArquivo: data.nome_arquivo,
            mediaPorPeca: data.peso_medio_gramas_peca,
            unidadeMedia,
            totalPecas: data.quantidade_total_pecas
          })
        }

        atualizarArquivo(arquivo.id, {
          status: 'pronto',
          medidas: processado.medidas,
          modelosInfo: processado.modelosInfo
        })
      }

      if (calculadas.length < MINIMO_REFERENCIAS) {
        throw new Error(
          `O conjunto ficou com ${calculadas.length} referência(s); o mínimo é ${MINIMO_REFERENCIAS}`
        )
      }

      const conjunto = await distribuicaoService.criarConjunto({
        nome: nomeConjunto.trim(),
        risk_cut_ids: calculadas.map((r) => r.riskCutId)
      })

      setReferencias(calculadas)
      setConjuntoId(conjunto.id)
      setSucesso(
        `Conjunto "${conjunto.nome}" salvo com ${conjunto.quantidade_referencias} referências.`
      )
      setPasso('resultado')
    } catch (e) {
      setArquivos((prev) =>
        prev.map((a) => (a.status === 'processando' ? { ...a, status: 'pronto' } : a))
      )
      setErro(e instanceof Error ? e.message : 'Erro ao calcular o conjunto')
    } finally {
      setIsCalculando(false)
    }
  }, [arquivos, atualizarArquivo, calculationMode, gramatura, isLengthMode, nomeConjunto])

  // ------------------------------------------------------------------
  // Navegação
  // ------------------------------------------------------------------

  const avancar = useCallback((): void => {
    setErro('')

    if (passo === 'arquivos') {
      if (arquivos.length < MINIMO_REFERENCIAS) {
        setErro(`Envie pelo menos ${MINIMO_REFERENCIAS} PDFs para montar um conjunto`)
        return
      }
      if (arquivos.some((a) => a.status === 'erro')) {
        setErro('Remova os arquivos com erro antes de continuar')
        return
      }
      if (arquivos.some((a) => a.status === 'inspecionando')) {
        setErro('Aguarde a leitura de todos os PDFs')
        return
      }
      setPasso('conjunto')
    }
  }, [passo, arquivos])

  const voltar = useCallback((): void => {
    setErro('')
    if (passo === 'conjunto') setPasso('arquivos')
    else if (passo === 'resultado') setPasso('conjunto')
  }, [passo])

  const reiniciar = useCallback((): void => {
    setPasso('arquivos')
    setArquivos([])
    setArquivoAtivoId(null)
    setGramaturaInput('')
    setNomeConjunto('')
    setReferencias([])
    setConjuntoId(null)
    setErro('')
  }, [])

  const arquivoAtivo = arquivos.find((a) => a.id === arquivoAtivoId) ?? null
  const totalPecasDoArquivoAtivo = arquivoAtivo ? calcularTotalPecas(arquivoAtivo.medidas) : 0

  return {
    passo,
    arquivos,
    arquivoAtivo,
    arquivoAtivoId,
    totalPecasDoArquivoAtivo,
    setArquivoAtivoId,
    calculationMode,
    setCalculationMode,
    gramaturaInput,
    setGramaturaInput,
    isLengthMode,
    nomeConjunto,
    setNomeConjunto,
    referencias,
    conjuntoId,
    isCalculando,
    erro,
    setErro,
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
  }
}
