import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ErrorBox, Field, Modal, useLoad } from './ui.jsx'
import { fmtDate, fmtDateTime, money } from '../lib/format.js'
import { PAYMENT_METHODS, addPayment, listPayments, methodName, reminderStatusText, setReminders } from '../lib/quotePaymentsApi.js'

const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
const notOffered = (e) => e?.status === 404 || e?.status === 405
const blank = () => ({ id: crypto.randomUUID(), amount: '', paid_on: today(), method: PAYMENT_METHODS[0][0], reference: '', note: '' })

// Record a payment the client made against an accepted quotation.
export function PaymentModal({ quotation, number, onClose }) {
  const list = useLoad(() => listPayments(quotation.id), [quotation.id])
  const [form, setForm] = useState(blank)
  const [error, setError] = useState(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState('')
  const set = (k) => (e) => { setDone(''); setForm((f) => ({ ...f, [k]: e.target.value })) }
  const d = list.data
  const sum = d?.summary
  const cur = sum?.currency || 'INR'
  const paise = Math.round(parseFloat(form.amount) * 100)
  const save = () => {
    setBusy(true); setError(null)
    addPayment(quotation.id, { ...form, amount: paise, reference: form.reference.trim(), note: form.note.trim() })
      .then(({ payment, summary }) => {
        // A retry of a payment that was saved after all comes back as the same one.
        list.setData({ data: [payment, ...d.data.filter((p) => p.id !== payment.id)], summary })
        setDone(`Recorded ${money(payment.amount, summary.currency)}.`)
        setForm(blank()); setConfirm(false)
      })
      .catch((e) => {
        setConfirm(false)
        // The id belongs to another payment: the next try gets a new one.
        if (e.code === 'id_taken') setForm((f) => ({ ...f, id: crypto.randomUUID() }))
        setError(e.code === 'not_accepted' ? { message: 'A payment can only be recorded once the client has accepted the quotation.' }
          : e.code === 'id_taken' ? { message: 'This payment could not be saved. Press Record payment again.' } : e)
        if (e.status === 409) list.reload()
      }).finally(() => setBusy(false))
  }
  return (
    <Modal title={`Record a payment · ${number}`} onClose={onClose}>
      {notOffered(list.error) ? <p className="notice warn">Recording payments is not available on the server yet.</p> : <ErrorBox error={list.error} />}
      {d && <>
        <div className="tiles small pay-tiles">
          <div className="tile"><span>Quotation total</span><b>{money(sum.total, cur)}</b></div>
          <div className="tile"><span>Received</span><b>{money(sum.paid, cur)}</b></div>
          <div className="tile"><span>Balance</span><b className={sum.balance > 0 ? '' : 'ok-text'}>{sum.balance > 0 ? money(sum.balance, cur) : 'Paid in full'}</b></div>
        </div>
        {done && <p className="notice ok">{done}</p>}
        {confirm ? (
          <div className="confirm-box">
            <p className="gap-b">Record <b>{money(paise, cur)}</b> received on <b>{fmtDate(form.paid_on)}</b> by <b>{methodName(form.method)}</b>{form.reference.trim() ? <> (reference {form.reference.trim()})</> : null}?</p>
            <p className="muted small gap-b">A recorded payment cannot be changed or deleted afterwards. Please check the amount.</p>
            <div className="choice"><button className="btn btn-primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Yes, record it'}</button><button className="btn" disabled={busy} onClick={() => setConfirm(false)}>Go back</button></div>
          </div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); setError(null); setConfirm(true) }}>
            {error && !error.fields && <ErrorBox error={error} />}
            <div className="form-grid">
              <Field label={`Amount received (${cur}) *`} name="amount" fields={error?.fields}>
                <input type="number" inputMode="decimal" min="0.01" step="0.01" required value={form.amount} onChange={set('amount')} />
              </Field>
              <Field label="Received on" name="paid_on" fields={error?.fields}><input type="date" required max={today()} value={form.paid_on} onChange={set('paid_on')} /></Field>
              <Field label="How it was paid *" name="method" fields={error?.fields}>
                <select value={form.method} onChange={set('method')}>{PAYMENT_METHODS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
              </Field>
              <Field label="Reference" name="reference" fields={error?.fields} hint="UTR, cheque or transaction number"><input maxLength={100} value={form.reference} onChange={set('reference')} /></Field>
              <Field wide label="Note" name="note" fields={error?.fields}><input maxLength={500} value={form.note} onChange={set('note')} /></Field>
            </div>
            <div className="choice"><button className="btn btn-primary" disabled={!(paise > 0)}>Record payment</button><button type="button" className="btn" onClick={onClose}>Close</button></div>
          </form>
        )}
        <div className="panel-label left">Payments recorded ({d.data.length})</div>
        {d.data.length === 0 ? <p className="muted small">None yet.</p> : (
          <div className="table-wrap"><table className="table pay-table">
            <thead><tr><th>Date</th><th>Amount</th><th>How</th><th>Reference</th><th>By</th></tr></thead>
            <tbody>{d.data.map((p) => (
              <tr key={p.id}><td>{fmtDate(p.paid_on)}</td><td>{money(p.amount, cur)}</td><td>{methodName(p.method)}</td><td>{p.reference || '—'}{p.note && <small className="muted"><br />{p.note}</small>}</td><td>{p.creator_name || '—'}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </>}
      {!d && !list.error && <p className="muted">Loading…</p>}
    </Modal>
  )
}

// Reminders: the server emails the client by itself; the agent can switch them
// off or on for this quotation, or add a follow-up task for themselves.
export function ReminderModal({ quotation, number, onClose, onTask, onChanged, say }) {
  const r = quotation.reminders
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const flip = () => {
    setBusy(true); setError(null)
    setReminders(quotation.id, !r.enabled)
      .then((next) => { onChanged(next); say?.(next.reminders?.enabled ? 'Reminders to the client are on' : 'Reminders to the client are off') })
      .catch((e) => setError(e.code === 'not_sent' ? { message: 'Reminders are only for a quotation that has been sent and not yet answered.' }
        : notOffered(e) ? { message: 'Client reminders are not available on the server yet.' } : e))
      .finally(() => setBusy(false))
  }
  return (
    <Modal title={`Reminders · ${number}`} onClose={onClose}>
      <div className="panel-label left">Reminder emails to the client</div>
      <ErrorBox error={error} />
      {quotation.status !== 'sent' ? <p className="muted small gap-b">Only for a quotation that has been sent and not yet answered. They stop by themselves once it is accepted or declined.</p>
        : !r ? <p className="notice warn">Client reminders are not available on the server yet.</p> : <>
          <p className={`notice ${r.status === 'scheduled' ? 'ok' : r.status === 'not_connected' ? 'warn' : ''}`}>{reminderStatusText(r)}{r.status === 'not_connected' && <> <Link to="/outlook">Connect Outlook</Link></>}</p>
          <p className="muted small gap-b">{r.sent ? `${r.sent} sent so far${r.last_sent_at ? `, the last on ${fmtDateTime(r.last_sent_at)}` : ''}. ` : 'None sent yet. '}The server sends them from the Outlook of the agent who sent the quotation, until the client accepts or declines or the validity ends. A reply by email does not stop them: record the client’s answer here.</p>
          <div className="choice gap-b"><button className="btn" disabled={busy} onClick={flip}>{busy ? 'Saving…' : r.enabled ? 'Turn off for this quotation' : 'Turn on for this quotation'}</button></div>
        </>}
      <div className="panel-label left">Remind me</div>
      <div className="choice col"><button className="btn" onClick={onTask}>Add a follow-up task for me<small>Shows under the lead’s tasks and on your dashboard</small></button></div>
    </Modal>
  )
}
