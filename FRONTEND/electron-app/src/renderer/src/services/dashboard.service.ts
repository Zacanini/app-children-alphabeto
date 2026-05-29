import axios from 'axios'

import api from './api.service'
import type { DashboardSummaryResponse } from '../types/dashboard.types'

class DashboardService {
  async obterResumo(): Promise<DashboardSummaryResponse> {
    try {
      const response = await api.get<DashboardSummaryResponse>('/api/dashboard/summary')
      return response.data
    } catch (error) {
      if (axios.isAxiosError(error)) {
        const errorMessage = error.response?.data?.detail || 'Erro ao carregar resumo do dashboard'
        throw new Error(errorMessage)
      }

      throw new Error('Erro desconhecido ao carregar dashboard')
    }
  }
}

const dashboardService = new DashboardService()

export default dashboardService