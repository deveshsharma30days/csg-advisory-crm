import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { api, isMock } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { EscalateModal, EscalationItem, ResolveModal } from '../components/Escalations.jsx'
import LeadDocuments from '../components/LeadDocuments.jsx'
import LOGO from '../quote/logo.js'
import LeadOutsourcing from '../components/LeadOutsourcing.jsx'
import Notes from '../components/Notes.jsx'
import StageSelect from '../components/StageSelect.jsx'
import TaskList from '../components/TaskList.jsx'
import TaskModal from '../components/TaskModal.jsx'
import { Avatar, ContactLines, Empty, ErrorBox, Field, Modal, Pager, SampleChip, StageDot, Tabs, Tag, useLoad } from '../components/ui.jsx'
import { fmtDate, fmtDateTime, label, leadsChanged, money, quoteName, stageLabel, stageOf, timelineText } from '../lib/format.js'


export default function LeadDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isAdmin, stages } = useAuth()
  // The strip shows the normal path; a status that needs a reason (Lost) ends it instead.
  const PIPELINE = stages.filter((s) => !s.needs_reason).map((s) => s.value)
  const [params] = useSearchParams()
  const [tab, setTab] = useState(params.get('tab') || 'timeline')
  const [resolve, setResolve] = useState(null)
  const [mail, setMail] = useState(null) // the email being read
  const [tick, setTick] = useState(0)
  const [error, setError] = useState(null)
  const [modal, setModal] = useState('')
  const [tlOffset, setTlOffset] = useState(0)
  const [start, setStart] = useState({ type: '', contact_id: '' })
  const bump = () => setTick((t) => t + 1)

  const lead = useLoad(() => api('GET', `/leads/${id}`), [id])
  const users = useLoad(() => api('GET', '/users'), [])
  const timeline = useLoad(() => api('GET', `/leads/${id}/timeline?limit=25&offset=${tlOffset}`), [id, tick, tlOffset])
  const tasks = useLoad(() => api('GET', `/tasks?lead_id=${id}&limit=50`), [id, tick])
  const quotes = useLoad(() => api('GET', `/quotations?lead_id=${id}&limit=50`), [id, tick])
  const emails = useLoad(() => api('GET', `/leads/${id}/emails?limit=50`), [id, tick])
  const outsourcing = useLoad(() => api('GET', `/leads/${id}/outsourcing`), [id, tick])
  // Only the escalations this user may read. Others see just the count on the lead.
  const escalations = useLoad(() => api('GET', `/escalations?lead_id=${id}&limit=100`), [id, tick])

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
  const outsourced = outsourcing.data?.data.filter((o) => o.status !== 'cancelled').length
  const stage = PIPELINE.indexOf(l.stage)
  const openTasks = tasks.data?.data.filter((t) => !t.completed_at).length
  const accepted = quotes.data?.data.some((q) => q.status === 'accepted')
  const readableOpen = escalations.data?.data.filter((e) => !e.resolved_at).length
  // After raising or resolving, the lead's own count is loaded again.
  const escalationChanged = () => {
    setModal('')
    setResolve(null)
    setTab('escalations')
    lead.reload()
    bump()
  }

  // A plain {} uses the lead's company type and main contact. The dialog is
  // only needed to pick another contact, or a type when the lead's is "other".
  const needsChoice = l.entity_type === 'other' || l.contacts.length > 1
  const startQuote = async () => {
    setError(null)
    const body = {}
    if (start.type) body.type = start.type
    if (start.contact_id && start.contact_id !== main.id) body.contact_id = start.contact_id
    try {
      const q = await api('POST', `/leads/${id}/quotations`, body)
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
            <h1>{l.company} {isMock && <SampleChip />} {outsourced > 0 && <button className="osrc-mark" onClick={() => setTab('outsourcing')} title="Part of this work is outsourced">Outsourced</button>}</h1>
            <p className="crumbs"><Link to="/leads">Leads</Link> / #{l.reference} / {label(l.entity_type)} / {label(l.source)}</p>
          </div>
          <div className="head-actions">
            <StageSelect lead={l} onSaved={saved} />
            <Link to={`/leads/${id}/edit`} className="btn">Edit</Link>
            <button className="btn" onClick={() => setModal('task')}>Add task</button>
            <button className="btn btn-danger-soft" onClick={() => setModal('escalate')}>Escalate</button>
            <button className="btn btn-primary" onClick={() => (needsChoice ? (setStart({ type: l.entity_type === 'other' ? 'private_limited' : '', contact_id: main.id }), setModal('quote')) : startQuote())}>New quotation</button>
          </div>
        </header>
        <ErrorBox error={error} />

        {l.open_escalations > 0 && (
          <p className="notice danger">
            This lead is escalated{l.open_escalations > 1 ? ` (${l.open_escalations} open)` : ''}.
            {readableOpen > 0 && tab !== 'escalations' && <button className="btn btn-sm" onClick={() => setTab('escalations')}>See why</button>}
          </p>
        )}
        {stageOf(l.stage)?.needs_reason || !stageOf(l.stage) ? (
          <p className="notice"><StageDot stage={l.stage} /> {stageLabel(l.stage)}{l.lost_reason ? `: ${l.lost_reason}` : ''}</p>
        ) : (
          <div className="pipeline" aria-label={`Status: ${stageLabel(l.stage)}`}>
            {PIPELINE.map((s, i) => (
              <div key={s} className={`step ${i < stage ? 'done' : ''} ${i === stage ? 'current' : ''}`}>
                <span className="step-mark">{i < stage ? '✓' : i + 1}</span>{stageLabel(s)}
              </div>
            ))}
          </div>
        )}
        {accepted && l.stage !== 'won' && stageOf('won') && (
          <p className="notice ok">
            The client accepted a quotation.
            <button className="btn btn-sm" onClick={() => api('PUT', `/leads/${id}/stage`, { stage: 'won' }).then((n) => { leadsChanged(); saved(n) }).catch(setError)}>Move lead to {stageLabel('won')}</button>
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
            ['escalations', 'Escalations', l.open_escalations],
            ['documents', 'Documents'],
            ['outsourcing', 'Outsourcing', outsourced],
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
                  <span className="muted small">{t.actor_name || (t.data?.contact_name ? `${t.data.contact_name} (client)` : 'Client')} · {fmtDateTime(t.created_at)}</span>
                </li>
              ))}
            </ol>
            {timeline.data && <Pager {...timeline.data} onChange={setTlOffset} />}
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
              <thead><tr><th>Subject</th><th>To</th><th>How</th><th>Status</th><th>Prepared</th><th>Sent</th><th /></tr></thead>
              <tbody>
                {emails.data?.data.map((e) => (
                  <tr key={e.id}>
                    <td><Link to={`/quotations/${e.quotation_id}`}>{e.subject}</Link><div className="muted small">by {e.creator_name}</div></td>
                    <td>{e.to.join(', ')}{e.cc.length > 0 && <div className="muted small">cc {e.cc.join(', ')}</div>}</td>
                    <td>{e.method === 'outlook' ? 'From the CRM (Outlook)' : 'By hand'}</td>
                    <td><Tag value={e.status === 'missing' || e.status === 'discarded' ? 'superseded' : e.status}>{label(e.status === 'draft' ? 'waiting' : e.status)}</Tag></td>
                    <td>{fmtDateTime(e.created_at)}</td>
                    <td>{fmtDateTime(e.sent_at)}</td>
                    <td className="row-actions"><button className="btn btn-sm" onClick={() => setMail(e)}>View</button></td>
                  </tr>
                ))}
                {emails.data?.data.length === 0 && <tr><td colSpan="7"><Empty>No quotation has been emailed yet.</Empty></td></tr>}
              </tbody>
            </table>
          </section>
        )}

        {tab === 'escalations' && (
          <section className="card">
            <div className="card-head"><h2>Escalations</h2><button className="btn btn-sm" onClick={() => setModal('escalate')}>Escalate</button></div>
            <ErrorBox error={escalations.error} />
            {l.open_escalations > 0 && readableOpen === 0 && <p className="muted">This lead is escalated. The reason can be read by {l.assignee_name ? `${l.assignee_name}, ` : ''}the person who raised it and the admins.</p>}
            {escalations.data?.data.length > 0 && (
              <ul className="esc-list">
                {escalations.data.data.map((e) => <EscalationItem key={e.id} e={e} onResolve={setResolve} />)}
              </ul>
            )}
            {escalations.data?.data.length === 0 && !l.open_escalations && <Empty>No escalations on this lead.</Empty>}
          </section>
        )}

        {tab === 'documents' && <LeadDocuments lead={l} onChanged={bump} />}
        {tab === 'outsourcing' && <LeadOutsourcing lead={l} list={outsourcing} onChanged={bump} />}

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
          <Avatar name={main?.name} size={90} />
          <strong>{main?.name}</strong>
          <span className="muted small">Main contact</span>
          <div className="tags center"><Tag value={l.entity_type} /><Tag value={l.source} />{l.contacts.length > 1 && <Tag>{l.contacts.length} contacts</Tag>}</div>
        </div>
        <ContactLines contact={main} />
        {l.contacts.slice(1).map((c) => (
          <div className="other-contact" key={c.id}><strong>{c.name}</strong><ContactLines contact={c} /></div>
        ))}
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

      {modal === 'task' && <TaskModal leadId={id} onClose={() => setModal('')} onSaved={() => { setModal(''); setTab('tasks'); bump() }} />}
      {mail && <MailView email={mail} onClose={() => setMail(null)} />}
      {modal === 'escalate' && <EscalateModal lead={l} suggestAssign={isAdmin} onClose={() => setModal('')} onSaved={escalationChanged} />}
      {resolve && <ResolveModal escalation={resolve} onClose={() => setResolve(null)} onSaved={escalationChanged} />}
      {modal === 'quote' && (
        <Modal
          title="Start a quotation"
          onClose={() => setModal('')}
          footer={<><button className="btn" onClick={() => setModal('')}>Cancel</button><button className="btn btn-primary" onClick={startQuote}>Start quotation</button></>}
        >
          <Field label="Addressed to">
            <select value={start.contact_id} onChange={(e) => setStart({ ...start, contact_id: e.target.value })}>
              {l.contacts.map((c, i) => <option key={c.id} value={c.id}>{c.name}{i === 0 ? ' (main contact)' : ''}{c.email ? ` · ${c.email}` : ''}</option>)}
            </select>
          </Field>
          <Field label="Default text and price to start from" hint={l.entity_type === 'other' ? 'This lead\'s company type is “Other”, so a choice is needed.' : `Leave as is to use the lead's type (${label(l.entity_type)}).`}>
            <select value={start.type} onChange={(e) => setStart({ ...start, type: e.target.value })}>
              {l.entity_type !== 'other' && <option value="">{label(l.entity_type)} (the lead's type)</option>}
              {['private_limited', 'opc', 'llp'].filter((t) => t !== l.entity_type).map((t) => <option key={t} value={t}>{label(t)}</option>)}
            </select>
          </Field>
        </Modal>
      )}
    </div>
  )
}

// Reads an email again, as the client received it, from the CRM's own record.
function MailView({ email, onClose }) {
  const content = useLoad(() => api('GET', `/emails/${email.id}/content`), [email.id])
  const c = content.data
  return (
    <Modal wide title={email.subject} onClose={onClose}>
      <dl className="facts gap-b">
        <div><dt>To</dt><dd>{email.to.join(', ')}</dd></div>
        {email.cc.length > 0 && <div><dt>Cc</dt><dd>{email.cc.join(', ')}</dd></div>}
        <div><dt>By</dt><dd>{email.creator_name}</dd></div>
        <div><dt>{email.sent_at ? 'Sent' : 'Prepared'}</dt><dd>{fmtDateTime(email.sent_at || email.created_at)}</dd></div>
      </dl>
      {!c && !content.error && <p className="muted">Loading…</p>}
      {content.error && <p className="notice warn">{content.error.status === 404 ? 'The CRM has no copy of this email’s content. It was sent by hand, or before the server started keeping copies.' : content.error.message}</p>}
      {c && (
        <>
          {c.pdf_url && <p className="gap-b"><a className="btn btn-sm" href={c.pdf_url} target="_blank" rel="noopener noreferrer">Open the attached PDF{c.file_name ? ` (${c.file_name})` : ''}</a></p>}
          <iframe className="mail-frame" title="The email" sandbox="" srcDoc={c.html.split('cid:csglogo@quote').join(LOGO)} />
        </>
      )}
    </Modal>
  )
}
