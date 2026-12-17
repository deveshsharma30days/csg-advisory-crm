import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, isMock } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import Notes from '../components/Notes.jsx'
import StageSelect from '../components/StageSelect.jsx'
import TaskList from '../components/TaskList.jsx'
import { Avatar, Empty, ErrorBox, Field, Modal, SampleChip, StageDot, Tabs, Tag, useLoad } from '../components/ui.jsx'
import { STAGES, fmtDate, fmtDateTime, label, money, quoteName, timelineText } from '../lib/format.js'

const PIPELINE = STAGES.slice(0, 5)

export default function LeadDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const [tab, setTab] = useState('timeline')
  const [tick, setTick] = useState(0)
  const [error, setError] = useState(null)
  const [modal, setModal] = useState('')
  const bump = () => setTick((t) => t + 1)

  const lead = useLoad(() => api('GET', `/leads/${id}`), [id])
  const users = useLoad(() => api('GET', '/users'), [])
  const timeline = useLoad(() => api('GET', `/leads/${id}/timeline?limit=50`), [id, tick])
  const tasks = useLoad(() => api('GET', `/tasks?lead_id=${id}&limit=50`), [id, tick])
  const quotes = useLoad(() => api('GET', `/quotations?lead_id=${id}&limit=50`), [id, tick])
  const emails = useLoad(() => api('GET', `/leads/${id}/emails?limit=50`), [id, tick])

  if (lead.error && !lead.data) return <><Link to="/leads" className="back">← Leads</Link><ErrorBox error={lead.error} /></>
  if (!lead.data) return <p className="muted">Loading…</p>
  const l = lead.data
  const main = l.contacts[0]
  const saved = (next, err) => {
    if (err) return setError(err)
    setError(null)
    lead.setData(next)
    bump()
  }
  const stage = PIPELINE.indexOf(l.stage)
  const openTasks = tasks.data?.data.filter((t) => !t.completed_at).length
  const accepted = quotes.data?.data.some((q) => q.status === 'accepted')

  const startQuote = async (type) => {
    setError(null)
    try {
      const q = await api('POST', `/leads/${id}/quotations`, type ? { type } : {})
      navigate(`/quotations/${q.id}`)
    } catch (err) {
      setModal('')
      setError(err.fields ? { message: Object.entries(err.fields).map(([k, v]) => `${label(k)} ${v}`).join('. ') } : err)
    }
  }
  const assign = (user_id) => api('PUT', `/leads/${id}/assignee`, { user_id: user_id || null }).then(saved).catch(setError)

  return (
    <div className="with-panel open">
      <div className="panel-main">
        <header className="page-head">
          <div>
            <h1>{l.company} {isMock && <SampleChip />}</h1>
            <p className="crumbs"><Link to="/leads">Leads</Link> / #{l.reference} / {label(l.entity_type)} / {label(l.source)}</p>
          </div>
          <div className="head-actions">
            <StageSelect lead={l} onSaved={saved} />
            <Link to={`/leads/${id}/edit`} className="btn">Edit</Link>
            <button className="btn" onClick={() => setModal('task')}>Add task</button>
            <button className="btn btn-primary" onClick={() => (l.entity_type === 'other' ? setModal('type') : startQuote())}>New quotation</button>
          </div>
        </header>
        <ErrorBox error={error} />

        {l.stage === 'lost' ? (
          <p className="notice"><StageDot stage="lost" /> Lost: {l.lost_reason}</p>
        ) : (
          <div className="pipeline" aria-label={`Stage: ${label(l.stage)}`}>
            {PIPELINE.map((s, i) => (
              <div key={s} className={`step ${i < stage ? 'done' : ''} ${i === stage ? 'current' : ''}`}>
                <span className="step-mark">{i < stage ? '✓' : i + 1}</span>{label(s)}
              </div>
            ))}
          </div>
        )}
        {accepted && l.stage !== 'won' && (
          <p className="notice ok">
            The client accepted a quotation.
            <button className="btn btn-sm" onClick={() => api('PUT', `/leads/${id}/stage`, { stage: 'won' }).then(saved).catch(setError)}>Move lead to Won</button>
          </p>
        )}

        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            ['timeline', 'Timeline'],
            ['tasks', 'Tasks', openTasks],
            ['quotations', 'Quotations', quotes.data?.total],
            ['emails', 'Emails', emails.data?.total],
            ['details', 'Company details'],
          ]}
        />

        {tab === 'timeline' && (
          <section className="card">
            <ErrorBox error={timeline.error} />
            <ol className="timeline">
              {timeline.data?.data.map((t) => (
                <li key={t.id}>
                  <p>{timelineText(t)}</p>
                  <span className="muted small">{t.actor_name} · {fmtDateTime(t.created_at)}</span>
                </li>
              ))}
            </ol>
            {timeline.data && timeline.data.total > timeline.data.data.length && <p className="muted small">Showing the latest 50 of {timeline.data.total}.</p>}
          </section>
        )}

        {tab === 'tasks' && (
          <section className="card">
            <div className="card-head"><h2>Tasks</h2><button className="btn btn-sm" onClick={() => setModal('task')}>Add task</button></div>
            <ErrorBox error={tasks.error} />
            {tasks.data && <TaskList tasks={tasks.data.data} showLead={false} onChanged={bump} empty="No tasks for this lead yet." />}
          </section>
        )}

        {tab === 'quotations' && (
          <section className="card flush">
            <ErrorBox error={quotes.error} />
            <table>
              <thead><tr><th>Quotation</th><th>Status</th><th>Valid until</th><th>Sent</th><th className="num">Total</th></tr></thead>
              <tbody>
                {quotes.data?.data.map((q) => (
                  <tr key={q.id} className="row-link" onClick={() => navigate(`/quotations/${q.id}`)}>
                    <td><Link to={`/quotations/${q.id}`}><strong>{quoteName(q)}</strong></Link><div className="muted small">{label(q.type)}</div></td>
                    <td><Tag value={q.status} />{q.expired && <Tag value="rejected">Expired</Tag>}</td>
                    <td>{fmtDate(q.valid_until)}</td>
                    <td>{fmtDate(q.sent_at)}</td>
                    <td className="num">{money(q.total, q.currency)}</td>
                  </tr>
                ))}
                {quotes.data?.data.length === 0 && <tr><td colSpan="5"><Empty>No quotation yet. Use “New quotation” above.</Empty></td></tr>}
              </tbody>
            </table>
          </section>
        )}

        {tab === 'emails' && (
          <section className="card flush">
            <ErrorBox error={emails.error} />
            <table>
              <thead><tr><th>Subject</th><th>To</th><th>How</th><th>Status</th><th>Prepared</th><th>Sent</th></tr></thead>
              <tbody>
                {emails.data?.data.map((e) => (
                  <tr key={e.id}>
                    <td><Link to={`/quotations/${e.quotation_id}`}>{e.subject}</Link><div className="muted small">by {e.creator_name}</div></td>
                    <td>{e.to.join(', ')}{e.cc.length > 0 && <div className="muted small">cc {e.cc.join(', ')}</div>}</td>
                    <td>{e.method === 'outlook' ? 'Outlook draft' : 'File'}</td>
                    <td><Tag value={e.status === 'missing' || e.status === 'discarded' ? 'superseded' : e.status}>{label(e.status === 'draft' ? 'waiting' : e.status)}</Tag></td>
                    <td>{fmtDateTime(e.created_at)}</td>
                    <td>{fmtDateTime(e.sent_at)}</td>
                  </tr>
                ))}
                {emails.data?.data.length === 0 && <tr><td colSpan="6"><Empty>No quotation has been emailed yet.</Empty></td></tr>}
              </tbody>
            </table>
          </section>
        )}

        {tab === 'details' && (
          <>
            <section className="card">
              <div className="card-head"><h2>Company</h2><Link to={`/leads/${id}/edit`} className="small">Edit</Link></div>
              <dl className="facts">
                {[
                  ['Type', label(l.entity_type)], ['CIN / LLPIN', l.entity_id], ['Incorporated on', fmtDate(l.incorporated_on)],
                  ['Paid-up capital', money(l.paid_up_capital)], ['Authorised capital', money(l.authorized_capital)], ['Sector', l.sector],
                  ['Industry', l.industry], ['State', l.state], ['District', l.district], ['City', l.city], ['ROC', l.roc], ['NIC code', l.nic_code],
                  ['Company email', l.email], ['Registered address', l.registered_address],
                ].map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || '—'}</dd></div>)}
                {l.profile_url && <div><dt>Profile</dt><dd><a href={l.profile_url} target="_blank" rel="noreferrer">Open link</a></dd></div>}
              </dl>
            </section>
            <section className="card flush">
              <div className="card-head"><h2>Contacts</h2><Link to={`/leads/${id}/edit`} className="small">Edit</Link></div>
              <table>
                <tbody>
                  {l.contacts.map((c, i) => (
                    <tr key={c.id}>
                      <td><span className="who-cell"><Avatar name={c.name} size={24} /><strong>{c.name}</strong>{i === 0 && <Tag value="sent">Main</Tag>}</span></td>
                      <td>{c.email || '—'}</td>
                      <td>{c.phone || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}
      </div>

      <aside className="panel" aria-label="Contact and notes">
        <div className="profile">
          <Avatar name={main?.name} size={64} />
          <strong>{main?.name}</strong>
          <span className="muted small">{[main?.phone, main?.email].filter(Boolean).join(' · ')}</span>
          <div className="tags center"><Tag value={l.entity_type} /><Tag value={l.source} />{l.contacts.length > 1 && <Tag>{l.contacts.length} contacts</Tag>}</div>
        </div>
        <dl className="facts one">
          <div>
            <dt>Assigned to</dt>
            <dd>
              {isAdmin ? (
                <select className="input" aria-label="Assigned to" value={l.assigned_to || ''} onChange={(e) => assign(e.target.value)}>
                  <option value="">Nobody</option>
                  {users.data?.data.filter((u) => u.active || u.id === l.assigned_to).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              ) : (l.assignee_name || 'Nobody')}
            </dd>
          </div>
          <div><dt>Location</dt><dd>{[l.city, l.state].filter(Boolean).join(', ') || '—'}</dd></div>
          <div><dt>Added</dt><dd>{fmtDate(l.created_at)}</dd></div>
        </dl>
        <div className="panel-label">Notes</div>
        <Notes leadId={id} onAdded={bump} />
      </aside>

      {modal === 'task' && <TaskModal leadId={id} users={users.data?.data || []} onClose={() => setModal('')} onSaved={() => { setModal(''); setTab('tasks'); bump() }} />}
      {modal === 'type' && (
        <Modal title="Which quotation should be used?" onClose={() => setModal('')}>
          <p className="muted gap-b">This lead's company type is “Other”, so pick the default text and price to start from.</p>
          <div className="choice">
            {['private_limited', 'opc', 'llp'].map((t) => <button key={t} className="btn" onClick={() => startQuote(t)}>{label(t)}</button>)}
          </div>
        </Modal>
      )}
    </div>
  )
}

function TaskModal({ leadId, users, onClose, onSaved }) {
  const { user } = useAuth()
  const tomorrow = new Date(Date.now() + 86400000)
  tomorrow.setHours(10, 0, 0, 0)
  const local = new Date(tomorrow - tomorrow.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  const [form, setForm] = useState({ title: '', due: local, assigned_to: user.id })
  const [error, setError] = useState(null)
  const save = (e) => {
    e.preventDefault()
    api('POST', `/leads/${leadId}/tasks`, { title: form.title.trim(), due_at: form.due ? new Date(form.due).toISOString() : '', assigned_to: form.assigned_to })
      .then(onSaved)
      .catch(setError)
  }
  return (
    <Modal title="Add a task" onClose={onClose}>
      <form onSubmit={save}>
        {error && !error.fields && <ErrorBox error={error} />}
        <Field label="What needs doing? *" name="title" fields={error?.fields}>
          <input autoFocus maxLength={300} placeholder="Call back" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </Field>
        <Field label="Due *" name="due_at" fields={error?.fields}>
          <input type="datetime-local" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} />
        </Field>
        <Field label="For" name="assigned_to" fields={error?.fields}>
          <select value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}>
            {users.filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.name}{u.id === user.id ? ' (me)' : ''}</option>)}
          </select>
        </Field>
        <div className="modal-foot inline">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!form.title.trim()}>Add task</button>
        </div>
      </form>
    </Modal>
  )
}
