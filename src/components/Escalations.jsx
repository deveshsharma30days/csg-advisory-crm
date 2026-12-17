import { useState } from 'react'
import { api } from '../api/client.js'
import { fmtDateTime } from '../lib/format.js'
import { ErrorBox, Field, Modal } from './ui.jsx'

// The red mark on a lead with at least one open escalation.
export const EscalatedMark = ({ lead }) => (lead.open_escalations > 0 ? <span className="esc-mark" title={`${lead.open_escalations} open escalation${lead.open_escalations > 1 ? 's' : ''}`}>Escalated</span> : null)

// Says that a lead needs attention, and why. Everyone can raise one.
export function EscalateModal({ lead, suggestAssign, onClose, onSaved }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const save = (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    api('POST', `/leads/${lead.id}/escalations`, { reason: reason.trim() }).then(onSaved).catch((err) => { setError(err); setBusy(false) })
  }
  return (
    <Modal title={`Escalate ${lead.company}`} onClose={onClose}>
      <form onSubmit={save}>
        {error && !error.fields && <ErrorBox error={error} />}
        {suggestAssign && !lead.assigned_to && (
          <p className="notice warn">Nobody is assigned to this lead, so no agent will be told about the escalation. Assign the lead first if an agent should handle it.</p>
        )}
        <Field label="Why does this lead need attention? *" name="reason" fields={error?.fields} hint={lead.assignee_name ? `${lead.assignee_name}, the admins and you can read this.` : 'The admins and you can read this.'}>
          <textarea rows={4} maxLength={5000} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <div className="modal-foot inline">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-danger" disabled={!reason.trim() || busy}>Escalate</button>
        </div>
      </form>
    </Modal>
  )
}

export function ResolveModal({ escalation, onClose, onSaved }) {
  const [text, setText] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const save = (e) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    api('POST', `/escalations/${escalation.id}/resolve`, { resolution: text.trim() })
      .then(onSaved)
      .catch((err) => {
        // Someone else resolved it first: show the fresh list.
        if (err.code === 'already_resolved') return onSaved()
        setError(err)
        setBusy(false)
      })
  }
  return (
    <Modal title="Resolve the escalation" onClose={onClose}>
      <form onSubmit={save}>
        {error && !error.fields && <ErrorBox error={error} />}
        <p className="muted gap-b">{escalation.lead_name}: “{escalation.reason}”</p>
        <Field label="What was done? *" name="resolution" fields={error?.fields} hint="It cannot be reopened afterwards. Raise a new one if needed.">
          <textarea rows={4} maxLength={5000} autoFocus value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <div className="modal-foot inline">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!text.trim() || busy}>Resolve</button>
        </div>
      </form>
    </Modal>
  )
}

// One escalation with its reason, who raised it, and how it ended.
export function EscalationItem({ e, onResolve }) {
  const open = !e.resolved_at
  return (
    <li className={`esc ${open ? 'open' : ''}`}>
      <div className="esc-top">
        <span className={`esc-state ${open ? 'open' : ''}`}>{open ? 'Open' : 'Resolved'}</span>
        <span className="muted small">Raised by {e.raiser_name} · {fmtDateTime(e.created_at)}</span>
        {open && <button className="btn btn-sm" onClick={() => onResolve(e)}>Resolve</button>}
      </div>
      <p className="esc-text">{e.reason}</p>
      {!open && <p className="esc-done"><strong>Resolved by {e.resolver_name} · {fmtDateTime(e.resolved_at)}:</strong> {e.resolution}</p>}
    </li>
  )
}
