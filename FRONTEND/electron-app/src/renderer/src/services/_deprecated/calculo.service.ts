/**
 * Serviço de Cálculos de Produção
 * Interface com a API de cálculos para riscos, simulações e métricas
 */

import api from './api.service'
import type { AxiosError } from 'axios'

// ============================================
// TYPES & INTERFACES
// ============================================

export interface GradeTamanho {
  tamanho: string
  proporcao_percentual: number
}

export interface RiscoCreate {
  nome_modelo: string
  estimativa_consumo_cm: number
  consumo_validado_cm?: number
  consumo_final_cm?: number
  unidade_consumo?: string
  gramatura_tecido?: number
  grade_tamanhos: GradeTamanho[]
  observacoes?: string
}

export interface RiscoResponse {
  id: string
  nome_modelo: string
  estimativa_consumo_cm: number
  consumo_validado_cm: number | null
  consumo_final_cm: number | null
  consumo_ativo_cm: number
  unidade_consumo: string
  gramatura_tecido: number | null
  grade_tamanhos: GradeTamanho[]
  status: 'estimativa' | 'validacao_catalogo' | 'aprovado_diretoria' | 'em_producao' | 'finalizado'
  observacoes: string | null
  criado_em: string
  atualizado_em: string
}

export interface RiscoUpdate {
  nome_modelo?: string
  consumo_validado_cm?: number
  consumo_final_cm?: number
  gramatura_tecido?: number
  grade_tamanhos?: GradeTamanho[]
  status?: string
  observacoes?: string
}

export interface TecidoDisponivel {
  metragem_total: number
  numero_rolos: number
  metragem_por_rolo?: number
  perda_por_rolo?: number
}

export interface SimulacaoRequest {
  risco_id: string
  tecido_disponivel: TecidoDisponivel
  quantidade_pedida?: number
}

export interface DistribuicaoTamanho {
  tamanho: string
  proporcao_percentual: number
  quantidade_ideal: number
  quantidade_real: number
  diferenca: number
}

export interface SimulacaoResponse {
  risco_id: string
  nome_modelo: string
  consumo_por_peca_cm: number
  metragem_total: number
  numero_rolos: number
  perda_total: number
  metragem_util: number
  pecas_possiveis: number
  quantidade_pedida: number | null
  diferenca_pedido: number | null
  status_producao: 'completo' | 'deficit' | 'sobra'
  distribuicao_tamanhos: DistribuicaoTamanho[]
  metragem_utilizada: number
  metragem_sobra: number
  percentual_aproveitamento: number
  simulado_em: string
}

export interface CalculoMetragemRequest {
  consumo_por_peca_cm: number
  quantidade_pecas: number
  aplicar_variacao?: boolean
}

export interface CalculoMetragemResponse {
  quantidade_pecas: number
  consumo_por_peca_cm: number
  consumo_por_peca_m: number
  metragem_necessaria: number
  metragem_minima: number
  metragem_maxima: number
  rolos_sugeridos_100m: number
  rolos_sugeridos_50m: number
  calculado_em: string
}

// ============================================
// SERVICE CLASS
// ============================================

class CalculoService {
  private readonly endpoints = {
    riscos: '/calculos/riscos',
    metragem: '/calculos/metragem',
    simulacao: '/calculos/simulacao',
    conversaoKgMetros: '/calculos/conversao/kg-para-metros',
    conversaoMetrosKg: '/calculos/conversao/metros-para-kg'
  }

  // ============================================
  // RISCOS
  // ============================================

  /**
   * Cria um novo risco
   */
  async criarRisco(risco: RiscoCreate): Promise<RiscoResponse> {
    try {
      const response = await api.post<RiscoResponse>(this.endpoints.riscos, risco)
      return response.data
    } catch (error) {
      throw this.handleError(error)
    }
  }

  /**
   * Lista todos os riscos
   */
  async listarRiscos(limite = 100, offset = 0): Promise<RiscoResponse[]> {
    try {
      const response = await api.get<RiscoResponse[]>(this.endpoints.riscos, {
        params: { limite, offset }
      })
      return response.data
    } catch (error) {
      throw this.handleError(error)
    }
  }

  /**
   * Busca um risco por ID
   */
  async buscarRisco(riscoId: string): Promise<RiscoResponse> {
    try {
      const response = await api.get<RiscoResponse>(`${this.endpoints.riscos}/${riscoId}`)
      return response.data
    } catch (error) {
      throw this.handleError(error)
    }
  }

  /**
   * Atualiza um risco existente
   */
  async atualizarRisco(riscoId: string, update: RiscoUpdate): Promise<RiscoResponse> {
    try {
      const response = await api.put<RiscoResponse>(`${this.endpoints.riscos}/${riscoId}`, update)
      return response.data
    } catch (error) {
      throw this.handleError(error)
    }
  }

  /**
   * Deleta um risco
   */
  async deletarRisco(riscoId: string): Promise<void> {
    try {
      await api.delete(`${this.endpoints.riscos}/${riscoId}`)
    } catch (error) {
      throw this.handleError(error)
    }
  }

  /**
   * Busca riscos por nome
   */
  async buscarRiscoPorNome(nome: string): Promise<RiscoResponse[]> {
    try {
      const response = await api.get<RiscoResponse[]>(`${this.endpoints.riscos}/buscar/nome/${nome}`)
      return response.data
    } catch (error) {
      throw this.handleError(error)
    }
  }

  // ============================================
  // CÁLCULOS
  // ============================================

  /**
   * Calcula metragem necessária para produção
   */
  async calcularMetragem(request: CalculoMetragemRequest): Promise<CalculoMetragemResponse> {
    try {
      const response = await api.post<CalculoMetragemResponse>(this.endpoints.metragem, request)
      return response.data
    } catch (error) {
      throw this.handleError(error)
    }
  }

  /**
   * Simula produção completa
   */
  async simularProducao(request: SimulacaoRequest): Promise<SimulacaoResponse> {
    try {
      const response = await api.post<SimulacaoResponse>(this.endpoints.simulacao, request)
      return response.data
    } catch (error) {
      throw this.handleError(error)
    }
  }

  /**
   * Converte kg para metros
   */
  async converterKgParaMetros(
    pesoKg: number,
    gramatura: number,
    larguraM = 1.5
  ): Promise<{ peso_kg: number; gramatura: number; largura_m: number; metragem: number }> {
    try {
      const response = await api.get(this.endpoints.conversaoKgMetros, {
        params: { peso_kg: pesoKg, gramatura, largura_m: larguraM }
      })
      return response.data
    } catch (error) {
      throw this.handleError(error)
    }
  }

  /**
   * Converte metros para kg
   */
  async converterMetrosParaKg(
    metragem: number,
    gramatura: number,
    larguraM = 1.5
  ): Promise<{ metragem: number; gramatura: number; largura_m: number; peso_kg: number }> {
    try {
      const response = await api.get(this.endpoints.conversaoMetrosKg, {
        params: { metragem, gramatura, largura_m: larguraM }
      })
      return response.data
    } catch (error) {
      throw this.handleError(error)
    }
  }

  // ============================================
  // ERROR HANDLING
  // ============================================

  private handleError(error: any): Error {
    const axiosError = error as AxiosError<{ error?: string; detail?: string }>

    if (axiosError.response) {
      const message =
        axiosError.response.data?.error ||
        axiosError.response.data?.detail ||
        'Erro ao processar requisição'
      return new Error(message)
    }

    if (axiosError.request) {
      return new Error('Servidor não respondeu. Verifique sua conexão.')
    }

    return new Error('Erro inesperado ao fazer requisição')
  }
}

// Singleton
export const calculoService = new CalculoService()
export default calculoService
