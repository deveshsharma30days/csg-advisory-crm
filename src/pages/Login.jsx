import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { canSwitchMode, enterDemo, isMock, leaveDemo, takeDemoRole } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { ErrorBox, FieldError } from '../components/ui.jsx'
import { requestLoginCode, requestPasswordReset, verifyLoginCode } from '../lib/loginHelpApi.js'

const NOT_READY = 'This is not switched on yet. For now, ask an admin of your CRM to reset your password (Admin, Users, Reset password). You will get a temporary password and set your own after signing in.'

export default function Login() {
  const { user, login } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [demo, setDemo] = useState([])
  // 'password' (the normal form), 'forgot' or 'code'
  const [mode, setMode] = useState('password')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(null)
  const [note, setNote] = useState('')
  const [show, setShow] = useState(false)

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

  const go = (m) => { setMode(m); setError(null); setNote(''); setSent(null); setCode('') }
  const helpError = (err) => (err.code === 'not_ready' ? setNote(NOT_READY) : setError(err))

  // Forgot password: ask for the reset email.
  const forgot = async (e) => {
    e.preventDefault()
    setError(null); setNote(''); setBusy(true)
    try { setSent(await requestPasswordReset(email)) } catch (err) { helpError(err) } finally { setBusy(false) }
  }
  // Sign in with a code: first ask for it, then check it.
  const askCode = async (e) => {
    e?.preventDefault()
    setError(null); setNote(''); setCode(''); setBusy(true)
    try { setSent(await requestLoginCode(email)) } catch (err) { helpError(err) } finally { setBusy(false) }
  }
  const useCode = async (e) => {
    e.preventDefault()
    setError(null); setBusy(true)
    try {
      const who = await verifyLoginCode(email, code)
      await login(who.email, who.password)
    } catch (err) { helpError(err) } finally { setBusy(false) }
  }

  const emailField = (
    <label className="field">
      <span>Email</span>
      <input type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
      <FieldError fields={error?.fields} name="email" />
    </label>
  )
  const back = <button type="button" className="auth-link" onClick={() => go('password')}>Back to sign in</button>

  if (mode === 'forgot') return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={forgot}>
        <div className="auth-logo"><span className="rail-logo">C</span> CSG Advisory <span className="muted">CRM</span></div>
        <h1>Forgot password</h1>
        <p className="muted">Enter your work email. We will send a link to set a new password.</p>
        {error && !error.fields && <ErrorBox error={error} />}
        {note && <p className="notice">{note}</p>}
        {sent ? (
          <p className="notice ok">If {email.trim()} has an account, a link to set a new password is on its way. {sent.demo && 'This is the demo, so no email is really sent.'}</p>
        ) : (
          <>
            {emailField}
            <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Sending…' : 'Send the link'}</button>
          </>
        )}
        <div className="auth-links">{back}<button type="button" className="auth-link" onClick={() => go('code')}>Sign in with a code instead</button></div>
      </form>
    </div>
  )

  if (mode === 'code') return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={sent ? useCode : askCode}>
        <div className="auth-logo"><span className="rail-logo">C</span> CSG Advisory <span className="muted">CRM</span></div>
        <h1>Sign in with a code</h1>
        <p className="muted">{sent ? `Enter the 6-digit code sent to ${email.trim()}.` : 'Enter your work email. We will send a 6-digit code to it.'}</p>
        {error && !error.fields && <ErrorBox error={error} />}
        {note && <p className="notice">{note}</p>}
        {sent ? (
          <>
            {sent.demo && <p className="notice">Demo: no email is sent. Your code is <strong>{sent.code}</strong>.</p>}
            <label className="field">
              <span>Code</span>
              <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />
              <FieldError fields={error?.fields} name="code" />
            </label>
            <button className="btn btn-primary btn-block" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Sign in'}</button>
            <div className="auth-links"><button type="button" className="auth-link" disabled={busy} onClick={() => askCode()}>Send a new code</button></div>
          </>
        ) : (
          <>
            {emailField}
            <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Sending…' : 'Send the code'}</button>
          </>
        )}
        <div className="auth-links">{back}</div>
      </form>
    </div>
  )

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
          <span className="pw-wrap">
            <input type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button type="button" className="pw-eye" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide password' : 'Show password'}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
                {show && <path d="M4 4l16 16" />}
              </svg>
            </button>
          </span>
          <FieldError fields={error?.fields} name="password" />
        </label>
        <button className="btn btn-primary btn-block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <div className="auth-links">
          <button type="button" className="auth-link" onClick={() => go('forgot')}>Forgot password?</button>
          <button type="button" className="auth-link" onClick={() => go('code')}>Sign in with a code</button>
        </div>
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
