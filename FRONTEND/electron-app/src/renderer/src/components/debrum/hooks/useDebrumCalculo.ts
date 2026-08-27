import {
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type RefObject,
} from 'react'
import distribuicaoService from '../../../services/distribuicao.service'
import { debrumService } from '../../../services/debrum.service'
import { arredondarPlacasMeia } from '../../../utils/placas'
import type { DebrumInput, DebrumResultado, DebrumRunResponse } from '../../../types/debrum.types'
import type {
  DistribuicaoHistoricoResponse,
  DistribuicaoHistoricoListItem,
  RiscoCorteOption,
} from '../../../types/distribuicao.types'
import { quebrarNomeRisco } from '../../distribuicao/utils'

export const ALTURA_PLACA_PADRAO_M = '1.15'
const ALTURA_PLACA_REAL_CONSUMO_M = 1.35 // Aberto
const ALTURA_PLACA_REAL_CONSUMO_RIBANA_M = 1.30 // Ribana
const DIVISAO_OPERACIONAL_TOLERANCIA = 1e-9
// Validado com Felipe/Alphabeto: metragem_total_m = placas_para_consumo × 2 + 3.
const METRAGEM_VIES_POR_PLACA_M = 2
const METRAGEM_VIES_MARGEM_FIXA_M = 3
// Fio reto: margem somada ao comprimento a cortar (absorve erro de corte sem
// perder uma fileira). Não produz tiras, então fica fora do valor por peça.
export const FIO_RETO_MARGEM_SEGURANCA_M = 0.1
/** Largura de tecido mais comum; ponto de partida editável no fio reto. */
export const LARGURA_TECIDO_PADRAO_M = '1.60'

const resolverAlturaRealConsumoPadrao = (tipoDebrum: string): number =>
  tipoDebrum === 'ribana' ? ALTURA_PLACA_REAL_CONSUMO_RIBANA_M : ALTURA_PLACA_REAL_CONSUMO_M

const EMPTY_INPUT: DebrumInput = {
  tipoDebrum: 'aberto',
  alturaPlacaM: ALTURA_PLACA_PADRAO_M,
  larguraPlacaM: '',
  larguraViesM: '',
  comprimentoViesPecaM: '',
  totalPecas: '',
  gramaturaLinearGM: '',
  riskCutId: '',
  distributionRunId: '',
  observacoes: '',
}

function normalizarNumero(valor: string): string {
  return valor.trim().replace(',', '.')
}

function parseDecimal(valor: string): number | null {
  const normalizado = normalizarNumero(valor)
  if (!normalizado) return null

  const numero = Number(normalizado)
  return Number.isFinite(numero) ? numero : null
}

function parseMetro(valor: string, casasDecimaisSemSeparador: number): number | null {
  const normalizado = normalizarNumero(valor)
  if (!normalizado) return null

  if (normalizado.includes('.')) {
    return parseDecimal(valor)
  }

  if (!/^\d+$/.test(normalizado)) {
    return null
  }

  const inteiro = Number(normalizado)
  if (!Number.isFinite(inteiro)) return null

  return inteiro / 10 ** casasDecimaisSemSeparador
}

function parseInteiroPositivo(valor: string): number | null {
  const normalizado = valor.trim()
  if (!normalizado) return null

  const numero = Number(normalizado)
  if (!Number.isInteger(numero) || numero <= 0) return null

  return numero
}

function arredondarOperacional(valor: number): number {
  return Number(valor.toFixed(2))
}

function normalizarGramaturaLinearGm(valor: number | null): number | null {
  if (valor === null || valor <= 0) return null
  return valor < 10 ? arredondarOperacional(valor * 1000) : valor
}

function floorDivisaoOperacional(dividendo: number, divisor: number): number {
  const quociente = dividendo / divisor
  const quocienteArredondado = Math.round(quociente)

  if (Math.abs(quociente - quocienteArredondado) <= DIVISAO_OPERACIONAL_TOLERANCIA) {
    return quocienteArredondado
  }

  return Math.floor(quociente)
}

function somarQuantidades(producao?: Record<string, number> | null): number | null {
  if (!producao) return null

  const valores = Object.values(producao).filter(valor => Number.isFinite(valor))
  if (valores.length === 0) return null

  return valores.reduce((total, valor) => total + valor, 0)
}

function obterTotalProducaoRealDistribuicao(
  detalhe: DistribuicaoHistoricoResponse
): number | null {
  const totalConsolidado = somarQuantidades(detalhe.consolidado_final?.producao_plano_corte_total)
  if (totalConsolidado !== null && totalConsolidado > 0) return totalConsolidado

  if (detalhe.variantes?.length) {
    if (detalhe.selected_strategy === 'base_plus_surplus') {
      const totalVariantes = detalhe.variantes.reduce((total, variante) => {
        return total + (somarQuantidades(variante.producao_plano_corte) ?? 0)
      }, 0)
      if (totalVariantes > 0) return totalVariantes
    }

    const varianteBase = detalhe.variantes.find(variante => variante.variant_kind === 'base') ?? detalhe.variantes[0]
    return (
      somarQuantidades(varianteBase.producao_plano_corte) ??
      somarQuantidades(varianteBase.distribuicao_final)
    )
  }

  return (
    somarQuantidades(detalhe.producao_plano_corte_tamanhos) ??
    somarQuantidades(detalhe.producao_tamanhos)
  )
}

function useDismissablePicker(
  isOpen: boolean,
  setIsOpen: (open: boolean) => void,
  pickerRef: RefObject<HTMLDivElement | null>
): void {
  useEffect(() => {
    if (!isOpen) return undefined

    const handlePointerDown = (event: MouseEvent): void => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }

    const handleEscape = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleEscape)

    return (): void => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isOpen, pickerRef, setIsOpen])
}

/** Executa o cálculo de debrum em tempo real no client-side. */
function calcularLocal(input: DebrumInput): DebrumResultado | null {
  const altura = parseDecimal(input.alturaPlacaM)
  const largura = parseMetro(input.larguraPlacaM, 2)
  const larguraVies = parseMetro(input.larguraViesM, 3)
  const comprVies = parseMetro(input.comprimentoViesPecaM, 2)
  const totalPecas = parseInteiroPositivo(input.totalPecas)

  const temAlgumCampoVariavelPreenchido = [
    input.larguraPlacaM,
    input.larguraViesM,
    input.comprimentoViesPecaM,
    input.totalPecas,
    input.gramaturaLinearGM,
  ].some(valor => valor.trim() !== '')

  if (!temAlgumCampoVariavelPreenchido || altura === null || altura <= 0) {
    return null
  }

  const isRibana = input.tipoDebrum === 'ribana'
  const isVies = input.tipoDebrum === 'vies'
  const isFioReto = input.tipoDebrum === 'fio_reto'

  // Fio reto inverte a premissa dos outros tipos: o divisor é a largura do
  // tecido (`altura`) e o comprimento a cortar não é entrada — sai da demanda.
  //   tiras/fileira = floor(largura_tecido / largura_tira)   1,60/0,032 = 50
  //   fileiras      = ceil(total / tiras_por_fileira)        ceil(150/50) = 3
  //   comprimento   = fileiras × comprimento_tira + 0,10     1,50 + 0,10
  if (isFioReto) {
    const tirasPorFileira =
      larguraVies !== null && larguraVies > 0
        ? floorDivisaoOperacional(altura, larguraVies)
        : null
    const fileiras =
      tirasPorFileira !== null && tirasPorFileira > 0 && totalPecas !== null
        ? Math.ceil(totalPecas / tirasPorFileira)
        : null
    const totalTiras =
      tirasPorFileira !== null && tirasPorFileira > 0 && fileiras !== null
        ? tirasPorFileira * fileiras
        : null
    const comprimentoUtilM =
      fileiras !== null && comprVies !== null && comprVies > 0
        ? arredondarOperacional(fileiras * comprVies)
        : null
    const comprimentoPlacaM =
      comprimentoUtilM !== null
        ? arredondarOperacional(comprimentoUtilM + FIO_RETO_MARGEM_SEGURANCA_M)
        : null
    // Valor técnico: quanto de tecido cada peça consome no comprimento.
    // Não depende do lote e não inclui a margem de segurança.
    const metragemPorPecaFioRetoM =
      comprVies !== null && comprVies > 0 && tirasPorFileira !== null && tirasPorFileira > 0
        ? Number((comprVies / tirasPorFileira).toFixed(4))
        : null

    return {
      tipoDebrum: input.tipoDebrum,
      alturaPlacaRealM: altura,
      tirasPorPlaca: tirasPorFileira,
      pecasPorTira: fileiras,
      pecasPorPlaca: totalTiras,
      // Corte contínuo: uma peça de tecido só, sem regra da meia placa.
      placasNecessarias: totalTiras !== null ? 1 : null,
      placasParaConsumo: totalTiras !== null ? 1 : null,
      pecasProduzidasExatas: totalTiras,
      pecasProduzidasSugeridas: totalTiras,
      gramaturaLinearGM: null,
      pesoPlacaRealG: null,
      pesoUnitarioTecnicoG: null,
      pesoTotalPlacasG: null,
      gramaturaPorPecaG: null,
      metragemTotalM: comprimentoPlacaM,
      metragemPorPecaM: metragemPorPecaFioRetoM,
      comprimentoUtilM,
      comprimentoPlacaM,
    }
  }

  // Ribana (tubular sem costura): tiras com floor, sem peças por tira, produto truncado.
  // Aberto e Viés: floor em cada fator (corte discreto de tiras e peças).
  // No Viés, larguraPlacaM carrega o comprimento da placa enviesada.
  const tirasPorPlaca = larguraVies !== null && larguraVies > 0
    ? (isRibana ? Math.floor(altura / larguraVies) : floorDivisaoOperacional(altura, larguraVies))
    : null
  const pecasPorTira = isRibana
    ? null
    : largura !== null && largura > 0 && comprVies !== null && comprVies > 0
      ? floorDivisaoOperacional(largura, comprVies)
      : null
  const pecasPorPlaca = isRibana
    ? tirasPorPlaca !== null && largura !== null && largura > 0 && comprVies !== null && comprVies > 0
      ? Math.floor((tirasPorPlaca * largura) / comprVies)
      : null
    : tirasPorPlaca !== null && pecasPorTira !== null
      ? tirasPorPlaca * pecasPorTira
      : null
  const placasNecessarias = totalPecas !== null && pecasPorPlaca !== null && pecasPorPlaca > 0
    ? totalPecas / pecasPorPlaca
    : null
  const placasParaConsumo = placasNecessarias !== null ? arredondarPlacasMeia(placasNecessarias) : null
  const pecasProduzidasExatas = placasNecessarias !== null && pecasPorPlaca !== null
    ? arredondarOperacional(arredondarOperacional(placasNecessarias) * pecasPorPlaca)
    : null
  const pecasProduzidasSugeridas = placasParaConsumo !== null && pecasPorPlaca !== null
    ? Math.floor(placasParaConsumo * pecasPorPlaca + DIVISAO_OPERACIONAL_TOLERANCIA)
    : null

  // Viés não tem altura real de consumo nem peso: a altura real é a própria
  // altura operacional e a gramatura é ignorada.
  const alturaRealConsumoM = isVies ? altura : resolverAlturaRealConsumoPadrao(input.tipoDebrum)
  const gramaturaLinearGM = isVies
    ? null
    : normalizarGramaturaLinearGm(parseDecimal(input.gramaturaLinearGM))
  const pesoPlacaRealG = gramaturaLinearGM !== null
    ? arredondarOperacional(alturaRealConsumoM * gramaturaLinearGM)
    : null
  const pesoUnitarioTecnicoG = pesoPlacaRealG !== null && pecasPorPlaca !== null && pecasPorPlaca > 0
    ? arredondarOperacional(pesoPlacaRealG / pecasPorPlaca)
    : null
  const pesoTotalPlacasG =
    pesoPlacaRealG !== null && placasParaConsumo !== null
      ? arredondarOperacional(placasParaConsumo * pesoPlacaRealG)
      : null
  const gramaturaPorPecaG =
    pesoTotalPlacasG !== null && totalPecas !== null
      ? arredondarOperacional(pesoTotalPlacasG / totalPecas)
      : null

  const metragemTotalM =
    isVies && placasParaConsumo !== null
      ? arredondarOperacional(placasParaConsumo * METRAGEM_VIES_POR_PLACA_M + METRAGEM_VIES_MARGEM_FIXA_M)
      : null
  // Valor técnico: comprimento da placa ÷ rendimento do corte. Não depende do lote.
  const metragemPorPecaM =
    isVies && pecasPorPlaca !== null && pecasPorPlaca > 0
      ? Number((METRAGEM_VIES_POR_PLACA_M / pecasPorPlaca).toFixed(4))
      : null

  return {
    tipoDebrum: input.tipoDebrum,
    alturaPlacaRealM: alturaRealConsumoM,
    tirasPorPlaca,
    pecasPorTira,
    pecasPorPlaca,
    placasNecessarias,
    placasParaConsumo,
    pecasProduzidasExatas,
    pecasProduzidasSugeridas,
    gramaturaLinearGM,
    pesoPlacaRealG,
    pesoUnitarioTecnicoG,
    pesoTotalPlacasG,
    gramaturaPorPecaG,
    metragemTotalM,
    metragemPorPecaM,
    comprimentoUtilM: null,
    comprimentoPlacaM: null,
  }
}

interface UseDebrumCalculoReturn {
  input: DebrumInput
  resultado: DebrumResultado | null
  historico: DebrumRunResponse[]
  riscosDisponiveis: RiscoCorteOption[]
  distribuicoesDisponiveis: DistribuicaoHistoricoListItem[]
  riscoSelecionado: RiscoCorteOption | null
  distribuicaoSelecionada: DistribuicaoHistoricoListItem | null
  producaoRealDistribuicaoSelecionada: number | null
  riscoSelecionadoResumo: { arquivo: string; referencia: string | null } | null
  isRiskPickerOpen: boolean
  setIsRiskPickerOpen: (open: boolean) => void
  riskSearch: string
  setRiskSearch: (search: string) => void
  riskPickerRef: RefObject<HTMLDivElement | null>
  riscosFiltrados: RiscoCorteOption[]
  selecionarRisco: (riscoId: number | null) => void
  isDistributionPickerOpen: boolean
  setIsDistributionPickerOpen: (open: boolean) => void
  distributionSearch: string
  setDistributionSearch: (search: string) => void
  distributionPickerRef: RefObject<HTMLDivElement | null>
  distribuicoesDoRiscoSelecionado: DistribuicaoHistoricoListItem[]
  distribuicoesFiltradas: DistribuicaoHistoricoListItem[]
  selecionarDistribuicao: (distributionId: number | null) => void
  isSaving: boolean
  isLoadingHistorico: boolean
  isLoadingLinks: boolean
  errorMsg: string | null
  successMsg: string | null
  setInput: (patch: Partial<DebrumInput>) => void
  handleSalvar: () => Promise<void>
  handleDeletar: (id: number) => Promise<void>
  carregarHistorico: (filtros?: {
    q?: string
    tipo_debrum?: string
    data_inicio?: string
    data_fim?: string
  }) => Promise<void>
}

export function useDebrumCalculo(): UseDebrumCalculoReturn {
  const [input, setInputState] = useState<DebrumInput>(EMPTY_INPUT)
  const [resultado, setResultado] = useState<DebrumResultado | null>(null)
  const [historico, setHistorico] = useState<DebrumRunResponse[]>([])
  const [riscosDisponiveis, setRiscosDisponiveis] = useState<RiscoCorteOption[]>([])
  const [distribuicoesDisponiveis, setDistribuicoesDisponiveis] = useState<
    DistribuicaoHistoricoListItem[]
  >([])
  const [riscoSelecionado, setRiscoSelecionado] = useState<RiscoCorteOption | null>(null)
  const [distribuicaoSelecionada, setDistribuicaoSelecionada] =
    useState<DistribuicaoHistoricoListItem | null>(null)
  const [producaoRealDistribuicaoSelecionada, setProducaoRealDistribuicaoSelecionada] =
    useState<number | null>(null)
  const [isRiskPickerOpen, setIsRiskPickerOpen] = useState(false)
  const [riskSearch, setRiskSearch] = useState('')
  const [isDistributionPickerOpen, setIsDistributionPickerOpen] = useState(false)
  const [distributionSearch, setDistributionSearch] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [isLoadingHistorico, setIsLoadingHistorico] = useState(false)
  const [isLoadingLinks, setIsLoadingLinks] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const riskPickerRef = useRef<HTMLDivElement | null>(null)
  const distributionPickerRef = useRef<HTMLDivElement | null>(null)

  useDismissablePicker(isRiskPickerOpen, setIsRiskPickerOpen, riskPickerRef)
  useDismissablePicker(
    isDistributionPickerOpen,
    setIsDistributionPickerOpen,
    distributionPickerRef
  )

  const setInput = useCallback((patch: Partial<DebrumInput>) => {
    setSuccessMsg(null)
    setInputState(prev => {
      const next = { ...prev, ...patch }
      setResultado(calcularLocal(next))
      return next
    })
  }, [])

  const carregarOpcoesVinculo = useCallback(async () => {
    setIsLoadingLinks(true)

    const [riscosResult, distribuicoesResult] = await Promise.allSettled([
      distribuicaoService.buscarRiscosCorte(),
      distribuicaoService.listarHistorico(200, 0),
    ])

    let houveFalha = false

    if (riscosResult.status === 'fulfilled') {
      setRiscosDisponiveis(riscosResult.value)
    } else {
      houveFalha = true
    }

    if (distribuicoesResult.status === 'fulfilled') {
      setDistribuicoesDisponiveis(distribuicoesResult.value)
    } else {
      houveFalha = true
    }

    if (houveFalha) {
      setErrorMsg(
        'Não foi possível carregar todas as opções de vínculo agora. O cálculo local continua disponível.'
      )
    }

    setIsLoadingLinks(false)
  }, [])

  useEffect(() => {
    void carregarOpcoesVinculo()
  }, [carregarOpcoesVinculo])

  useEffect(() => {
    if (!successMsg) return undefined

    const timeout = window.setTimeout(() => {
      setSuccessMsg(null)
    }, 3500)

    return (): void => window.clearTimeout(timeout)
  }, [successMsg])

  useEffect(() => {
    const riskCutId = parseInt(input.riskCutId, 10)

    if (isNaN(riskCutId) || riskCutId <= 0) {
      setRiscoSelecionado(null)
      return
    }

    setRiscoSelecionado(
      riscosDisponiveis.find(risco => risco.id === riskCutId) ?? null
    )
  }, [input.riskCutId, riscosDisponiveis])

  useEffect(() => {
    const riskCutId = parseInt(input.riskCutId, 10)
    const distributionRunId = parseInt(input.distributionRunId, 10)

    if (isNaN(distributionRunId) || distributionRunId <= 0) {
      setDistribuicaoSelecionada(null)
      setProducaoRealDistribuicaoSelecionada(null)
      return
    }

    setDistribuicaoSelecionada(
      distribuicoesDisponiveis.find(item => {
        if (item.id !== distributionRunId) return false
        if (isNaN(riskCutId) || riskCutId <= 0) return true
        return item.risco_corte_id === riskCutId
      }) ?? null
    )
  }, [input.distributionRunId, input.riskCutId, distribuicoesDisponiveis])

  const riscosFiltrados = useMemo(() => {
    const termo = riskSearch.trim().toLowerCase()

    if (!termo) return riscosDisponiveis

    return riscosDisponiveis.filter(risco => {
      const campos = [
        risco.nome,
        `${risco.gramatura_metro}`,
        `${risco.peso_medio_gramas_peca}`,
        `${risco.paginas_count}`,
        risco.tem_distribuicao_dupla ? 'dupla' : 'simples',
      ]

      return campos.some(campo => campo.toLowerCase().includes(termo))
    })
  }, [riskSearch, riscosDisponiveis])

  const riscoSelecionadoResumo = useMemo(() => {
    return riscoSelecionado ? quebrarNomeRisco(riscoSelecionado.nome) : null
  }, [riscoSelecionado])

  const distribuicoesDoRiscoSelecionado = useMemo(() => {
    const riskCutId = parseInt(input.riskCutId, 10)
    if (isNaN(riskCutId) || riskCutId <= 0) return []

    return distribuicoesDisponiveis.filter(item => item.risco_corte_id === riskCutId)
  }, [distribuicoesDisponiveis, input.riskCutId])

  const distribuicoesFiltradas = useMemo(() => {
    const termo = distributionSearch.trim().toLowerCase()

    if (!termo) return distribuicoesDoRiscoSelecionado

    return distribuicoesDoRiscoSelecionado.filter(item => {
      const campos = [
        item.nome_arquivo_risco,
        item.color_name ?? '',
        item.fabric_name ?? '',
        `${item.kg_disponivel_inicial}`,
        `${item.kg_gasto}`,
        `${item.total_chapas}`,
        item.viabilidade ? 'viavel' : 'inviavel',
        item.data_criacao,
      ]

      return campos.some(campo => campo.toLowerCase().includes(termo))
    })
  }, [distributionSearch, distribuicoesDoRiscoSelecionado])

  const selecionarRisco = useCallback(
    (riscoId: number | null) => {
      const risco = riscosDisponiveis.find(item => item.id === riscoId) ?? null

      setErrorMsg(null)
      setIsRiskPickerOpen(false)
      setRiskSearch('')
      setIsDistributionPickerOpen(false)
      setDistributionSearch('')
      setDistribuicaoSelecionada(null)
      setProducaoRealDistribuicaoSelecionada(null)
      setInput({
        riskCutId: risco ? String(risco.id) : '',
        distributionRunId: '',
      })
    },
    [riscosDisponiveis, setInput]
  )

  const selecionarDistribuicao = useCallback(
    (distributionId: number | null) => {
      const distribuicao =
        distribuicoesDoRiscoSelecionado.find(item => item.id === distributionId) ?? null

      setErrorMsg(null)
      setIsDistributionPickerOpen(false)
      setDistributionSearch('')
      setProducaoRealDistribuicaoSelecionada(null)

      if (!distribuicao) {
        setInput({ distributionRunId: '' })
        return
      }

      setInput({ distributionRunId: String(distribuicao.id) })

      void (async () => {
        try {
          const detalhe = await distribuicaoService.buscarHistoricoPorId(distribuicao.id)
          const totalProducaoReal = obterTotalProducaoRealDistribuicao(detalhe)
          setProducaoRealDistribuicaoSelecionada(totalProducaoReal)

          if (totalProducaoReal !== null && totalProducaoReal > 0) {
            setInput({ totalPecas: String(totalProducaoReal) })
          }
        } catch (error) {
          setErrorMsg('Não foi possível carregar a produção real da distribuição selecionada.')
          console.error(error)
        }
      })()
    },
    [distribuicoesDoRiscoSelecionado, setInput]
  )

  const handleSalvar = useCallback(async () => {
    if (!resultado || resultado.placasNecessarias === null || resultado.pecasPorPlaca === null || resultado.pecasPorPlaca <= 0) {
      setErrorMsg('Preencha todos os campos obrigatórios antes de salvar.')
      return
    }
    setIsSaving(true)
    setErrorMsg(null)
    try {
      const alturaPlaca = parseDecimal(input.alturaPlacaM)
      const larguraPlaca = parseMetro(input.larguraPlacaM, 2)
      const larguraVies = parseMetro(input.larguraViesM, 3)
      const comprimentoViesPeca = parseMetro(input.comprimentoViesPecaM, 2)
      const totalPecas = parseInteiroPositivo(input.totalPecas)
      const gramaturaLinear = normalizarGramaturaLinearGm(parseDecimal(input.gramaturaLinearGM))
      const riskCutId = parseInt(input.riskCutId, 10)
      const distributionRunId = parseInt(input.distributionRunId, 10)

      const isFioReto = input.tipoDebrum === 'fio_reto'

      if (
        alturaPlaca === null || alturaPlaca <= 0 ||
        // No fio reto o comprimento é derivado pelo backend, não é campo do form.
        (!isFioReto && (larguraPlaca === null || larguraPlaca <= 0)) ||
        larguraVies === null || larguraVies <= 0 ||
        comprimentoViesPeca === null || comprimentoViesPeca <= 0 ||
        totalPecas === null
      ) {
        setErrorMsg('Preencha todos os campos obrigatórios antes de salvar.')
        setIsSaving(false)
        return
      }

      const isVies = input.tipoDebrum === 'vies'
      const semPeso = isVies || isFioReto
      const saved = await debrumService.salvar({
        tipo_debrum: input.tipoDebrum,
        // Fio reto: este campo carrega a largura do tecido.
        altura_placa_m: alturaPlaca,
        // Viés e fio reto não têm altura real de consumo: grava a própria
        // altura/largura operacional informada.
        altura_placa_real_m: semPeso ? alturaPlaca : resolverAlturaRealConsumoPadrao(input.tipoDebrum),
        // Derivado no fio reto — o backend recalcula e sobrescreve de qualquer forma.
        largura_placa_m: isFioReto ? resultado.comprimentoPlacaM : larguraPlaca,
        largura_vies_m: larguraVies,
        comprimento_vies_peca_m: comprimentoViesPeca,
        total_pecas: totalPecas,
        gramatura_linear_g_m: semPeso ? null : gramaturaLinear,
        gramatura_vies_g_m2: semPeso ? null : gramaturaLinear,
        risk_cut_id: !isNaN(riskCutId) && riskCutId > 0 ? riskCutId : null,
        distribution_run_id:
          !isNaN(distributionRunId) && distributionRunId > 0 ? distributionRunId : null,
        observacoes: input.observacoes.trim() || null,
      })
      setHistorico(prev => [saved, ...prev])
      void carregarOpcoesVinculo()
      // Preserva o tipo ativo: salvar em Viés ou fio reto não deve reverter o
      // form para aberto — e o fio reto mantém a largura de tecido informada.
      setInputState({
        ...EMPTY_INPUT,
        tipoDebrum: semPeso ? input.tipoDebrum : 'aberto',
        alturaPlacaM: isFioReto ? input.alturaPlacaM : ALTURA_PLACA_PADRAO_M,
      })
      setResultado(null)
      setRiscoSelecionado(null)
      setDistribuicaoSelecionada(null)
      setProducaoRealDistribuicaoSelecionada(null)
      setRiskSearch('')
      setDistributionSearch('')
      setIsRiskPickerOpen(false)
      setIsDistributionPickerOpen(false)
      setSuccessMsg('Cálculo salvo no histórico com sucesso.')
    } catch (err) {
      setErrorMsg('Erro ao salvar o cálculo. Tente novamente.')
      console.error(err)
    } finally {
      setIsSaving(false)
    }
  }, [carregarOpcoesVinculo, input, resultado])

  const handleDeletar = useCallback(async (id: number) => {
    try {
      await debrumService.deletar(id)
      setHistorico(prev => prev.filter(item => item.id !== id))
    } catch {
      setErrorMsg('Erro ao remover o cálculo.')
    }
  }, [])

  const carregarHistorico = useCallback(
    async (filtros?: {
      q?: string
      tipo_debrum?: string
      data_inicio?: string
      data_fim?: string
    }) => {
      setIsLoadingHistorico(true)
      setErrorMsg(null)
      try {
        const [data] = await Promise.all([
          debrumService.listar({ limite: 500, ...filtros }),
          carregarOpcoesVinculo(),
        ])
        setHistorico(data)
      } catch {
        setErrorMsg('Erro ao carregar histórico de debrum.')
      } finally {
        setIsLoadingHistorico(false)
      }
    },
    [carregarOpcoesVinculo]
  )

  return {
    input,
    resultado,
    historico,
    riscosDisponiveis,
    distribuicoesDisponiveis,
    riscoSelecionado,
    distribuicaoSelecionada,
    producaoRealDistribuicaoSelecionada,
    riscoSelecionadoResumo,
    isRiskPickerOpen,
    setIsRiskPickerOpen,
    riskSearch,
    setRiskSearch,
    riskPickerRef,
    riscosFiltrados,
    selecionarRisco,
    isDistributionPickerOpen,
    setIsDistributionPickerOpen,
    distributionSearch,
    setDistributionSearch,
    distributionPickerRef,
    distribuicoesDoRiscoSelecionado,
    distribuicoesFiltradas,
    selecionarDistribuicao,
    isSaving,
    isLoadingHistorico,
    isLoadingLinks,
    errorMsg,
    successMsg,
    setInput,
    handleSalvar,
    handleDeletar,
    carregarHistorico,
  }
}
