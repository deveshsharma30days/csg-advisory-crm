import { useState } from 'react'
import { api } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { fmtDateTime } from '../lib/format.js'
import { Empty, ErrorBox, Field, Modal, Tag, useLoad } from './ui.jsx'

const REQ = { open: ['ready', 'Open'], complete: ['accepted', 'Complete'], expired: ['rejected', 'Link expired'], closed: ['superseded', 'Closed'] }
const DOC = { pending: ['draft', 'Waiting'], uploaded: ['ready', 'To check'], accepted: ['accepted', 'Accepted'], rejected: ['rejected', 'Rejected'] }
const size = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB')
const expired = (r) => new Date(r.expires_at) < new Date()

// The server's codes in plain words.
const explain = (e) => ({
  documents_not_set_up: { message: 'Document requests are not switched on yet: the server still needs its file storage settings. Ask the backend team.' },
  has_files: { message: 'A file was already uploaded for this document, so it cannot be removed.' },
  last_document: { message: 'This is the only document of the request. Close the request instead.' },
}[e.code] || e)

// The Documents tab of a lead: ask the client for documents, send them the
// link, and check what they upload.
export default function LeadDocuments({ lead, onChanged }) {
  const { user } = useAuth()
  const { data, error, reload, setData } = useLoad(() => api('GET', `/leads/${lead.id}/document-requests`), [lead.id])
  const [modal, setModal] = useState(null) // { kind: 'new' | 'edit' | 'item' | 'days' | 'created', r }
  const [reject, setReject] = useState(null) // a file
  const [err, setErr] = useState(null)
  const [copied, setCopied] = useState('')

  // Every change answers with the whole request: put it in place.
  const put = (r) => { setData({ data: data.data.some((x) => x.id === r.id) ? data.data.map((x) => (x.id === r.id ? r : x)) : [r, ...data.data] }); setErr(null); onChanged?.() }
  const failed = (e) => { setErr(explain(e)); if (e.status === 404) reload() }
  const patch = (r, body) => api('PATCH', `/document-requests/${r.id}`, body).then(put).catch(failed)
  const copy = (text, what) => navigator.clipboard.writeText(text).then(() => { setCopied(what); setTimeout(() => setCopied(''), 2500) }, () => setErr({ message: 'The browser blocked the copy' }))
  const message = (r) => `Dear ${r.contact_name},\n\nPlease upload the documents for "${r.title}" here:\n${r.link}\n\nYou will be asked for your phone number or email to confirm it is you.\n\nDocuments needed:\n${r.items.map((i) => `- ${i.name}`).join('\n')}\n\nThank you,\n${user.name}`
  // The download link lives 5 minutes, so a new one is asked on every click.
  // The tab is opened first, or the browser would block it as a pop-up.
  const download = (f) => {
    const tab = window.open('', '_blank')
    api('GET', `/document-files/${f.id}/download`).then((r) => { if (tab) { tab.opener = null; tab.location = r.url } else window.location = r.url }).catch((e) => { tab?.close(); failed(e) })
  }
  const review = (f, body) => api('POST', `/document-files/${f.id}/review`, body).then(put).catch(failed)
  const removeItem = (it) => api('DELETE', `/document-items/${it.id}`).then(() => { reload(); onChanged?.() }).catch(failed)

  return (
    <>
      <ErrorBox error={error ? explain(error) : err} />
      <section className="card">
        <div className="card-head">
          <h2>Documents asked from the client</h2>
          <button className="btn btn-primary btn-sm" onClick={() => setModal({ kind: 'new' })}>Ask for documents</button>
        </div>
        {data?.data.length === 0 && <Empty>Nothing asked yet. Press “Ask for documents”, name the documents you need, and send the client the link.</Empty>}
        {data?.data.map((r) => {
          const got = r.items.filter((i) => i.status !== 'pending').length
          const done = r.items.filter((i) => i.status === 'accepted').length
          const live = r.status === 'open' || r.status === 'complete'
          return (
            <div className="docreq" key={r.id}>
              <div className="docreq-head">
                <div>
                  <strong>{r.title}</strong> <Tag value={REQ[r.status]?.[0]}>{REQ[r.status]?.[1] ?? r.status}</Tag> {r.submitted_at && <Tag value="sent">Client says done</Tag>}
                  <div className="muted small">For {r.contact_name} · {got} of {r.items.length} uploaded, {done} accepted · asked by {r.creator_name}, {fmtDateTime(r.created_at)} · link {r.status === 'closed' ? `closed ${fmtDateTime(r.closed_at)}` : `${expired(r) ? 'expired' : 'valid until'} ${fmtDateTime(r.expires_at)}`}</div>
                  {r.note && <div className="muted small">Note for the client: {r.note}</div>}
                </div>
                <div className="row-actions">
                  {live && <button className="btn btn-sm" onClick={() => copy(r.link, r.id + 'l')}>{copied === r.id + 'l' ? 'Link copied' : 'Copy client link'}</button>}
                  {live && <button className="btn btn-sm" onClick={() => copy(message(r), r.id + 'm')}>{copied === r.id + 'm' ? 'Message copied' : 'Copy message for client'}</button>}
                  {r.status !== 'closed' && <button className="btn btn-sm" onClick={() => setModal({ kind: 'item', r })}>Add a document</button>}
                  <button className="btn btn-sm" onClick={() => setModal({ kind: 'edit', r })}>Edit</button>
                  {r.status !== 'closed' && <button className="btn btn-sm" onClick={() => setModal({ kind: 'days', r })}>{r.status === 'expired' ? 'Renew the link' : 'Extend the link'}</button>}
                  {r.status !== 'closed'
                    ? <button className="btn btn-sm" onClick={() => patch(r, { closed: true })}>Close</button>
                    : <button className="btn btn-sm" onClick={() => (expired(r) ? setModal({ kind: 'days', r, reopen: true }) : patch(r, { closed: false }))}>Reopen</button>}
                </div>
              </div>
              <div className="progress"><span style={{ width: `${r.items.length ? (done / r.items.length) * 100 : 0}%` }} /></div>
              <table>
                <tbody>
                  {r.items.map((it) => (
                    <tr key={it.id}>
                      <td>
                        <strong>{it.name}</strong>{!it.required && <span className="muted small"> · optional</span>} <Tag value={DOC[it.status]?.[0]}>{DOC[it.status]?.[1] ?? it.status}</Tag>
                        {it.note && <div className="muted small">{it.note}</div>}
                      </td>
                      <td>
                        {it.files.length === 0 && <span className="muted">Not uploaded yet</span>}
                        {it.files.map((f) => (
                          <div className="docfile" key={f.id}>
                            <div>
                              <button className="link" onClick={() => download(f)}>{f.file_name}</button>
                              <div className="muted small">{size(f.size)} · {fmtDateTime(f.uploaded_at)}{f.status === 'accepted' && ` · accepted by ${f.reviewer_name || 'staff'}`}</div>
                              {f.status === 'rejected' && <div className="small overdue">Rejected: {f.rejection_reason}</div>}
                            </div>
                            <div className="row-actions">
                              {f.status !== 'accepted' && <button className="btn btn-sm" onClick={() => review(f, { status: 'accepted' })}>Accept</button>}
                              {f.status !== 'rejected' && <button className="btn btn-sm" onClick={() => setReject(f)}>Reject</button>}
                            </div>
                          </div>
                        ))}
                      </td>
                      <td className="row-actions">
                        {it.files.length === 0 && r.items.length > 1 && r.status !== 'closed' && <button className="icon-btn" aria-label={`Remove ${it.name}`} title="Remove this document from the request" onClick={() => removeItem(it)}>✕</button>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        })}
      </section>

      {modal?.kind === 'new' && <AskModal lead={lead} onClose={() => setModal(null)} onSaved={(r) => { put(r); setModal({ kind: 'created', r }) }} />}
      {modal?.kind === 'created' && (
        <Modal title="The request is ready" onClose={() => setModal(null)} footer={<button className="btn btn-primary" onClick={() => setModal(null)}>Done</button>}>
          <p className="gap-b">Send this link to {modal.r.contact_name}. They confirm who they are with their phone number or email, then upload the documents.</p>
          <div className="secret gap-b"><code>{modal.r.link}</code><button className="btn btn-sm" onClick={() => copy(modal.r.link, 'newl')}>{copied === 'newl' ? 'Copied' : 'Copy'}</button></div>
          <p className="muted small gap-b">Suggested line: “Please upload the documents here: {modal.r.link}”</p>
          <button className="btn btn-block" onClick={() => copy(message(modal.r), 'newm')}>{copied === 'newm' ? 'Message copied' : 'Copy a full message for the client'}</button>
        </Modal>
      )}
      {modal?.kind === 'edit' && <EditModal r={modal.r} onClose={() => setModal(null)} onSaved={(r) => { put(r); setModal(null) }} />}
      {modal?.kind === 'item' && <ItemModal r={modal.r} onClose={() => setModal(null)} onSaved={(r) => { put(r); setModal(null) }} />}
      {modal?.kind === 'days' && <DaysModal r={modal.r} reopen={modal.reopen} onClose={() => setModal(null)} onSaved={(r) => { put(r); setModal(null) }} />}
      {reject && <RejectModal file={reject} onClose={() => setReject(null)} onSave={(reason) => api('POST', `/document-files/${reject.id}/review`, { status: 'rejected', reason }).then((r) => { put(r); setReject(null) })} />}
    </>
  )
}

// Name the documents freely: the CRM does not need to know what they are.
function AskModal({ lead, onClose, onSaved }) {
  const [form, setForm] = useState({ title: '', note: '', contact_id: lead.contacts[0]?.id, valid_days: 14, items: [{ name: '', note: '', required: true }, { name: '', note: '', required: true }] })
  const [error, setError] = useState(null)
  const setItem = (i, p) => setForm({ ...form, items: form.items.map((x, n) => (n === i ? { ...x, ...p } : x)) })
  const items = form.items.filter((i) => i.name.trim()).map((i) => ({ name: i.name.trim(), note: i.note.trim(), required: i.required }))
  const save = (e) => {
    e.preventDefault()
    setError(null)
    if (!form.title.trim()) return setError({ message: 'Say what the documents are for.' })
    if (items.length < 1) return setError({ message: 'Name at least one document.' })
    api('POST', `/leads/${lead.id}/document-requests`, { title: form.title.trim(), note: form.note.trim(), contact_id: form.contact_id, valid_days: Number(form.valid_days) || 14, items })
      .then(onSaved)
      .catch((er) => setError(er.fields ? { message: Object.entries(er.fields).map(([k, v]) => `${k.replace(/_/g, ' ')} ${v}`).join('; ') } : explain(er)))
  }
  return (
    <Modal wide title="Ask the client for documents" onClose={onClose}>
      <form onSubmit={save}>
        <ErrorBox error={error} />
        <div className="form-grid">
          <Field label="What is it for? *" hint="The client sees this as the heading."><input autoFocus placeholder="DSC application" maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Who will upload?" hint="They confirm who they are with this person’s phone number or email.">
            <select value={form.contact_id} onChange={(e) => setForm({ ...form, contact_id: e.target.value })}>
              {lead.contacts.map((c) => <option key={c.id} value={c.id}>{c.name} · {[c.phone, c.email].filter(Boolean).join(' · ')}</option>)}
            </select>
          </Field>
          <Field label="Note for the client (optional)" wide><textarea rows="2" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
        </div>
        <div className="panel-label left">Documents needed (up to 30)</div>
        {form.items.map((it, i) => (
          <div className="docrow" key={i}>
            <input aria-label={`Document ${i + 1} name`} placeholder={`Document ${i + 1}, e.g. PAN card of the director`} maxLength={200} value={it.name} onChange={(e) => setItem(i, { name: e.target.value })} />
            <input aria-label={`Document ${i + 1} note`} placeholder="Note (optional), e.g. both sides, self-attested" maxLength={300} value={it.note} onChange={(e) => setItem(i, { note: e.target.value })} />
            <label className="check"><input type="checkbox" checked={it.required} onChange={(e) => setItem(i, { required: e.target.checked })} />Required</label>
            <button type="button" className="icon-btn" aria-label="Remove document" onClick={() => setForm({ ...form, items: form.items.filter((_, n) => n !== i) })}>✕</button>
          </div>
        ))}
        {form.items.length < 30 && <button type="button" className="btn btn-sm" onClick={() => setForm({ ...form, items: [...form.items, { name: '', note: '', required: true }] })}>+ Add a document</button>}
        <Field label="Link valid for (days, 1 to 90)"><input type="number" min="1" max="90" style={{ maxWidth: 120 }} value={form.valid_days} onChange={(e) => setForm({ ...form, valid_days: e.target.value })} /></Field>
        <div className="modal-foot inline">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary">Create the request and link</button>
        </div>
      </form>
    </Modal>
  )
}

function EditModal({ r, onClose, onSaved }) {
  const [form, setForm] = useState({ title: r.title, note: r.note || '' })
  const [error, setError] = useState(null)
  const save = (e) => {
    e.preventDefault()
    const body = Object.fromEntries(Object.entries({ title: form.title.trim(), note: form.note.trim() }).filter(([k, v]) => v !== (r[k] || '')))
    ;(Object.keys(body).length ? api('PATCH', `/document-requests/${r.id}`, body) : Promise.resolve(r)).then(onSaved).catch(setError)
  }
  return (
    <Modal title={`Edit “${r.title}”`} onClose={onClose}>
      <form onSubmit={save}>
        {error && !error.fields && <ErrorBox error={error} />}
        <Field label="What is it for? *" name="title" fields={error?.fields}><input autoFocus maxLength={200} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="Note for the client" name="note" fields={error?.fields}><textarea rows="3" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
        <div className="modal-foot inline"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!form.title.trim()}>Save</button></div>
      </form>
    </Modal>
  )
}

function ItemModal({ r, onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', note: '', required: true })
  const [error, setError] = useState(null)
  const save = (e) => {
    e.preventDefault()
    api('POST', `/document-requests/${r.id}/items`, { name: form.name.trim(), note: form.note.trim(), required: form.required }).then(onSaved).catch(setError)
  }
  return (
    <Modal title={`Add a document to “${r.title}”`} onClose={onClose}>
      <form onSubmit={save}>
        {error && !error.fields && <ErrorBox error={error} />}
        <Field label="Document *" name="name" fields={error?.fields}><input autoFocus maxLength={200} placeholder="Address proof" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Note (optional)" name="note" fields={error?.fields}><input maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
        <label className="check"><input type="checkbox" checked={form.required} onChange={(e) => setForm({ ...form, required: e.target.checked })} />Required</label>
        <div className="modal-foot inline"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!form.name.trim()}>Add</button></div>
      </form>
    </Modal>
  )
}

// A new expiry, counted from now. Also used to reopen a request whose link ran out.
function DaysModal({ r, reopen, onClose, onSaved }) {
  const [days, setDays] = useState(14)
  const [error, setError] = useState(null)
  const save = (e) => {
    e.preventDefault()
    api('PATCH', `/document-requests/${r.id}`, { ...(reopen ? { closed: false } : {}), valid_days: Number(days) }).then(onSaved).catch(setError)
  }
  return (
    <Modal title={reopen ? 'Reopen the request' : 'Extend the link'} onClose={onClose}>
      <form onSubmit={save}>
        {error && !error.fields && <ErrorBox error={error} />}
        <Field label="Valid for how many days from today? (1 to 90)" name="valid_days" fields={error?.fields} hint={`The link ${expired(r) ? 'ran out' : 'runs out'} ${fmtDateTime(r.expires_at)}. The same link keeps working.`}>
          <input type="number" min="1" max="90" autoFocus style={{ maxWidth: 120 }} value={days} onChange={(e) => setDays(e.target.value)} />
        </Field>
        <div className="modal-foot inline"><button type="button" className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary">{reopen ? 'Reopen' : 'Save'}</button></div>
      </form>
    </Modal>
  )
}

function RejectModal({ file, onClose, onSave }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState(null)
  return (
    <Modal title={`Reject “${file.file_name}”`} onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!reason.trim()} onClick={() => onSave(reason.trim()).catch(setError)}>Reject and ask again</button></>}>
      {error && !error.fields && <ErrorBox error={error} />}
      <Field label="What is wrong with it? The client sees this." name="reason" fields={error?.fields}><textarea rows="3" autoFocus placeholder="Blurred, please scan again" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Modal>
  )
}
