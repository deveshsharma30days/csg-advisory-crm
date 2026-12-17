import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, qs } from '../api/client.js'
import { Empty, ErrorBox, Pager, Tabs, Tag, useLoad } from '../components/ui.jsx'
import { QUOTE_STATUSES, fmtDate, label, money, quoteName } from '../lib/format.js'

export default function Quotations() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const status = params.get('status') || ''
  const offset = Number(params.get('offset')) || 0
  const { data, error } = useLoad(() => api('GET', '/quotations' + qs({ status, limit: 25, offset })), [status, offset])

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Quotations</h1>
          <p className="crumbs">Every quotation across all leads. Start a new one from a lead's page.</p>
        </div>
      </header>
      <Tabs
        tabs={[['', 'All'], ...QUOTE_STATUSES.map((s) => [s, s === 'ready' ? 'Waiting to be sent' : label(s)])]}
        value={status}
        onChange={(s) => setParams(s ? { status: s } : {})}
      />
      <ErrorBox error={error} />
      {data && (
        <section className="card flush">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Quotation</th><th>Company</th><th>Type</th><th>Status</th><th>Created</th><th>Valid until</th><th className="num">Total</th></tr></thead>
              <tbody>
                {data.data.map((q) => (
                  <tr key={q.id} className="row-link" tabIndex={0} onClick={() => navigate(`/quotations/${q.id}`)} onKeyDown={(e) => e.key === 'Enter' && navigate(`/quotations/${q.id}`)}>
                    <td><strong>{quoteName(q)}</strong></td>
                    <td><Link to={`/leads/${q.lead_id}`} onClick={(e) => e.stopPropagation()}>{q.company}</Link></td>
                    <td>{label(q.type)}</td>
                    <td><Tag value={q.status} />{q.expired && <Tag value="rejected">Expired</Tag>}</td>
                    <td>{fmtDate(q.created_at)}</td>
                    <td>{fmtDate(q.valid_until)}</td>
                    <td className="num">{money(q.total, q.currency)}</td>
                  </tr>
                ))}
                {data.data.length === 0 && <tr><td colSpan="7"><Empty>No quotations here.</Empty></td></tr>}
              </tbody>
            </table>
          </div>
          <Pager {...data} onChange={(o) => setParams({ ...(status ? { status } : {}), ...(o ? { offset: o } : {}) })} />
        </section>
      )}
    </>
  )
}
