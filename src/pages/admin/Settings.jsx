import { useEffect, useState } from 'react'
import { api } from '../../api/client.js'
import { ErrorBox, Field, Modal } from '../../components/ui.jsx'
import { fmtDateTime } from '../../lib/format.js'

const FIELDS = [
  ['company_name', 'Company name on the header *', { maxLength: 200 }],
  ['cin', 'CIN', { maxLength: 50 }],
  ['website', 'Website', { maxLength: 200 }],
  ['signature_company', 'Company name in the signature *', { maxLength: 200 }],
  ['email', 'Email', {}],
  ['phone', 'Phone', { maxLength: 50 }],
  ['address', 'Address', { rows: 3, maxLength: 500 }],
  ['payment_note', 'Text above the bank details', { rows: 3, maxLength: 1000 }],
  ['bank_details', 'Bank details', { rows: 6, maxLength: 2000 }],
  ['payment_follow_up', 'Text below the bank details', { rows: 3, maxLength: 1000 }],
]

export default function Settings() {
  const [saved, setSaved] = useState(null)
  const [form, setForm] = useState(null)
  const [error, setError] = useState(null)
  const [confirmBank, setConfirmBank] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    api('GET', '/quotation-settings').then((s) => { setSaved(s); setForm(s) }).catch(setError)
  }, [])
  if (!form) return error ? <ErrorBox error={error} /> : <p className="muted">Loading…</p>

  // Only changed fields are sent, and never updated_at.
  const changes = Object.fromEntries([...FIELDS.map(([k]) => k), 'reminder_days'].filter((k) => form[k] !== saved[k]).map((k) => [k, form[k]]))
  const dirty = Object.keys(changes).length > 0
  const save = () => {
    setConfirmBank(false)
    setError(null)
    api('PATCH', '/quotation-settings', changes).then((s) => { setSaved(s); setForm(s); setDone(true) }).catch(setError)
  }

  return (
    <form className="narrow" onSubmit={(e) => { e.preventDefault(); 'bank_details' in changes ? setConfirmBank(true) : save() }}>
      <header className="page-head">
        <div>
          <h1>Quotation settings</h1>
          <p className="crumbs">The header, payment details and signature on every quotation. Last changed {fmtDateTime(saved.updated_at)}.</p>
        </div>
        <button className="btn btn-primary" disabled={!dirty}>{dirty ? 'Save settings' : done ? 'Saved' : 'No changes'}</button>
      </header>
      {error && !error.fields && <ErrorBox error={error} />}
      <p className="notice">Drafts use the new values. Quotations that are waiting or already sent keep the values they were emailed with.</p>
      <section className="card">
        <div className="form-grid">
          {FIELDS.map(([k, text, props]) => (
            <Field key={k} label={text} name={k} fields={error?.fields} wide={!!props.rows} hint={k === 'bank_details' ? 'Clients pay into this account. **text** makes bold.' : undefined}>
              {props.rows
                ? <textarea {...props} value={form[k]} onChange={(e) => { setDone(false); setForm({ ...form, [k]: e.target.value }) }} />
                : <input {...props} value={form[k]} onChange={(e) => { setDone(false); setForm({ ...form, [k]: e.target.value }) }} />}
            </Field>
          ))}
        </div>
      </section>
      {saved.reminder_days !== undefined && (
        <section className="card">
          <h2>Reminder emails to clients</h2>
          <p className="muted small gap-b">After a quotation is sent, the CRM reminds the client by email until they accept or decline, or its validity ends. This is how often, for everyone.</p>
          <div className="form-grid">
            <Field label="Remind every (days)" name="reminder_days" fields={error?.fields} hint="0 to 30. 0 turns reminders off for everyone.">
              <input type="number" min="0" max="30" step="1" required value={form.reminder_days} onChange={(e) => { setDone(false); setForm({ ...form, reminder_days: e.target.value === '' ? '' : Math.round(+e.target.value) }) }} />
            </Field>
          </div>
        </section>
      )}
      {confirmBank && (
        <Modal title="Change the bank details?" onClose={() => setConfirmBank(false)} footer={<><button type="button" className="btn" onClick={() => setConfirmBank(false)}>Cancel</button><button type="button" className="btn btn-danger" onClick={save}>Yes, change them</button></>}>
          <p className="gap-b">Clients pay into this account. Please check every digit before saving:</p>
          <pre className="secret pre">{form.bank_details}</pre>
        </Modal>
      )}
    </form>
  )
}
