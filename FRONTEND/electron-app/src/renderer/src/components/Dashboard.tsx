import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import PdfUpload from './PdfUpload'
import Calculos from './Calculos'
import ThemeToggle from './ThemeToggle'
import logoSvg from '../assets/logo.svg'
import '../styles/components/Dashboard.css'

function Dashboard(): React.JSX.Element {
  const { user, logout } = useAuth()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [activeView, setActiveView] = useState('dashboard')

  return (
    <div className="desktop-layout">
      {/* Titlebar estilo Windows/Mac */}
      <div className="titlebar">
        <div className="titlebar-left">
          <span className="titlebar-title">Children Alphabeto</span>
        </div>
        <div className="titlebar-right">
          <ThemeToggle />
        </div>
      </div>

      {/* Main content com sidebar */}
      <div className="desktop-main">
        {/* Sidebar */}
        <aside className={`sidebar ${sidebarCollapsed ? 'collapsed' : ''}`}>
          <div className="sidebar-header">
            <div className="sidebar-logo">
              <div className="sidebar-logo-icon">
                <img src={logoSvg} alt="Alphabeto" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
              </div>
              {!sidebarCollapsed && <span>Alphabeto</span>}
            </div>
          </div>

          <nav className="sidebar-nav">
            <div
              className={`sidebar-nav-item ${activeView === 'dashboard' ? 'active' : ''}`}
              onClick={() => setActiveView('dashboard')}
            >
              <span className="sidebar-nav-icon">📊</span>
              <span className="sidebar-nav-text">Dashboard</span>
            </div>

            <div
              className={`sidebar-nav-item ${activeView === 'upload' ? 'active' : ''}`}
              onClick={() => setActiveView('upload')}
            >
              <span className="sidebar-nav-icon">📄</span>
              <span className="sidebar-nav-text">Upload PDF</span>
            </div>

            <div
              className={`sidebar-nav-item ${activeView === 'calculos' ? 'active' : ''}`}
              onClick={() => setActiveView('calculos')}
            >
              <span className="sidebar-nav-icon">📐</span>
              <span className="sidebar-nav-text">Cálculos</span>
            </div>

            <div
              className={`sidebar-nav-item ${activeView === 'activities' ? 'active' : ''}`}
              onClick={() => setActiveView('activities')}
            >
              <span className="sidebar-nav-icon">🎮</span>
              <span className="sidebar-nav-text">Atividades</span>
            </div>

            <div
              className={`sidebar-nav-item ${activeView === 'progress' ? 'active' : ''}`}
              onClick={() => setActiveView('progress')}
            >
              <span className="sidebar-nav-icon">📈</span>
              <span className="sidebar-nav-text">Progresso</span>
            </div>

            <div
              className={`sidebar-nav-item ${activeView === 'settings' ? 'active' : ''}`}
              onClick={() => setActiveView('settings')}
            >
              <span className="sidebar-nav-icon">⚙️</span>
              <span className="sidebar-nav-text">Configurações</span>
            </div>
          </nav>

          <div className="sidebar-footer">
            <div className="user-menu">
              <div className="user-avatar">{user?.username?.charAt(0).toUpperCase()}</div>
              {!sidebarCollapsed && (
                <div className="user-info">
                  <div className="user-name">{user?.username}</div>
                  <div className="user-role">Administrador</div>
                </div>
              )}
            </div>
            <button
              className="btn btn-secondary"
              onClick={logout}
              style={{ width: '100%', marginTop: 'var(--spacing-sm)' }}
            >
              {!sidebarCollapsed ? '🚪 Sair' : '🚪'}
            </button>
          </div>
        </aside>

        {/* Content area */}
        <main className="content-area">
          <div className="toolbar">
            <div className="toolbar-left">
              <button
                className="btn btn-icon btn-secondary"
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                title={sidebarCollapsed ? 'Expandir sidebar' : 'Recolher sidebar'}
              >
                {sidebarCollapsed ? '→' : '←'}
              </button>
              <h1 className="toolbar-title">
                {activeView === 'dashboard' && 'Dashboard'}
                {activeView === 'upload' && 'Upload de Documentos'}
                {activeView === 'calculos' && 'Cálculos de Produção'}
                {activeView === 'activities' && 'Atividades'}
                {activeView === 'progress' && 'Progresso'}
                {activeView === 'settings' && 'Configurações'}
              </h1>
            </div>
            <div className="toolbar-right">
              <span className="status-badge success">● Online</span>
            </div>
          </div>

          <div className="content-scroll">
            {/* View: Dashboard */}
            {activeView === 'dashboard' && (
              <>
                <div className="dashboard-grid">
                  <div className="card">
                    <div className="card-header">
                      <h3 className="card-title">Bem-vindo!</h3>
                      <span className="status-badge info">Ativo</span>
                    </div>
                    <div className="card-body">
                      <p>
                        Olá, <strong>{user?.username}</strong>! 👋
                      </p>
                      <p style={{ marginTop: 'var(--spacing-sm)', fontSize: 'var(--font-size-xs)' }}>
                        ID: {user?.id}
                      </p>
                    </div>
                  </div>

                  <div className="card">
                    <div className="card-header">
                      <h3 className="card-title">Status do Sistema</h3>
                    </div>
                    <div className="card-body">
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--spacing-sm)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Autenticação:</span>
                          <span className="status-badge success">✓ Ativa</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Backend:</span>
                          <span className="status-badge success">✓ Conectado</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Sessão:</span>
                          <span className="status-badge success">✓ Válida</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="card">
                    <div className="card-header">
                      <h3 className="card-title">Recursos</h3>
                    </div>
                    <div className="card-body">
                      <ul style={{ listStyle: 'none', padding: 0, lineHeight: 1.8 }}>
                        <li>✅ Sistema JWT</li>
                        <li>✅ Tema Dark/Light</li>
                        <li>✅ Upload PDF</li>
                        <li>✅ Layout Desktop</li>
                        <li>🚀 Em desenvolvimento...</li>
                      </ul>
                    </div>
                  </div>
                </div>

                <div className="card">
                  <div className="card-header">
                    <h3 className="card-title">Atalhos Rápidos</h3>
                  </div>
                  <div className="card-body">
                    <div style={{ display: 'flex', gap: 'var(--spacing-sm)', flexWrap: 'wrap' }}>
                      <button className="btn btn-primary" onClick={() => setActiveView('upload')}>
                        📄 Fazer Upload
                      </button>
                      <button className="btn btn-secondary" onClick={() => setActiveView('activities')}>
                        🎮 Ver Atividades
                      </button>
                      <button className="btn btn-secondary" onClick={() => setActiveView('progress')}>
                        📈 Ver Progresso
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* View: Upload */}
            {activeView === 'upload' && <PdfUpload />}

            {/* View: Calculos */}
            {activeView === 'calculos' && <Calculos />}

            {/* View: Activities */}
            {activeView === 'activities' && (
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">Atividades de Alfabetização</h3>
                </div>
                <div className="card-body">
                  <p>Módulo de atividades em desenvolvimento...</p>
                </div>
              </div>
            )}

            {/* View: Progress */}
            {activeView === 'progress' && (
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">Acompanhamento de Progresso</h3>
                </div>
                <div className="card-body">
                  <p>Módulo de progresso em desenvolvimento...</p>
                </div>
              </div>
            )}

            {/* View: Settings */}
            {activeView === 'settings' && (
              <div className="card">
                <div className="card-header">
                  <h3 className="card-title">Configurações do Sistema</h3>
                </div>
                <div className="card-body">
                  <p>Módulo de configurações em desenvolvimento...</p>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  )
}

export default Dashboard
