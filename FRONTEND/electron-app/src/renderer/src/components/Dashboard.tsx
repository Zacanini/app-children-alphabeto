import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { RiscoCorteProvider } from '../contexts/RiscoCorteContext'
import { DistribuicaoProvider } from '../contexts/DistribuicaoContext'
import CalculoMedioPeca from './CalculoMedioPeca'
import HistoricoRiscos from './HistoricoRiscos'
import HistoricoDistribuicao from './HistoricoDistribuicao'
import Distribuicao from './Distribuicao'
import ThemeToggle from './ThemeToggle'
import logoSvg from '../assets/logo.svg'
import '../styles/components/Dashboard.css'

function Dashboard(): React.JSX.Element {
  const { user, logout } = useAuth()
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [activeView, setActiveView] = useState('dashboard')

  return (
    <RiscoCorteProvider>
    <DistribuicaoProvider>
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
              className={`sidebar-nav-item ${activeView === 'calculo-medio' ? 'active' : ''}`}
              onClick={() => setActiveView('calculo-medio')}
            >
              <span className="sidebar-nav-icon">📊</span>
              <span className="sidebar-nav-text">Cálculo Médio/Peça</span>
            </div>

            <div
              className={`sidebar-nav-item ${activeView === 'historico' ? 'active' : ''}`}
              onClick={() => setActiveView('historico')}
            >
              <span className="sidebar-nav-icon">📋</span>
              <span className="sidebar-nav-text">Histórico de Riscos</span>
            </div>

            <div
              className={`sidebar-nav-item ${activeView === 'distribuicao' ? 'active' : ''}`}
              onClick={() => setActiveView('distribuicao')}
            >
              <span className="sidebar-nav-icon">📦</span>
              <span className="sidebar-nav-text">Distribuição de Tecido</span>
            </div>

            <div
              className={`sidebar-nav-item ${activeView === 'historico-distribuicao' ? 'active' : ''}`}
              onClick={() => setActiveView('historico-distribuicao')}
            >
              <span className="sidebar-nav-icon">📋</span>
              <span className="sidebar-nav-text">Histórico Distribuição</span>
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
                {activeView === 'calculo-medio' && 'Cálculo de Peso Médio por Peça'}
                {activeView === 'historico' && 'Histórico de Riscos de Corte'}
                {activeView === 'distribuicao' && 'Distribuição de Tecido'}
                {activeView === 'historico-distribuicao' && 'Histórico de Distribuições'}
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
                        <li>✅ Cálculo Peso Médio</li>
                        <li>✅ Distribuição de Tecido</li>
                        <li>✅ Layout Desktop</li>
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
                      <button className="btn btn-primary" onClick={() => setActiveView('calculo-medio')}>
                        📊 Calcular Peso Médio
                      </button>
                      <button className="btn btn-secondary" onClick={() => setActiveView('historico')}>
                        📋 Ver Histórico
                      </button>
                      <button className="btn btn-secondary" onClick={() => setActiveView('distribuicao')}>
                        📦 Distribuição
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* View: Cálculo Médio por Peça */}
            {activeView === 'calculo-medio' && <CalculoMedioPeca />}

            {/* View: Histórico de Riscos */}
            {activeView === 'historico' && <HistoricoRiscos />}

            {/* View: Distribuição de Tecido */}
            {activeView === 'distribuicao' && <Distribuicao />}

            {/* View: Histórico de Distribuições */}
            {activeView === 'historico-distribuicao' && <HistoricoDistribuicao />}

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
    </DistribuicaoProvider>
    </RiscoCorteProvider>
  )
}

export default Dashboard
