export const STATUS_COLORS = {
  New: '#2563eb',
  Contacted: '#d97706',
  Qualified: '#9333ea',
  'Quote Sent': '#db2777',
  Won: '#16a34a',
  Lost: '#6b7280',
}

export const statusColor = (s) => STATUS_COLORS[s] || '#6b7280'

export default function StatusBadge({ status }) {
  const c = statusColor(status)
  return (
    <span className="badge" style={{ color: c, background: `${c}14`, borderColor: `${c}40` }}>
      <span className="dot" style={{ background: c }} />
      {status}
    </span>
  )
}
