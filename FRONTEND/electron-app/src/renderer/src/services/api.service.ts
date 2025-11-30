import axios, { AxiosInstance, AxiosError, InternalAxiosRequestConfig } from 'axios'

class ApiClient {
  private client: AxiosInstance

  constructor() {
    this.client = axios.create({
      baseURL: 'http://localhost:8000',
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json'
      }
    })

    this.setupInterceptors()
  }

  private setupInterceptors(): void {
    // Interceptor de requisição - Adiciona o token automaticamente
    this.client.interceptors.request.use(
      (config: InternalAxiosRequestConfig) => {
        console.log(`📤 [API] ${config.method?.toUpperCase()} ${config.url}`)
        const token = this.getToken()
        if (token && config.headers) {
          config.headers.Authorization = `Bearer ${token}`
          console.log('🔑 [API] Token adicionado à requisição')
        }
        return config
      },
      (error: AxiosError) => {
        console.error('❌ [API] Erro na requisição:', error)
        return Promise.reject(error)
      }
    )

    // Interceptor de resposta - Trata erros de autenticação
    this.client.interceptors.response.use(
      (response) => {
        console.log(`✅ [API] ${response.status} ${response.config.url}`)
        return response
      },
      (error: AxiosError) => {
        if (error.code === 'ERR_NETWORK') {
          console.error('🔌 [API] Erro de rede - Backend não está acessível')
        } else if (error.response) {
          console.error(`❌ [API] ${error.response.status} ${error.config?.url}`)
        } else {
          console.error('❌ [API] Erro desconhecido:', error.message)
        }
        
        if (error.response?.status === 401) {
          // Token inválido ou expirado
          console.log('🔓 [API] Token inválido, limpando...')
          this.clearToken()
          // Redirecionar para login será feito pelo componente
        }
        return Promise.reject(error)
      }
    )
  }

  private getToken(): string | null {
    return localStorage.getItem('auth_token')
  }

  private clearToken(): void {
    localStorage.removeItem('auth_token')
  }

  public setToken(token: string): void {
    localStorage.setItem('auth_token', token)
  }

  public getClient(): AxiosInstance {
    return this.client
  }
}

// Singleton
export const apiClient = new ApiClient()
export default apiClient.getClient()
