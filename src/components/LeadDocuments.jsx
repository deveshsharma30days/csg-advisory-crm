import { useState } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import { createRequest, getFile, listRequests, portalLink, reviewItem, updateRequest } from '../docs/store.js'
import { fmtDateTime } from '../lib/format.js'
import { Empty, ErrorBox, Field, Modal, Tag, useLoad } from './ui.jsx'

const TONE = { pending: 'draft', uploaded: 'ready', accepted: 'accepted', rejected: 'rejected' }
const TEXT = { pending: 'Waiting', uploaded: 'Uploaded, to check', accepted: 'Accepted', rejected: 'Asked again' }
const size = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB')
export const StandInNote = () => (
  <p className="notice warn"><b>Preview of the flow.</b> The server part of this is not built yet, so requests and uploaded files are kept in this browser only. The client link works only on this computer, and nothing is sent anywhere.</p>
)

// The Documents tab of a lead: ask the client for documents and check what comes in.
export default function LeadDocuments({ lead }) {
  const { user } = useAuth()
  const { data, error, reload } = useLoad(() => listRequests(lead.id), [lead.id])
  const [modal, setModal] = useState(null) // 'new' or a request to edit
  const [reject, setReject] = useState(null)
  const [err, setErr] = useState(null)
  const [copied, setCopied] = useState('')
  const copy = (text, what) => navigator.clipboard.writeText(text).then(() => { setCopied(what); setTimeout(() => setCopied(''), 2500) }, () => setErr({ message: 'The browser blocked the copy' }))
  const message = (r) => `Dear ${r.contact.name},\n\nPlease upload the documents for "${r.title}" using this secure link:\n${portalLink(r)}\n\nYou will be asked for your phone number or email to sign in.\n\nDocuments needed:\n${r.items.map((i) => `- ${i.name}`).join('\n')}\n\nThank you,\n${user.name}`
  const open = async (it) => {
    const blob = await getFile(it.file.key)
    if (!blob) return setErr({ message: 'This file is not in this browser. It was uploaded on another device or cleared.' })
    window.open(URL.createObjectURL(blob), '_blank', 'noopener')
  }
  const act = (p) => p.then(reload).catch(setErr)

  return (
    <>
      <StandInNote />
      <ErrorBox error={error || err} />
      <section className="card">
        <div className="card-head">
          <h2>Documents asked from the client</h2>
          <button className="btn btn-primary btn-sm" onClick={() => setModal('new')}>Ask for documents</button>
        </div>
        {data?.length === 0 && <Empty>Nothing asked yet. Press “Ask for documents”, name the documents you need, and send the client the link.</Empty>}
        {data?.map((r) => {
          const got = r.items.filter((i) => i.file).length
          return (
            <div className="docreq" key={r.id}>
              <div className="docreq-head">
                <div>
                  <strong>{r.title}</strong> {r.status !== 'open' && <Tag value="superseded">Closed</Tag>}
                  <div className="muted small">For {r.contact.name} · {got} of {r.items.length} uploaded · asked by {r.created_by}, {fmtDateTime(r.created_at)} · link valid until {fmtDateTime(r.expires_at)}</div>
                </div>
                <div className="row-actions">
                  <button className="btn btn-sm" onClick={() => copy(portalLink(r), r.id + 'l')}>{copied === r.id + 'l' ? 'Link copied' : 'Copy client link'}</button>
                  <button className="btn btn-sm" onClick={() => copy(message(r), r.id + 'm')}>{copied === r.id + 'm' ? 'Message copied' : 'Copy message for client'}</button>
                  <a className="btn btn-sm" href={portalLink(r)} target="_blank" rel="noopener noreferrer">Open as client</a>
                  <button className="btn btn-sm" onClick={() => setModal(r)}>Edit</button>
                  <button className="btn btn-sm" onClick={() => act(updateRequest(r.id, { status: r.status === 'open' ? 'closed' : 'open' }))}>{r.status === 'open' ? 'Close' : 'Reopen'}</button>
                </div>
              </div>
              <div className="progress"><span style={{ width: `${r.items.length ? (got / r.items.length) * 100 : 0}%` }} /></div>
              <table>
                <tbody>
                  {r.items.map((it) => (
                    <tr key={it.id}>
                      <td><strong>{it.name}</strong>{!it.required && <span className="muted small"> · optional</span>}{it.note && <div className="muted small">{it.note}</div>}{it.status === 'rejected' && <div className="small overdue">Asked again: {it.reason}</div>}</td>
                      <td>{it.file ? <><button className="link" onClick={() => open(it)}>{it.file.name}</button><div className="muted small">{size(it.file.size)} · {fmtDateTime(it.file.uploaded_at)}</div></> : <span className="muted">Not uploaded yet</span>}</td>
                      <td><Tag value={TONE[it.status]}>{TEXT[it.status]}</Tag></td>
                      <td className="row-actions">
                        {it.file && it.status !== 'accepted' && <button className="btn btn-sm" onClick={() => act(reviewItem(r.id, it.id, 'accept'))}>Accept</button>}
                        {it.file && it.status !== 'rejected' && <button className="btn btn-sm" onClick={() => setReject({ r, it })}>Ask again</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        })}
      </section>
      {modal && <AskModal lead={lead} request={modal === 'new' ? null : modal} onClose={() => setModal(null)} onSaved={() => { setModal(null); reload() }} />}
      {reject && <AgainModal name={reject.it.name} onClose={() => setReject(null)} onSave={(reason) => reviewItem(reject.r.id, reject.it.id, 'reject', reason).then(() => { setReject(null); reload() })} />}
    </>
  )
}

// Name the documents freely: the CRM does not need to know what they are.
function AskModal({ lead, request, onClose, onSaved }) {
  const { user } = useAuth()
  const [form, setForm] = useState(request
    ? { title: request.title, note: request.note, items: request.items.map((i) => ({ id: i.id, name: i.name, note: i.note, required: i.required, locked: !!i.file })) }
    : { title: '', note: '', contact_id: lead.contacts[0]?.id, days: 14, items: [{ name: '', note: '', required: true }, { name: '', note: '', required: true }] })
  const [error, setError] = useState(null)
  const setItem = (i, patch) => setForm({ ...form, items: form.items.map((x, n) => (n === i ? { ...x, ...patch } : x)) })
  const save = (e) => {
    e.preventDefault()
    setError(null)
    ;(request ? updateRequest(request.id, form) : createRequest(lead, user, form)).then(onSaved).catch(setError)
  }
  return (
    <Modal wide title={request ? `Edit “${request.title}”` : 'Ask the client for documents'} onClose={onClose}>
      <form onSubmit={save}>
        <ErrorBox error={error} />
        <div className="form-grid">
          <Field label="What is it for? *" hint="The client sees this as the heading."><input autoFocus placeholder="DSC application" maxLength={120} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          {!request && (
            <Field label="Who will upload?" hint="They sign in with this person’s phone number or email.">
              <select value={form.contact_id} onChange={(e) => setForm({ ...form, contact_id: e.target.value })}>
                {lead.contacts.map((c) => <option key={c.id} value={c.id}>{c.name} · {[c.phone, c.email].filter(Boolean).join(' · ')}</option>)}
              </select>
            </Field>
          )}
          <Field label="Note for the client (optional)" wide><textarea rows="2" maxLength={1000} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
        </div>
        <div className="panel-label left">Documents needed</div>
        {form.items.map((it, i) => (
          <div className="docrow" key={i}>
            <input aria-label={`Document ${i + 1} name`} placeholder={`Document ${i + 1}, e.g. PAN card of the director`} maxLength={200} value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} />
            <input aria-label={`Document ${i + 1} note`} placeholder="Note (optional), e.g. both sides, self-attested" maxLength={300} value={it.note} onChange={(e) => setItem(i, { note: e.target.value })} />
            <label className="check"><input type="checkbox" checked={it.required} onChange={(e) => setItem(i, { required: e.target.checked })} />Required</label>
            <button type="button" className="icon-btn" aria-label="Remove document" disabled={it.locked} title={it.locked ? 'A file was already uploaded for this one' : 'Remove'} onClick={() => setForm({ ...form, items: form.items.filter((_, n) => n !== i) })}>✕</button>
          </div>
        ))}
        <button type="button" className="btn btn-sm" onClick={() => setForm({ ...form, items: [...form.items, { name: '', note: '', required: true }] })}>+ Add a document</button>
        {!request && <Field label="Link valid for (days)"><input type="number" min="1" max="90" style={{ maxWidth: 120 }} value={form.days} onChange={(e) => setForm({ ...form, days: e.target.value })} /></Field>}
        <div className="modal-foot inline">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary">{request ? 'Save changes' : 'Create the request and link'}</button>
        </div>
      </form>
    </Modal>
  )
}

function AgainModal({ name, onClose, onSave }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState(null)
  return (
    <Modal title={`Ask again for “${name}”`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!reason.trim()} onClick={() => onSave(reason).catch(setError)}>Ask again</button></>}>
      <ErrorBox error={error} />
      <Field label="What is wrong with it? The client sees this."><textarea rows="3" autoFocus maxLength={300} placeholder="The scan is cut off. Please upload the full page." value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Modal>
  )
}
