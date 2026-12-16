import { NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { api } from '../api/index.js'
import Logo from './Logo.jsx'

const DashIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="7" height="9" rx="1.5" />
    <rect x="14" y="3" width="7" height="5" rx="1.5" />
    <rect x="14" y="12" width="7" height="9" rx="1.5" />
    <rect x="3" y="16" width="7" height="5" rx="1.5" />
  </svg>
)

const QuoteIcon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M22 2 11 13" />
    <path d="M22 2 15 22l-4-9-9-4 20-7z" />
  </svg>
)

export default function Layout() {
  const { user, logout } = useAuth()
  const initials = user.name.split(' ').map((p) => p[0]).join('').slice(0, 2)

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <Logo />
          <span className="crm-tag">CRM</span>
        </div>
        <nav className="nav">
          <NavLink to="/" end className="nav-link">
            <DashIcon /> Dashboard
          </NavLink>
          <NavLink to="/send-quote" className="nav-link">
            <QuoteIcon /> Send quote
          </NavLink>
        </nav>
        <div className="sidebar-user">
          <div className="avatar">{initials}</div>
          <div className="who">
            <strong>{user.name}</strong>
            <span>{user.email}</span>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={logout}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="main">
        {api.isMock && (
          <div className="sample-banner" role="note">
            Sample data. These leads and prices are made up; no real backend is connected.
          </div>
        )}
        <Outlet />
      </main>
    </div>
  )
}
