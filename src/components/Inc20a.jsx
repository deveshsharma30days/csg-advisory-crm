import { useEffect, useMemo, useState } from 'react'
import { api, saveBlob } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { ErrorBox, Field, Modal } from './ui.jsx'
import { fmtDate, fmtDateTime } from '../lib/format.js'
import { STATE_TEXT, addDays, clearFiled, daysText, doneWord, filingOf, isPlaceholder, noteReminder, setFiled, today } from '../lib/complianceApi.js'
import { mailCtx, reminderEml, reminderText, renderReminder, startReminder } from '../lib/reminderMail.js'
import { copyRich, mailPage } from '../quote/render.js'

const TONE = { filed: 'green', overdue: 'coral', due_soon: 'orange', later: 'grey', not_needed: 'grey', no_date: 'grey' }
export const FilingTag = ({ filing }) => <span className={`tag ${TONE[filing.state]}`}>{filing.state === 'filed' ? filing.done || 'Filed' : STATE_TEXT[filing.state]}</span>

// One filing (INC-20A, ADT-1, …) on the lead page: the due date, what is left,
// and the two actions.
export function FilingCard({ lead, form }) {
  const [tick, setTick] = useState(0)
  const [modal, setModal] = useState('')
  const filing = useMemo(() => filingOf(form, lead), [form, lead, tick]) // eslint-disable-line react-hooks/exhaustive-deps
  const changed = () => { setModal(''); setTick((t) => t + 1) }
  const open = filing.state === 'overdue' || filing.state === 'due_soon' || filing.state === 'later'
  const last = filing.reminders?.[filing.reminders.length - 1]
  const done = doneWord(form), doneL = done.toLowerCase()
  return (
    <section className="card">
      <div className="card-head"><h2>{form.title} <FilingTag filing={filing} /></h2></div>
      {filing.why ? <p className="muted">{filing.why}</p> : (
        <>
          <dl className="facts">
            <div><dt>{form.dueLabel}</dt><dd>{fmtDate(filing.due_on)}</dd></div>
            {form.consentDays && <div><dt>Auditor’s consent by</dt><dd>{fmtDate(addDays(filing.incorporated_on, form.consentDays))}</dd></div>}
            <div><dt>{filing.state === 'filed' ? 'Result' : 'Time left'}</dt><dd className={filing.state === 'overdue' ? 'danger-text' : ''}>{daysText(filing)}</dd></div>
            <div><dt>{done} on</dt><dd>{filing.filed_on ? fmtDate(filing.filed_on) : `Not ${doneL} yet`}</dd></div>
            {filing.srn && <div><dt>SRN</dt><dd>{filing.srn}</dd></div>}
            <div><dt>Client reminded</dt><dd>{last ? `${fmtDateTime(last.at)}${filing.reminders.length > 1 ? ` (${filing.reminders.length} times)` : ''}` : 'Not yet'}</dd></div>
          </dl>
          <p className="muted small">{form.days} days from incorporation ({fmtDate(filing.incorporated_on)}).{form.consentDays ? ` The auditor’s consent is counted as ${form.consentDays} days from incorporation.` : ''}{isPlaceholder && ` The ${doneL} date and reminders are kept in this browser until the server stores them.`}</p>
          <div className="choice">
            {open && <button className="btn btn-primary" onClick={() => setModal('remind')}>Remind the client</button>}
            <button className="btn" onClick={() => setModal('filed')}>{filing.filed_on ? `Change the ${doneL} date` : `Mark as ${doneL}`}</button>
          </div>
        </>
      )}
      {modal === 'remind' && <RemindModal form={form} lead={lead} filing={filing} onClose={() => setModal('')} onDone={changed} />}
      {modal === 'filed' && <FiledModal form={form} lead={lead} filing={filing} onClose={() => setModal('')} onDone={changed} />}
    </section>
  )
}

// Writes down the date the form was filed.
export function FiledModal({ form, lead, filing, onClose, onDone }) {
  const [filed_on, setDate] = useState(filing.filed_on || today())
  const [srn, setSrn] = useState(filing.srn || '')
  const [error, setError] = useState(null)
  const save = () => setFiled(form, lead, { filed_on, srn }).then(onDone).catch(setError)
  const done = doneWord(form), doneL = done.toLowerCase()
  return (
    <Modal title={`${form.name} ${doneL} · ${lead.company}`} onClose={onClose}
      footer={<>
        {filing.filed_on && <button className="btn" onClick={() => clearFiled(form, lead).then(onDone)}>Not {doneL} after all</button>}
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" onClick={save}>Save</button>
      </>}>
      {error && !error.fields && <ErrorBox error={error} />}
      <Field label={`${done} on *`} name="filed_on" fields={error?.fields} hint={`${form.dueLabel} ${fmtDate(filing.due_on)}`}>
        <input type="date" max={today()} value={filed_on} onChange={(e) => setDate(e.target.value)} />
      </Field>
      {!form.noSrn && (
        <Field label="SRN" name="srn" fields={error?.fields} hint="The service request number on the MCA receipt, if you have it">
          <input value={srn} maxLength={40} onChange={(e) => setSrn(e.target.value)} />
        </Field>
      )}
    </Modal>
  )
}

// The reminder to the client: wording the agent can change, a preview, and the
// way into their own Outlook. The CRM cannot send to a client by itself yet.
export function RemindModal({ form, lead, filing, onClose, onDone }) {
  const { user } = useAuth()
  const [ctx, setCtx] = useState(mailCtx())
  const [mail, setMail] = useState(() => startReminder(form, lead, filing, mailCtx(), user?.name))
  const [touched, setTouched] = useState(false)
  const [how, setHow] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  // The firm's name and contact lines come from the quotation settings.
  useEffect(() => {
    api('GET', '/quotation-settings').then((s) => { const c = mailCtx(s); setCtx(c); setMail((m) => (touched ? m : startReminder(form, lead, filing, c, user?.name))) }).catch(() => {})
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k) => (e) => { setTouched(true); setMail({ ...mail, [k]: e.target.value }) }
  const page = useMemo(() => mailPage(renderReminder(form, mail, lead, filing, ctx), mail.subject), [form, mail, lead, filing, ctx])
  const file = () => { saveBlob(reminderEml(form, mail, lead, filing, ctx), `${form.name}_reminder_${lead.company.replace(/[^A-Za-z0-9]+/g, '_')}.eml`); setHow('by an Outlook file') }
  const copy = () => copyRich(renderReminder(form, mail, lead, filing, ctx, 'paste'), reminderText(mail)).then((ok) => (ok ? setHow('copied into an email') : setError({ message: 'The browser did not allow the copy. Use the Outlook file instead.' })))
  const record = () => {
    setBusy(true)
    noteReminder(form, lead, { to: mail.to.trim(), due_on: fmtDate(filing.due_on), how: how || 'by hand' }).then(onDone).catch((e) => { setError(e); setBusy(false) })
  }
  return (
    <Modal wide title={`Remind the client · ${form.name} · ${lead.company}`} onClose={onClose}>
      <ErrorBox error={error} />
      {!mail.to.trim() && <p className="notice warn">This lead has no email address. Add one to the main contact, or type it below.</p>}
      <div className="remind-grid">
        <div>
          <Field label="To"><input type="email" value={mail.to} onChange={set('to')} placeholder="client@example.com" /></Field>
          <Field label="Subject"><input value={mail.subject} maxLength={200} onChange={set('subject')} /></Field>
          <Field label="Message" hint={`A line that starts with - or • becomes a bullet point.${form.mailHint ? ' ' + form.mailHint : ''}`}><textarea rows={14} value={mail.message} onChange={set('message')} /></Field>
        </div>
        <div className="remind-preview"><iframe title="Reminder preview" sandbox="" srcDoc={page} /></div>
      </div>
      <div className="panel-label left">1. Put it into Outlook</div>
      <div className="choice gap-b">
        <button className="btn btn-primary" onClick={file}>Download the Outlook file</button>
        <button className="btn" onClick={copy}>Copy it, then paste into a new email</button>
      </div>
      <div className="panel-label left">2. After you have pressed Send in Outlook</div>
      <button className="btn btn-primary btn-block" disabled={busy || !how} onClick={record}>{busy ? 'Recording…' : 'Record that the client was reminded'}</button>
      <small className="muted">{how ? 'This adds a note to the lead, so the team sees the client was reminded.' : 'Use one of the two buttons above first.'}</small>
    </Modal>
  )
}
