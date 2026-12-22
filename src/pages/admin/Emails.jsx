import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, qs } from '../../api/client.js'
import MailView, { PdfButton } from '../../components/MailView.jsx'
import { Empty, ErrorBox, Pager, Tag, useLoad } from '../../components/ui.jsx'
import { arr, fmtDateTime, label } from '../../lib/format.js'

// A local day as the moment it starts or ends, the way the API takes times.
const dayStart = (d) => (d ? new Date(d + 'T00:00:00').toISOString() : '')
const dayEnd = (d) => (d ? new Date(d + 'T23:59:59.999').toISOString() : '')

// Every quotation email the CRM prepared or sent, for admins.
export default function Emails() {
  const [params, setParams] = useSearchParams()
  const f = { user_id: params.get('user_id') || '', status: params.get('status') || '', from: params.get('from') || '', to: params.get('to') || '' }
  const offset = Number(params.get('offset')) || 0
  const set = (patch) => setParams(Object.fromEntries(Object.entries({ ...f, offset: '', ...patch }).filter(([, v]) => v)))
  const [mail, setMail] = useState(null)
  const users = useLoad(() => api('GET', '/users?limit=100'), [])
  const list = useLoad(() => api('GET', '/emails' + qs({ user_id: f.user_id, status: f.status, from: dayStart(f.from), to: dayEnd(f.to), limit: 25, offset })), [f.user_id, f.status, f.from, f.to, offset])

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Email log</h1>
          <p className="crumbs">Every quotation email prepared or sent from the CRM, with a copy of what went out.</p>
        </div>
      </header>
      <div className="toolbar">
        <select className="input" aria-label="Sent by" value={f.user_id} onChange={(e) => set({ user_id: e.target.value })}>
          <option value="">Everyone</option>
          {users.data?.data.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </select>
        <select className="input" aria-label="Status" value={f.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">Any status</option>
          <option value="sent">Sent</option>
          <option value="draft">Waiting</option>
          <option value="discarded">Replaced or withdrawn</option>
        </select>
        <label className="muted small">From <input className="input" type="date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} /></label>
        <label className="muted small">To <input className="input" type="date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} /></label>
        {(f.user_id || f.status || f.from || f.to) && <button className="btn btn-sm" onClick={() => setParams({})}>Clear</button>}
      </div>
      <ErrorBox error={list.error} />
      <section className="card flush">
        <table>
          <thead><tr><th>Company</th><th>Subject</th><th>To</th><th>By</th><th>How</th><th>Status</th><th>Prepared</th><th>Sent</th><th /></tr></thead>
          <tbody>
            {list.data?.data.map((e) => (
              <tr key={e.id}>
                <td><Link to={`/leads/${e.lead_id}?tab=emails`}>{e.company || 'Open the lead'}</Link></td>
                <td><Link to={`/quotations/${e.quotation_id}`}>{e.subject}</Link>{e.kind === 'reminder' && <> <Tag value="reminder">Reminder</Tag></>}{e.template && <div className="muted small">{label(e.template)} template</div>}</td>
                <td>{arr(e.to).join(', ')}{arr(e.cc).length > 0 && <div className="muted small">cc {arr(e.cc).join(', ')}</div>}</td>
                <td>{e.creator_name}</td>
                <td>{e.method === 'outlook' ? 'From the CRM (Outlook)' : 'By hand'}</td>
                <td><Tag value={e.status === 'missing' || e.status === 'discarded' ? 'superseded' : e.status}>{label(e.status === 'draft' ? 'waiting' : e.status)}</Tag></td>
                <td>{fmtDateTime(e.created_at)}</td>
                <td>{fmtDateTime(e.sent_at)}</td>
                <td className="row-actions"><button className="btn btn-sm" onClick={() => setMail(e)}>View</button> <PdfButton email={e} /></td>
              </tr>
            ))}
            {list.data?.data.length === 0 && <tr><td colSpan="9"><Empty>No email matches.</Empty></td></tr>}
          </tbody>
        </table>
      </section>
      {list.data && <Pager total={list.data.total} limit={25} offset={offset} onChange={(o) => set({ offset: o || '' })} />}
      {mail && <MailView email={mail} onClose={() => setMail(null)} />}
    </>
  )
}
