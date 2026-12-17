import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { StandInNote } from '../components/LeadDocuments.jsx'
import { ErrorBox } from '../components/ui.jsx'
import { MAX_FILE, portalInfo, portalRequest, portalSendCode, portalSignOut, portalUpload, portalVerify } from '../docs/store.js'
import { fmtDateTime } from '../lib/format.js'

// The page a client opens from the link: sign in with a one-time code, then
// upload each document that was asked for. No CRM account is involved.
export default function Portal() {
  const { token } = useParams()
  const [info, setInfo] = useState(null)
  const [req, setReq] = useState(null)
  const [error, setError] = useState(null)
  const [step, setStep] = useState('who') // who -> code -> docs
  const [value, setValue] = useState('')
  const [code, setCode] = useState('')
  const [demoCode, setDemoCode] = useState('')
  const [busy, setBusy] = useState('')

  const loadDocs = () => portalRequest(token).then((r) => { setReq(r); setStep('docs') })
  useEffect(() => {
    portalInfo(token).then((i) => { setInfo(i); if (i.signedIn) return loadDocs() }).catch(setError)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token])

  const run = (name, p) => { setError(null); setBusy(name); return p.catch(setError).finally(() => setBusy('')) }
  const send = (e) => { e.preventDefault(); run('send', portalSendCode(token, value).then((r) => { setDemoCode(r.demo_code); setStep('code') })) }
  const verify = (e) => { e.preventDefault(); run('verify', portalVerify(token, code).then(loadDocs)) }
  const upload = (item, file) => file && run(item.id, portalUpload(token, item.id, file).then(loadDocs))
  const done = req ? req.items.filter((i) => i.file).length : 0
  const missing = req ? req.items.filter((i) => i.required && (!i.file || i.status === 'rejected')).length : 0

  return (
    <div className="portal">
      <header className="portal-head"><span className="rail-logo">C</span><div><strong>CSG Advisory</strong><span>Secure document upload</span></div></header>
      <main className="portal-card">
        <StandInNote />
        <ErrorBox error={error} />
        {!info && !error && <p className="muted">Loading…</p>}
        {info && (info.closed || info.expired) && step !== 'docs' && <p className="notice">This request is {info.closed ? 'closed' : 'no longer valid'}. Please ask CSG Advisory for a new link.</p>}

        {info && !info.closed && !info.expired && step === 'who' && (
          <form onSubmit={send}>
            <h1>{info.title}</h1>
            <p className="muted gap-b">CSG Advisory has asked <b>{info.company}</b> for some documents. To keep them private, please confirm it is you.</p>
            <label className="field">
              <span>Your mobile number or email</span>
              <input autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder={info.hint.phone || info.hint.email} />
              <small className="muted">Use the one you gave CSG Advisory{info.hint.phone && ` (number ending ${info.hint.phone.slice(-3)})`}{info.hint.email && ` or ${info.hint.email}`}.</small>
            </label>
            <button className="btn btn-primary btn-block" disabled={!value.trim() || busy === 'send'}>Send me a code</button>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={verify}>
            <h1>Enter the code</h1>
            <p className="muted gap-b">We sent a 6-digit code to {value}.</p>
            <p className="notice warn">Preview only: no message is really sent. Your code is <b>{demoCode}</b>.</p>
            <label className="field"><span>6-digit code</span><input autoFocus inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} /></label>
            <button className="btn btn-primary btn-block" disabled={code.length !== 6 || busy === 'verify'}>Continue</button>
            <button type="button" className="btn btn-block" onClick={() => { setStep('who'); setCode('') }}>Use a different number or email</button>
          </form>
        )}

        {step === 'docs' && req && (
          <>
            <h1>{req.title}</h1>
            <p className="muted">For {req.company}. {done} of {req.items.length} uploaded{missing ? `, ${missing} still needed` : ''}.</p>
            {req.note && <p className="portal-note">{req.note}</p>}
            {req.closed && <p className="notice">This request is closed, so files can no longer be changed.</p>}
            <div className="progress"><span style={{ width: `${req.items.length ? (done / req.items.length) * 100 : 0}%` }} /></div>
            <ul className="portal-docs">
              {req.items.map((it) => (
                <li key={it.id}>
                  <div>
                    <strong>{it.name}</strong>{!it.required && <span className="muted small"> · optional</span>}
                    {it.note && <div className="muted small">{it.note}</div>}
                    {it.file && <div className="small">{it.status === 'accepted' ? '✓ Accepted: ' : 'Uploaded: '}{it.file.name} · {fmtDateTime(it.file.uploaded_at)}</div>}
                    {it.status === 'rejected' && <div className="small overdue">Please upload this again: {it.reason}</div>}
                  </div>
                  {it.status === 'accepted' || req.closed ? null : (
                    <label className={`btn ${it.file && it.status !== 'rejected' ? '' : 'btn-primary'}`}>
                      {busy === it.id ? 'Uploading…' : it.file ? 'Replace file' : 'Choose file'}
                      <input type="file" hidden accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => { upload(it, e.target.files[0]); e.target.value = '' }} />
                    </label>
                  )}
                </li>
              ))}
            </ul>
            <p className="muted small">PDF, JPG or PNG, up to {MAX_FILE / 1048576} MB each. {missing === 0 && req.items.length > 0 ? 'Everything needed is uploaded. Thank you, you can close this page.' : 'You can come back to this link later to add the rest.'}</p>
            <button className="btn btn-sm" onClick={() => { portalSignOut(token); setReq(null); setStep('who'); setValue(''); setCode('') }}>Sign out</button>
          </>
        )}
      </main>
    </div>
  )
}
