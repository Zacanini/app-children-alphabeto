/**
 * Serviço de Debrum/Viés
 * Interface com a API de debrum para persistência de cálculos.
 */

import api from './api.service'
import type { DebrumRunResponse, TipoDebrum } from '../types/debrum.types'

interface SalvarDebrumPayload {
  tipo_debrum?: TipoDebrum
  altura_placa_m: number
  altura_placa_real_m?: number
  /** No fio reto o comprimento a cortar e derivado pelo backend; pode ir nulo. */
  largura_placa_m: number | null
  largura_vies_m: number
  comprimento_vies_peca_m: number
  /** Entrada obrigatoria no fio reto; ignorado nos demais tipos. */
  pecas_por_tira?: number | null
  total_pecas: number
  gramatura_linear_g_m?: number | null
  gramatura_vies_g_m2?: number | null
  risk_cut_id?: number | null
  distribution_run_id?: number | null
  observacoes?: string | null
}

class DebrumService {
  async salvar(payload: SalvarDebrumPayload): Promise<DebrumRunResponse> {
    const response = await api.post<DebrumRunResponse>('/api/debrum/', payload)
    return response.data
  }

  async listar(params?: {
    risk_cut_id?: number
    distribution_run_id?: number
    source_context?: string
    q?: string
    tipo_debrum?: string
    data_inicio?: string
    data_fim?: string
    limite?: number
    offset?: number
  }): Promise<DebrumRunResponse[]> {
    const response = await api.get<DebrumRunResponse[]>('/api/debrum/', { params })
    return response.data
  }

  async buscarPorId(id: number): Promise<DebrumRunResponse> {
    const response = await api.get<DebrumRunResponse>(`/api/debrum/${id}`)
    return response.data
  }

  async deletar(id: number): Promise<void> {
    await api.delete(`/api/debrum/${id}`)
  }
}

export const debrumService = new DebrumService()
