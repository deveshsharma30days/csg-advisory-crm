import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, isMock, qs } from '../api/client.js'
import Notes from '../components/Notes.jsx'
import StageSelect, { useStageChange } from '../components/StageSelect.jsx'
import { Avatar, ContactLines, Empty, ErrorBox, Pager, SampleChip, Stage, StageDot, Tag, useLoad } from '../components/ui.jsx'
import { ENTITY_TYPES, SOURCES, STAGES, fmtDate, label } from '../lib/format.js'

const FILTERS = ['q', 'stage', 'source', 'entity_type', 'assigned_to', 'state', 'sector', 'incorporated_from', 'incorporated_to', 'created_from', 'created_to', 'import_id']
const MORE = ['state', 'sector', 'incorporated_from', 'incorporated_to', 'created_from', 'created_to']

// The page keeps "added from / to" as dates. The API wants times:
// created_from inclusive, created_to exclusive (so the day after "to").
function forApi(f) {
  const out = { ...f }
  if (f.created_from) out.created_from = new Date(f.created_from + 'T00:00:00').toISOString()
  if (f.created_to) out.created_to = new Date(new Date(f.created_to + 'T00:00:00').getTime() + 86400000).toISOString()
  return out
}

export default function Leads() {
  const [params, setParams] = useSearchParams()
  const view = params.get('view') || 'kanban'
  const filters = Object.fromEntries(FILTERS.map((k) => [k, params.get(k) || '']))
  const offset = Number(params.get('offset')) || 0
  const [selected, setSelected] = useState(null)
  const [error, setError] = useState(null)
  const [tick, setTick] = useState(0)
  const users = useLoad(() => api('GET', '/users'), [])

  const set = (patch) => {
    const next = { view, ...filters, ...patch }
    setParams(Object.fromEntries(Object.entries(next).filter(([, v]) => v !== '' && v != null)))
  }
  const [search, setSearch] = useState(filters.q)
  const [more, setMore] = useState(MORE.some((k) => filters[k]))
  const [draft, setDraft] = useState(filters)
  useEffect(() => setDraft(filters), [JSON.stringify(filters)]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => setSearch(filters.q), [filters.q])

  const refresh = (lead, err) => {
    if (err) return setError(err)
    setError(null)
    setTick((t) => t + 1)
    if (lead && selected?.id === lead.id) setSelected(lead)
  }
  const active = FILTERS.filter((k) => filters[k] && !(view === 'kanban' && k === 'stage')).length

  return (
    <div className={`with-panel ${selected ? 'open' : ''}`}>
      <div className="panel-main">
        <header className="page-head">
          <div>
            <h1>Leads {isMock && <SampleChip />}</h1>
            <p className="crumbs">Companies and their directors, from first contact to won or lost.</p>
          </div>
          <div className="head-actions">
            <Link to="/import" className="btn">Import from Excel</Link>
            <Link to="/leads/new" className="btn btn-primary">Add a lead</Link>
          </div>
        </header>

        <div className="toolbar">
          <div className="seg">
            <button className={view === 'kanban' ? 'on' : ''} onClick={() => set({ view: 'kanban', offset: '' })}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M8 8v8M12 8v5M16 8v8" /></svg>Board</button>
            <button className={view === 'table' ? 'on' : ''} onClick={() => set({ view: 'table', offset: '' })}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M3 10h18M9 4v16" /></svg>Table</button>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); set({ q: search.trim(), offset: '' }) }}>
            <input className="input" type="search" placeholder="Company, CIN, contact, email, phone" aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          </form>
          {view === 'table' && (
            <select className="input" aria-label="Stage" value={filters.stage} onChange={(e) => set({ stage: e.target.value, offset: '' })}>
              <option value="">All stages</option>
              {STAGES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
            </select>
          )}
          <select className="input" aria-label="Company type" value={filters.entity_type} onChange={(e) => set({ entity_type: e.target.value, offset: '' })}>
            <option value="">All company types</option>
            {ENTITY_TYPES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
          <select className="input" aria-label="Source" value={filters.source} onChange={(e) => set({ source: e.target.value, offset: '' })}>
            <option value="">All sources</option>
            {SOURCES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </select>
          <select className="input" aria-label="Assigned to" value={filters.assigned_to} onChange={(e) => set({ assigned_to: e.target.value, offset: '' })}>
            <option value="">Anyone</option>
            <option value="me">Me</option>
            <option value="none">Nobody</option>
            {users.data?.data.filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <button className="btn btn-sm" aria-expanded={more} onClick={() => setMore(!more)}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>{more ? 'Fewer filters' : 'Filter'}</button>
          {active > 0 && <button className="btn btn-sm" onClick={() => setParams({ view })}>Clear filters</button>}
        </div>
        {more && (
          <form className="toolbar filters-more" onSubmit={(e) => { e.preventDefault(); set({ ...Object.fromEntries(MORE.map((k) => [k, draft[k].trim()])), offset: '' }) }}>
            <label>State<input className="input" placeholder="Exact name, e.g. Delhi" value={draft.state} onChange={(e) => setDraft({ ...draft, state: e.target.value })} /></label>
            <label>Sector<input className="input" placeholder="Exact name" value={draft.sector} onChange={(e) => setDraft({ ...draft, sector: e.target.value })} /></label>
            <label>Incorporated from<input className="input" type="date" value={draft.incorporated_from} onChange={(e) => setDraft({ ...draft, incorporated_from: e.target.value })} /></label>
            <label>Incorporated to<input className="input" type="date" value={draft.incorporated_to} onChange={(e) => setDraft({ ...draft, incorporated_to: e.target.value })} /></label>
            <label>Added from<input className="input" type="date" value={draft.created_from} onChange={(e) => setDraft({ ...draft, created_from: e.target.value })} /></label>
            <label>Added to<input className="input" type="date" value={draft.created_to} onChange={(e) => setDraft({ ...draft, created_to: e.target.value })} /></label>
            <button className="btn btn-sm btn-primary">Apply</button>
          </form>
        )}
        {filters.import_id && <p className="notice">Showing the leads of one Excel import.</p>}
        <ErrorBox error={error} />

        {view === 'kanban' ? (
          <Board filters={filters} tick={tick} selected={selected} onSelect={setSelected} onMoved={refresh} />
        ) : (
          <Table filters={filters} offset={offset} tick={tick} selected={selected} onSelect={setSelected} onPage={(o) => set({ offset: o || '' })} />
        )}
      </div>

      {selected && <LeadPanel lead={selected} onClose={() => setSelected(null)} onSaved={refresh} />}
    </div>
  )
}

function Board({ filters, tick, selected, onSelect, onMoved }) {
  const { stage, ...rest } = filters
  const key = JSON.stringify(rest)
  const { data, error } = useLoad(
    () => Promise.all(STAGES.map((s) => api('GET', '/leads' + qs({ ...forApi(rest), stage: s, limit: 30 })))),
    [key, tick],
  )
  const { change, dialog } = useStageChange(onMoved)
  const [over, setOver] = useState('')

  if (error && !data) return <ErrorBox error={error} />
  if (!data) return <p className="muted">Loading…</p>
  const all = data.flatMap((d) => d.data)

  return (
    <div className="board">
      {STAGES.map((s, i) => (
        <section
          key={s}
          className={`column ${over === s ? 'over' : ''}`}
          onDragOver={(e) => { e.preventDefault(); setOver(s) }}
          onDragLeave={() => setOver('')}
          onDrop={(e) => {
            setOver('')
            const lead = all.find((l) => l.id === e.dataTransfer.getData('text/plain'))
            if (lead) change(lead, s)
          }}
        >
          <h2><StageDot stage={s} />{label(s)} <span className="muted">{data[i].total}</span></h2>
          {s === 'new' && <Link to="/leads/new" className="col-add" aria-label="Add a lead" title="Add a lead">+</Link>}
          {data[i].data.map((l) => (
            <article
              key={l.id}
              className={`lead-card ${selected?.id === l.id ? 'on' : ''}`}
              draggable
              onDragStart={(e) => e.dataTransfer.setData('text/plain', l.id)}
              onClick={() => onSelect(l)}
              onKeyDown={(e) => e.key === 'Enter' && onSelect(l)}
              tabIndex={0}
              role="button"
              aria-label={`${l.company}, ${label(l.stage)}`}
            >
              <div className="tags"><Tag value={l.entity_type} /><Tag value={l.source} /></div>
              <strong>{l.company}</strong>
              <p>{l.contacts[0]?.name}{l.contacts.length > 1 ? ` +${l.contacts.length - 1}` : ''} · {[l.city, l.state].filter(Boolean).join(', ') || 'No location'}</p>
              <footer>
                <Avatar name={l.assignee_name} size={30} />
                <span className="muted">#{l.reference} · {new Date(l.created_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>
                <Link className="card-open" to={`/leads/${l.id}`} onClick={(e) => e.stopPropagation()} draggable={false}>Open →</Link>
              </footer>
            </article>
          ))}
          {data[i].data.length === 0 && <Empty>Nothing here.</Empty>}
          {data[i].total > data[i].data.length && (
            <Link className="more" to={`/leads?view=table&stage=${s}`}>See all {data[i].total}</Link>
          )}
        </section>
      ))}
      {dialog}
    </div>
  )
}

function Table({ filters, offset, tick, selected, onSelect, onPage }) {
  const navigate = useNavigate()
  const key = JSON.stringify(filters)
  const { data, error } = useLoad(() => api('GET', '/leads' + qs({ ...forApi(filters), limit: 25, offset })), [key, offset, tick])
  if (error && !data) return <ErrorBox error={error} />
  if (!data) return <p className="muted">Loading…</p>
  return (
    <section className="card flush">
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>#</th><th>Company</th><th>Main contact</th><th>Type</th><th>State</th><th>Source</th><th>Added</th><th>Assigned to</th><th>Stage</th><th aria-label="Open" /></tr>
          </thead>
          <tbody>
            {data.data.map((l) => (
              <tr key={l.id} className={`row-link ${selected?.id === l.id ? 'on' : ''}`} tabIndex={0} title="Click for a quick look, double-click to open" onClick={() => onSelect(l)} onDoubleClick={() => navigate(`/leads/${l.id}`)} onKeyDown={(e) => e.key === 'Enter' && onSelect(l)}>
                <td className="muted">{l.reference}</td>
                <td><strong>{l.company}</strong><div className="muted small">{l.entity_id}</div></td>
                <td>{l.contacts[0]?.name}<div className="muted small">{l.contacts[0]?.phone || l.contacts[0]?.email}</div></td>
                <td><Tag value={l.entity_type} /></td>
                <td>{l.state || '—'}</td>
                <td>{label(l.source)}</td>
                <td>{fmtDate(l.created_at)}</td>
                <td><span className="who-cell"><Avatar name={l.assignee_name} size={22} />{l.assignee_name || 'Nobody'}</span></td>
                <td><Stage stage={l.stage} /></td>
                <td className="row-actions"><Link className="btn btn-sm btn-primary" to={`/leads/${l.id}`} onClick={(e) => e.stopPropagation()}>Open</Link></td>
              </tr>
            ))}
            {data.data.length === 0 && <tr><td colSpan="10"><Empty>No leads match these filters.</Empty></td></tr>}
          </tbody>
        </table>
      </div>
      <Pager {...data} onChange={onPage} />
    </section>
  )
}

// The right-hand panel: who the lead is, its stage, and its notes.
function LeadPanel({ lead, onClose, onSaved }) {
  const main = lead.contacts[0]
  return (
    <aside className="panel sheet" aria-label={`Lead ${lead.company}`}>
      <div className="panel-top">
        <button className="icon-btn" onClick={onClose} aria-label="Close panel">✕</button>
        <Link to={`/leads/${lead.id}`} className="btn btn-sm btn-primary">Open lead</Link>
      </div>
      <div className="profile">
        <Avatar name={main?.name} size={90} />
        <strong>{main?.name}</strong>
        <span className="muted">{lead.company}</span>
        <div className="tags center"><Tag value={lead.entity_type} /><Tag value={lead.source} />{lead.contacts.length > 1 && <Tag>{lead.contacts.length} contacts</Tag>}</div>
      </div>
      <ContactLines contact={main} />
      <dl className="facts one">
        <div><dt>Stage</dt><dd><StageSelect lead={lead} onSaved={onSaved} /></dd></div>
        <div><dt>Assigned to</dt><dd>{lead.assignee_name || 'Nobody'}</dd></div>
        <div><dt>Location</dt><dd>{[lead.city, lead.state].filter(Boolean).join(', ') || '—'}</dd></div>
        {lead.stage === 'lost' && <div><dt>Lost because</dt><dd>{lead.lost_reason}</dd></div>}
      </dl>
      <div className="panel-label">Notes</div>
      <Notes leadId={lead.id} />
    </aside>
  )
}
