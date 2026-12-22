import { useState } from 'react'
import { ErrorBox, Field, Modal, useLoad } from './ui.jsx'
import { fmtDate, fmtDateTime, money } from '../lib/format.js'
import { PAYMENT_MODES, REMINDER_COUNTS, REMINDER_GAPS, addPayment, canRemindClient, getReminders, listPayments, modeName, setReminders } from '../lib/quotePaymentsApi.js'

const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
const notReady = (e) => e?.status === 404 || e?.status === 405

// Record a payment the client made against this quotation, and see what is left.
export function PaymentModal({ quotation, number, onClose, onSaved }) {
  const list = useLoad(() => listPayments(quotation.id), [quotation.id])
  const [form, setForm] = useState({ amount: '', paid_on: today(), mode: PAYMENT_MODES[0][0], reference: '', note: '' })
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))
  const d = list.data
  const cur = d?.currency || 'INR'
  const paise = Math.round(parseFloat(form.amount) * 100)
  const over = d && paise > d.balance
  const save = (e) => {
    e.preventDefault()
    setBusy(true); setError(null)
    addPayment(quotation.id, { ...form, amount: paise, reference: form.reference.trim(), note: form.note.trim() })
      .then((next) => { list.setData(next); setForm((f) => ({ ...f, amount: '', reference: '', note: '' })); onSaved?.(next) })
      .catch(setError).finally(() => setBusy(false))
  }
  return (
    <Modal title={`Record a payment · ${number}`} onClose={onClose}>
      {notReady(list.error) ? <p className="notice warn">The server does not offer payments yet.</p> : <ErrorBox error={list.error} />}
      {d && <>
        <div className="tiles small pay-tiles">
          <div className="tile"><span>Quotation total</span><b>{money(d.total, cur)}</b></div>
          <div className="tile"><span>Received</span><b>{money(d.paid, cur)}</b></div>
          <div className="tile"><span>Balance</span><b className={d.balance > 0 ? '' : 'ok-text'}>{d.balance > 0 ? money(d.balance, cur) : 'Paid in full'}</b></div>
        </div>
        <form onSubmit={save}>
          {error && !error.fields && <ErrorBox error={error} />}
          <div className="form-grid">
            <Field label={`Amount received (${cur}) *`} name="amount" fields={error?.fields} hint={over ? 'More than the balance. Check the amount.' : ''}>
              <input type="number" inputMode="decimal" min="0.01" step="0.01" required autoFocus value={form.amount} onChange={set('amount')} />
            </Field>
            <Field label="Received on *" name="paid_on" fields={error?.fields}><input type="date" required max={today()} value={form.paid_on} onChange={set('paid_on')} /></Field>
            <Field label="How it was paid *" name="mode" fields={error?.fields}>
              <select value={form.mode} onChange={set('mode')}>{PAYMENT_MODES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
            </Field>
            <Field label="Reference" name="reference" fields={error?.fields} hint="UTR, cheque or transaction number"><input maxLength={100} value={form.reference} onChange={set('reference')} /></Field>
            <Field wide label="Note" name="note" fields={error?.fields}><input maxLength={500} value={form.note} onChange={set('note')} /></Field>
          </div>
          <div className="choice"><button className="btn btn-primary" disabled={busy || !(paise > 0)}>{busy ? 'Saving…' : 'Record payment'}</button><button type="button" className="btn" onClick={onClose}>Close</button></div>
        </form>
        <div className="panel-label left">Payments recorded ({d.data.length})</div>
        {d.data.length === 0 ? <p className="muted small">None yet.</p> : (
          <div className="table-wrap"><table className="table pay-table">
            <thead><tr><th>Date</th><th>Amount</th><th>How</th><th>Reference</th><th>By</th></tr></thead>
            <tbody>{d.data.map((p) => (
              <tr key={p.id}><td>{fmtDate(p.paid_on)}</td><td>{money(p.amount, cur)}</td><td>{modeName(p.mode)}</td><td>{p.reference || '—'}{p.note && <small className="muted"><br />{p.note}</small>}</td><td>{p.recorder_name || '—'}</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </>}
      {!d && !list.error && <p className="muted">Loading…</p>}
    </Modal>
  )
}

// Reminder: emails to the client from the server, or a follow-up task for the agent.
export function ReminderModal({ quotation, number, onClose, onTask, say }) {
  const allowed = canRemindClient(quotation)
  const r = useLoad(() => (allowed ? getReminders(quotation.id) : Promise.resolve(null)), [quotation.id, allowed])
  const [edit, setEdit] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const v = edit || r.data
  const change = (patch) => setEdit({ ...v, ...patch })
  const save = () => {
    setBusy(true); setError(null)
    setReminders(quotation.id, v).then((next) => { r.setData(next); setEdit(null); say?.(next.enabled ? `The client will be reminded every ${next.every_days} days` : 'Reminders to the client are off') })
      .catch(setError).finally(() => setBusy(false))
  }
  return (
    <Modal title={`Reminders · ${number}`} onClose={onClose}>
      <div className="panel-label left">Remind the client by email</div>
      {!allowed ? <p className="muted small gap-b">Only for a quotation that has been sent and not yet answered.</p>
        : notReady(r.error) ? <p className="notice warn">The server does not offer client reminders yet.</p>
          : r.error ? <ErrorBox error={r.error} />
            : !v ? <p className="muted">Loading…</p> : <>
              <ErrorBox error={error} />
              <label className="check gap-b"><input type="checkbox" checked={!!v.enabled} onChange={(e) => change({ enabled: e.target.checked })} /> Send reminder emails until the client accepts or declines</label>
              {v.enabled && <div className="form-grid">
                <Field label="Every"><select value={v.every_days} onChange={(e) => change({ every_days: +e.target.value })}>{REMINDER_GAPS.map((n) => <option key={n} value={n}>{n} days</option>)}</select></Field>
                <Field label="At most"><select value={v.max_count} onChange={(e) => change({ max_count: +e.target.value })}>{REMINDER_COUNTS.map((n) => <option key={n} value={n}>{n} {n === 1 ? 'reminder' : 'reminders'}</option>)}</select></Field>
              </div>}
              <p className="muted small gap-b">{r.data.sent_count ? `${r.data.sent_count} sent so far, the last on ${fmtDateTime(r.data.last_sent_at)}. ` : ''}{r.data.enabled && r.data.next_at ? `Next one: ${fmtDateTime(r.data.next_at)}.` : ''}</p>
              <div className="choice gap-b"><button className="btn btn-primary" disabled={!edit || busy} onClick={save}>{busy ? 'Saving…' : 'Save'}</button></div>
            </>}
      <div className="panel-label left">Remind me</div>
      <div className="choice col"><button className="btn" onClick={onTask}>Add a follow-up task for me<small>Shows under the lead’s tasks and on your dashboard</small></button></div>
    </Modal>
  )
}
