import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext.jsx'
import { ErrorBox, FieldError } from '../components/ui.jsx'

export default function ChangePassword() {
  const { user, changePassword, logout } = useAuth()
  const navigate = useNavigate()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [again, setAgain] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  // No longer have the temporary password? Reset it instead, which replaces it.
  const toForgot = async () => {
    const e = user.email
    await logout()
    navigate('/login', { replace: true, state: { mode: 'forgotEmail', email: e } })
  }

  const submit = async (e) => {
    e.preventDefault()
    if (next !== again) return setError({ fields: { again: 'does not match the new password' } })
    setError(null)
    setBusy(true)
    try {
      await changePassword(current, next)
      navigate('/', { replace: true })
    } catch (err) {
      // An admin reset the password in the meantime: sign in again.
      if (err.code === 'password_changed') return logout()
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={submit}>
        <h1>Change your password</h1>
        <p className="muted">
          {user.must_change_password ? 'You are using a temporary password. Choose your own to continue.' : 'Other devices will be signed out.'}
        </p>
        {error && !error.fields && <ErrorBox error={error} />}
        <label className="field">
          <span>Current password</span>
          <input type="password" autoComplete="current-password" autoFocus value={current} onChange={(e) => setCurrent(e.target.value)} />
          <FieldError fields={error?.fields} name="current_password" />
        </label>
        <label className="field">
          <span>New password (12 to 128 characters)</span>
          <input type="password" autoComplete="new-password" minLength={12} maxLength={128} value={next} onChange={(e) => setNext(e.target.value)} />
          <FieldError fields={error?.fields} name="new_password" />
        </label>
        <label className="field">
          <span>New password again</span>
          <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
          <FieldError fields={error?.fields} name="again" />
        </label>
        <button className="btn btn-primary btn-block" disabled={busy || !current || !next}>{busy ? 'Saving…' : 'Change password'}</button>
        {user.must_change_password ? (
          <>
            <p className="muted" style={{ marginTop: 4 }}>
              Don’t have your temporary password? <button type="button" className="auth-link" onClick={toForgot}>Reset it with a code</button>
            </p>
            <button type="button" className="btn btn-block" onClick={logout}>Sign out</button>
          </>
        ) : (
          <button type="button" className="btn btn-block" onClick={() => navigate(-1)}>Cancel</button>
        )}
      </form>
    </div>
  )
}
