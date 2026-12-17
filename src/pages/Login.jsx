import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { canSwitchMode, enterDemo, isMock, leaveDemo, takeDemoRole } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { ErrorBox, FieldError } from '../components/ui.jsx'

export default function Login() {
  const { user, login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [demo, setDemo] = useState([])

  // Demo accounts exist only in the in-browser demo, never on the real server.
  useEffect(() => {
    if ((import.meta.env.VITE_API_MODE !== 'http' || import.meta.env.VITE_ALLOW_DEMO === 'true') && isMock) {
      import('../api/mock/seed.js').then((m) => {
        setDemo(m.DEMO_USERS)
        // Came here from "Open the demo as …" on the real sign-in page.
        // Read it once: reading also clears it.
        const role = takeDemoRole()
        const picked = role && m.DEMO_USERS.find((d) => d.role === role)
        if (picked) submit(null, picked)
      })
    }
  }, [])

  if (user) return <Navigate to={user.must_change_password ? '/change-password' : '/'} replace />

  const submit = async (e, creds) => {
    e?.preventDefault()
    setError(null)
    setBusy(true)
    try {
      await login(creds?.email ?? email, creds?.password ?? password)
    } catch (err) {
      setError(err.code === 'too_many_attempts' ? { message: 'Too many failed attempts. Please wait 15 minutes and try again.' } : err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-logo"><span className="rail-logo">C</span> CSG Advisory <span className="muted">CRM</span></div>
        <h1>Sign in</h1>
        <p className="muted">{isMock ? 'This is the demo. Pick a demo account below.' : 'Use the email and password your admin gave you.'}</p>
        {error && !error.fields && <ErrorBox error={error} />}
        <label className="field">
          <span>Email</span>
          <input type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          <FieldError fields={error?.fields} name="email" />
        </label>
        <label className="field">
          <span>Password</span>
          <input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <FieldError fields={error?.fields} name="password" />
        </label>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        {demo.length > 0 && (
          <div className="demo-box">
            <strong>Demo mode</strong>
            <span className="muted">This copy runs on made-up data in your browser. Pick a demo account:</span>
            {demo.map((d) => (
              <button type="button" key={d.email} className="btn btn-block" disabled={busy} onClick={() => submit(null, d)}>
                Continue as {d.name}
              </button>
            ))}
            {canSwitchMode && <button type="button" className="btn btn-block" onClick={leaveDemo}>Back to the real sign-in</button>}
          </div>
        )}
        {!isMock && canSwitchMode && (
          <div className="demo-box">
            <strong>Demo</strong>
            <span className="muted">See how the CRM works on made-up data. Nothing you do there reaches the real system.</span>
            <button type="button" className="btn btn-block" onClick={() => enterDemo('super_admin')}>Open the demo as a super admin</button>
            <button type="button" className="btn btn-block" onClick={() => enterDemo('admin')}>Open the demo as an admin</button>
            <button type="button" className="btn btn-block" onClick={() => enterDemo('agent')}>Open the demo as an agent</button>
          </div>
        )}
      </form>
    </div>
  )
}
