import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api } from '../api/index.js'
import StatusBadge from '../components/StatusBadge.jsx'

const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—'
const fmtDateTime = (iso) =>
  new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const money = (n, currency) => new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(n)

const PIPELINE = ['New', 'Contacted', 'Qualified', 'Quote Sent', 'Won']
const DOC_TONE = { Pending: 'pending', Received: 'received', Verified: 'verified' }

// Files picked in this browser tab, so "View" can open them. They are held in
// memory only and are gone on reload; nothing is uploaded.
const localFiles = new Map()

export default function LeadDetail() {
  const { id } = useParams()
  const [lead, setLead] = useState(null)
  const [meta, setMeta] = useState({ services: [], statuses: [] })
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const fileInput = useRef(null)
  const pickFor = useRef(null)

  useEffect(() => {
    setLead(null)
    setError('')
    Promise.all([api.getLead(id), api.getMeta()])
      .then(([l, m]) => {
        setLead(l)
        setMeta(m)
      })
      .catch((e) => setError(e.message))
  }, [id])

  const run = (promise) => promise.then(setLead).catch((e) => setError(e.message))

  if (error && !lead)
    return (
      <>
        <Link to="/leads" className="back">← All leads</Link>
        <div className="error">{error}</div>
      </>
    )
  if (!lead) return <p className="muted">Loading…</p>

  const service = meta.services.find((s) => s.id === lead.serviceId)
  const docs = lead.docs || []
  const docsIn = docs.filter((d) => d.status !== 'Pending').length
  const stage = PIPELINE.indexOf(lead.status)

  const attach = (docId) => {
    pickFor.current = docId
    fileInput.current.click()
  }
  const onFile = (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    localFiles.set(`${lead.id}/${pickFor.current}`, URL.createObjectURL(file))
    run(api.setLeadDocument(lead.id, pickFor.current, { status: 'Received', fileName: file.name }))
  }
  const addNote = (e) => {
    e.preventDefault()
    if (!note.trim()) return
    run(api.addLeadNote(lead.id, note)).then(() => setNote(''))
  }

  return (
    <>
      <Link to="/leads" className="back">← All leads</Link>
      <header className="page-head">
        <div>
          <h1>
            {lead.name}
            {api.isMock && <span className="sample-chip">Sample data</span>}
          </h1>
          <p className="muted">
            {lead.company} · {lead.id}
          </p>
        </div>
        <div className="filters">
          <select
            className="input"
            aria-label="Lead status"
            value={lead.status}
            onChange={(e) => run(api.updateLeadStatus(lead.id, e.target.value))}
          >
            {meta.statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <Link to={`/send-quote?lead=${lead.id}`} className="btn btn-primary">
            New quote
          </Link>
        </div>
      </header>
      {error && <div className="error">{error}</div>}

      <section className="card pipeline" aria-label={`Status: ${lead.status}`}>
        {lead.status === 'Lost' ? (
          <div className="pipeline-lost">
            <StatusBadge status="Lost" /> <span className="muted">This lead was closed as lost.</span>
          </div>
        ) : (
          PIPELINE.map((s, i) => (
            <div key={s} className={`stage ${i < stage ? 'done' : ''} ${i === stage ? 'current' : ''}`}>
              <span className="stage-mark">{i < stage ? '✓' : i + 1}</span>
              <span>{s}</span>
            </div>
          ))
        )}
      </section>

      <div className="lead-grid">
        <div>
          <section className="card">
            <h2>Requirement</h2>
            <dl className="facts">
              <div><dt>Service</dt><dd>{service?.name || '—'}</dd></div>
              <div><dt>Country</dt><dd>{lead.country || '—'}</dd></div>
              <div><dt>Source</dt><dd>{lead.source}</dd></div>
              <div><dt>Received</dt><dd>{fmtDate(lead.createdAt)}</dd></div>
            </dl>
            {lead.message && <p className="message">{lead.message}</p>}
          </section>

          <section className="card flush">
            <div className="card-head">
              <h2>Documents</h2>
              <span className="muted small">
                {docsIn} of {docs.length} received
              </span>
            </div>
            <div className="progress" aria-hidden="true">
              <span style={{ width: `${docs.length ? (docsIn / docs.length) * 100 : 0}%` }} />
            </div>
            <input ref={fileInput} type="file" hidden onChange={onFile} />
            <ul className="docs">
              {docs.map((d) => {
                const url = localFiles.get(`${lead.id}/${d.id}`)
                return (
                  <li key={d.id}>
                    <div className="doc-main">
                      <strong>{d.name}</strong>
                      <span className="muted small">
                        {d.status === 'Pending' ? (
                          'Not received yet'
                        ) : (
                          <>
                            {url ? (
                              <a href={url} target="_blank" rel="noreferrer">{d.fileName}</a>
                            ) : (
                              d.fileName || 'Marked received'
                            )}
                            {' · '}
                            {fmtDate(d.receivedAt)}
                            {d.sample && ' · sample entry'}
                          </>
                        )}
                      </span>
                    </div>
                    <span className={`doc-status ${DOC_TONE[d.status]}`}>{d.status}</span>
                    <div className="doc-actions">
                      {d.status === 'Pending' && (
                        <button className="btn btn-outline btn-sm" onClick={() => attach(d.id)}>
                          Attach file
                        </button>
                      )}
                      {d.status === 'Received' && (
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => run(api.setLeadDocument(lead.id, d.id, { status: 'Verified' }))}
                        >
                          Mark verified
                        </button>
                      )}
                      {d.status !== 'Pending' && (
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => run(api.setLeadDocument(lead.id, d.id, { status: 'Pending' }))}
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
            {api.isMock && (
              <p className="hint pad">
                Demo only: an attached file stays in this browser tab and is not uploaded or stored.
              </p>
            )}
          </section>

          <section className="card flush">
            <div className="card-head">
              <h2>Quotes</h2>
              <span className="muted small">{lead.quotes.length || 'None yet'}</span>
            </div>
            {lead.quotes.length > 0 && (
              <table>
                <thead>
                  <tr>
                    <th>Quote</th>
                    <th>Sent</th>
                    <th>Valid until</th>
                    <th>By</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {lead.quotes.map((q) => (
                    <tr key={q.id}>
                      <td>
                        <strong>{q.id}</strong>
                        <div className="muted small">{q.items.map((i) => i.description).join(', ')}</div>
                      </td>
                      <td>{fmtDate(q.createdAt)}</td>
                      <td>{fmtDate(q.validUntil)}</td>
                      <td>{q.createdBy}</td>
                      <td className="num">{money(q.total, q.currency)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <div>
          <section className="card">
            <h2>Contact</h2>
            <dl className="facts one">
              <div><dt>Name</dt><dd>{lead.name}</dd></div>
              <div><dt>Company</dt><dd>{lead.company || '—'}</dd></div>
              <div><dt>Email</dt><dd>{lead.email || '—'}</dd></div>
              <div><dt>Phone</dt><dd>{lead.phone || '—'}</dd></div>
              <div><dt>Handled by</dt><dd>{lead.owner || '—'}</dd></div>
            </dl>
          </section>

          <section className="card">
            <h2>Activity</h2>
            <form className="note-form" onSubmit={addNote}>
              <textarea
                rows="2"
                placeholder="Add a note, e.g. called, waiting for passport copy"
                aria-label="Add a note"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
              <button className="btn btn-outline btn-sm" disabled={!note.trim()}>
                Add note
              </button>
            </form>
            <ol className="timeline">
              {(lead.activity || []).map((a, i) => (
                <li key={i}>
                  <p>{a.text}</p>
                  <span className="muted small">
                    {a.by} · {fmtDateTime(a.at)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </>
  )
}
