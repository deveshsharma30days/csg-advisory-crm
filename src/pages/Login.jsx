import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { canSwitchMode, enterDemo, isMock, leaveDemo, takeDemoRole } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { ErrorBox, FieldError } from '../components/ui.jsx'
import { peekDemoCode, requestLoginCode, requestPasswordReset, resetPassword, verifyLoginCode } from '../lib/loginHelpApi.js'

// Eye button that shows/hides a password field.
function Pw({ value, onChange, autoFocus }) {
  const [show, setShow] = useState(false)
  return (
    <span className="pw-wrap">
      <input type={show ? 'text' : 'password'} autoComplete="new-password" minLength={12} maxLength={128} autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} />
      <button type="button" className="pw-eye" onClick={() => setShow(!show)} aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'} title={show ? 'Hide password' : 'Show password'}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
          {show && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </span>
  )
}

export default function Login() {
  const { user, login, acceptSession } = useAuth()
  const location = useLocation()
  const [email, setEmail] = useState(location.state?.email || '')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  // 'password' (A), 'codeEmail' (B), 'code' (C), 'forgotEmail' (D), 'reset' (E)
  const [mode, setMode] = useState(location.state?.mode || 'password')
  const [code, setCode] = useState('')
  const [newPw, setNewPw] = useState('')
  const [confirmPw, setConfirmPw] = useState('')
  const [error, setError] = useState(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0) // seconds left on "Send again"
  const [offerPassword, setOfferPassword] = useState(false)
  const [demoCode, setDemoCode] = useState(null)
  const [demo, setDemo] = useState([])

  // Count down the "Send again" timer once a second.
  useEffect(() => {
    if (cooldown <= 0) return
    const id = setInterval(() => setCooldown((c) => (c <= 1 ? 0 : c - 1)), 1000)
    return () => clearInterval(id)
  }, [cooldown > 0])

  // Demo accounts exist only in the in-browser demo, never on the real server.
  useEffect(() => {
    if ((import.meta.env.VITE_API_MODE !== 'http' || import.meta.env.VITE_ALLOW_DEMO === 'true') && isMock) {
      import('../api/mock/seed.js').then((m) => {
        setDemo(m.DEMO_USERS)
        const role = takeDemoRole()
        const picked = role && m.DEMO_USERS.find((d) => d.role === role)
        if (picked) submit(null, picked)
      })
    }
  }, [])

  if (user) return <Navigate to={user.must_change_password ? '/change-password' : '/'} replace />

  const codeOk = code.replace(/\D/g, '').length === 6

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

  // Move to another screen and clear everything that should not carry over.
  const go = (m) => {
    setMode(m); setError(null); setNote(''); setCode(''); setNewPw(''); setConfirmPw('')
    setCooldown(0); setOfferPassword(false); setDemoCode(null)
  }

  // A request that asks for a code (login-code or forgot-password).
  const askError = (err) => {
    if (err.code === 'too_many_attempts' && err.retry_after != null && err.retry_after <= 60) setCooldown(err.retry_after)
    // A long wait, or codes not set up on the server: offer the password form.
    else if (err.code === 'too_many_attempts' || err.code === 'email_unavailable') setOfferPassword(true)
    setError(err)
  }
  // A request that uses a code (verify or reset-password).
  const useError = (err) => {
    // 401: wrong, expired, used, or too many tries. Clear the field, stay here.
    if (err.code === 'invalid_code') setCode('')
    setError(err)
  }

  // Ask for a sign-in or a reset code. `again` is the "Send again" button.
  const askCode = async (kind, again) => {
    setError(null); setOfferPassword(false)
    if (!again) setNote('')
    setBusy(true)
    try {
      await (kind === 'login' ? requestLoginCode : requestPasswordReset)(email)
      setMode(kind === 'login' ? 'code' : 'reset')
      setCooldown(60)
      setDemoCode(await peekDemoCode(email, kind))
      if (again) { setCode(''); setNote('We’ve sent a new code. Use the newest code.') }
    } catch (err) { askError(err) } finally { setBusy(false) }
  }

  const signIn = async (e) => {
    e.preventDefault()
    setError(null); setBusy(true)
    try { await acceptSession(await verifyLoginCode(email, code)) } catch (err) { useError(err) } finally { setBusy(false) }
  }

  const doReset = async (e) => {
    e.preventDefault()
    setError(null)
    if (newPw.length < 12 || newPw.length > 128) return setError({ fields: { new_password: 'Use 12 to 128 characters.' } })
    if (newPw !== confirmPw) return setError({ fields: { confirm_password: 'The two passwords do not match.' } })
    setBusy(true)
    try {
      await resetPassword(email, code, newPw)
      setPassword(''); setNewPw(''); setConfirmPw(''); setCode('')
      setMode('password'); setCooldown(0); setDemoCode(null)
      setNote('Password changed. Sign in with your new password.')
    } catch (err) { useError(err) } finally { setBusy(false) }
  }

  const logo = <div className="auth-logo"><span className="rail-logo">C</span> CSG Advisory <span className="muted">CRM</span></div>
  const topError = error && !error.fields ? <ErrorBox error={error} /> : null
  const passwordNote = offerPassword && (
    <p className="notice">Prefer your password? <button type="button" className="auth-link" onClick={() => go('password')}>Use password instead</button></p>
  )
  const emailField = (autoFocus) => (
    <label className="field">
      <span>Email</span>
      <input type="email" autoComplete="username" autoFocus={autoFocus} value={email} onChange={(e) => setEmail(e.target.value)} />
      <FieldError fields={error?.fields} name="email" />
    </label>
  )
  // The code field and the "Send again" button, shared by screens C and E.
  const codeBlock = (kind) => (
    <>
      {demoCode && <p className="notice">Demo: no email is sent. Your code is <strong>{demoCode}</strong>.</p>}
      <label className="field">
        <span>6-digit code</span>
        <input inputMode="numeric" autoComplete="one-time-code" autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/[^\d\s]/g, ''))} />
        <FieldError fields={error?.fields} name="code" />
      </label>
      <div className="auth-links">
        <button type="button" className="auth-link" disabled={busy || cooldown > 0} onClick={() => askCode(kind, true)}>
          {cooldown > 0 ? `Send again in ${cooldown}s` : 'Send again'}
        </button>
      </div>
    </>
  )

  // Screen B / D: enter the email to get a code.
  if (mode === 'codeEmail' || mode === 'forgotEmail') {
    const kind = mode === 'codeEmail' ? 'login' : 'reset'
    return (
      <div className="auth-page">
        <form className="auth-card" onSubmit={(e) => { e.preventDefault(); askCode(kind) }}>
          {logo}
          <h1>{kind === 'login' ? 'Sign in with a code' : 'Forgot password'}</h1>
          <p className="muted">Enter your work email. We’ll send a 6-digit code to it.</p>
          {topError}
          {passwordNote}
          {emailField(true)}
          <button className="btn btn-primary btn-block" disabled={busy || cooldown > 0}>
            {busy ? 'Sending…' : cooldown > 0 ? `Wait ${cooldown}s` : 'Send code'}
          </button>
          <div className="auth-links">
            <button type="button" className="auth-link" onClick={() => go('password')}>Back to sign in</button>
            {kind === 'login'
              ? <button type="button" className="auth-link" onClick={() => go('forgotEmail')}>Forgot password?</button>
              : <button type="button" className="auth-link" onClick={() => go('codeEmail')}>Sign in with a code</button>}
          </div>
        </form>
      </div>
    )
  }

  // Screen C: enter the sign-in code.
  if (mode === 'code') return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={signIn}>
        {logo}
        <h1>Sign in with a code</h1>
        <p className="muted">If {email.trim()} has an account, we’ve sent a 6-digit code. It works for 10 minutes. Check your spam folder too.</p>
        {topError}
        {note && <p className="notice">{note}</p>}
        {passwordNote}
        {codeBlock('login')}
        <button className="btn btn-primary btn-block" disabled={busy || !codeOk}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <div className="auth-links">
          <button type="button" className="auth-link" onClick={() => go('codeEmail')}>Use a different email</button>
          <button type="button" className="auth-link" onClick={() => go('password')}>Use password instead</button>
        </div>
      </form>
    </div>
  )

  // Screen E: enter the reset code and the new password together.
  if (mode === 'reset') return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={doReset}>
        {logo}
        <h1>Set a new password</h1>
        <p className="muted">If {email.trim()} has an account, we’ve sent a 6-digit code. It works for 10 minutes. Check your spam folder too.</p>
        {topError}
        {note && <p className="notice">{note}</p>}
        {passwordNote}
        {codeBlock('reset')}
        <label className="field">
          <span>New password (12 to 128 characters)</span>
          <Pw value={newPw} onChange={setNewPw} />
          <FieldError fields={error?.fields} name="new_password" />
        </label>
        <label className="field">
          <span>New password again</span>
          <Pw value={confirmPw} onChange={setConfirmPw} />
          <FieldError fields={error?.fields} name="confirm_password" />
        </label>
        <button className="btn btn-primary btn-block" disabled={busy || !codeOk || !newPw || !confirmPw}>{busy ? 'Saving…' : 'Change password'}</button>
        <div className="auth-links">
          <button type="button" className="auth-link" onClick={() => go('forgotEmail')}>Use a different email</button>
          <button type="button" className="auth-link" onClick={() => go('password')}>Back to sign in</button>
        </div>
      </form>
    </div>
  )

  // Screen A: the normal password form.
  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        {logo}
        <h1>Sign in</h1>
        <p className="muted">{isMock ? 'This is the demo. Pick a demo account below.' : 'Use the email and password your admin gave you.'}</p>
        {topError}
        {note && <p className="notice ok">{note}</p>}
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
          <button type="button" className="auth-link" onClick={() => go('forgotEmail')}>Forgot password?</button>
          <button type="button" className="auth-link" onClick={() => go('codeEmail')}>Sign in with a code</button>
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
