import { useState } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { RiscoCorteProvider } from '../contexts/RiscoCorteContext'
import { DistribuicaoProvider } from '../contexts/DistribuicaoContext'
import CalculoMedioPeca from './CalculoMedioPeca'
import HistoricoRiscos from './HistoricoRiscos'
import HistoricoDistribuicao from './HistoricoDistribuicao'
import Distribuicao from './Distribuicao'
import Debrum from './debrum/Debrum'
import ThemeToggle from './ThemeToggle'
import logoSvg from '../assets/logo.svg'
import '../styles/components/Dashboard.css'

// ============================================
// ÍCONES SVG INLINE (sem dependência externa)
// ============================================
const icons = {
  dashboard: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </svg>
  ),
  calculadora: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 2h16a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z" />
      <path d="M6 6h12v4H6z" />
      <circle cx="8" cy="15" r="0.5" fill="currentColor" />
      <circle cx="12" cy="15" r="0.5" fill="currentColor" />
      <circle cx="16" cy="15" r="0.5" fill="currentColor" />
      <circle cx="8" cy="18.5" r="0.5" fill="currentColor" />
      <circle cx="12" cy="18.5" r="0.5" fill="currentColor" />
      <circle cx="16" cy="18.5" r="0.5" fill="currentColor" />
    </svg>
  ),
  historico: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  ),
  distribuicao: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M16 3h5v5" />
      <path d="M8 3H3v5" />
      <path d="M21 3l-7 7" />
      <path d="M3 3l7 7" />
      <path d="M3 21l7-7" />
      <path d="M21 21l-7-7" />
      <path d="M16 21h5v-5" />
      <path d="M8 21H3v-5" />
    </svg>
  ),
  historicoDistrib: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="9" y1="13" x2="15" y2="13" />
      <line x1="9" y1="17" x2="15" y2="17" />
    </svg>
  ),
  config: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  ),
  logout: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  ),
  collapse: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <line x1="3" y1="12" x2="21" y2="12" />
      <line x1="3" y1="6" x2="21" y2="6" />
      <line x1="3" y1="18" x2="21" y2="18" />
    </svg>
  ),
  vies: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3l12 18" />
      <path d="M3 8h18" />
      <path d="M3 16h18" />
    </svg>
  ),
}

const NAV_ITEMS = [
  { key: 'dashboard', label: 'Dashboard', icon: icons.dashboard },
  { key: 'calculo-medio', label: 'Cálculo Médio/Peça', icon: icons.calculadora },
  { key: 'historico', label: 'Histórico de Riscos', icon: icons.historico },
  { key: 'distribuicao', label: 'Distribuição de Tecido', icon: icons.distribuicao },
  { key: 'historico-distribuicao', label: 'Histórico Distribuição', icon: icons.historicoDistrib },
  { key: 'debrum', label: 'Debrum / Viés', icon: icons.vies },
  { key: 'settings', label: 'Configurações', icon: icons.config },
] as const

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
            <div className="sidebar-logo" onClick={() => setSidebarCollapsed(!sidebarCollapsed)}>
              <img src={logoSvg} alt="Alphabeto" className="sidebar-logo-img" />
            </div>
            {!sidebarCollapsed && (
              <button
                className="sidebar-toggle-btn"
                onClick={() => setSidebarCollapsed(true)}
                title="Recolher sidebar"
              >
                {icons.collapse}
              </button>
            )}
          </div>

          <nav className="sidebar-nav">
            {NAV_ITEMS.map(item => (
              <div
                key={item.key}
                className={`sidebar-nav-item ${activeView === item.key ? 'active' : ''}`}
                onClick={() => setActiveView(item.key)}
                title={sidebarCollapsed ? item.label : undefined}
              >
                <span className="sidebar-nav-icon">{item.icon}</span>
                {!sidebarCollapsed && <span className="sidebar-nav-text">{item.label}</span>}
              </div>
            ))}
          </nav>

          <div className="sidebar-footer">
            <div className="user-menu" title={sidebarCollapsed ? user?.username : undefined}>
              <div className="user-avatar">{user?.username?.charAt(0).toUpperCase()}</div>
              {!sidebarCollapsed && (
                <div className="user-info">
                  <div className="user-name">{user?.username}</div>
                  <div className="user-role">Administrador</div>
                </div>
              )}
            </div>
            <button
              className="sidebar-logout-btn"
              onClick={logout}
              title={sidebarCollapsed ? 'Sair' : undefined}
            >
              <span className="sidebar-nav-icon">{icons.logout}</span>
              {!sidebarCollapsed && <span>Sair</span>}
            </button>
          </div>
        </aside>

        {/* Content area */}
        <main className="content-area">
          <div className="toolbar">
            <div className="toolbar-left">
              <h1 className="toolbar-title">
                {NAV_ITEMS.find(i => i.key === activeView)?.label ?? 'Dashboard'}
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
            {activeView === 'debrum' && <Debrum />}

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
