import React, { Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext.jsx'
import Layout from './components/Layout.jsx'
import Login from './pages/Login.jsx'
const ChangePassword = lazy(() => import('./pages/ChangePassword.jsx'))
import Dashboard from './pages/Dashboard.jsx'
const Tasks = lazy(() => import('./pages/Tasks.jsx'))
const Leads = lazy(() => import('./pages/Leads.jsx'))
const LeadForm = lazy(() => import('./pages/LeadForm.jsx'))
const LeadDetail = lazy(() => import('./pages/LeadDetail.jsx'))
const ImportLeads = lazy(() => import('./pages/ImportLeads.jsx'))
const Quotations = lazy(() => import('./pages/Quotations.jsx'))
const QuotationEditor = lazy(() => import('./pages/QuotationEditor.jsx'))
const Newsletters = lazy(() => import('./pages/Newsletters.jsx'))
const NewsletterEditor = lazy(() => import('./pages/NewsletterEditor.jsx'))
const DueDates = lazy(() => import('./pages/DueDates.jsx'))
const Escalations = lazy(() => import('./pages/Escalations.jsx'))
const Replies = lazy(() => import('./pages/Replies.jsx'))
const Outlook = lazy(() => import('./pages/Outlook.jsx'))
const Portal = lazy(() => import('./pages/Portal.jsx'))
const Pay = lazy(() => import('./pages/Pay.jsx'))
const Users = lazy(() => import('./pages/admin/Users.jsx'))
const Defaults = lazy(() => import('./pages/admin/Defaults.jsx'))
const Settings = lazy(() => import('./pages/admin/Settings.jsx'))
const Emails = lazy(() => import('./pages/admin/Emails.jsx'))
import './styles.css'

// Signed in, and not stuck on a temporary password.
function Protected({ children, allowTemp }) {
  const { user, ready } = useAuth()
  if (!ready) return null
  if (!user) return <Navigate to="/login" replace />
  if (user.must_change_password && !allowTemp) return <Navigate to="/change-password" replace />
  return children
}
// Hidden from agents. The server refuses them as well (403).
function AdminOnly({ children }) {
  const { isAdmin } = useAuth()
  return isAdmin ? children : <Navigate to="/" replace />
}

// After a new version goes live, a screen opened in an old tab asks for a file
// that no longer exists. Load the page again once, so it gets the new files.
window.addEventListener('vite:preloadError', (e) => {
  if (sessionStorage.getItem('csgcrm.reloaded')) return
  e.preventDefault()
  sessionStorage.setItem('csgcrm.reloaded', '1')
  window.location.reload()
})
setTimeout(() => sessionStorage.removeItem('csgcrm.reloaded'), 10000)

// A screen that fails shows what went wrong instead of a white page.
class Crash extends React.Component {
  state = { error: null }
  static getDerivedStateFromError(error) { return { error } }
  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const stale = /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(String(error?.message))
    return (
      <div style={{ maxWidth: 560, margin: '80px auto', padding: 24, fontFamily: 'system-ui, sans-serif' }}>
        <h1 style={{ fontSize: 18 }}>{stale ? 'A new version of the CRM is out' : 'This screen could not be shown'}</h1>
        <p>{stale ? 'Load the page again to get it.' : 'Loading the page again usually helps. If it comes back, send this line to support:'}</p>
        {!stale && <pre style={{ whiteSpace: 'pre-wrap', background: '#f4f5f7', padding: 12, borderRadius: 8, fontSize: 12 }}>{String(error?.message || error)}</pre>}
        <p><button className="btn btn-primary" onClick={() => window.location.reload()}>Load again</button> <a className="btn" href="/">Go to the dashboard</a></p>
      </div>
    )
  }
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <BrowserRouter>
        {/* Each screen is downloaded when it is first opened, so the first page shows quickly */}
        <Crash>
        <Suspense fallback={<p className="muted" style={{ padding: 24 }}>Loading…</p>}>
        <Routes>
          <Route path="/login" element={<Login />} />
          {/* The client's own page: reached by link, no CRM account */}
          <Route path="/u/:code" element={<Portal />} />
          <Route path="/pay" element={<Pay />} />
          <Route path="/change-password" element={<Protected allowTemp><ChangePassword /></Protected>} />
          <Route element={<Protected><Layout /></Protected>}>
            <Route path="/" element={<Dashboard />} />
            <Route path="/tasks" element={<Tasks />} />
            <Route path="/leads" element={<Leads />} />
            <Route path="/leads/new" element={<LeadForm />} />
            <Route path="/leads/:id" element={<LeadDetail />} />
            <Route path="/leads/:id/edit" element={<LeadForm />} />
            <Route path="/import" element={<ImportLeads />} />
            <Route path="/quotations" element={<Quotations />} />
            <Route path="/quotations/:id" element={<QuotationEditor />} />
            <Route path="/newsletters" element={<Newsletters />} />
            <Route path="/newsletters/:id" element={<NewsletterEditor />} />
            <Route path="/due-dates" element={<DueDates />} />
            <Route path="/escalations" element={<Escalations />} />
            <Route path="/replies" element={<Replies />} />
            <Route path="/outlook" element={<Outlook />} />
            <Route path="/admin/users" element={<AdminOnly><Users /></AdminOnly>} />
            <Route path="/admin/defaults" element={<AdminOnly><Defaults /></AdminOnly>} />
            <Route path="/admin/settings" element={<AdminOnly><Settings /></AdminOnly>} />
            <Route path="/admin/emails" element={<AdminOnly><Emails /></AdminOnly>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        </Crash>
      </BrowserRouter>
    </AuthProvider>
  </React.StrictMode>,
)
