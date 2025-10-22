import api, { apiClient } from './api.service'
import { LoginCredentials, AuthToken, User } from '../types/auth.types'

class AuthService {
  private readonly endpoints = {
    login: '/auth/login',
    me: '/auth/me',
    verify: '/auth/verify'
  }

  /**
   * Realiza o login do usuário
   */
  async login(credentials: LoginCredentials): Promise<AuthToken> {
    try {
      const response = await api.post<AuthToken>(this.endpoints.login, credentials)
      const token = response.data

      // Armazena o token
      apiClient.setToken(token.access_token)

      return token
    } catch (error) {
      throw this.handleError(error)
    }
  }

  /**
   * Obtém informações do usuário autenticado
   */
  async getCurrentUser(): Promise<User> {
    try {
      const response = await api.get<User>(this.endpoints.me)
      return response.data
    } catch (error) {
      throw this.handleError(error)
    }
  }

  /**
   * Verifica se o token ainda é válido
   */
  async verifyToken(): Promise<boolean> {
    try {
      await api.post(this.endpoints.verify)
      return true
    } catch (error) {
      return false
    }
  }

  /**
   * Realiza o logout do usuário
   */
  logout(): void {
    localStorage.removeItem('auth_token')
  }

  /**
   * Verifica se o usuário está autenticado
   */
  isAuthenticated(): boolean {
    const token = localStorage.getItem('auth_token')
    return !!token
  }

  /**
   * Trata erros da API
   */
  private handleError(error: any): Error {
    if (error.response) {
      // Erro retornado pela API
      const message = error.response.data?.detail || 'Erro ao processar requisição'
      return new Error(message)
    } else if (error.request) {
      // Requisição foi feita mas não houve resposta
      return new Error('Servidor não respondeu. Verifique se o backend está rodando.')
    } else {
      // Erro ao configurar a requisição
      return new Error('Erro ao fazer requisição')
    }
  }
}

// Singleton
export const authService = new AuthService()
export default authService
