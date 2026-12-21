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
const Escalations = lazy(() => import('./pages/Escalations.jsx'))
const Outlook = lazy(() => import('./pages/Outlook.jsx'))
const Portal = lazy(() => import('./pages/Portal.jsx'))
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

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AuthProvider>
      <BrowserRouter>
        {/* Each screen is downloaded when it is first opened, so the first page shows quickly */}
        <Suspense fallback={<p className="muted" style={{ padding: 24 }}>Loading…</p>}>
        <Routes>
          <Route path="/login" element={<Login />} />
          {/* The client's own page: reached by link, no CRM account */}
          <Route path="/u/:code" element={<Portal />} />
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
            <Route path="/escalations" element={<Escalations />} />
            <Route path="/outlook" element={<Outlook />} />
            <Route path="/admin/users" element={<AdminOnly><Users /></AdminOnly>} />
            <Route path="/admin/defaults" element={<AdminOnly><Defaults /></AdminOnly>} />
            <Route path="/admin/settings" element={<AdminOnly><Settings /></AdminOnly>} />
            <Route path="/admin/emails" element={<AdminOnly><Emails /></AdminOnly>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  </React.StrictMode>,
)
