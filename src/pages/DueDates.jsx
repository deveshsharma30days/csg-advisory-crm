import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { FiledModal, FilingTag, RemindModal } from '../components/Inc20a.jsx'
import { Empty, ErrorBox, Tabs, useLoad } from '../components/ui.jsx'
import { fmtDate, fmtDateTime } from '../lib/format.js'
import { MAX_ROWS, REMIND_DAYS, daysText, isPlaceholder, listInc20a } from '../lib/complianceApi.js'

const TABS = [['due_soon', `Due in ${REMIND_DAYS} days`], ['overdue', 'Overdue'], ['later', 'Not due yet'], ['filed', 'Filed']]
const HELP = {
  due_soon: `Companies whose INC-20A falls due in the next ${REMIND_DAYS} days. Remind each client now.`,
  overdue: 'Due in the last 180 days and not marked as filed. Older companies are not listed here.',
  later: `Due more than ${REMIND_DAYS} days from now.`,
  filed: 'Marked as filed.',
}

// Form INC-20A across all leads: who is due, who is late, who is done.
export default function DueDates() {
  const [params, setParams] = useSearchParams()
  const state = TABS.some(([k]) => k === params.get('show')) ? params.get('show') : 'due_soon'
  const [tick, setTick] = useState(0)
  const [progress, setProgress] = useState('')
  const [act, setAct] = useState(null) // { kind: 'remind' | 'filed', row }
  const { data, error } = useLoad(() => { setProgress(''); return listInc20a(state, (done, total) => setProgress(`Reading the leads… ${done} of ${total}`)) }, [state, tick])
  const done = () => { setAct(null); setTick((t) => t + 1) }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Due dates</h1>
          <p className="crumbs">Form INC-20A: due 180 days after a company is incorporated. Worked out from each lead's incorporation date.</p>
        </div>
      </header>
      <Tabs tabs={TABS} value={state} onChange={(s) => setParams(s === 'due_soon' ? {} : { show: s })} />
      <p className="muted">{HELP[state]}</p>
      {isPlaceholder && <p className="notice">The due dates come from the real leads. The filed date and the reminders are kept in this browser for now, and reminders go out through your own Outlook, until the server can store and send them.</p>}
      <ErrorBox error={error} />
      {!data && !error && <p className="muted">{progress || 'Loading…'}</p>}
      {data && (
        <section className="card flush">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Company</th><th>Incorporated</th><th>Due on</th><th>Status</th><th>{state === 'filed' ? 'Filed on' : 'Client email'}</th><th>Last reminder</th><th aria-label="Actions" /></tr></thead>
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
                        <button className="btn btn-sm" onClick={() => setAct({ kind: 'filed', row: { lead, filing } })}>{state === 'filed' ? 'Change' : 'Mark filed'}</button>
                      </td>
                    </tr>
                  )
                })}
                {data.rows.length === 0 && <tr><td colSpan="7"><Empty>{state === 'filed' ? 'Nothing is marked as filed yet.' : 'No company here right now.'}</Empty></td></tr>}
              </tbody>
            </table>
          </div>
          {data.cut && <p className="muted pad">Only the first {MAX_ROWS} leads were read. There are more.</p>}
        </section>
      )}
      {act?.kind === 'remind' && <RemindModal lead={act.row.lead} filing={act.row.filing} onClose={() => setAct(null)} onDone={done} />}
      {act?.kind === 'filed' && <FiledModal lead={act.row.lead} filing={act.row.filing} onClose={() => setAct(null)} onDone={done} />}
    </>
  )
}
