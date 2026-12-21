import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, apiBlob, qs, saveBlob } from '../api/client.js'
import { fmtDateTime } from '../lib/format.js'
import { ErrorBox, Field, Modal } from './ui.jsx'

// The agent's own Outlook mailbox, drawn by the CRM. Outlook's own screen
// cannot be shown inside another site, so the server reads and sends through
// the agent's Microsoft connection and this draws the result.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const addresses = (text) => text.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean)
const who = (p) => p?.name || p?.email || '(nobody)'
const people = (list) => (list || []).map((p) => (p.name && p.name !== p.email ? `${p.name} <${p.email}>` : p.email)).join(', ')
const size = (n) => (n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB')
// What is typed becomes simple paragraphs; a blank line starts a new one.
const textToHtml = (text) => text.trim().split(/\n{2,}/).map((p) => `<p>${esc(p).replace(/\n/g, '<br>')}</p>`).join('')
const hasRemotePictures = (html) => /<img[^>]+src\s*=\s*["']?https?:/i.test(html) || /url\(\s*["']?https?:/i.test(html)

// The email is drawn in a locked frame: no scripts, and pictures from the
// internet only when the agent asks, because they tell the sender it was opened.
const frameDoc = (html, pictures) => `<!DOCTYPE html><html><head><meta charset="utf-8"><base target="_blank">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: cid:${pictures ? ' https: http:' : ''}">
<style>body{font:14px/1.55 -apple-system,BlinkMacSystemFont,'Segoe UI',Arial,sans-serif;color:#1f2430;margin:14px;word-break:break-word}img{max-width:100%;height:auto}table{max-width:100%}blockquote{margin:8px 0;padding-left:10px;border-left:3px solid #d8dbe1;color:#5b6270}</style>
</head><body>${html}</body></html>`

const SEND_ERRORS = {
  outlook_not_configured: 'Outlook is not set up on the server yet.',
  outlook_not_connected: 'Your Outlook is not connected, or the connection has ended. Connect it again on this page.',
}
const sayError = (e) => ({ message: SEND_ERRORS[e.code] || (e.fields ? Object.entries(e.fields).map(([k, v]) => `${k} ${v}`).join('; ') : e.message) })

export default function Mailbox({ mailbox, onDisconnected }) {
  const [folders, setFolders] = useState(null)
  const [missing, setMissing] = useState(false) // the server has no mailbox endpoints yet
  const [folder, setFolder] = useState('inbox')
  const [typed, setTyped] = useState('')
  const [q, setQ] = useState('')
  const [list, setList] = useState(null)
  const [next, setNext] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [openId, setOpenId] = useState(null)
  const [msg, setMsg] = useState(null)
  const [msgError, setMsgError] = useState(null)
  const [pictures, setPictures] = useState(false)
  const [write, setWrite] = useState(null) // { mode: 'new' | 'reply' | 'all', msg }
  const [note, setNote] = useState('')
  const turn = useRef(0)

  const fail = (e) => {
    if (e.code === 'outlook_not_connected') onDisconnected?.()
    setError(sayError(e))
  }
  const loadFolders = () => api('GET', '/outlook/folders').then((r) => setFolders(r.data), (e) => (e.status === 404 ? setMissing(true) : fail(e)))
  const loadList = (cursor) => {
    const mine = ++turn.current
    setLoading(true)
    setError(null)
    api('GET', '/outlook/messages' + qs({ folder, q, limit: 25, cursor }))
      .then((r) => { if (mine !== turn.current) return; setList((old) => (cursor ? [...(old || []), ...r.data] : r.data)); setNext(r.next || null) },
        (e) => { if (mine !== turn.current) return; e.status === 404 ? setMissing(true) : fail(e) })
      .finally(() => mine === turn.current && setLoading(false))
  }
  useEffect(() => { loadFolders() }, [])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setList(null); setNext(null); loadList() }, [folder, q])
  // Typing searches by itself after a short pause.
  useEffect(() => { const t = setTimeout(() => setQ(typed.trim()), 450); return () => clearTimeout(t) }, [typed])

  const open = (m) => {
    setOpenId(m.id); setMsg(null); setMsgError(null); setPictures(false)
    api('GET', `/outlook/messages/${m.id}`).then((full) => {
      setMsg(full)
      if (!m.is_read) {
        setList((l) => l?.map((x) => (x.id === m.id ? { ...x, is_read: true } : x)))
        api('PATCH', `/outlook/messages/${m.id}`, { is_read: true }).then(loadFolders, () => {})
      }
    }, (e) => setMsgError(sayError(e)))
  }
  const markUnread = () => api('PATCH', `/outlook/messages/${msg.id}`, { is_read: false }).then(() => {
    setList((l) => l?.map((x) => (x.id === msg.id ? { ...x, is_read: false } : x)))
    setOpenId(null); setMsg(null); loadFolders()
  }, (e) => setMsgError(sayError(e)))
  const refresh = () => { loadFolders(); setList(null); loadList() }
  const sent = (text) => { setWrite(null); setNote(text); setTimeout(() => setNote(''), 5000); refresh() }

  if (missing) {
    return (
      <section className="card">
        <h2>Mailbox</h2>
        <p className="notice warn">The server does not offer the mailbox yet. The backend still has to add it. Quotations can already be sent from “Send to client”.</p>
      </section>
    )
  }

  const current = folders?.find((f) => f.id === folder)
  return (
    <>
      {note && <p className="notice ok" role="status">{note}</p>}
      <ErrorBox error={error} />
      <section className={`mailbox ${openId ? 'reading' : ''}`}>
        <aside className="mb-folders">
          <button className="btn btn-primary btn-block" onClick={() => setWrite({ mode: 'new' })}>New email</button>
          <nav aria-label="Mail folders">
            {(folders || []).map((f) => (
              <button key={f.id} className={`mb-folder ${f.id === folder ? 'on' : ''}`} onClick={() => { setFolder(f.id); setOpenId(null); setMsg(null) }}>
                <span>{f.name}</span>{f.unread > 0 && <b>{f.unread}</b>}
              </button>
            ))}
            {!folders && <p className="muted small">Loading…</p>}
          </nav>
          <p className="muted small mb-who" title={mailbox}>{mailbox}</p>
        </aside>

        <div className="mb-list">
          <div className="mb-search">
            <input type="search" placeholder={`Search ${current?.name || 'mail'}…`} aria-label="Search mail" value={typed} onChange={(e) => setTyped(e.target.value)} />
            <button className="btn btn-sm" onClick={refresh} title="Check for new mail">Refresh</button>
          </div>
          <div className="mb-rows">
            {list?.map((m) => {
              const other = folder === 'sent' || folder === 'drafts' ? 'To ' + ((m.to || []).map(who).join(', ') || '(nobody)') : who(m.from)
              return (
                <button key={m.id} className={`mb-row ${m.id === openId ? 'on' : ''} ${m.is_read ? '' : 'unread'}`} onClick={() => open(m)}>
                  <span className="mb-from">{other}</span>
                  <span className="mb-when">{fmtDateTime(m.received_at || m.sent_at)}</span>
                  <span className="mb-subject">{m.subject || '(no subject)'}{m.has_attachments && <i title="Has attachments"> 📎</i>}</span>
                  <span className="mb-preview">{m.preview}</span>
                  {m.lead_name && <span className="mb-lead">{m.lead_name}</span>}
                </button>
              )
            })}
            {list?.length === 0 && !loading && <p className="empty">{q ? 'Nothing matches the search.' : 'This folder is empty.'}</p>}
            {loading && <p className="muted small pad">Loading…</p>}
            {next && !loading && <button className="btn btn-sm mb-more" onClick={() => loadList(next)}>Show older mail</button>}
          </div>
        </div>

        <article className="mb-read">
          {!openId && <p className="empty">Choose an email to read it.</p>}
          {openId && !msg && !msgError && <p className="muted pad">Loading…</p>}
          {openId && msgError && <div className="pad"><ErrorBox error={msgError} /></div>}
          {msg && (
            <>
              <header className="mb-head">
                <button className="btn btn-sm mb-back" onClick={() => { setOpenId(null); setMsg(null) }}>← Back</button>
                <h2>{msg.subject || '(no subject)'}</h2>
                <dl className="mb-meta">
                  <div><dt>From</dt><dd>{people([msg.from])}</dd></div>
                  <div><dt>To</dt><dd>{people(msg.to) || '—'}</dd></div>
                  {msg.cc?.length > 0 && <div><dt>Cc</dt><dd>{people(msg.cc)}</dd></div>}
                  <div><dt>{msg.received_at ? 'Received' : 'Sent'}</dt><dd>{fmtDateTime(msg.received_at || msg.sent_at)}</dd></div>
                </dl>
                <div className="mb-actions">
                  <button className="btn btn-sm btn-primary" onClick={() => setWrite({ mode: 'reply', msg })}>Reply</button>
                  {(msg.to?.length || 0) + (msg.cc?.length || 0) > 1 && <button className="btn btn-sm" onClick={() => setWrite({ mode: 'all', msg })}>Reply to all</button>}
                  {folder !== 'sent' && folder !== 'drafts' && <button className="btn btn-sm" onClick={markUnread}>Mark as unread</button>}
                  {msg.lead_id && <Link className="btn btn-sm" to={`/leads/${msg.lead_id}`}>Open lead: {msg.lead_name}</Link>}
                </div>
                {msg.attachments?.length > 0 && (
                  <div className="mb-files">
                    {msg.attachments.map((a) => <Attachment key={a.id} message={msg} file={a} />)}
                  </div>
                )}
                {!pictures && hasRemotePictures(msg.html || '') && (
                  <p className="notice mb-pics">Pictures from the internet are hidden, so the sender is not told you opened this. <button className="btn btn-sm" onClick={() => setPictures(true)}>Show pictures</button></p>
                )}
              </header>
              <iframe className="mb-body" title="The email" sandbox="allow-popups allow-popups-to-escape-sandbox" srcDoc={frameDoc(msg.html || '', pictures)} />
            </>
          )}
        </article>
      </section>
      {write && <Write mailbox={mailbox} write={write} onClose={() => setWrite(null)} onSent={sent} />}
    </>
  )
}

function Attachment({ message, file }) {
  const [state, setState] = useState('')
  const get = () => {
    setState('busy')
    apiBlob(`/outlook/messages/${message.id}/attachments/${file.id}`).then((b) => { saveBlob(b, file.name); setState('') }, (e) => setState(e.message || 'It could not be fetched'))
  }
  return (
    <span className="mb-file">
      <button className="btn btn-sm" disabled={state === 'busy'} onClick={get}>{state === 'busy' ? 'Fetching…' : `${file.name} · ${size(file.size)}`}</button>
      {state && state !== 'busy' && <span className="field-error">{state}</span>}
    </span>
  )
}

// A new email, or a reply. For a reply the server puts the earlier messages
// below what is typed here, the way Outlook does.
function Write({ mailbox, write, onClose, onSent }) {
  const { mode, msg } = write
  const reply = mode !== 'new'
  const [to, setTo] = useState('')
  const [cc, setCc] = useState('')
  const [subject, setSubject] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const toList = addresses(to), ccList = addresses(cc)
  const bad = [...toList, ...ccList].find((a) => !/^\S+@\S+\.\S+$/.test(a))
  const ready = text.trim() && (reply || (toList.length && subject.trim())) && !bad

  const send = () => {
    setBusy(true); setError(null)
    const call = reply
      ? api('POST', `/outlook/messages/${msg.id}/reply`, { html: textToHtml(text), reply_all: mode === 'all' })
      : api('POST', '/outlook/messages', { to: toList, ...(ccList.length ? { cc: ccList } : {}), subject: subject.trim(), html: textToHtml(text) })
    call.then(() => onSent(reply ? 'Reply sent.' : 'Email sent to ' + toList.join(', ') + '.'), (e) => { setError(sayError(e)); setBusy(false) })
  }
  const others = reply && mode === 'all' ? [...(msg.to || []), ...(msg.cc || [])].filter((p) => p.email?.toLowerCase() !== mailbox?.toLowerCase()) : []

  return (
    <Modal wide title={reply ? `Reply: ${msg.subject || '(no subject)'}` : 'New email'} onClose={busy ? () => {} : onClose}
      footer={<><button className="btn" disabled={busy} onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!ready || busy} onClick={send}>{busy ? 'Sending…' : 'Send'}</button></>}>
      <p className="muted small gap-b">Sent from {mailbox}. A copy goes to your Outlook Sent Items.</p>
      <ErrorBox error={error} />
      {reply ? (
        <dl className="facts gap-b">
          <div><dt>To</dt><dd>{people([msg.from])}</dd></div>
          {others.length > 0 && <div><dt>Also to</dt><dd>{people(others)}</dd></div>}
        </dl>
      ) : (
        <>
          <Field label="To" hint="Several addresses: separate them with commas."><input autoFocus value={to} onChange={(e) => setTo(e.target.value)} /></Field>
          <Field label="Cc"><input value={cc} onChange={(e) => setCc(e.target.value)} /></Field>
          <Field label="Subject"><input value={subject} maxLength={250} onChange={(e) => setSubject(e.target.value)} /></Field>
        </>
      )}
      {bad && <p className="field-error">“{bad}” is not an email address.</p>}
      <Field label="Message" hint={reply ? 'The earlier messages are added below your reply.' : undefined}>
        <textarea rows={11} autoFocus={reply} value={text} onChange={(e) => setText(e.target.value)} />
      </Field>
    </Modal>
  )
}
