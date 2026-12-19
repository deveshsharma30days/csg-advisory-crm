import { useState } from 'react'
import { api } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { fmtDate, fromMinor, money, toMinor } from '../lib/format.js'
import { ContactLines, Empty, ErrorBox, Field, Modal, Tag } from './ui.jsx'

const STATUSES = ['planned', 'in_progress', 'completed', 'cancelled']
const TEXT = { planned: 'Planned', in_progress: 'In progress', completed: 'Completed', cancelled: 'Cancelled' }
const TONE = { planned: 'draft', in_progress: 'ready', completed: 'accepted', cancelled: 'superseded' }
const FIRM = ['firm_name', 'contact_person', 'mobile', 'email', 'gstin', 'pan', 'address', 'bank_details']
const GSTIN = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/
const today = () => new Date().toISOString().slice(0, 10)
const late = (o) => o.due_on && o.due_on < today() && !['completed', 'cancelled'].includes(o.status)

// The Outsourcing tab of a lead: work given to another firm, what it costs
// us, who that firm is, and what the lead earns after that cost.
// `list` is the answer of GET /leads/{id}/outsourcing, loaded by the lead page.
export default function LeadOutsourcing({ lead, list, onChanged }) {
  const { user, isAdmin } = useAuth()
  const [modal, setModal] = useState(null) // 'new' or an item to edit
  const [remove, setRemove] = useState(null)
  const [open, setOpen] = useState('') // the row whose firm details are shown
  const [err, setErr] = useState(null)
  const changed = () => { setModal(null); setRemove(null); setErr(null); onChanged() }
  // A lead or item that is gone answers 404: show the fresh list.
  const failed = (e) => { setRemove(null); setErr(e); if (e.status === 404) onChanged() }
  const patch = (o, body) => api('PATCH', `/outsourcing/${o.id}`, body).then(changed).catch(failed)

  const data = list.data?.data
  const pnl = list.data?.pnl

  return (
    <>
      <ErrorBox error={list.error || err} />
      {pnl && <Pnl pnl={pnl} />}
      <section className="card flush">
        <div className="card-head pad">
          <h2>Outsourced work</h2>
          <button className="btn btn-primary btn-sm" onClick={() => setModal('new')}>+ Add outsourced work</button>
        </div>
        {!data && !list.error && <p className="muted pad">Loading…</p>}
        {data?.length === 0 && <Empty>Nothing is outsourced for this lead. If part of the work goes to another firm, add it here with its cost and the firm's details.</Empty>}
        {data?.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Work</th><th>Firm</th><th>Status</th><th className="num">Cost</th><th className="num">Paid</th><th>Due on</th><th /></tr></thead>
              <tbody>
                {data.map((o) => (
                  <FragmentRow key={o.id} o={o} open={open === o.id} onToggle={() => setOpen(open === o.id ? '' : o.id)}
                    canDelete={o.created_by === user.id || isAdmin} onEdit={() => setModal(o)} onDelete={() => setRemove(o)} onPatch={(body) => patch(o, body)} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {modal && <OutsourceModal lead={lead} item={modal === 'new' ? null : modal} onClose={() => setModal(null)} onSaved={changed} onGone={() => { setModal(null); onChanged() }} />}
      {remove && (
        <Modal title="Delete this outsourced work?" onClose={() => setRemove(null)} footer={<><button className="btn" onClick={() => setRemove(null)}>Cancel</button><button className="btn btn-danger" onClick={() => api('DELETE', `/outsourcing/${remove.id}`).then(changed).catch(failed)}>Delete</button></>}>
          <p>“{remove.work}” with {remove.firm_name} is removed and no longer counts in the profit. To keep the record, set its status to Cancelled instead.</p>
        </Modal>
      )}
    </>
  )
}

function FragmentRow({ o, open, onToggle, canDelete, onEdit, onDelete, onPatch }) {
  return (
    <>
      <tr className={`${late(o) ? 'osrc-late' : ''} ${o.status === 'cancelled' ? 'faded' : ''}`}>
        <td><strong>{o.work}</strong><div className="muted small">Added by {o.creator_name}</div></td>
        <td>{o.firm_name}<div><button className="link small" aria-expanded={open} onClick={onToggle}>{open ? 'Hide details' : 'Firm details'}</button></div></td>
        <td>
          <select className="input osrc-status" aria-label={`Status of ${o.work}`} value={o.status} onChange={(e) => onPatch({ status: e.target.value })}>
            {STATUSES.map((s) => <option key={s} value={s}>{TEXT[s]}</option>)}
          </select>
        </td>
        <td className="num">{money(o.cost)}</td>
        <td className="num">{money(o.paid)}{o.paid >= o.cost && o.cost > 0 ? <div className="muted small">Paid in full</div> : <div className="muted small">{money(o.cost - o.paid)} to pay</div>}{o.paid < o.cost && o.status !== 'cancelled' && <button className="link small" onClick={() => onPatch({ paid: o.cost })}>Mark fully paid</button>}</td>
        <td>{o.due_on ? fmtDate(o.due_on) : '—'}{late(o) && <div className="small osrc-late-text">Past due</div>}</td>
        <td className="row-actions">
          <button className="btn btn-sm" onClick={onEdit}>Edit</button>
          {canDelete && <button className="btn btn-sm" onClick={onDelete}>Delete</button>}
        </td>
      </tr>
      {open && (
        <tr className="osrc-detail">
          <td colSpan="7">
            <div className="osrc-vendor">
              <div>
                <div className="panel-label left">Outsourced to</div>
                <strong>{o.firm_name}</strong>
                {o.contact_person && <div className="muted small">Contact: {o.contact_person}</div>}
                <ContactLines contact={{ phone: o.mobile, email: o.email }} />
              </div>
              <dl className="facts">
                {[['Address', o.address], ['GSTIN', o.gstin], ['PAN', o.pan], ['Bank details', o.bank_details], ['Notes', o.notes]].map(([k, v]) => (
                  <div key={k}><dt>{k}</dt><dd className="pre">{v || '—'}</dd></div>
                ))}
              </dl>
            </div>
          </td>
        </tr>
      )}
    </>
  )
}

// What the lead earns: accepted quotations before GST, less the outsourcing cost.
function Pnl({ pnl }) {
  const cur = pnl.currency
  const loss = pnl.profit < 0
  return (
    <section className="card">
      <div className="tiles small osrc-tiles">
        <div className="tile"><span>Revenue (before GST)</span><strong>{money(pnl.revenue, cur)}</strong></div>
        <div className="tile"><span>Outsourcing cost</span><strong>{money(pnl.outsourcing_cost, cur)}</strong></div>
        <div className={`tile ${loss ? 'loss' : ''}`}>
          <span>{loss ? 'Loss' : 'Profit'} · margin {pnl.margin_bps == null ? '—' : pnl.margin_bps / 100 + '%'}</span>
          <strong>{loss ? 'Loss ' + money(-pnl.profit, cur) : money(pnl.profit, cur)}</strong>
        </div>
        <div className="tile"><span>Still to pay</span><strong>{money(pnl.outsourcing_due, cur)}</strong></div>
      </div>
      {pnl.accepted_quotations === 0 && <p className="muted small osrc-hint">Revenue counts accepted quotations only.</p>}
      {pnl.other_currencies?.length > 0 && (
        <p className="muted small osrc-hint">Also accepted: {pnl.other_currencies.map((c) => `${money(c.before_tax, c.currency)} (${c.currency})`).join(', ')}, not included in profit.</p>
      )}
    </section>
  )
}

function OutsourceModal({ lead, item, onClose, onSaved, onGone }) {
  const start = item
    ? { work: item.work, cost: fromMinor(item.cost), paid: fromMinor(item.paid), status: item.status, due_on: item.due_on || '', notes: item.notes || '', ...Object.fromEntries(FIRM.map((k) => [k, item[k] || ''])) }
    : { work: '', cost: '', paid: '', status: 'planned', due_on: '', notes: '', ...Object.fromEntries(FIRM.map((k) => [k, ''])) }
  const [form, setForm] = useState(start)
  const [error, setError] = useState(null)
  const [fields, setFields] = useState(null)
  const put = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  // What the server will hold: money in paise, GSTIN and PAN in capitals, no stray spaces.
  const clean = (f) => ({
    ...Object.fromEntries(['work', 'notes', ...FIRM].map((k) => [k, f[k].trim()])),
    gstin: f.gstin.trim().toUpperCase(), pan: f.pan.trim().toUpperCase(),
    cost: toMinor(f.cost), paid: toMinor(f.paid) ?? 0, status: f.status, due_on: f.due_on || null,
  })
  const check = (b) => {
    const f = {}
    if (!b.work) f.work = 'is required'
    if (!b.firm_name) f.firm_name = 'is required'
    if (b.cost == null || Number.isNaN(b.cost)) f.cost = 'is required'
    else if (b.cost < 0) f.cost = 'must not be negative'
    if (b.paid < 0) f.paid = 'must not be negative'
    else if (b.cost != null && b.paid > b.cost) f.paid = 'must not be more than the cost'
    if (b.gstin && !GSTIN.test(b.gstin)) f.gstin = 'is not a valid 15-character GSTIN'
    if (b.pan && !PAN.test(b.pan)) f.pan = 'is not a valid 10-character PAN'
    return Object.keys(f).length ? f : null
  }
  const save = (e) => {
    e.preventDefault()
    setError(null)
    const body = clean(form)
    const bad = check(body)
    setFields(bad)
    if (bad) return
    let call
    if (item) {
      // Only what changed is sent.
      const was = clean(start)
      const diff = Object.fromEntries(Object.entries(body).filter(([k, v]) => v !== was[k]))
      call = Object.keys(diff).length ? api('PATCH', `/outsourcing/${item.id}`, diff) : Promise.resolve(item)
    } else {
      // Empty optional boxes are left out.
      call = api('POST', `/leads/${lead.id}/outsourcing`, Object.fromEntries(Object.entries(body).filter(([k, v]) => ['work', 'cost', 'firm_name'].includes(k) || (v !== '' && v != null))))
    }
    call.then(onSaved).catch((er) => (er.status === 404 ? onGone() : er.fields ? setFields(er.fields) : setError(er)))
  }
  const F = (props) => <Field {...props} fields={fields} />
  return (
    <Modal wide title={item ? 'Edit outsourced work' : `Outsource work for ${lead.company}`} onClose={onClose}>
      <form onSubmit={save} noValidate>
        <ErrorBox error={error} />
        <div className="form-grid">
          {F({ wide: true, label: 'What is outsourced? *', name: 'work', children: <input autoFocus maxLength={200} placeholder="e.g. DSC for two directors, statutory audit" value={form.work} onChange={put('work')} /> })}
          {F({ label: 'Cost to us (₹) *', name: 'cost', hint: 'Without GST you can claim back', children: <input type="number" min="0" step="0.01" value={form.cost} onChange={put('cost')} /> })}
          {F({ label: 'Paid so far (₹)', name: 'paid', children: <input type="number" min="0" step="0.01" value={form.paid} onChange={put('paid')} /> })}
          {F({ label: 'Status', name: 'status', children: <select value={form.status} onChange={put('status')}>{STATUSES.map((s) => <option key={s} value={s}>{TEXT[s]}</option>)}</select> })}
          {F({ label: 'Due on', name: 'due_on', children: <input type="date" value={form.due_on} onChange={put('due_on')} /> })}
        </div>
        <div className="panel-label left gap-b">The firm we outsource to</div>
        <div className="form-grid">
          {F({ wide: true, label: 'Firm name *', name: 'firm_name', children: <input maxLength={200} value={form.firm_name} onChange={put('firm_name')} /> })}
          {F({ label: 'Contact person', name: 'contact_person', children: <input maxLength={100} value={form.contact_person} onChange={put('contact_person')} /> })}
          {F({ label: 'Mobile', name: 'mobile', children: <input maxLength={50} value={form.mobile} onChange={put('mobile')} /> })}
          {F({ label: 'Email', name: 'email', children: <input type="email" value={form.email} onChange={put('email')} /> })}
          {F({ label: 'GSTIN', name: 'gstin', children: <input maxLength={15} value={form.gstin} onChange={put('gstin')} /> })}
          {F({ label: 'PAN', name: 'pan', children: <input maxLength={10} value={form.pan} onChange={put('pan')} /> })}
          {F({ label: 'Address', name: 'address', children: <input maxLength={300} value={form.address} onChange={put('address')} /> })}
          {F({ wide: true, label: 'Bank details for payment', name: 'bank_details', children: <textarea rows={2} value={form.bank_details} onChange={put('bank_details')} /> })}
          {F({ wide: true, label: 'Notes', name: 'notes', children: <textarea rows={2} placeholder="Terms agreed, what they need from us, anything to remember" value={form.notes} onChange={put('notes')} /> })}
        </div>
        <div className="modal-foot inline">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary">{item ? 'Save' : 'Add'}</button>
        </div>
      </form>
    </Modal>
  )
}
