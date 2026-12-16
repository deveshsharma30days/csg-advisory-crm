import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { api } from '../api/index.js'
import Logo from '../components/Logo.jsx'

export default function Login() {
  const { user, ready, login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (ready && user) return <Navigate to="/" replace />

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login(email, password)
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-page">
      <div className="blob blob-a" />
      <div className="blob blob-b" />
      <form className="card login-card" onSubmit={submit}>
        <Logo size={30} />
        <span className="pill">Executive sign in</span>
        <h1>
          Welcome to the <span className="grad-text">CRM</span>
        </h1>
        <p className="muted">Sign in with your email address and password.</p>

        <label className="field">
          <span>Email</span>
          <input
            type="email"
            autoComplete="username"
            placeholder="you@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </label>

        {error && (
          <div className="error" role="alert">
            {error}
          </div>
        )}

        <button className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </button>

        {api.isMock && (
          <p className="hint">
            Local demo. Use the demo account in <code>src/api/mock/seed.js</code>. Do not enter a real password here.
          </p>
        )}
      </form>
    </div>
  )
}
