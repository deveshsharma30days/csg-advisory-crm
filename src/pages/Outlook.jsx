import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api/client.js'
import Mailbox from '../components/Mailbox.jsx'
import { ErrorBox, Modal } from '../components/ui.jsx'
import { fmtDateTime } from '../lib/format.js'

// A code from Microsoft works only once. React can run an effect twice in
// development, so remember which codes were already handed in.
const used = new Set()
// Connecting starts by itself once per browser session, so that cancelling at
// Microsoft (or a failure) does not send the agent there again and again.
const AUTO_KEY = 'csgcrm.outlook.auto'
const AUTO_DELAY = 2000

// Outlook on the web, for the things the CRM's own mailbox does not do.
const OUTLOOK_WEB = 'https://outlook.office.com/mail/'

export default function Outlook() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [state, setState] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [auto, setAuto] = useState(false) // a short wait is running before going to Microsoft
  const timer = useRef(null)

  useEffect(() => {
    const code = params.get('code')
    const st = params.get('state')
    if (params.get('error')) {
      // The agent cancelled at Microsoft. Do not call the API.
      sessionStorage.setItem(AUTO_KEY, '1')
      setError({ message: 'Connecting Outlook was cancelled. You can try again.' })
      navigate('/outlook', { replace: true })
    } else if (code && st) {
      if (used.has(code)) return
      used.add(code)
      sessionStorage.setItem(AUTO_KEY, '1')
      setBusy(true)
      api('POST', '/outlook/callback', { code, state: st })
        .then(setState)
        .catch((e) => setError(e.status === 400 || e.status === 502 ? { message: `${e.message} Please start connecting again.` } : e))
        .finally(() => {
          setBusy(false)
          navigate('/outlook', { replace: true })
        })
      return
    }
    api('GET', '/outlook').then(setState).catch(setError)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Set up on the server but not connected: go to Microsoft without waiting
  // for a press, after a short pause in which the agent can still say no.
  // The pause also keeps a quick visit to this page from starting anything.
  useEffect(() => {
    if (!state?.configured || state.connected || busy || error || sessionStorage.getItem(AUTO_KEY)) return
    setAuto(true)
    timer.current = setTimeout(() => { sessionStorage.setItem(AUTO_KEY, '1'); setAuto(false); connect() }, AUTO_DELAY)
    return () => clearTimeout(timer.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.configured, state?.connected, busy, error])
  const stopAuto = () => { clearTimeout(timer.current); sessionStorage.setItem(AUTO_KEY, '1'); setAuto(false) }

  const connect = () => {
    clearTimeout(timer.current)
    setAuto(false)
    setBusy(true)
    api('POST', '/outlook/connect').then((r) => (window.location = r.url)).catch((e) => { setError(e); setBusy(false) })
  }
  const disconnect = () => (sessionStorage.setItem(AUTO_KEY, '1'), api('DELETE', '/outlook')).then(() => api('GET', '/outlook')).then((s) => { setState(s); setConfirm(false) }).catch(setError)

  const live = !busy && !!state?.configured && !!state.connected
  return (
    <div className={live ? '' : 'narrow'}>
      <header className="page-head">
        <div>
          <h1>My Outlook</h1>
          <p className="crumbs">{live ? <>Your mailbox <strong>{state.mailbox}</strong>, read and answered from the CRM.</> : 'Quotations are sent from your own mailbox. Connect it once.'}</p>
        </div>
        {live && (
          <div className="head-actions">
            <a className="btn" href={OUTLOOK_WEB} target="_blank" rel="noopener noreferrer">Open Outlook in a new window</a>
            <button className="btn" onClick={() => setConfirm(true)}>Disconnect</button>
          </div>
        )}
      </header>
      <ErrorBox error={error} />
      {live && <Mailbox mailbox={state.mailbox} onDisconnected={() => api('GET', '/outlook').then(setState, setError)} />}
      {!live && <section className="card">
        {busy && <p className="muted">Working…</p>}
        {!busy && !state && !error && <p className="muted">Loading…</p>}
        {!busy && state && !state.configured && (
          <>
            <h2>Outlook is not set up on the server</h2>
            <p>The backend team still has to connect the CRM to Microsoft. Until then you can mail quotations from “Send to client”: copy and paste into Outlook, or download an Outlook file, and send it yourself.</p>
          </>
        )}
        {!busy && state?.configured && !state.connected && (
          <>
            <h2>Not connected</h2>
            {auto ? (
              <>
                <p className="gap-b" role="status">Taking you to Microsoft to connect your Outlook… You will be brought back here afterwards.</p>
                <button className="btn" onClick={stopAuto}>Not now</button>
              </>
            ) : (
              <>
                <p className="gap-b">You will be taken to Microsoft to sign in, then brought back here. It must be finished within 10 minutes.</p>
                <button className="btn btn-primary" onClick={connect}>Connect my Outlook</button>
              </>
            )}
          </>
        )}
      </section>}
      {!live && state?.configured && (
        <section className="card">
          <p className="muted">Once connected, your mailbox appears on this page: you read, answer and write emails here, and quotations go out from “Send to client”.</p>
        </section>
      )}
      {confirm && (
        <Modal title="Disconnect Outlook?" onClose={() => setConfirm(false)} footer={<><button className="btn" onClick={() => setConfirm(false)}>Cancel</button><button className="btn btn-danger" onClick={disconnect}>Disconnect</button></>}>
          <p>Your mail stays in Outlook, but the CRM can no longer show it, send from it or notice when a draft is sent. Connected since {fmtDateTime(state?.connected_at)}.</p>
        </Modal>
      )}
    </div>
  )
}
