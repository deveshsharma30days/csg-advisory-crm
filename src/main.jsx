import React from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthContext.jsx'
import Layout from './components/Layout.jsx'
import Login from './pages/Login.jsx'
import ChangePassword from './pages/ChangePassword.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Tasks from './pages/Tasks.jsx'
import Leads from './pages/Leads.jsx'
import LeadForm from './pages/LeadForm.jsx'
import LeadDetail from './pages/LeadDetail.jsx'
import ImportLeads from './pages/ImportLeads.jsx'
import Quotations from './pages/Quotations.jsx'
import QuotationEditor from './pages/QuotationEditor.jsx'
import Outlook from './pages/Outlook.jsx'
import Portal from './pages/Portal.jsx'
import Users from './pages/admin/Users.jsx'
import Defaults from './pages/admin/Defaults.jsx'
import Settings from './pages/admin/Settings.jsx'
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
        <Routes>
          <Route path="/login" element={<Login />} />
          {/* The client's own page: reached by link, no CRM account */}
          <Route path="/portal/:token" element={<Portal />} />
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
            <Route path="/outlook" element={<Outlook />} />
            <Route path="/admin/users" element={<AdminOnly><Users /></AdminOnly>} />
            <Route path="/admin/defaults" element={<AdminOnly><Defaults /></AdminOnly>} />
            <Route path="/admin/settings" element={<AdminOnly><Settings /></AdminOnly>} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  </React.StrictMode>,
)
