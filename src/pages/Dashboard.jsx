import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/index.js'
import StatusBadge, { statusColor } from '../components/StatusBadge.jsx'

const fmtDate = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [leads, setLeads] = useState([])
  const [services, setServices] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    Promise.all([api.getLeadStats(), api.listLeads(), api.getMeta()])
      .then(([s, l, m]) => {
        setStats(s)
        setLeads(l)
        setServices(m.services)
      })
      .catch((e) => setError(e.message))
  }, [])

  if (error) return <div className="error">{error}</div>
  if (!stats) return <p className="muted">Loading…</p>

  const count = (s) => stats.byStatus.find((b) => b.status === s)?.count ?? 0
  const serviceName = (id) => services.find((s) => s.id === id)?.name || '—'

  return (
    <>
      <header className="page-head">
        <div>
          <h1>
            Dashboard
            {api.isMock && (
              <span className="sample-chip" title="These leads are made up; no real backend is connected.">
                Sample data
              </span>
            )}
          </h1>
          <p className="muted">Leads in and where they stand.</p>
        </div>
        <Link to="/send-quote" className="btn btn-primary">
          New quote
        </Link>
      </header>

      <section className="tiles">
        <div className="tile">
          <span className="tile-label">Total leads in</span>
          <strong className="tile-value">{stats.total}</strong>
          <span className="tile-sub">{stats.newThisWeek} in the last 7 days</span>
        </div>
        <div className="tile">
          <span className="tile-label">New, not yet contacted</span>
          <strong className="tile-value">{count('New')}</strong>
        </div>
        <div className="tile">
          <span className="tile-label">Quote sent</span>
          <strong className="tile-value">{count('Quote Sent')}</strong>
        </div>
        <div className="tile">
          <span className="tile-label">Won</span>
          <strong className="tile-value">{count('Won')}</strong>
        </div>
      </section>

      <section className="card">
        <h2>Leads by status</h2>
        <div className="stack" aria-hidden="true">
          {stats.byStatus
            .filter((b) => b.count > 0)
            .map((b) => (
              <span key={b.status} style={{ flex: b.count, background: statusColor(b.status) }} />
            ))}
        </div>
        <div className="status-rows">
          {stats.byStatus.map((b) => (
            <div className="status-row" key={b.status}>
              <StatusBadge status={b.status} />
              <span className="status-count">{b.count}</span>
              <span className="status-pct">{stats.total ? Math.round((b.count / stats.total) * 100) : 0}%</span>
            </div>
          ))}
        </div>
      </section>

      <section className="card flush">
        <h2>Latest leads</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Lead</th>
                <th>Country</th>
                <th>Service</th>
                <th>Source</th>
                <th>Received</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {leads.slice(0, 8).map((l) => (
                <tr key={l.id}>
                  <td>
                    <strong>{l.name}</strong>
                    <div className="muted small">{l.company}</div>
                  </td>
                  <td>{l.country}</td>
                  <td>{serviceName(l.serviceId)}</td>
                  <td>{l.source}</td>
                  <td>{fmtDate(l.createdAt)}</td>
                  <td>
                    <StatusBadge status={l.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
