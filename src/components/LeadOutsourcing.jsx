import { useState } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import { fmtDate, fmtDateTime, fromMinor, label, money, toMinor } from '../lib/format.js'
import { STATUSES, blankVendor, createOutsourcing, deleteOutsourcing, listOutsourcing, listVendors, updateOutsourcing } from '../outsource/store.js'
import { ContactLines, Empty, ErrorBox, Field, Modal, Tag, useLoad } from './ui.jsx'

const TONE = { planned: 'draft', in_progress: 'ready', done: 'accepted', cancelled: 'superseded' }

// The Outsourcing tab of a lead: work given to another firm, what it costs
// us, and who that firm is.
export default function LeadOutsourcing({ lead, onChanged }) {
  const { data, error, reload } = useLoad(() => listOutsourcing(lead.id), [lead.id])
  const [modal, setModal] = useState(null) // 'new' or an entry to edit
  const [remove, setRemove] = useState(null)
  const [err, setErr] = useState(null)
  const changed = () => { setModal(null); setRemove(null); reload(); onChanged?.() }

  const live = data?.filter((o) => o.status !== 'cancelled') || []
  const cost = live.reduce((s, o) => s + o.cost, 0)
  const paid = live.reduce((s, o) => s + o.paid, 0)

  return (
    <>
      <p className="notice warn"><b>Kept in this browser for now.</b> The server part of this is not built yet, so outsourcing entries are saved on this computer only and other users do not see them.</p>
      <ErrorBox error={error || err} />
      <section className="card">
        <div className="card-head">
          <h2>Outsourced work</h2>
          <button className="btn btn-primary btn-sm" onClick={() => setModal('new')}>Add outsourced work</button>
        </div>
        {data?.length === 0 && <Empty>Nothing is outsourced for this lead. If part of the work goes to another firm, add it here with its cost and the firm's details.</Empty>}
        {live.length > 0 && (
          <div className="tiles small osrc-tiles">
            <div className="tile"><span>Cost to us</span><strong>{money(cost)}</strong></div>
            <div className="tile"><span>Paid so far</span><strong>{money(paid)}</strong></div>
            <div className="tile"><span>Still to pay</span><strong>{money(cost - paid)}</strong></div>
          </div>
        )}
        {data?.map((o) => (
          <div className={`osrc ${o.status === 'cancelled' ? 'off' : ''}`} key={o.id}>
            <div className="osrc-head">
              <div>
                <strong>{o.work}</strong> <Tag value={TONE[o.status]}>{label(o.status)}</Tag>
                <div className="muted small">Added by {o.created_by}, {fmtDateTime(o.created_at)}{o.due_on ? ` · due ${fmtDate(o.due_on)}` : ''}</div>
              </div>
              <div className="osrc-cost">
                <strong>{money(o.cost)}</strong>
                <span className="muted small">{o.paid >= o.cost && o.cost > 0 ? 'Paid in full' : o.paid > 0 ? `${money(o.paid)} paid, ${money(o.cost - o.paid)} to pay` : 'Not paid yet'}</span>
              </div>
            </div>
            <div className="osrc-vendor">
              <div>
                <div className="panel-label">Outsourced to</div>
                <strong>{o.vendor.name}</strong>
                {o.vendor.contact_name && <div className="muted small">Contact: {o.vendor.contact_name}</div>}
                <ContactLines contact={o.vendor} />
              </div>
              <dl className="facts">
                {[['Address', o.vendor.address], ['GSTIN', o.vendor.gstin], ['PAN', o.vendor.pan], ['Bank details', o.vendor.bank_details]].map(([k, v]) => (
                  <div key={k}><dt>{k}</dt><dd className="pre">{v || '—'}</dd></div>
                ))}
              </dl>
            </div>
            {o.notes && <p className="osrc-notes">{o.notes}</p>}
            <div className="row-actions">
              <button className="btn btn-sm" onClick={() => setModal(o)}>Edit</button>
              <button className="btn btn-sm" onClick={() => setRemove(o)}>Delete</button>
            </div>
          </div>
        ))}
      </section>

      {modal && <OutsourceModal lead={lead} entry={modal === 'new' ? null : modal} onClose={() => setModal(null)} onSaved={changed} />}
      {remove && (
        <Modal title="Delete this entry?" onClose={() => setRemove(null)} footer={<><button className="btn" onClick={() => setRemove(null)}>Cancel</button><button className="btn btn-danger" onClick={() => deleteOutsourcing(remove.id).then(changed).catch(setErr)}>Delete</button></>}>
          <p>“{remove.work}” with {remove.vendor.name} is removed for good. To keep the record, set its status to Cancelled instead.</p>
        </Modal>
      )}
    </>
  )
}

function OutsourceModal({ lead, entry, onClose, onSaved }) {
  const { user } = useAuth()
  const vendors = useLoad(listVendors, [])
  const [form, setForm] = useState(
    entry
      ? { work: entry.work, status: entry.status, cost: fromMinor(entry.cost), paid: fromMinor(entry.paid), due_on: entry.due_on || '', notes: entry.notes, vendor: { ...entry.vendor } }
      : { work: '', status: 'planned', cost: '', paid: '', due_on: '', notes: '', vendor: blankVendor() },
  )
  const [error, setError] = useState(null)
  const f = error?.fields
  const put = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const putV = (k) => (e) => setForm({ ...form, vendor: { ...form.vendor, [k]: e.target.value } })
  // Typing the name of a firm used before fills in its details.
  const name = (e) => {
    const known = vendors.data?.find((v) => v.name.toLowerCase() === e.target.value.trim().toLowerCase())
    setForm({ ...form, vendor: known ? { ...known } : { ...form.vendor, name: e.target.value } })
  }
  const save = (e) => {
    e.preventDefault()
    setError(null)
    const body = { ...form, cost: toMinor(form.cost), paid: toMinor(form.paid) ?? 0 }
    ;(entry ? updateOutsourcing(entry.id, body) : createOutsourcing(lead.id, body, user.name)).then(onSaved).catch(setError)
  }
  return (
    <Modal wide title={entry ? 'Edit outsourced work' : `Outsource work for ${lead.company}`} onClose={onClose}>
      <form onSubmit={save}>
        {error && !f && <ErrorBox error={error} />}
        <div className="form-grid">
          <Field wide label="What is outsourced? *" name="work" fields={f}><input autoFocus maxLength={200} placeholder="e.g. DSC for two directors, statutory audit" value={form.work} onChange={put('work')} /></Field>
          <Field label="Cost to us (₹) *" name="cost" fields={f}><input type="number" min="0" step="0.01" value={form.cost} onChange={put('cost')} /></Field>
          <Field label="Paid so far (₹)" name="paid" fields={f}><input type="number" min="0" step="0.01" value={form.paid} onChange={put('paid')} /></Field>
          <Field label="Status" name="status" fields={f}>
            <select value={form.status} onChange={put('status')}>{STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}</select>
          </Field>
          <Field label="Due on" name="due_on" fields={f}><input type="date" value={form.due_on} onChange={put('due_on')} /></Field>
        </div>
        <div className="panel-label gap-b">The firm we outsource to</div>
        <div className="form-grid">
          <Field wide label="Firm name *" name="vendor.name" fields={f} hint={vendors.data?.length ? 'Pick a firm used before to fill in its details.' : undefined}>
            <input list="osrc-vendors" maxLength={200} value={form.vendor.name} onChange={name} />
            <datalist id="osrc-vendors">{vendors.data?.map((v) => <option key={v.name} value={v.name} />)}</datalist>
          </Field>
          <Field label="Contact person"><input maxLength={100} value={form.vendor.contact_name} onChange={putV('contact_name')} /></Field>
          <Field label="Mobile"><input maxLength={50} value={form.vendor.phone} onChange={putV('phone')} /></Field>
          <Field label="Email"><input type="email" value={form.vendor.email} onChange={putV('email')} /></Field>
          <Field label="GSTIN"><input maxLength={15} value={form.vendor.gstin} onChange={putV('gstin')} /></Field>
          <Field label="PAN"><input maxLength={10} value={form.vendor.pan} onChange={putV('pan')} /></Field>
          <Field label="Address"><input maxLength={300} value={form.vendor.address} onChange={putV('address')} /></Field>
          <Field wide label="Bank details for payment"><textarea rows={2} maxLength={500} value={form.vendor.bank_details} onChange={putV('bank_details')} /></Field>
          <Field wide label="Notes"><textarea rows={2} maxLength={2000} placeholder="Terms agreed, what they need from us, anything to remember" value={form.notes} onChange={put('notes')} /></Field>
        </div>
        <div className="modal-foot inline">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary">{entry ? 'Save' : 'Add'}</button>
        </div>
      </form>
    </Modal>
  )
}
