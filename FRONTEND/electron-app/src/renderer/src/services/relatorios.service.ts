import axios from 'axios'

import api from './api.service'
import type { RelatorioConsumoPeriodoResponse } from '../types/relatorios.types'

class RelatoriosService {
  async obterConsumoPeriodo(dataInicio?: string, dataFim?: string): Promise<RelatorioConsumoPeriodoResponse> {
    try {
      const response = await api.get<RelatorioConsumoPeriodoResponse>('/api/relatorios/consumo-periodo', {
        params: {
          data_inicio: dataInicio || undefined,
          data_fim: dataFim || undefined,
        },
      })
      return response.data
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const errorMessage = error.response?.data?.detail || 'Erro ao carregar relatório de consumo'
        throw new Error(errorMessage)
      }

      throw new Error('Erro desconhecido ao carregar relatório')
    }
  }
}

const relatoriosService = new RelatoriosService()

export default relatoriosService
