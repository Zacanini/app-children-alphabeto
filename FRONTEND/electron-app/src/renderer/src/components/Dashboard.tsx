import { useAuth } from '../contexts/AuthContext'
import PdfUpload from './PdfUpload'

function Dashboard(): React.JSX.Element {
  const { user, logout } = useAuth()

  return (
    <div style={{ padding: '20px', maxWidth: '800px', margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '30px'
        }}
      >
        <div>
          <h1>Bem-vindo, {user?.username}! 🎉</h1>
          <p style={{ color: '#888', marginTop: '5px' }}>ID: {user?.id}</p>
        </div>
        <button
          onClick={logout}
          style={{
            padding: '10px 20px',
            backgroundColor: '#dc3545',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: '600'
          }}
        >
          Sair
        </button>
      </div>

      <div
        style={{
          backgroundColor: '#1e1e1e',
          padding: '20px',
          borderRadius: '8px',
          marginBottom: '20px'
        }}
      >
        <h2>Dashboard Principal</h2>
        <p>Você está autenticado e pode acessar todas as funcionalidades do sistema.</p>
      </div>

      <div
        style={{
          backgroundColor: '#1e1e1e',
          padding: '20px',
          borderRadius: '8px'
        }}
      >
        <h3>Funcionalidades Disponíveis:</h3>
        <ul style={{ lineHeight: '2' }}>
          <li>✅ Sistema de autenticação JWT implementado</li>
          <li>✅ Proteção de rotas ativas</li>
          <li>✅ Upload de PDF (protegido)</li>
          <li>✅ Gerenciamento de sessão</li>
          <li>🚀 Mais funcionalidades em breve...</li>
        </ul>
      </div>

      {/* Componente de Upload de PDF */}
      <PdfUpload />
    </div>
  )
}

export default Dashboard
