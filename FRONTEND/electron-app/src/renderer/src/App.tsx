import { AuthProvider, useAuth } from './contexts/AuthContext'
import { CalculoProvider } from './contexts/CalculoContext'
import Login from './components/Login'
import Dashboard from './components/Dashboard'

function AppContent(): React.JSX.Element {
  const { isAuthenticated, isLoading } = useAuth()

  if (isLoading) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '100vh'
        }}
      >
        <div style={{ textAlign: 'center' }}>
          <h2>Carregando...</h2>
          <p>Verificando autenticação</p>
        </div>
      </div>
    )
  }

  return isAuthenticated ? (
    <CalculoProvider>
      <Dashboard />
    </CalculoProvider>
  ) : (
    <Login />
  )
}

function App(): React.JSX.Element {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}

export default App