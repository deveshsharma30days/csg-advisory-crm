import { useNavigate } from 'react-router-dom'
import StatusBadge from './StatusBadge.jsx'

const fmtDate = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

// Table of leads. Each row opens that lead's page (click, or Enter when focused).
export default function LeadTable({ leads, services }) {
  const navigate = useNavigate()
  const serviceName = (id) => services.find((s) => s.id === id)?.name || '—'
  const docsIn = (l) => (l.docs || []).filter((d) => d.status !== 'Pending').length

  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Lead</th>
            <th>Country</th>
            <th>Service</th>
            <th>Source</th>
            <th>Documents</th>
            <th>Received</th>
            <th>Status</th>
            <th aria-label="Open" />
          </tr>
        </thead>
        <tbody>
          {leads.map((l) => (
            <tr
              key={l.id}
              className="row-link"
              tabIndex={0}
              role="link"
              aria-label={`Open ${l.name}`}
              onClick={() => navigate(`/leads/${l.id}`)}
              onKeyDown={(e) => e.key === 'Enter' && navigate(`/leads/${l.id}`)}
            >
              <td>
                <strong>{l.name}</strong>
                <div className="muted small">{l.company}</div>
              </td>
              <td>{l.country}</td>
              <td>{serviceName(l.serviceId)}</td>
              <td>{l.source}</td>
              <td className="muted">
                {docsIn(l)} of {(l.docs || []).length}
              </td>
              <td>{fmtDate(l.createdAt)}</td>
              <td>
                <StatusBadge status={l.status} />
              </td>
              <td className="chev" aria-hidden="true">›</td>
            </tr>
          ))}
          {leads.length === 0 && (
            <tr>
              <td colSpan="8" className="muted">No leads match.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  )
}
