import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, apiBlob, isMock, saveBlob } from '../api/client.js'
import ContentEditor, { cleanContent } from '../components/ContentEditor.jsx'
import { ErrorBox, Field, Modal, SampleChip, Tag } from '../components/ui.jsx'
import { fmtDate, fmtDateTime, label, money, quoteName } from '../lib/format.js'

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const addresses = (text) => text.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean)

export default function QuotationEditor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [q, setQ] = useState(null) // the quotation as saved on the server
  const [content, setContent] = useState(null) // what is in the form
  const [preview, setPreview] = useState(null)
  const [pdfUrl, setPdfUrl] = useState('')
  const [error, setError] = useState(null)
  const [fields, setFields] = useState(null)
  const [busy, setBusy] = useState('')
  const [modal, setModal] = useState('')
  const [notice, setNotice] = useState('')
  const seq = useRef(0)

  const adopt = (next) => {
    setQ(next)
    setContent(next.content)
    setFields(null)
  }
  const load = () => api('GET', `/quotations/${id}`).then(adopt).catch(setError)
  useEffect(() => {
    setQ(null)
    setPreview(null)
    setNotice('')
    setError(null)
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const isDraft = q?.status === 'draft'
  // Only the fields that differ from the saved quotation are sent.
  const changes = useMemo(() => {
    if (!q || !content || !isDraft) return {}
    const clean = cleanContent(content)
    return Object.fromEntries(Object.entries(clean).filter(([k, v]) => !same(v, q.content[k])))
  }, [q, content, isDraft])
  const dirty = Object.keys(changes).length > 0

  // Live preview for a draft: half a second after the last change, and
  // answers that arrive out of order are ignored.
  useEffect(() => {
    if (!q || !isDraft) return
    const mine = ++seq.current
    const timer = setTimeout(() => {
      api('POST', `/quotations/${id}/preview`, changes)
        .then((p) => {
          if (mine !== seq.current) return
          setPreview(p)
          setFields(null)
        })
        .catch((e) => mine === seq.current && (e.fields ? setFields(e.fields) : setError(e)))
    }, 500)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q?.id, isDraft, JSON.stringify(changes)])

  // From "ready" on, show the PDF exactly as it is emailed.
  useEffect(() => {
    if (!q || isDraft) return
    let url
    apiBlob(`/quotations/${id}/pdf`).then((b) => setPdfUrl((url = URL.createObjectURL(b)))).catch(setError)
    return () => url && URL.revokeObjectURL(url)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q?.id, q?.status])

  // While an Outlook draft waits, the server notices by itself when it is
  // sent. Look again when the window gets focus and every 30 seconds.
  const waitingOutlook = q?.status === 'ready' && q.email?.method === 'outlook'
  useEffect(() => {
    if (!waitingOutlook) return
    const timer = setInterval(load, 30000)
    window.addEventListener('focus', load)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', load)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waitingOutlook, id])

  if (!q) return error ? <><Link to="/quotations" className="back">← Quotations</Link><ErrorBox error={error} /></> : <p className="muted">Loading…</p>

  const run = async (name, fn) => {
    setError(null)
    setNotice('')
    setBusy(name)
    try {
      await fn()
    } catch (e) {
      if (e.fields) setFields(e.fields)
      // 409: not possible in the current state. Show why and reload.
      if (e.status === 409) load()
      setError(e.fields ? { message: 'Some fields are invalid: ' + Object.entries(e.fields).map(([k, v]) => `${label(k)} ${v}`).join('; ') } : e)
    } finally {
      setBusy('')
    }
  }
  const save = () => (dirty ? api('PATCH', `/quotations/${id}`, changes).then(adopt) : Promise.resolve())
  const act = (name, path, body) => run(name, () => api('POST', `/quotations/${id}/${path}`, body).then(adopt))
  const downloadPdf = () => run('pdf', async () => {
    const blob = await apiBlob(`/quotations/${id}/pdf`)
    saveBlob(blob, `${quoteName(q)}.${blob.type.includes('pdf') ? 'pdf' : 'html'}`)
  })
  const downloadEml = (emailId) => apiBlob(`/emails/${emailId}/file`).then((b) => saveBlob(b, `${quoteName(q)}.eml`))

  const email = q.email
  const canMarkSent = q.status === 'ready' || (['sent', 'accepted'].includes(q.status) && ['draft', 'missing'].includes(email?.status))
  const totals = (isDraft && preview?.totals) || q.totals

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{quoteName(q)} <Tag value={q.status} />{q.expired && <Tag value="rejected">Expired</Tag>} {isMock && <SampleChip />}</h1>
          <p className="crumbs">
            <Link to="/quotations">Quotations</Link> / <Link to={`/leads/${q.lead_id}`}>{q.company}</Link> / {label(q.type)} · {money(totals.total, q.content.currency)}
          </p>
        </div>
        <div className="head-actions">
          <button className="btn" disabled={busy === 'pdf' || dirty} title={dirty ? 'Save first' : ''} onClick={downloadPdf}>Download PDF</button>
          {isDraft && (
            <>
              <button className="btn" onClick={() => setModal('delete')}>Delete</button>
              <button className="btn" disabled={!dirty || !!busy} onClick={() => run('save', save)}>{busy === 'save' ? 'Saving…' : dirty ? 'Save' : 'Saved'}</button>
              <button className="btn btn-primary" disabled={!!busy} onClick={() => setModal('mail')}>Mail</button>
            </>
          )}
          {q.status === 'ready' && (
            <>
              <button className="btn" disabled={!!busy} onClick={() => act('reopen', 'reopen').then(() => email?.method === 'file' && setNotice('Back to draft. If you downloaded the email file, delete it so it is not sent by mistake.'))}>Reopen to edit</button>
              <button className="btn" disabled={!!busy} onClick={() => setModal('mail')}>Mail</button>
            </>
          )}
          {q.status === 'sent' && (
            <>
              <button className="btn" disabled={!!busy} onClick={() => setModal('mail')}>Mail again</button>
              <button className="btn" disabled={!!busy} onClick={() => run('revise', () => api('POST', `/quotations/${id}/revise`).then((n) => navigate(`/quotations/${n.id}`)))}>Revise</button>
              <button className="btn" disabled={!!busy} onClick={() => setModal('reject')}>Client declined</button>
              <button className="btn btn-primary" disabled={!!busy} onClick={() => act('accept', 'accept')}>Client accepted</button>
            </>
          )}
          {q.status === 'accepted' && <button className="btn" disabled={!!busy} onClick={() => setModal('mail')}>Mail again</button>}
          {q.status === 'rejected' && (
            <button className="btn btn-primary" disabled={!!busy} onClick={() => run('revise', () => api('POST', `/quotations/${id}/revise`).then((n) => navigate(`/quotations/${n.id}`)))}>Revise</button>
          )}
          {canMarkSent && <button className="btn btn-primary" disabled={!!busy} onClick={() => act('sent', 'mark-sent')}>I have sent it</button>}
        </div>
      </header>

      <ErrorBox error={error} />
      {notice && <p className="notice">{notice}</p>}
      {q.status === 'ready' && email && (
        <p className="notice">
          {email.method === 'outlook' ? (
            <>A draft is waiting in your Outlook for {email.to.join(', ')}. <a href={email.outlook_url} target="_blank" rel="noreferrer">Open it in Outlook</a>, press Send there, and this page updates by itself within a minute or two.</>
          ) : (
            <>The email for {email.to.join(', ')} is prepared as a file. <button className="link" onClick={() => run('eml', () => downloadEml(email.id))}>Download it again</button>, open it in Outlook, send it, then press “I have sent it”.</>
          )}
        </p>
      )}
      {email?.status === 'missing' && <p className="notice">The draft can no longer be found in the mailbox. If you sent it, press “I have sent it”. Otherwise press Mail to prepare it again.</p>}
      {q.status === 'sent' && <p className="notice">Sent {fmtDateTime(q.sent_at)}. Valid until {fmtDate(q.valid_until)}. Record the client's answer with the buttons above.</p>}
      {q.status === 'accepted' && <p className="notice ok">Accepted {fmtDateTime(q.decided_at)}. The lead's stage does not change by itself: <Link to={`/leads/${q.lead_id}`}>open the lead</Link> to move it to Won.</p>}
      {q.status === 'rejected' && <p className="notice">Declined {fmtDateTime(q.decided_at)}: {q.rejection_reason}</p>}
      {q.status === 'superseded' && <p className="notice">A newer revision was sent. This one is kept for the record.</p>}

      <div className={isDraft ? 'quote-grid' : ''}>
        {isDraft && (
          <ContentEditor content={content} fields={fields} onChange={(k, v) => setContent((c) => ({ ...c, [k]: v }))} />
        )}
        <div className="preview-col">
          <div className="totals">
            <div><span>Subtotal</span><strong>{money(totals.subtotal, q.content.currency)}</strong></div>
            {totals.discount > 0 && <div><span>Discount</span><strong>− {money(totals.discount, q.content.currency)}</strong></div>}
            {totals.taxes.map((t) => <div key={t.label}><span>{t.label}</span><strong>{money(t.amount, q.content.currency)}</strong></div>)}
            <div className="grand"><span>Total</span><strong>{money(totals.total, q.content.currency)}</strong></div>
            {totals.in_words && <small className="muted">{totals.in_words}</small>}
          </div>
          {isDraft ? (
            <>
              {preview?.subject && <p className="muted small subject">Email subject: {preview.subject}</p>}
              {fields && <p className="notice">The preview shows the last valid version. Fix the marked fields to update it.</p>}
              <iframe className="doc" title="Quotation preview" sandbox="" srcDoc={preview?.html || ''} />
            </>
          ) : (
            pdfUrl && <iframe className="doc tall" title="Quotation as sent" src={pdfUrl} sandbox={isMock ? '' : undefined} />
          )}
        </div>
      </div>

      {modal === 'mail' && (
        <MailModal
          q={q}
          onClose={() => setModal('')}
          save={save}
          onDone={(e, text) => { setModal(''); setNotice(text); load(); if (e.method === 'file') downloadEml(e.id).catch(setError) }}
        />
      )}
      {modal === 'reject' && <RejectModal onClose={() => setModal('')} onSave={(reason) => api('POST', `/quotations/${id}/reject`, { reason }).then((n) => { adopt(n); setModal('') })} />}
      {modal === 'delete' && (
        <Modal
          title={`Delete ${quoteName(q)}?`}
          onClose={() => setModal('')}
          footer={<><button className="btn" onClick={() => setModal('')}>Keep it</button><button className="btn btn-danger" onClick={() => run('delete', () => api('DELETE', `/quotations/${id}`).then(() => navigate(`/leads/${q.lead_id}`)))}>Delete for good</button></>}
        >
          <p>This draft is removed for good and cannot be brought back.</p>
        </Modal>
      )}
    </>
  )
}

// The Mail button: saves edits, prepares the email, then either opens the
// Outlook draft or downloads the .eml file. The CRM never sends email itself.
function MailModal({ q, onClose, save, onDone }) {
  const [outlook, setOutlook] = useState(null)
  const [to, setTo] = useState(q.email?.to.join(', ') || q.content.recipient_email)
  const [cc, setCc] = useState(q.email?.cc.join(', ') || '')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    api('GET', '/outlook').then(setOutlook).catch(() => setOutlook({ configured: false }))
  }, [])

  const send = async (method) => {
    setError(null)
    setBusy(true)
    // Browsers block a tab that opens late, so open it before the request.
    const tab = method === 'outlook' ? window.open('', '_blank') : null
    try {
      await save()
      const body = { method }
      if (addresses(to).length) body.to = addresses(to)
      if (addresses(cc).length) body.cc = addresses(cc)
      const email = await api('POST', `/quotations/${q.id}/email`, body)
      if (email.method === 'outlook' && tab) tab.location = email.outlook_url
      else tab?.close()
      onDone(email, email.method === 'outlook'
        ? 'The draft is open in Outlook in a new tab. Press Send there.'
        : 'The email file was downloaded. Open it in Outlook and send it, then press “I have sent it”.')
    } catch (e) {
      tab?.close()
      setError(e)
      setBusy(false)
    }
  }
  const f = error?.fields
  const fieldText = f && Object.entries(f).filter(([k]) => !['to', 'cc'].includes(k)).map(([k, v]) => `${label(k)} ${v}`).join('. ')

  return (
    <Modal title={`Mail ${quoteName(q)}`} onClose={onClose}>
      <p className="muted gap-b">You send it from your own Outlook. The quotation is the text of the email and the PDF is attached.{q.status === 'draft' && ' After this step it is locked for editing.'}</p>
      {error && !f && <ErrorBox error={error} />}
      {fieldText && <div className="error">{fieldText}</div>}
      <Field label="To" name="to" fields={f} hint="Several addresses: separate them with commas. At most 10.">
        <input value={to} onChange={(e) => setTo(e.target.value)} />
      </Field>
      <Field label="Cc" name="cc" fields={f}>
        <input value={cc} onChange={(e) => setCc(e.target.value)} />
      </Field>
      {!outlook ? <p className="muted">Checking Outlook…</p> : (
        <div className="choice col">
          {outlook.configured && outlook.connected && (
            <button className="btn btn-primary" disabled={busy} onClick={() => send('outlook')}>Open as a draft in Outlook ({outlook.mailbox})</button>
          )}
          {outlook.configured && !outlook.connected && (
            <p className="notice">Your Outlook mailbox is not connected. <Link to="/outlook">Connect it</Link>, or use the file below.</p>
          )}
          <button className={`btn ${outlook.configured && outlook.connected ? '' : 'btn-primary'}`} disabled={busy} onClick={() => send('file')}>Download as an email file (.eml)</button>
          <small className="muted">Classic Outlook for Windows opens the file as a draft. The new Outlook may not.</small>
        </div>
      )}
    </Modal>
  )
}

function RejectModal({ onClose, onSave }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState(null)
  return (
    <Modal
      title="The client declined"
      onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!reason.trim()} onClick={() => onSave(reason.trim()).catch(setError)}>Save</button></>}
    >
      {error && !error.fields && <ErrorBox error={error} />}
      <Field label="Reason *" name="reason" fields={error?.fields}>
        <textarea rows="3" maxLength={500} autoFocus placeholder="Too expensive" value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Modal>
  )
}
