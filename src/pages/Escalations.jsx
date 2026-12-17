import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, qs } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { ResolveModal } from '../components/Escalations.jsx'
import { Empty, ErrorBox, Pager, Tabs, useLoad } from '../components/ui.jsx'
import { fmtDateTime } from '../lib/format.js'

export default function Escalations() {
  const { isAdmin } = useAuth()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const status = params.get('status') === 'resolved' ? 'resolved' : 'open'
  const who = params.get('who') || '' // '', 'assigned' (leads with me) or 'raised' (by me)
  const offset = Number(params.get('offset')) || 0
  const [resolve, setResolve] = useState(null)
  const set = (patch) => setParams(Object.fromEntries(Object.entries({ status, who, ...patch }).filter(([, v]) => v)))

  const filter = { status, assigned_to: who === 'assigned' ? 'me' : '', raised_by: who === 'raised' ? 'me' : '', limit: 25, offset }
  const list = useLoad(() => api('GET', '/escalations' + qs(filter)), [status, who, offset])
  const openCount = useLoad(() => api('GET', '/escalations' + qs({ ...filter, status: 'open', limit: 1, offset: 0 })), [who, list.data])
  const open = status === 'open'

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Escalations</h1>
          <p className="crumbs">{isAdmin ? 'Leads that need attention, and why.' : 'Leads that need attention: those assigned to you, and those you escalated.'}</p>
        </div>
      </header>
      <div className="toolbar">
        <select className="input" aria-label="Which escalations" value={who} onChange={(e) => set({ who: e.target.value, offset: '' })}>
          <option value="">{isAdmin ? 'All escalations' : 'All I can see'}</option>
          <option value="assigned">On leads assigned to me</option>
          <option value="raised">Raised by me</option>
        </select>
      </div>
      <Tabs value={status} onChange={(s) => set({ status: s, offset: '' })} tabs={[['open', 'Open', openCount.data?.total], ['resolved', 'Resolved']]} />
      <ErrorBox error={list.error} />
      <section className="card flush">
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Lead</th><th>Reason</th><th>Lead is with</th><th>Raised</th>{open ? <th /> : <th>Resolved</th>}</tr>
            </thead>
            <tbody>
              {list.data?.data.map((e) => (
                <tr key={e.id} className="row-link" tabIndex={0} onClick={() => navigate(`/leads/${e.lead_id}?tab=escalations`)} onKeyDown={(ev) => ev.key === 'Enter' && navigate(`/leads/${e.lead_id}?tab=escalations`)}>
                  <td><Link to={`/leads/${e.lead_id}?tab=escalations`} onClick={(ev) => ev.stopPropagation()}><strong>{e.lead_name}</strong></Link><div className="muted small">#{e.lead_reference}</div></td>
                  <td className="esc-cell">{e.reason}</td>
                  <td>{e.assignee_name || 'Nobody'}</td>
                  <td>{e.raiser_name}<div className="muted small">{fmtDateTime(e.created_at)}</div></td>
                  {open ? (
                    <td className="row-actions"><button className="btn btn-sm btn-primary" onClick={(ev) => { ev.stopPropagation(); setResolve(e) }}>Resolve</button></td>
                  ) : (
                    <td className="esc-cell">{e.resolution}<div className="muted small">{e.resolver_name} · {fmtDateTime(e.resolved_at)}</div></td>
                  )}
                </tr>
              ))}
              {list.data?.data.length === 0 && <tr><td colSpan="5"><Empty>{open ? 'No open escalations.' : 'No resolved escalations yet.'}</Empty></td></tr>}
            </tbody>
          </table>
        </div>
        {list.data && <Pager {...list.data} onChange={(o) => set({ offset: o || '' })} />}
      </section>
      {resolve && <ResolveModal escalation={resolve} onClose={() => setResolve(null)} onSaved={() => { setResolve(null); list.reload() }} />}
    </>
  )
}
