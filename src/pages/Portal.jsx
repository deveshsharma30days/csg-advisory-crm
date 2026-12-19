import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { portalApi } from '../api/client.js'
import { ErrorBox } from '../components/ui.jsx'
import { fmtDateTime } from '../lib/format.js'

// The page a client opens from the link (/u/<code>). No CRM account: they
// confirm who they are with their phone number or email, then upload each
// document straight into file storage. The token lives in sessionStorage only.
const KEY = (code) => `csgcrm.portal.${code}`
const TYPES = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', heif: 'image/heif', tif: 'image/tiff', tiff: 'image/tiff', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', zip: 'application/zip' }
// Some photos (HEIC) come without a type: work it out from the name.
const typeOf = (file) => file.type || TYPES[file.name.split('.').pop().toLowerCase()] || 'application/octet-stream'
const mb = (n) => Math.round(n / 1048576)
const size = (n) => (n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB')

// Step b of an upload: the file goes straight to storage, never through the CRM API.
function sendToStorage(upload, file, type, onProgress) {
  if (upload.url.startsWith('mock:')) return new Promise((r) => { onProgress(0.5); setTimeout(() => { onProgress(1); r() }, 400) })
  return new Promise((resolve, reject) => {
    const form = new FormData()
    for (const [k, v] of Object.entries(upload.fields)) form.append(k, v)
    form.append('file', file.type === type ? file : new File([file], file.name, { type }))
    const x = new XMLHttpRequest()
    x.open('POST', upload.url)
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total)
    x.onload = () => (x.status >= 200 && x.status < 300 ? resolve() : reject({ storage: x.status }))
    x.onerror = () => reject({ storage: 0 })
    x.send(form)
  })
}

// A different link starts from scratch.
export default function Portal() {
  const { code } = useParams()
  return <Upload key={code} code={code} />
}

function Upload({ code }) {
  const [link, setLink] = useState(null)
  const [req, setReq] = useState(null)
  const [token, setToken] = useState(() => sessionStorage.getItem(KEY(code)))
  const [error, setError] = useState(null)
  const [who, setWho] = useState('')
  const [busy, setBusy] = useState(false)
  const [jobs, setJobs] = useState([]) // uploads in progress or failed: { id, itemId, name, progress, error }
  const [thanks, setThanks] = useState(false)
  const queue = useRef([])
  const running = useRef(0)

  const signOut = (message) => {
    sessionStorage.removeItem(KEY(code))
    setToken(null)
    setReq(null)
    if (message) setError({ message })
  }
  // Any call can say the session ended (after 2 hours, or the link closed).
  const call = (method, path, body) => portalApi(method, path, body, token).catch((e) => {
    if (e.status === 401) {
      // The session ended: after 2 hours, or because the link was closed or ran out.
      signOut()
      portalApi('GET', `/portal/links/${code}`).then((l) => { setLink(l); if (!['closed', 'expired'].includes(l.status)) setError({ message: 'Please confirm who you are again.' }) }).catch(() => {})
    }
    throw e
  })
  const loadRequest = () => call('GET', '/portal/request').then(setReq)

  useEffect(() => {
    portalApi('GET', `/portal/links/${code}`).then(setLink).catch((e) => setError(e.status === 404 ? { message: 'This link doesn’t exist. Check that you copied all of it.' } : e))
  }, [code])
  useEffect(() => { if (token) loadRequest().catch(() => {}) }, [token]) // eslint-disable-line react-hooks/exhaustive-deps

  const confirm = (e) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    portalApi('POST', `/portal/links/${code}/session`, { identifier: who.trim() })
      .then((r) => { sessionStorage.setItem(KEY(code), r.token); setToken(r.token) })
      .catch((er) => setError(er.status === 429 ? { message: 'Too many wrong attempts. Try again in 15 minutes.' } : er))
      .finally(() => setBusy(false))
  }

  // ---- uploads: three calls per file, at most three files at a time ----------
  const setJob = (id, p) => setJobs((list) => list.map((j) => (j.id === id ? { ...j, ...p } : j)))
  const uploadOne = async (job, file, again = true) => {
    const type = typeOf(file)
    try {
      const r = await call('POST', `/portal/items/${job.itemId}/uploads`, { file_name: file.name, content_type: type, size: file.size })
      try {
        await sendToStorage(r.upload, file, type, (p) => setJob(job.id, { progress: p }))
      } catch (e) {
        // 403: the upload form ran out (15 minutes). Ask for a new one, once.
        if (e.storage === 403 && again) return uploadOne(job, file, false)
        throw { message: 'The upload did not go through. Check your connection and try again.' }
      }
      await call('POST', `/portal/files/${r.file.id}/complete`)
      setJobs((list) => list.filter((j) => j.id !== job.id))
    } catch (e) {
      const f = e.fields
      setJob(job.id, { error: f?.size ? 'This file is too large.' : f?.content_type ? 'This kind of file is not accepted.' : e.code === 'too_many_files' ? 'This document already has the most files allowed.' : e.message || 'The upload failed. Please try again.' })
    }
  }
  const pump = () => {
    while (running.current < 3 && queue.current.length) {
      const [job, file] = queue.current.shift()
      running.current++
      uploadOne(job, file).finally(() => { running.current--; loadRequest().catch(() => {}); pump() })
    }
  }
  const add = (item, files) => {
    setThanks(false)
    const fresh = []
    for (const file of files) {
      const job = { id: crypto.randomUUID(), itemId: item.id, name: file.name, progress: 0, error: '' }
      if (file.size > req.max_file_size) job.error = `This file is larger than ${mb(req.max_file_size)} MB.`
      else if (file.size === 0) job.error = 'This file is empty.'
      else queue.current.push([job, file])
      fresh.push(job)
    }
    setJobs((list) => [...list.filter((j) => !(j.itemId === item.id && j.error)), ...fresh])
    pump()
  }
  const remove = (f) => call('DELETE', `/portal/files/${f.id}`).then(loadRequest).catch((e) => e.status !== 401 && setError(e.code === 'accepted' ? { message: 'This file was already accepted and cannot be removed.' } : e))
  const submit = () => { setBusy(true); call('POST', '/portal/submit').then((r) => { setReq(r); setThanks(true) }).catch((e) => e.status !== 401 && setError(e)).finally(() => setBusy(false)) }

  const stopped = link && (link.status === 'closed' || link.status === 'expired')
  const ready = req && req.items.every((i) => !i.required || i.files.some((f) => f.status !== 'rejected'))
  const working = jobs.some((j) => !j.error)

  return (
    <div className="portal">
      <header className="portal-head"><span className="rail-logo">C</span><div><strong>CSG Advisory</strong><span>Secure document upload</span></div></header>
      <main className="portal-card">
        <ErrorBox error={error} />
        {!link && !error && <p className="muted">Loading…</p>}
        {stopped && <p className="notice">{link.status === 'closed' ? 'This request has been closed.' : 'This link has expired.'} Please ask CSG Advisory for a new link.</p>}

        {link && !stopped && !token && (
          <form onSubmit={confirm}>
            <h1>{link.title}</h1>
            <p className="gap-b">Hello {link.contact_name}. CSG Advisory has asked <b>{link.company}</b> for some documents. To continue, enter {[link.phone_hint && `your phone number (ending in ${link.phone_hint.replace(/[^0-9]/g, '')})`, link.email_hint && `your email (${link.email_hint})`].filter(Boolean).join(' or ')}.</p>
            <label className="field">
              <span>Your phone number or email</span>
              <input autoFocus value={who} onChange={(e) => setWho(e.target.value)} />
            </label>
            <button className="btn btn-primary btn-block" disabled={!who.trim() || busy}>{busy ? 'Checking…' : 'Continue'}</button>
          </form>
        )}

        {token && !req && !error && <p className="muted">Loading your documents…</p>}
        {token && req && (
          <>
            <h1>{req.title}</h1>
            <p className="muted">For {req.company}. Link valid until {fmtDateTime(req.expires_at)}.</p>
            {req.note && <p className="portal-note">{req.note}</p>}
            {(thanks || (req.submitted_at && !working)) && <p className="notice ok">Thank you. We’ll check your documents and contact you if anything else is needed.</p>}
            <ul className="portal-docs">
              {req.items.map((it) => {
                const mine = jobs.filter((j) => j.itemId === it.id)
                const full = it.files.length + mine.filter((j) => !j.error).length >= req.max_files_per_document
                return (
                  <li key={it.id}>
                    <div className="portal-doc-top">
                      <div>
                        <strong>{it.name}</strong> <span className={`portal-need ${it.required ? 'req' : ''}`}>{it.required ? 'Required' : 'Optional'}</span>
                        {it.note && <div className="muted small">{it.note}</div>}
                      </div>
                      {!full && (
                        <label className={`btn ${it.files.some((f) => f.status !== 'rejected') ? '' : 'btn-primary'}`}>
                          {it.files.length ? 'Add another file' : 'Choose file'}
                          <input type="file" hidden multiple accept={req.file_types.join(',')} onChange={(e) => { add(it, [...e.target.files]); e.target.value = '' }} />
                        </label>
                      )}
                    </div>
                    {it.files.map((f) => (
                      <div className="portal-file" key={f.id}>
                        <div>
                          <span className="portal-file-name">{f.file_name}</span> <span className="muted small">{size(f.size)}</span>
                          <div className={`small ${f.status === 'accepted' ? 'ok-text' : f.status === 'rejected' ? 'overdue' : 'muted'}`}>
                            {f.status === 'accepted' ? 'Accepted ✓' : f.status === 'rejected' ? `Rejected: ${f.rejection_reason}` : 'Uploaded, being checked'}
                          </div>
                        </div>
                        {f.status !== 'accepted' && <button className="btn btn-sm" onClick={() => remove(f)}>Remove</button>}
                      </div>
                    ))}
                    {mine.map((j) => (
                      <div className="portal-file" key={j.id}>
                        <div>
                          <span className="portal-file-name">{j.name}</span>
                          {j.error ? <div className="small overdue">{j.error}</div> : <div className="progress"><span style={{ width: `${Math.round(j.progress * 100)}%` }} /></div>}
                        </div>
                        {j.error && <button className="btn btn-sm" onClick={() => setJobs((list) => list.filter((x) => x.id !== j.id))}>Dismiss</button>}
                      </div>
                    ))}
                  </li>
                )
              })}
            </ul>
            <button className="btn btn-primary btn-block" disabled={!ready || working || busy} onClick={submit}>I’ve uploaded everything</button>
            <p className="muted small top-gap">Up to {mb(req.max_file_size)} MB per file and {req.max_files_per_document} files per document. {ready ? 'You can come back to this link later and upload more.' : 'Upload every required document, then press the button. You can come back to this link later to add the rest.'}</p>
            <button className="btn btn-sm" onClick={() => signOut()}>Sign out</button>
          </>
        )}
      </main>
    </div>
  )
}
