import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { api, isMock, qs } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { EscalatedMark } from '../components/Escalations.jsx'
import Notes from '../components/Notes.jsx'
import StageSelect, { useStageChange } from '../components/StageSelect.jsx'
import { Avatar, ContactLines, Empty, ErrorBox, Modal, Pager, SampleChip, Stage, StageDot, Tag, useLoad } from '../components/ui.jsx'
import { ENTITY_TYPES, SOURCES, fmtDate, label, stageLabel } from '../lib/format.js'

const FILTERS = ['q', 'stage', 'source', 'entity_type', 'assigned_to', 'escalated', 'state', 'sector', 'incorporated_from', 'incorporated_to', 'created_from', 'created_to', 'import_id']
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
  const { isAdmin, stages } = useAuth()
  const people = users.data?.data.filter((u) => u.active) || []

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
  // The count shown at the top. It follows the filters that are on; the board
  // ignores the single-status filter, so the count does too. limit=1 keeps it
  // cheap: only the server's total is read, not the leads themselves.
  const countFilters = { ...filters }
  if (view === 'kanban') delete countFilters.stage
  const count = useLoad(() => api('GET', '/leads' + qs({ ...forApi(countFilters), limit: 1 })), [JSON.stringify(countFilters)])
  const total = count.data?.total

  return (
    <div className={`with-panel ${selected ? 'open' : ''}`}>
      <div className="panel-main">
        <header className="page-head">
          <div>
            <h1>
              Leads
              {total != null && <span className="count-pill" title={active > 0 ? 'Leads matching the filters' : 'All leads'}>{num(total)}</span>}
              {isMock && <SampleChip />}
            </h1>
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
            <select className="input" aria-label="Status" value={filters.stage} onChange={(e) => set({ stage: e.target.value, offset: '' })}>
              <option value="">All statuses</option>
              {stages.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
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
            {people.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          <select className="input" aria-label="Escalated" value={filters.escalated} onChange={(e) => set({ escalated: e.target.value, offset: '' })}>
            <option value="">Escalated or not</option>
            <option value="true">Escalated</option>
            <option value="false">Not escalated</option>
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

        {view === 'kanban' && isAdmin && (
          <p className="muted bulk-hint">To give many leads to one person at once, <button className="auth-link" onClick={() => set({ view: 'table', offset: '' })}>open the table</button> and tick them.</p>
        )}
        {view === 'kanban' ? (
          <Board filters={filters} tick={tick} selected={selected} onSelect={setSelected} onMoved={refresh} />
        ) : (
          <Table filters={filters} offset={offset} tick={tick} selected={selected} onSelect={setSelected} onPage={(o) => set({ offset: o || '' })} people={isAdmin ? people : null} onAssigned={() => refresh()} />
        )}
      </div>

      {selected && <LeadPanel lead={selected} onClose={() => setSelected(null)} onSaved={refresh} people={isAdmin ? people : null} />}
    </div>
  )
}

function Board({ filters, tick, selected, onSelect, onMoved }) {
  const { stages } = useAuth()
  const STAGES = stages.map((x) => x.value)
  const { stage, ...rest } = filters
  const key = JSON.stringify(rest)
  const { data, error } = useLoad(
    () => Promise.all(STAGES.map((s) => api('GET', '/leads' + qs({ ...forApi(rest), stage: s, limit: 30 })))),
    [key, tick, STAGES.join()],
  )
  const { change, dialog } = useStageChange(onMoved)
  const [over, setOver] = useState('')

  if (error && !data) return <ErrorBox error={error} />
  if (!data) return <p className="muted">Loading…</p>
  if (STAGES.length === 0) return <ErrorBox error={{ message: 'The list of statuses could not be loaded. Reload the page to try again.' }} />
  if (data.length !== STAGES.length) return <p className="muted">Loading…</p>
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
          <h2 title={stages[i].description}><StageDot stage={s} />{stages[i].label} <span className="muted">{data[i].total}</span></h2>
          {i === 0 && <Link to="/leads/new" className="col-add" aria-label="Add a lead" title="Add a lead">+</Link>}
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
              aria-label={`${l.company}, ${stageLabel(l.stage)}`}
            >
              <div className="tags"><Tag value={l.entity_type} /><Tag value={l.source} /></div>
              <strong>{l.company} <EscalatedMark lead={l} /></strong>
              <p>{l.contacts[0]?.name}{l.contacts.length > 1 ? ` +${l.contacts.length - 1}` : ''} · {[l.city, l.state].filter(Boolean).join(', ') || 'No location'}</p>
              <p className="lead-mail">{l.contacts[0]?.email || 'No email'}</p>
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

// people is the list of active users for admins, and null for agents: only
// admins get the checkboxes and "Assign to".
function Table({ filters, offset, tick, selected, onSelect, onPage, people, onAssigned }) {
  const navigate = useNavigate()
  const key = JSON.stringify(filters)
  const { data, error } = useLoad(() => api('GET', '/leads' + qs({ ...forApi(filters), limit: 25, offset })), [key, offset, tick])
  const [picked, setPicked] = useState([]) // lead ids, kept while turning pages
  const [assign, setAssign] = useState(false)
  const [done, setDone] = useState('')
  const [gather, setGather] = useState(null) // { got, of } while collecting every matching lead
  const [gatherError, setGatherError] = useState(null)
  const [every, setEvery] = useState(false) // every lead that matches the filters, by the server
  useEffect(() => { setPicked([]); setGatherError(null); setEvery(false) }, [key])
  if (error && !data) return <ErrorBox error={error} />
  if (!data) return <p className="muted">Loading…</p>
  const ids = data.data.map((l) => l.id)
  const chosen = every ? ids : picked
  const count = every ? data.total : chosen.length
  const all = ids.length > 0 && ids.every((id) => chosen.includes(id))
  // Unticking one lead while "all that match" is on goes back to ticks by hand.
  const toggle = (id) => { setEvery(false); setPicked(chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]) }
  const togglePage = () => { setEvery(false); setPicked(all ? chosen.filter((id) => !ids.includes(id)) : [...new Set([...chosen, ...ids])]) }
  const clear = () => { setEvery(false); setPicked([]) }
  const filterQuery = qs(forApi(Object.fromEntries(FILTERS.filter((k) => filters[k]).map((k) => [k, filters[k]]))))
  // Every lead that matches the filters, not only this page. With a filter on,
  // the server assigns them in one request (PUT /leads/assignee/by-filter).
  // With no filter at all that route refuses, so the ids are collected, 100 at a time.
  const pickEvery = async () => {
    if (filterQuery) return setEvery(true)
    setGatherError(null)
    const found = []
    try {
      for (let at = 0, of = data.total; at < of && at < MAX_PICK; at += 100) {
        setGather({ got: found.length, of: Math.min(of, MAX_PICK) })
        const page = await api('GET', '/leads' + qs({ ...forApi(filters), limit: 100, offset: at }))
        of = page.total
        found.push(...page.data.map((l) => l.id))
        if (page.data.length === 0) break
      }
      setPicked([...new Set(found)].slice(0, MAX_PICK))
    } catch (err) {
      setGatherError(err)
    } finally {
      setGather(null)
    }
  }
  return (
    <>
      {done && <p className="notice ok" role="status">{done}</p>}
      {people && count > 0 && (
        <div className="bulk-bar">
          <strong>{every ? `All ${num(count)} leads that match are selected` : `${num(count)} selected`}</strong>
          <button className="btn btn-sm btn-primary" disabled={!!gather} onClick={() => setAssign(true)}>Assign to…</button>
          {!every && data.total > chosen.length && data.total > ids.length && (
            <button className="btn btn-sm" disabled={!!gather} onClick={pickEvery}>
              {gather ? `Selecting… ${gather.got} of ${gather.of}` : `Select all ${num(filterQuery ? data.total : Math.min(data.total, MAX_PICK))} leads that match`}
            </button>
          )}
          <button className="btn btn-sm" disabled={!!gather} onClick={clear}>Clear</button>
          {!filterQuery && data.total > MAX_PICK && <span className="muted">At most {num(MAX_PICK)} at a time without a filter. Put a filter on for the rest.</span>}
        </div>
      )}
      {gatherError && <ErrorBox error={gatherError} />}
      <section className="card flush">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {people && <th className="pick"><input type="checkbox" aria-label="Select all on this page" checked={all} onChange={togglePage} /></th>}
                <th>#</th><th>Company</th><th>Main contact</th><th>Type</th><th>Sector</th><th>Source</th><th>Added</th><th>Assigned to</th><th>Status</th><th aria-label="Open" />
              </tr>
            </thead>
            <tbody>
              {data.data.map((l) => (
                <tr key={l.id} className={`row-link ${selected?.id === l.id ? 'on' : ''}`} tabIndex={0} title="Click for a quick look, double-click to open" onClick={() => onSelect(l)} onDoubleClick={() => navigate(`/leads/${l.id}`)} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && onSelect(l)}>
                  {people && <td className="pick" onClick={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}><input type="checkbox" aria-label={`Select ${l.company}`} checked={chosen.includes(l.id)} onChange={() => toggle(l.id)} /></td>}
                  <td className="muted">{l.reference}</td>
                  <td><strong>{l.company}</strong> <EscalatedMark lead={l} /><div className="muted small">{l.entity_id}</div></td>
                  <td>{l.contacts[0]?.name}<div className="muted small lead-mail-phone">{l.contacts[0]?.phone || 'No mobile'}</div><div className="muted small lead-mail">{l.contacts[0]?.email || 'No email'}</div></td>
                  <td><Tag value={l.entity_type} /></td>
                  <td>{l.sector || '—'}</td>
                  <td>{label(l.source)}</td>
                  <td>{fmtDate(l.created_at)}</td>
                  <td><span className="who-cell"><Avatar name={l.assignee_name} size={22} />{l.assignee_name || 'Nobody'}</span></td>
                  <td><Stage stage={l.stage} /></td>
                  <td className="row-actions"><Link className="btn btn-sm btn-primary" to={`/leads/${l.id}`} onClick={(e) => e.stopPropagation()}>Open</Link></td>
                </tr>
              ))}
              {data.data.length === 0 && <tr><td colSpan={people ? 11 : 10}><Empty>No leads match these filters.</Empty></td></tr>}
            </tbody>
          </table>
        </div>
        <Pager {...data} onChange={onPage} />
      </section>
      {assign && (
        <AssignModal
          ids={chosen}
          byFilter={every ? { query: filterQuery, total: data.total } : null}
          people={people}
          onClose={() => setAssign(false)}
          onDone={(text) => { setAssign(false); clear(); setDone(text); onAssigned() }}
          onChanged={() => { setAssign(false); clear(); setDone('The number of matching leads changed meanwhile, so nothing was assigned. Check the list and select them again.'); onAssigned() }}
        />
      )}
    </>
  )
}

// Gives the selected leads to one person, or to nobody. The server takes up to
// 500 leads in one request, and each request is all or nothing; more than 500
// go in batches, one after another.
const BATCH = 500
const MAX_PICK = 5000
const num = (x) => Number(x).toLocaleString('en-IN')
// byFilter = { query, total }: every lead that matches the filters, done by the
// server in one all-or-nothing request. Otherwise the ticked ids are sent.
function AssignModal({ ids, byFilter, people, onClose, onDone, onChanged }) {
  const [to, setTo] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [ask, setAsk] = useState(undefined) // the person (or null for nobody) waiting for a yes
  const total = byFilter ? byFilter.total : ids.length
  const n = (count) => `${num(count)} lead${count === 1 ? '' : 's'}`
  const send = async (user_id) => {
    setBusy(true)
    setError(null)
    const r = { assigned: 0, unchanged: 0 }
    let sent = 0
    try {
      if (byFilter) {
        Object.assign(r, await api('PUT', '/leads/assignee/by-filter' + byFilter.query, { user_id, expected_total: byFilter.total }))
        sent = byFilter.total
      }
      for (; sent < ids.length && !byFilter; sent += BATCH) {
        const part = await api('PUT', '/leads/assignee', { lead_ids: ids.slice(sent, sent + BATCH), user_id })
        r.assigned += part.assigned
        r.unchanged += part.unchanged
      }
      const name = people.find((u) => u.id === user_id)?.name
      const first = user_id ? `${num(r.assigned)} assigned` : `${num(r.assigned)} unassigned`
      const rest = r.unchanged ? `, ${num(r.unchanged)} already ${user_id ? `with ${name}` : 'with nobody'}` : user_id ? ` to ${name}` : ''
      onDone(first + rest + '.')
    } catch (err) {
      if (err.code === 'total_changed') return onChanged()
      setBusy(false)
      setAsk(undefined)
      if (byFilter) sent = 0
      const so = sent > 0 ? `The first ${sent} leads were changed, the rest were not. ` : 'Nothing was changed. '
      setError(err.fields ? { message: err.fields.user_id ? `This person cannot be chosen: ${err.fields.user_id}.` : `${so}One of the leads is no longer valid: ${err.fields.lead_ids}.` } : sent > 0 ? { message: `${so}${err.message || 'Please try again.'}` } : err)
    }
  }
  return (
    <Modal
      title={`Assign ${n(total)}`}
      onClose={onClose}
      footer={ask !== undefined ? <>
        <button className="btn" disabled={busy} onClick={() => setAsk(undefined)}>Back</button>
        <button className="btn btn-primary" disabled={busy} onClick={() => send(ask)}>{busy ? 'Working…' : ask ? 'Yes, assign' : 'Yes, unassign'}</button>
      </> : <>
        <button className="btn" onClick={() => setAsk(null)}>Unassign</button>
        <button className="btn btn-primary" disabled={!to} onClick={() => setAsk(to)}>Assign</button>
      </>}
    >
      <ErrorBox error={error} />
      {ask !== undefined && (
        <p className="notice warn">
          <strong>{ask ? `Assign ${n(total)} to ${people.find((u) => u.id === ask)?.name}?` : `Leave ${n(total)} with nobody?`}</strong>{' '}
          {byFilter ? 'This is every lead that matches the filters, not only this page. ' : ''}There is no undo.
        </p>
      )}
      <label className="field">
        <span>Assign to</span>
        <select autoFocus disabled={ask !== undefined} value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">Choose a person</option>
          {people.map((u) => <option key={u.id} value={u.id}>{u.name}{u.designation ? ` · ${u.designation}` : ''}</option>)}
        </select>
        <small className="muted">The assignee shows who is responsible. Everyone can still see and work on these leads. “Unassign” leaves them with nobody.</small>
      </label>
    </Modal>
  )
}

// The right-hand panel: who the lead is, its stage, and its notes.
function LeadPanel({ lead, onClose, onSaved, people }) {
  const main = lead.contacts[0]
  // Admins can hand the lead to someone right here, without opening it.
  const assign = (user_id) => api('PUT', `/leads/${lead.id}/assignee`, { user_id: user_id || null }).then((l) => onSaved(l)).catch((err) => onSaved(null, err))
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
        <EscalatedMark lead={lead} />
        <div className="tags center"><Tag value={lead.entity_type} /><Tag value={lead.source} />{lead.contacts.length > 1 && <Tag>{lead.contacts.length} contacts</Tag>}</div>
      </div>
      <ContactLines contact={main} />
      <dl className="facts one">
        <div><dt>Status</dt><dd><StageSelect lead={lead} onSaved={onSaved} /></dd></div>
        <div>
          <dt>Assigned to</dt>
          <dd>
            {people ? (
              <select className="input" aria-label="Assigned to" value={lead.assigned_to || ''} onChange={(e) => assign(e.target.value)}>
                <option value="">Nobody</option>
                {lead.assigned_to && !people.some((u) => u.id === lead.assigned_to) && <option value={lead.assigned_to}>{lead.assignee_name}</option>}
                {people.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            ) : (lead.assignee_name || 'Nobody')}
          </dd>
        </div>
        <div><dt>Location</dt><dd>{[lead.city, lead.state].filter(Boolean).join(', ') || '—'}</dd></div>
        {lead.lost_reason && <div><dt>Reason</dt><dd>{lead.lost_reason}</dd></div>}
      </dl>
      <div className="panel-label">Notes</div>
      <Notes leadId={lead.id} />
    </aside>
  )
}
