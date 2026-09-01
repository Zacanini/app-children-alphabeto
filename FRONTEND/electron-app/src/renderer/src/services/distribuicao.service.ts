/**
 * Serviço de Distribuição de Tecido
 * Interface com a API de distribuição para cálculos de viabilidade e otimização
 */

import api from './api.service'
import type { AxiosError } from 'axios'
import type {
  DistribuicaoMultiplaRequest,
  DistribuicaoMultiplaResponse,
  DistribuicaoRequest,
  DistribuicaoResponse,
  RiscoCorteOption,
  DistribuicaoHistoricoCreate,
  DistribuicaoHistoricoResponse,
  DistribuicaoHistoricoListItem,
  ConjuntoCoordenado,
  ConjuntoCoordenadoCreate,
  DistribuicaoCoordenadaRequest,
  DistribuicaoCoordenadaResponse
} from '../types/distribuicao.types'

// ============================================
// API SERVICE
// ============================================

class DistribuicaoService {
  /**
   * Calcula a distribuição otimizada de tecido
   */
  async calcularDistribuicao(request: DistribuicaoRequest): Promise<DistribuicaoResponse> {
    try {
      const response = await api.post<DistribuicaoResponse>('/distribuicao/calcular', request)
      return response.data
    } catch (error) {
      if (this.isAxiosError(error)) {
        const errorMessage =
          error.response?.data?.detail || 'Erro ao calcular distribuição de tecido'
        throw new Error(errorMessage)
      }
      throw new Error('Erro desconhecido ao calcular distribuição')
    }
  }

  async calcularMultiplas(request: DistribuicaoMultiplaRequest): Promise<DistribuicaoMultiplaResponse> {
    try {
      const response = await api.post<DistribuicaoMultiplaResponse>('/distribuicao/calcular-multiplas', request)
      return response.data
    } catch (error) {
      if (this.isAxiosError(error)) {
        const errorMessage =
          error.response?.data?.detail || 'Erro ao calcular múltiplas distribuições de tecido'
        throw new Error(errorMessage)
      }
      throw new Error('Erro desconhecido ao calcular múltiplas distribuições')
    }
  }

  /**
   * Obtém informações sobre o módulo de distribuição
   */
  async obterInformacoes(): Promise<any> {
    try {
      const response = await api.get('/distribuicao/info')
      return response.data
    } catch (error) {
      if (this.isAxiosError(error)) {
        const errorMessage =
          error.response?.data?.detail || 'Erro ao obter informações de distribuição'
        throw new Error(errorMessage)
      }
      throw new Error('Erro desconhecido ao obter informações')
    }
  }

  /**
   * Busca riscos de corte disponíveis para seleção
   * (utiliza endpoint de riscos de corte existente)
   */
  async buscarRiscosCorte(): Promise<RiscoCorteOption[]> {
    try {
      const response = await api.get('/api/riscos-corte')
      
      // Mapear para o formato esperado pelo componente
      return response.data.map((risco: any) => ({
        id: risco.id,
        nome: risco.nome_arquivo,
        gramatura_metro: risco.gramatura_metro,
        peso_medio_gramas_peca: risco.peso_medio_gramas_peca,
        calculation_mode: risco.calculation_mode || 'weight',
        resource_unit: risco.resource_unit,
        average_unit: risco.average_unit,
        average_piece_consumption: risco.average_piece_consumption,
        paginas_count: risco.total_paginas || 0,
        tem_distribuicao_dupla: risco.paginas_duplas?.length > 0 || false
      }))
    } catch (error) {
      if (this.isAxiosError(error)) {
        const errorMessage =
          error.response?.data?.detail || 'Erro ao buscar riscos de corte'
        throw new Error(errorMessage)
      }
      throw new Error('Erro desconhecido ao buscar riscos de corte')
    }
  }

  /**
   * Busca detalhes de um risco de corte específico
   */
  async buscarRiscoCorteDetalhes(riscoId: number): Promise<any> {
    try {
      const response = await api.get(`/api/riscos-corte/${riscoId}`)
      return response.data
    } catch (error) {
      if (this.isAxiosError(error)) {
        const errorMessage =
          error.response?.data?.detail || 'Erro ao buscar detalhes do risco de corte'
        throw new Error(errorMessage)
      }
      throw new Error('Erro desconhecido ao buscar detalhes do risco')
    }
  }

  // ============================================
  // HISTÓRICO API
  // ============================================

  /**
   * Salva uma distribuição calculada no histórico
   */
  async salvarHistorico(dados: DistribuicaoHistoricoCreate): Promise<DistribuicaoHistoricoResponse> {
    try {
      const response = await api.post<DistribuicaoHistoricoResponse>('/distribuicao/historico/salvar', dados)
      return response.data
    } catch (error) {
      if (this.isAxiosError(error)) {
        const errorMessage =
          error.response?.data?.detail || 'Erro ao salvar distribuição no histórico'
        throw new Error(errorMessage)
      }
      throw new Error('Erro desconhecido ao salvar distribuição')
    }
  }

  /**
   * Lista o histórico de distribuições
   */
  async listarHistorico(
    limit: number = 100,
    offset: number = 0,
    filtros?: { q?: string; mode?: string; data_inicio?: string; data_fim?: string },
    signal?: AbortSignal
  ): Promise<DistribuicaoHistoricoListItem[]> {
    try {
      const response = await api.get<DistribuicaoHistoricoListItem[]>('/distribuicao/historico', {
        params: { limit, offset, ...filtros },
        signal
      })
      return response.data
    } catch (error) {
      if (this.isAxiosError(error)) {
        const errorMessage =
          error.response?.data?.detail || 'Erro ao listar histórico de distribuições'
        throw new Error(errorMessage)
      }
      throw new Error('Erro desconhecido ao listar histórico')
    }
  }

  /**
   * Busca um registro de histórico pelo ID
   */
  async buscarHistoricoPorId(id: number): Promise<DistribuicaoHistoricoResponse> {
    try {
      const response = await api.get<DistribuicaoHistoricoResponse>(`/distribuicao/historico/${id}`)
      return response.data
    } catch (error) {
      if (this.isAxiosError(error)) {
        const errorMessage =
          error.response?.data?.detail || 'Erro ao buscar registro de histórico'
        throw new Error(errorMessage)
      }
      throw new Error('Erro desconhecido ao buscar registro')
    }
  }

  /**
   * Deleta um registro de histórico pelo ID
   */
  async deletarHistorico(id: number): Promise<void> {
    try {
      await api.delete(`/distribuicao/historico/${id}`)
    } catch (error) {
      if (this.isAxiosError(error)) {
        const errorMessage =
          error.response?.data?.detail || 'Erro ao deletar registro de histórico'
        throw new Error(errorMessage)
      }
      throw new Error('Erro desconhecido ao deletar registro')
    }
  }

  // ============================================
  // DOWNLOAD DE PDF ANOTADO
  // ============================================

  /**
   * Baixa o PDF do risco de corte com anotações de Kg e Chapas
   * @param historicoId ID do registro de histórico
   * @returns Objeto com pdf_base64 e nome_arquivo
   */
  async baixarCortePdf(historicoId: number): Promise<{ pdf_base64: string; nome_arquivo: string; paginas_anotadas: number }> {
    try {
      const response = await api.get<{ pdf_base64: string; nome_arquivo: string; paginas_anotadas: number }>(
        `/distribuicao/historico/${historicoId}/baixar-corte`
      )
      return response.data
    } catch (error) {
      if (this.isAxiosError(error)) {
        throw new Error(error.response?.data?.detail || 'Erro ao baixar PDF do corte')
      }
      throw new Error('Erro desconhecido ao baixar PDF do corte')
    }
  }

  /**
   * Faz download do PDF anotado como arquivo
   * @param historicoId ID do registro de histórico
   */
  async downloadCortePdf(historicoId: number): Promise<void> {
    try {
      const { pdf_base64, nome_arquivo } = await this.baixarCortePdf(historicoId)
      
      // Converter base64 para blob
      const byteCharacters = atob(pdf_base64)
      const byteNumbers = new Uint8Array(byteCharacters.length)
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i)
      }
      const blob = new Blob([byteNumbers], { type: 'application/pdf' })
      
      // Criar link de download
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = nome_arquivo
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      
      // Limpar URL do objeto
      URL.revokeObjectURL(url)
    } catch (error) {
      throw error
    }
  }

  // ============================================
  // DOWNLOAD DE PDF CONSOLIDADO (MULTI-COR)
  // ============================================

  /**
   * Baixa PDFs consolidados com todas as cores de um grupo lado a lado.
   * @param ids Lista de IDs de histórico do mesmo group_id
   * @returns Lista de { pdf_base64, nome_arquivo }
   */
  async baixarCorteConsolidado(ids: number[]): Promise<Array<{ pdf_base64: string; nome_arquivo: string }>> {
    try {
      const response = await api.post<{ pdfs: Array<{ pdf_base64: string; nome_arquivo: string }> }>(
        '/distribuicao/historico/baixar-corte-consolidado',
        { ids }
      )
      return response.data.pdfs
    } catch (error) {
      if (this.isAxiosError(error)) {
        throw new Error(error.response?.data?.detail || 'Erro ao baixar PDF consolidado')
      }
      throw new Error('Erro desconhecido ao baixar PDF consolidado')
    }
  }

  /**
   * Faz download de PDFs consolidados com todas as cores de um grupo.
   * @param ids Lista de IDs de histórico do mesmo group_id
   */
  async downloadCorteConsolidado(ids: number[]): Promise<void> {
    const pdfs = await this.baixarCorteConsolidado(ids)
    for (const { pdf_base64, nome_arquivo } of pdfs) {
      const byteCharacters = atob(pdf_base64)
      const byteNumbers = new Uint8Array(byteCharacters.length)
      for (let i = 0; i < byteCharacters.length; i++) {
        byteNumbers[i] = byteCharacters.charCodeAt(i)
      }
      const blob = new Blob([byteNumbers], { type: 'application/pdf' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = nome_arquivo
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    }
  }

  // ============================================
  // CONJUNTO COORDENADO
  // ============================================

  /**
   * Agrupa N riscos já calculados num conjunto coordenado.
   * As referências precisam ter o mesmo modo de cálculo e a mesma gramatura —
   * o backend valida e recusa conjuntos heterogêneos.
   */
  async criarConjunto(request: ConjuntoCoordenadoCreate): Promise<ConjuntoCoordenado> {
    try {
      const response = await api.post<ConjuntoCoordenado>('/api/riscos-corte/conjunto', request)
      return response.data
    } catch (error) {
      if (this.isAxiosError(error)) {
        throw new Error(error.response?.data?.detail || 'Erro ao criar conjunto coordenado')
      }
      throw new Error('Erro desconhecido ao criar conjunto coordenado')
    }
  }

  async listarConjuntos(): Promise<ConjuntoCoordenado[]> {
    try {
      const response = await api.get<ConjuntoCoordenado[]>('/api/riscos-corte/conjunto')
      return response.data
    } catch (error) {
      if (this.isAxiosError(error)) {
        throw new Error(error.response?.data?.detail || 'Erro ao listar conjuntos coordenados')
      }
      throw new Error('Erro desconhecido ao listar conjuntos coordenados')
    }
  }

  async buscarConjunto(conjuntoId: number): Promise<ConjuntoCoordenado> {
    try {
      const response = await api.get<ConjuntoCoordenado>(`/api/riscos-corte/conjunto/${conjuntoId}`)
      return response.data
    } catch (error) {
      if (this.isAxiosError(error)) {
        throw new Error(error.response?.data?.detail || 'Erro ao buscar conjunto coordenado')
      }
      throw new Error('Erro desconhecido ao buscar conjunto coordenado')
    }
  }

  async deletarConjunto(conjuntoId: number): Promise<void> {
    try {
      await api.delete(`/api/riscos-corte/conjunto/${conjuntoId}`)
    } catch (error) {
      if (this.isAxiosError(error)) {
        throw new Error(error.response?.data?.detail || 'Erro ao remover conjunto coordenado')
      }
      throw new Error('Erro desconhecido ao remover conjunto coordenado')
    }
  }

  /**
   * Calcula a distribuição coordenada: N referências dividindo o mesmo material.
   * `kg_disponivel` deve vir já líquido de tara — o conjunto tem um bloco só.
   */
  async calcularCoordenada(
    request: DistribuicaoCoordenadaRequest
  ): Promise<DistribuicaoCoordenadaResponse> {
    try {
      const response = await api.post<DistribuicaoCoordenadaResponse>(
        '/distribuicao/calcular-coordenada',
        request
      )
      return response.data
    } catch (error) {
      if (this.isAxiosError(error)) {
        throw new Error(
          error.response?.data?.detail || 'Erro ao calcular distribuição coordenada'
        )
      }
      throw new Error('Erro desconhecido ao calcular distribuição coordenada')
    }
  }

  // ============================================
  // UTILITIES
  // ============================================

  /**
   * Type guard para AxiosError
   */
  private isAxiosError(error: unknown): error is AxiosError<{ detail: string }> {
    return (error as AxiosError).isAxiosError !== undefined
  }

  /**
   * Formata kg para exibição (2 casas decimais)
   */
  formatKg(kg: number): string {
    return kg.toFixed(2) + ' kg'
  }

  /**
   * Calcula percentual de viabilidade
   */
  calcularPercentualViabilidade(kgGasto: number, kgAjustado: number): number {
    if (kgAjustado === 0) return 0
    return Math.round((kgGasto / kgAjustado) * 100)
  }

  /**
   * Verifica se a distribuição está próxima do limite
   * (mais de 90% do tecido utilizado)
   */
  isDistribuicaoApertada(kgGasto: number, kgAjustado: number): boolean {
    return this.calcularPercentualViabilidade(kgGasto, kgAjustado) >= 90
  }

  /**
   * Formata a demanda de tamanhos para exibição
   */
  formatarDemanda(demanda: Record<string, number>): string {
    return Object.entries(demanda)
      .map(([tamanho, qtd]) => `${tamanho}: ${qtd}`)
      .join(', ')
  }

  /**
   * Calcula total de peças na demanda
   */
  calcularTotalPecas(demanda: Record<string, number>): number {
    return Object.values(demanda).reduce((sum, qtd) => sum + qtd, 0)
  }
}

// Exportar instância singleton
export default new DistribuicaoService()
