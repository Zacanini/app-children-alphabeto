import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import ThemeToggle from './ThemeToggle'
import logoSvg from '../assets/logo.svg'
import '../styles/components/Login.css'

function Login(): React.JSX.Element {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const { login } = useAuth()

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault()
    setError('')
    setIsLoading(true)

    try {
      await login({ username, password })
    } catch (err: any) {
      setError(err.message || 'Erro ao fazer login')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="login-layout">
      {/* Lado esquerdo - Branding */}
      <div className="login-branding">
        <div className="login-branding-content">
          <div className="login-logo">
            <img src={logoSvg} alt="Alphabeto Logo" className="login-logo-img" />
          </div>
          <h1>Alphabeto</h1>
          <p>Sistema de alfabetização infantil com tecnologia moderna</p>
        </div>
      </div>

      {/* Lado direito - Formulário */}
      <div className="login-form-container">
        <div className="login-theme-toggle">
          <ThemeToggle />
        </div>

        <div className="login-form-wrapper">
          <div className="login-form-header">
            <h2>Bem-vindo de volta</h2>
            <p>Faça login para acessar o sistema</p>
          </div>

          <form onSubmit={handleSubmit} className="login-form">
            <div className="form-group">
              <label htmlFor="username">Usuário</label>
              <input
                id="username"
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Digite seu usuário"
                required
                disabled={isLoading}
                autoComplete="username"
              />
            </div>

            <div className="form-group">
              <label htmlFor="password">Senha</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Digite sua senha"
                required
                disabled={isLoading}
                autoComplete="current-password"
              />
            </div>

            {error && (
              <div className="login-error">
                <span>⚠️</span>
                <span>{error}</span>
              </div>
            )}

            <button type="submit" className="login-button" disabled={isLoading}>
              {isLoading ? 'Autenticando...' : 'Entrar'}
            </button>
          </form>

          <div className="login-divider">
            Credenciais de teste
          </div>

          <div className="login-hint">
            <strong>Acesso de demonstração</strong>
            <div className="login-hint-item">
              <span>Usuário:</span>
              <code>admin</code>
            </div>
            <div className="login-hint-item">
              <span>Senha:</span>
              <code>admin123</code>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Login
