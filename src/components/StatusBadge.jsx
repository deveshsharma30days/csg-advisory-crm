export const STATUS_COLORS = {
  New: '#3b82f6',
  Contacted: '#f59e0b',
  Qualified: '#8b5cf6',
  'Quote Sent': '#e11d48',
  Won: '#10b981',
  Lost: '#9ca3af',
}

export const statusColor = (s) => STATUS_COLORS[s] || '#6b7280'

export default function StatusBadge({ status }) {
  const c = statusColor(status)
  return (
    <span className="badge">
      <span className="dot" style={{ background: c }} />
      {status}
    </span>
  )
}
