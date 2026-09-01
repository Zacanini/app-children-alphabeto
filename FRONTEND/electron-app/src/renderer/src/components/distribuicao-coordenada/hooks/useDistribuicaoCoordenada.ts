/**
 * Estado do wizard de Distribuição Coordenada.
 *
 * Eixos invertidos em relação à distribuição normal: aqui é
 * N referências x 1 bloco de material (a normal é 1 risco x N blocos).
 * Por isso o estado é local em vez de reusar o DistribuicaoContext — encaixar
 * os dois modelos no mesmo contexto pioraria os dois.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'

import distribuicaoService from '../../../services/distribuicao.service'
import type {
  ConjuntoCoordenado,
  DistribuicaoCoordenadaResponse,
  RiscoDetalhadoHistorico,
} from '../../../types/distribuicao.types'
import {
  calcularTaraMeiaMalhaPorRolo,
  calcularTaraPorRolo,
  obterVariantesResultado,
  ordenarTamanhos,
} from '../../distribuicao/utils'

export type PassoCoordenada = 'selecao-conjunto' | 'entrada-dados' | 'resultado'

/** Grade digitada por referência: { risco_corte_id: { tamanho: valor } } */
export type GradesPorReferencia = Record<number, Record<string, string>>

/** Só o que esta tela lê do detalhe do risco, para descobrir os tamanhos. */
interface MedidaDoRisco {
  grades?: Array<{ tamanho?: string | number }>
  T?: string | number
}

/** Contrato do hook — segue o padrão `UseXReturn` do resto do projeto. */
interface UseDistribuicaoCoordenadaReturn {
  passo: PassoCoordenada
  conjuntos: ConjuntoCoordenado[]
  conjuntoSelecionado: ConjuntoCoordenado | null
  tamanhosPorReferencia: Record<number, string[]>
  materialDisponivel: string
  setMaterialDisponivel: (valor: string) => void
  quantidadeRolos: string
  setQuantidadeRolos: (valor: string) => void
  grades: GradesPorReferencia
  resultado: DistribuicaoCoordenadaResponse | null
  referenciaAtiva: number | null
  setReferenciaAtiva: (id: number | null) => void
  isCarregando: boolean
  isCalculando: boolean
  isSalvando: boolean
  erro: string
  setErro: (msg: string) => void
  sucesso: string
  setSucesso: (msg: string) => void
  isLengthMode: boolean
  resourceUnit: string
  taraPorRolo: number
  taraTotal: number
  materialLiquido: number
  carregarConjuntos: () => Promise<void>
  selecionarConjunto: (conjunto: ConjuntoCoordenado | null) => Promise<void>
  alterarGrade: (riscoId: number, tamanho: string, valor: string) => void
  totalPecasDaReferencia: (riscoId: number) => number
  totalPecasDoConjunto: number
  avancarParaGrades: () => void
  voltar: () => void
  calcular: () => Promise<void>
  salvarNoHistorico: () => Promise<void>
  reiniciar: () => void
}

export function useDistribuicaoCoordenada(): UseDistribuicaoCoordenadaReturn {
  const [passo, setPasso] = useState<PassoCoordenada>('selecao-conjunto')

  const [conjuntos, setConjuntos] = useState<ConjuntoCoordenado[]>([])
  const [conjuntoSelecionado, setConjuntoSelecionado] = useState<ConjuntoCoordenado | null>(null)
  const [tamanhosPorReferencia, setTamanhosPorReferencia] = useState<Record<number, string[]>>({})

  const [materialDisponivel, setMaterialDisponivel] = useState('')
  const [quantidadeRolos, setQuantidadeRolos] = useState('')
  const [grades, setGrades] = useState<GradesPorReferencia>({})

  const [resultado, setResultado] = useState<DistribuicaoCoordenadaResponse | null>(null)
  const [referenciaAtiva, setReferenciaAtiva] = useState<number | null>(null)

  const [isCarregando, setIsCarregando] = useState(false)
  const [isCalculando, setIsCalculando] = useState(false)
  const [isSalvando, setIsSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [sucesso, setSucesso] = useState('')

  // ------------------------------------------------------------------
  // Carregamento
  // ------------------------------------------------------------------

  const carregarConjuntos = useCallback(async (): Promise<void> => {
    setIsCarregando(true)
    setErro('')
    try {
      setConjuntos(await distribuicaoService.listarConjuntos())
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao carregar conjuntos coordenados')
    } finally {
      setIsCarregando(false)
    }
  }, [])

  useEffect(() => {
    void carregarConjuntos()
  }, [carregarConjuntos])

  useEffect(() => {
    if (sucesso) {
      const timer = setTimeout(() => setSucesso(''), 5000)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [sucesso])

  /**
   * Carrega os tamanhos de cada referência do conjunto e prepara as grades
   * vazias. Cada referência tem a grade DELA — os tamanhos podem diferir.
   */
  const selecionarConjunto = useCallback(async (conjunto: ConjuntoCoordenado | null): Promise<void> => {
    setConjuntoSelecionado(conjunto)
    setErro('')

    // Limpar a seleção volta o campo ao estado inicial, como no seletor de risco.
    if (!conjunto) {
      setTamanhosPorReferencia({})
      setGrades({})
      return
    }

    setIsCarregando(true)

    try {
      const tamanhos: Record<number, string[]> = {}
      const gradesIniciais: GradesPorReferencia = {}

      for (const referencia of conjunto.referencias) {
        const detalhes = await distribuicaoService.buscarRiscoCorteDetalhes(referencia.risk_cut_id)
        const encontrados = new Set<string>()

        const medidas: MedidaDoRisco[] = detalhes.medidas_por_pagina ?? []
        medidas.forEach((medida) => {
          if (Array.isArray(medida.grades) && medida.grades.length > 0) {
            medida.grades.forEach((grade) => {
              if (grade.tamanho) encontrados.add(String(grade.tamanho))
            })
          } else if (medida.T) {
            encontrados.add(String(medida.T))
          }
        })

        const ordenados = ordenarTamanhos([...encontrados])
        tamanhos[referencia.risk_cut_id] = ordenados
        gradesIniciais[referencia.risk_cut_id] = Object.fromEntries(
          ordenados.map((tamanho) => [tamanho, ''])
        )
      }

      setTamanhosPorReferencia(tamanhos)
      setGrades(gradesIniciais)
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao carregar as referencias do conjunto')
      setConjuntoSelecionado(null)
    } finally {
      setIsCarregando(false)
    }
  }, [])

  // ------------------------------------------------------------------
  // Tara — descontada UMA VEZ, porque o conjunto tem um bloco de material só
  // ------------------------------------------------------------------

  const isLengthMode = conjuntoSelecionado?.calculation_mode === 'length'
  const resourceUnit = isLengthMode ? 'm' : 'kg'

  const taraPorRolo = useMemo(() => {
    if (!conjuntoSelecionado) return 0
    if (isLengthMode) return calcularTaraMeiaMalhaPorRolo()
    return conjuntoSelecionado.gramatura_metro
      ? calcularTaraPorRolo(conjuntoSelecionado.gramatura_metro)
      : 0
  }, [conjuntoSelecionado, isLengthMode])

  const taraTotal = useMemo(
    () => (parseInt(quantidadeRolos || '0') || 0) * taraPorRolo,
    [quantidadeRolos, taraPorRolo]
  )

  const materialLiquido = useMemo(
    () => (parseFloat(materialDisponivel) || 0) - taraTotal,
    [materialDisponivel, taraTotal]
  )

  // ------------------------------------------------------------------
  // Edição das grades
  // ------------------------------------------------------------------

  const alterarGrade = useCallback(
    (riscoId: number, tamanho: string, valor: string): void => {
      if (valor !== '' && !/^\d+$/.test(valor)) return
      setGrades((prev) => ({
        ...prev,
        [riscoId]: { ...prev[riscoId], [tamanho]: valor },
      }))
      setErro('')
    },
    []
  )

  const totalPecasDaReferencia = useCallback(
    (riscoId: number): number =>
      Object.values(grades[riscoId] ?? {}).reduce((soma, qtd) => soma + (parseInt(qtd) || 0), 0),
    [grades]
  )

  const totalPecasDoConjunto = useMemo(
    () =>
      Object.keys(grades).reduce(
        (soma, riscoId) => soma + totalPecasDaReferencia(Number(riscoId)),
        0
      ),
    [grades, totalPecasDaReferencia]
  )

  // ------------------------------------------------------------------
  // Navegação
  // ------------------------------------------------------------------

  const avancarParaGrades = useCallback((): void => {
    setErro('')

    if (!conjuntoSelecionado) {
      setErro('Selecione um conjunto coordenado')
      return
    }
    const material = parseFloat(materialDisponivel)
    if (Number.isNaN(material) || material <= 0) {
      setErro(`Informe a quantidade de ${resourceUnit} disponivel`)
      return
    }
    if (materialLiquido <= 0) {
      setErro(`Material disponivel apos a tara deve ser maior que zero`)
      return
    }

    setPasso('entrada-dados')
  }, [conjuntoSelecionado, materialDisponivel, materialLiquido, resourceUnit])

  const voltar = useCallback((): void => {
    setErro('')
    if (passo === 'entrada-dados') setPasso('selecao-conjunto')
    else if (passo === 'resultado') setPasso('entrada-dados')
  }, [passo])

  const calcular = useCallback(async (): Promise<void> => {
    if (!conjuntoSelecionado) return
    setErro('')

    const semGrade = conjuntoSelecionado.referencias.find(
      (referencia) => totalPecasDaReferencia(referencia.risk_cut_id) <= 0
    )
    if (semGrade) {
      setErro(`Informe a grade de "${semGrade.nome_arquivo}"`)
      return
    }

    setIsCalculando(true)
    try {
      const demandas: Record<number, Record<string, number>> = {}
      for (const referencia of conjuntoSelecionado.referencias) {
        const grade = grades[referencia.risk_cut_id] ?? {}
        const numerica: Record<string, number> = {}
        Object.entries(grade).forEach(([tamanho, valor]) => {
          const quantidade = parseInt(valor) || 0
          if (quantidade > 0) numerica[tamanho] = quantidade
        })
        demandas[referencia.risk_cut_id] = numerica
      }

      const resposta = await distribuicaoService.calcularCoordenada({
        risk_cut_set_id: conjuntoSelecionado.id,
        kg_disponivel: materialLiquido,
        demandas,
      })

      setResultado(resposta)
      setReferenciaAtiva(resposta.referencias[0]?.risco_corte_id ?? null)
      setPasso('resultado')
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao calcular distribuicao coordenada')
    } finally {
      setIsCalculando(false)
    }
  }, [conjuntoSelecionado, grades, materialLiquido, totalPecasDaReferencia])

  /**
   * Salva as N execuções do conjunto no histórico.
   *
   * Uma execução por referência, todas com o mesmo `group_id` (para o histórico
   * agrupar) e o mesmo `risk_cut_set_id` (para saber que é um coordenado).
   *
   * `percentual_utilizacao` vai NULL de propósito: no ramo em que tudo coube,
   * cada referência foi calculada contra o material TOTAL, então o percentual
   * dela isolada não significa nada e distorceria a média do dashboard. O
   * aproveitamento que vale é o do conjunto. É o mesmo motivo pelo qual a
   * produção à vontade também grava NULL aqui.
   */
  const salvarNoHistorico = useCallback(async (): Promise<void> => {
    if (!resultado || !conjuntoSelecionado) return
    setIsSalvando(true)
    setErro('')

    try {
      const groupId = crypto.randomUUID()

      for (const referencia of resultado.referencias) {
        const dados = referencia.resultado

        const riscosDetalhados: RiscoDetalhadoHistorico[] = dados.riscos_utilizados.map(
          (risco) => ({
            numero_pagina: risco.numero_pagina,
            quantidade_chapas: risco.quantidade_chapas,
            tamanhos_str: Object.entries(risco.tamanhos_na_pagina)
              .map(([t, q]) => `${t} (${q}x)`)
              .join(', '),
            producao_str: Object.entries(risco.distribuicao_produzida)
              .map(([t, q]) => `${t}: ${q}`)
              .join(', '),
            kg_utilizado: risco.kg_utilizado,
            gramatura_real: risco.gramatura_real,
            calculation_mode: risco.calculation_mode ?? resultado.calculation_mode,
            resource_unit: risco.resource_unit ?? resultado.resource_unit,
            eh_distribuicao_dupla: risco.eh_distribuicao_dupla,
          })
        )

        await distribuicaoService.salvarHistorico({
          calculation_mode: resultado.calculation_mode,
          resource_unit: resultado.resource_unit,
          average_unit: resultado.average_unit,
          risco_corte_id: referencia.risco_corte_id,
          nome_arquivo_risco: referencia.nome_risco,
          // A fatia que coube a esta referencia e o "disponivel" dela.
          kg_disponivel_inicial: referencia.fatia_recebida,
          perda_tecido: 0,
          kg_ajustado: referencia.fatia_recebida,
          kg_gasto: dados.kg_gasto,
          kg_sobrando: Math.max(0, referencia.fatia_recebida - dados.kg_gasto),
          total_chapas: dados.total_chapas,
          viabilidade: referencia.fechou_grade,
          percentual_utilizacao: null,
          recurso_ilimitado: false,
          demanda_tamanhos: dados.demanda_original,
          producao_tamanhos: dados.distribuicao_final,
          producao_plano_corte_tamanhos: dados.producao_plano_corte,
          riscos_detalhados: riscosDetalhados,
          metodo_calculo: dados.metodo_calculo,
          consumo_total_real: dados.consumo_total_real,
          media_real_gramatura: dados.media_real_gramatura,
          tem_pagina_dupla: dados.tem_pagina_dupla,
          selected_strategy: 'base_only',
          has_surplus_variant: false,
          variantes: obterVariantesResultado(dados),
          consolidado_final: null,
          fabric_name: conjuntoSelecionado.nome,
          group_id: groupId,
          risk_cut_set_id: conjuntoSelecionado.id,
        })
      }

      setSucesso(
        `✅ Conjunto "${conjuntoSelecionado.nome}" salvo com ` +
          `${resultado.referencias.length} referências no histórico.`
      )
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Erro ao salvar no histórico')
    } finally {
      setIsSalvando(false)
    }
  }, [conjuntoSelecionado, resultado])

  const reiniciar = useCallback((): void => {
    setPasso('selecao-conjunto')
    setConjuntoSelecionado(null)
    setTamanhosPorReferencia({})
    setMaterialDisponivel('')
    setQuantidadeRolos('')
    setGrades({})
    setResultado(null)
    setReferenciaAtiva(null)
    setErro('')
  }, [])

  return {
    passo,
    conjuntos,
    conjuntoSelecionado,
    tamanhosPorReferencia,
    materialDisponivel,
    setMaterialDisponivel,
    quantidadeRolos,
    setQuantidadeRolos,
    grades,
    resultado,
    referenciaAtiva,
    setReferenciaAtiva,
    isCarregando,
    isCalculando,
    isSalvando,
    erro,
    setErro,
    sucesso,
    setSucesso,
    isLengthMode,
    resourceUnit,
    taraPorRolo,
    taraTotal,
    materialLiquido,
    carregarConjuntos,
    selecionarConjunto,
    alterarGrade,
    totalPecasDaReferencia,
    totalPecasDoConjunto,
    avancarParaGrades,
    voltar,
    calcular,
    salvarNoHistorico,
    reiniciar,
  }
}
