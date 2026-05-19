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
import type { DebrumInput, DebrumResultado, DebrumRunResponse } from '../../../types/debrum.types'
import type {
  DistribuicaoHistoricoListItem,
  RiscoCorteOption,
} from '../../../types/distribuicao.types'
import { quebrarNomeRisco } from '../../distribuicao/utils'

const ALTURA_PLACA_PADRAO_M = '1.15'

const EMPTY_INPUT: DebrumInput = {
  alturaPlacaM: ALTURA_PLACA_PADRAO_M,
  larguraPlacaM: '',
  larguraViesM: '',
  comprimentoViesPecaM: '',
  totalPecas: '',
  gramaturaViesGm2: '',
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
    input.gramaturaViesGm2,
  ].some(valor => valor.trim() !== '')

  if (!temAlgumCampoVariavelPreenchido || altura === null || altura <= 0) {
    return null
  }

  const tirasPorPlaca = larguraVies !== null && larguraVies > 0 ? Math.floor(altura / larguraVies) : null
  const pecasPorTira = largura !== null && largura > 0 && comprVies !== null && comprVies > 0
    ? Math.floor(largura / comprVies)
    : null
  const pecasPorPlaca = tirasPorPlaca !== null && pecasPorTira !== null
    ? tirasPorPlaca * pecasPorTira
    : null
  const placasNecessarias = totalPecas !== null && pecasPorPlaca !== null && pecasPorPlaca > 0
    ? totalPecas / pecasPorPlaca
    : null
  const pecasProduzidasExatas = placasNecessarias !== null && pecasPorPlaca !== null
    ? arredondarOperacional(arredondarOperacional(placasNecessarias) * pecasPorPlaca)
    : null
  const pecasProduzidasSugeridas = placasNecessarias !== null && pecasPorPlaca !== null
    ? Math.ceil(placasNecessarias) * pecasPorPlaca
    : null

  const gramaturaVies = parseDecimal(input.gramaturaViesGm2)
  const gramaturaPorPecaG =
    gramaturaVies !== null && gramaturaVies > 0 && larguraVies !== null && larguraVies > 0 && comprVies !== null && comprVies > 0
      ? Math.round(gramaturaVies * larguraVies * comprVies * 100) / 100
      : null

  return {
    tirasPorPlaca,
    pecasPorTira,
    pecasPorPlaca,
    placasNecessarias,
    pecasProduzidasExatas,
    pecasProduzidasSugeridas,
    gramaturaPorPecaG,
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
  carregarHistorico: () => Promise<void>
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
      setInput({ distributionRunId: distribuicao ? String(distribuicao.id) : '' })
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
      const gramaturaVies = parseDecimal(input.gramaturaViesGm2)
      const riskCutId = parseInt(input.riskCutId, 10)
      const distributionRunId = parseInt(input.distributionRunId, 10)

      if (
        alturaPlaca === null || alturaPlaca <= 0 ||
        larguraPlaca === null || larguraPlaca <= 0 ||
        larguraVies === null || larguraVies <= 0 ||
        comprimentoViesPeca === null || comprimentoViesPeca <= 0 ||
        totalPecas === null
      ) {
        setErrorMsg('Preencha todos os campos obrigatórios antes de salvar.')
        setIsSaving(false)
        return
      }

      const saved = await debrumService.salvar({
        altura_placa_m: alturaPlaca,
        largura_placa_m: larguraPlaca,
        largura_vies_m: larguraVies,
        comprimento_vies_peca_m: comprimentoViesPeca,
        total_pecas: totalPecas,
        gramatura_vies_g_m2: gramaturaVies !== null && gramaturaVies > 0 ? gramaturaVies : null,
        risk_cut_id: !isNaN(riskCutId) && riskCutId > 0 ? riskCutId : null,
        distribution_run_id:
          !isNaN(distributionRunId) && distributionRunId > 0 ? distributionRunId : null,
        observacoes: input.observacoes.trim() || null,
      })
      setHistorico(prev => [saved, ...prev])
      setInputState(EMPTY_INPUT)
      setResultado(null)
      setRiscoSelecionado(null)
      setDistribuicaoSelecionada(null)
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
  }, [input, resultado])

  const handleDeletar = useCallback(async (id: number) => {
    try {
      await debrumService.deletar(id)
      setHistorico(prev => prev.filter(item => item.id !== id))
    } catch {
      setErrorMsg('Erro ao remover o cálculo.')
    }
  }, [])

  const carregarHistorico = useCallback(async () => {
    setIsLoadingHistorico(true)
    setErrorMsg(null)
    try {
      const data = await debrumService.listar({ limite: 500 })
      setHistorico(data)
    } catch {
      setErrorMsg('Erro ao carregar histórico de debrum.')
    } finally {
      setIsLoadingHistorico(false)
    }
  }, [])

  return {
    input,
    resultado,
    historico,
    riscosDisponiveis,
    distribuicoesDisponiveis,
    riscoSelecionado,
    distribuicaoSelecionada,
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
