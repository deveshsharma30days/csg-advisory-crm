import { useEffect, useState } from 'react'
import { api } from '../api/index.js'
import LeadTable from '../components/LeadTable.jsx'

export default function Leads() {
  const [leads, setLeads] = useState(null)
  const [meta, setMeta] = useState({ services: [], statuses: [] })
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([api.listLeads(), api.getMeta()])
      .then(([l, m]) => {
        setLeads(l)
        setMeta(m)
      })
      .catch((e) => setError(e.message))
  }, [])

  if (error) return <div className="error">{error}</div>
  if (!leads) return <p className="muted">Loading…</p>

  const needle = q.trim().toLowerCase()
  const shown = leads.filter(
    (l) =>
      (!status || l.status === status) &&
      (!needle || `${l.name} ${l.company} ${l.country} ${l.email}`.toLowerCase().includes(needle)),
  )

  return (
    <>
      <header className="page-head">
        <div>
          <h1>
            Leads
            {api.isMock && <span className="sample-chip">Sample data</span>}
          </h1>
          <p className="muted">
            {shown.length} of {leads.length} leads. Click a lead to open it.
          </p>
        </div>
        <div className="filters">
          <input
            className="input"
            type="search"
            placeholder="Search name, company, country"
            aria-label="Search leads"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <select className="input" aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {meta.statuses.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
      </header>
      <section className="card flush">
        <LeadTable leads={shown} services={meta.services} />
      </section>
    </>
  )
}
