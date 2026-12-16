import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { api } from '../api/index.js'
import Logo from '../components/Logo.jsx'

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID
const GSI_SRC = 'https://accounts.google.com/gsi/client'

function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = GSI_SRC
    s.async = true
    s.onload = resolve
    s.onerror = () => reject(new Error('Could not load Google sign-in. Check your internet connection.'))
    document.head.appendChild(s)
  })
}

export default function Login() {
  const { user, ready, loginWithGoogle, loginDemo } = useAuth()
  const navigate = useNavigate()
  const slot = useRef(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const run = async (fn) => {
    setError('')
    setBusy(true)
    try {
      await fn()
      navigate('/', { replace: true })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!CLIENT_ID) return
    let cancelled = false
    loadGoogleScript()
      .then(() => {
        if (cancelled || !slot.current) return
        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: (res) => run(() => loginWithGoogle(res.credential)),
        })
        window.google.accounts.id.renderButton(slot.current, {
          theme: 'outline',
          size: 'large',
          shape: 'rectangular',
          text: 'signin_with',
          width: 340,
        })
      })
      .catch((e) => !cancelled && setError(e.message))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (ready && user) return <Navigate to="/" replace />

  return (
    <div className="login-page">
      <aside className="login-brand">
        <Logo size={20} />
        <div>
          <h2>Leads, statuses and quotes in one place.</h2>
          <p>The internal workspace for the CSG Advisory team.</p>
        </div>
        <small>Internal use only</small>
      </aside>

      <main className="login-form">
        <div className="login-card">
          <h1>Sign in</h1>
          <p className="muted">Use your Google account to continue.</p>

          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}

          {CLIENT_ID ? (
            <div className="google-slot" ref={slot} aria-busy={busy} />
          ) : (
            <>
              <div className="setup-note" role="note">
                Google sign-in is not set up yet. Add <code>VITE_GOOGLE_CLIENT_ID</code> to <code>.env.local</code>.
              </div>
              {api.loginDemo && (
                <button className="btn btn-primary btn-block" disabled={busy} onClick={() => run(loginDemo)}>
                  {busy ? 'Signing in…' : 'Continue as demo executive'}
                </button>
              )}
            </>
          )}

          {api.isMock && <p className="hint">Local demo on sample data.</p>}
        </div>
      </main>
    </div>
  )
}
