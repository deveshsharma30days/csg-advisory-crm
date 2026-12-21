import { useState } from 'react'
import { api } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { leadsChanged, stageLabel, stageOf } from '../lib/format.js'
import { ErrorBox, FieldError, Modal } from './ui.jsx'

// Saves a lead's status. A status that needs a reason (the server says which)
// asks for it first; cancelling keeps the old status.
export function useStageChange(onSaved) {
  const [ask, setAsk] = useState(null) // { lead, stage } waiting for a reason
  const [reason, setReason] = useState('')
  const [error, setError] = useState(null)

  const save = (lead, stage, lost_reason) =>
    api('PUT', `/leads/${lead.id}/stage`, lost_reason ? { stage, lost_reason } : { stage }).then((l) => {
      setAsk(null)
      setReason('')
      leadsChanged()
      onSaved(l)
    })

  const change = (lead, stage) => {
    if (stage === lead.stage) return
    setError(null)
    if (stageOf(stage)?.needs_reason) return setAsk({ lead, stage })
    save(lead, stage).catch((e) => onSaved(null, e))
  }
  const cancel = () => { setAsk(null); setReason(''); setError(null) }

  const dialog = ask && (
    <Modal
      title={`Move ${ask.lead.company} to ${stageLabel(ask.stage)}`}
      onClose={cancel}
      footer={
        <>
          <button className="btn" onClick={cancel}>Cancel</button>
          <button className="btn btn-primary" disabled={!reason.trim()} onClick={() => save(ask.lead, ask.stage, reason.trim()).catch(setError)}>
            Move to {stageLabel(ask.stage)}
          </button>
        </>
      }
    >
      {error && !error.fields && <ErrorBox error={error} />}
      <label className="field">
        <span>Reason</span>
        <textarea rows="3" maxLength={500} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
        <FieldError fields={error?.fields} name="lost_reason" />
      </label>
    </Modal>
  )
  return { change, dialog }
}

export default function StageSelect({ lead, onSaved }) {
  const { stages } = useAuth()
  const { change, dialog } = useStageChange(onSaved)
  return (
    <>
      <select className="input" aria-label="Status" title={stageOf(lead.stage)?.description} value={lead.stage} onChange={(e) => change(lead, e.target.value)}>
        {!stageOf(lead.stage) && <option value={lead.stage}>{lead.stage}</option>}
        {stages.map((s) => (
          <option key={s.value} value={s.value} title={s.description}>{s.label}</option>
        ))}
      </select>
      {dialog}
    </>
  )
}
