import { createContext, useContext, useState, useEffect, ReactNode } from 'react'
import { authService } from '../services/auth.service'
import { User, LoginCredentials } from '../types/auth.types'

interface AuthContextType {
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  login: (credentials: LoginCredentials) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

interface AuthProviderProps {
  children: ReactNode
}

export function AuthProvider({ children }: AuthProviderProps): React.JSX.Element {
  const [user, setUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    checkAuth()
  }, [])

  const checkAuth = async (): Promise<void> => {
    try {
      console.log('🔍 [Auth] Verificando autenticação...')
      if (authService.isAuthenticated()) {
        console.log('🔑 [Auth] Token encontrado, verificando validade...')
        const isValid = await authService.verifyToken()
        
        if (isValid) {
          console.log('✅ [Auth] Token válido, buscando dados do usuário...')
          const userData = await authService.getCurrentUser()
          setUser(userData)
          console.log('✅ [Auth] Usuário autenticado:', userData.username)
        } else {
          console.log('❌ [Auth] Token inválido, fazendo logout...')
          authService.logout()
        }
      } else {
        console.log('ℹ️ [Auth] Nenhum token encontrado')
      }
    } catch (error) {
      console.error('❌ [Auth] Erro ao verificar autenticação:', error)
      authService.logout()
    } finally {
      setIsLoading(false)
    }
  }

  const login = async (credentials: LoginCredentials): Promise<void> => {
    try {
      console.log('🔐 [Auth] Tentando fazer login...', credentials.username)
      await authService.login(credentials)
      console.log('✅ [Auth] Login bem-sucedido, buscando dados do usuário...')
      const userData = await authService.getCurrentUser()
      setUser(userData)
      console.log('✅ [Auth] Usuário logado:', userData.username)
    } catch (error) {
      console.error('❌ [Auth] Erro no login:', error)
      throw error
    }
  }

  const logout = (): void => {
    authService.logout()
    setUser(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
