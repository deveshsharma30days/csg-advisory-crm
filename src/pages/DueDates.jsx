import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FiledModal, FilingTag, RemindModal } from '../components/Inc20a.jsx'
import { Empty, ErrorBox, Field, Modal, Tabs, useLoad } from '../components/ui.jsx'
import { api } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { fmtDate, fmtDateTime } from '../lib/format.js'
import { FORM_LIST, MAX_ROWS, addDays, daysText, doneWord, filingOf, formOf, isPlaceholder, listFilings, today } from '../lib/complianceApi.js'
import { mailCtx, renderReminder, startReminder } from '../lib/reminderMail.js'
import { mailPage } from '../quote/render.js'

const tabsOf = (form) => [['due_soon', `Due in ${form.remind} days`], ['overdue', 'Overdue'], ['later', 'Not due yet'], ['filed', doneWord(form)]]
const helpOf = (form) => ({
  due_soon: `Companies whose ${form.name} date falls in the next ${form.remind} days. Remind each client now.`,
  overdue: `Due in the last 180 days and not marked as ${doneWord(form).toLowerCase()}. Older companies are not listed here.`,
  later: form.days > form.remind ? `Due more than ${form.remind} days from now.` : `${form.name} is due ${form.days} days after incorporation, so every open one is already in the first tab.`,
  filed: `Marked as ${doneWord(form).toLowerCase()}.`,
})

// One form across all leads: who is due, who is late, who is done.
export default function DueDates() {
  const [params, setParams] = useSearchParams()
  const form = formOf(params.get('form'))
  const TABS = tabsOf(form), HELP = helpOf(form)
  const state = TABS.some(([k]) => k === params.get('show')) ? params.get('show') : 'due_soon'
  const go = (f, s) => setParams({ ...(f === 'inc_20a' ? {} : { form: f }), ...(s === 'due_soon' ? {} : { show: s }) })
  const [tick, setTick] = useState(0)
  const [progress, setProgress] = useState('')
  const [act, setAct] = useState(null) // { kind: 'remind' | 'filed', row }
  const [showTpl, setShowTpl] = useState(false)
  const { data, error } = useLoad(() => { setProgress(''); return listFilings(form, state, (done, total) => setProgress(`Reading the leads… ${done} of ${total}`)) }, [form.id, state, tick])
  const done = () => { setAct(null); setTick((t) => t + 1) }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Due dates</h1>
          <p className="crumbs">{form.title}, {form.what}. {form.rule} Worked out from each lead's incorporation date.</p>
        </div>
        <div className="head-actions">
          <div className="seg" role="group" aria-label="Form">
            {FORM_LIST.map((f) => <button key={f.id} className={f.id === form.id ? 'on' : ''} onClick={() => go(f.id, 'due_soon')}>{f.name}</button>)}
          </div>
          <button className="btn" onClick={() => setShowTpl(true)}>View email template</button>
        </div>
      </header>
      <Tabs tabs={TABS} value={state} onChange={(s) => go(form.id, s)} />
      <p className="muted">{HELP[state]}</p>
      {isPlaceholder && <p className="notice">The due dates come from the real leads. The {doneWord(form).toLowerCase()} date and the reminders are kept in this browser for now, and reminders go out through your own Outlook, until the server can store and send them.</p>}
      <ErrorBox error={error} />
      {!data && !error && <p className="muted">{progress || 'Loading…'}</p>}
      {data && (
        <section className="card flush">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Company</th><th>Incorporated</th><th>{form.dueLabel}</th><th>Status</th><th>{state === 'filed' ? `${doneWord(form)} on` : 'Client email'}</th><th>Last reminder</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {data.rows.map(({ lead, filing }) => {
                  const last = filing.reminders[filing.reminders.length - 1]
                  return (
                    <tr key={lead.id}>
                      <td><Link to={`/leads/${lead.id}`}><strong>{lead.company}</strong></Link><div className="muted small">#{lead.reference} · {lead.contacts?.[0]?.name || 'No contact'}</div></td>
                      <td>{fmtDate(filing.incorporated_on)}</td>
                      <td>{fmtDate(filing.due_on)}</td>
                      <td><FilingTag filing={filing} /><div className={`small ${filing.state === 'overdue' ? 'danger-text' : 'muted'}`}>{daysText(filing)}</div></td>
                      <td>{state === 'filed' ? fmtDate(filing.filed_on) : (lead.contacts?.[0]?.email || lead.email || <span className="muted">No email</span>)}</td>
                      <td>{last ? fmtDateTime(last.at) : <span className="muted">Not yet</span>}</td>
                      <td className="row-actions">
                        {state !== 'filed' && <button className="btn btn-sm btn-primary" onClick={() => setAct({ kind: 'remind', row: { lead, filing } })}>Remind client</button>}
                        <button className="btn btn-sm" onClick={() => setAct({ kind: 'filed', row: { lead, filing } })}>{state === 'filed' ? 'Change' : `Mark ${doneWord(form).toLowerCase()}`}</button>
                      </td>
                    </tr>
                  )
                })}
                {data.rows.length === 0 && <tr><td colSpan="7"><Empty>{state === 'filed' ? `Nothing is marked as ${doneWord(form).toLowerCase()} yet.` : 'No company here right now.'}</Empty></td></tr>}
              </tbody>
            </table>
          </div>
          {data.cut && <p className="muted pad">Only the first {MAX_ROWS} leads were read. There are more.</p>}
        </section>
      )}
      {act?.kind === 'remind' && <RemindModal form={form} lead={act.row.lead} filing={act.row.filing} onClose={() => setAct(null)} onDone={done} />}
      {act?.kind === 'filed' && <FiledModal form={form} lead={act.row.lead} filing={act.row.filing} onClose={() => setAct(null)} onDone={done} />}
      {showTpl && <TemplateModal form={form} onClose={() => setShowTpl(false)} />}
    </>
  )
}

// The reminder email for this form, shown on its own so the team can read the
// wording without opening a particular company. A sample company and dates are
// used so the placeholders are filled; when a reminder actually goes out, each
// company's real name, dates and contact are put in automatically, and the
// agent can still change the wording before sending.
function TemplateModal({ form, onClose }) {
  const { user } = useAuth()
  const [ctx, setCtx] = useState(mailCtx())
  useEffect(() => { api('GET', '/quotation-settings').then((s) => setCtx(mailCtx(s))).catch(() => {}) }, [])
  // A sample lead whose due date is a little way off, so the "on time" wording
  // shows rather than the overdue one.
  const sample = useMemo(() => ({
    id: 'sample', reference: '0000', company: 'Acme Innovations Private Limited', entity_type: 'private_limited',
    entity_id: 'U72900DL2026PTC000000', incorporated_on: addDays(today(), -(form.days - 10)),
    contacts: [{ name: '', email: '' }],
  }), [form])
  const filing = useMemo(() => filingOf(form, sample), [form, sample])
  const mail = useMemo(() => startReminder(form, sample, filing, ctx, user?.name), [form, sample, filing, ctx, user])
  const page = useMemo(() => mailPage(renderReminder(form, mail, sample, filing, ctx), mail.subject), [form, mail, sample, filing, ctx])
  return (
    <Modal wide title={`Reminder email template · ${form.title}`} onClose={onClose}>
      <p className="muted small gap-b">This is the standard reminder for {form.title}. The company name, dates and contact are filled in for each client; you can still edit the wording before you send it, from a company’s page or the “Remind the client” button in the list.</p>
      <div className="remind-grid">
        <div>
          <Field label="Subject (sample)"><input value={mail.subject} readOnly /></Field>
          <Field label="Message (sample)" hint="A line that starts with - or • becomes a bullet point."><textarea rows={14} value={mail.message} readOnly /></Field>
        </div>
        <div className="remind-preview"><iframe title="Email template preview" sandbox="" srcDoc={page} /></div>
      </div>
    </Modal>
  )
}
