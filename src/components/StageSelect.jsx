import { useState } from 'react'
import { api } from '../api/client.js'
import { STAGES, label } from '../lib/format.js'
import { ErrorBox, FieldError, Modal } from './ui.jsx'

// Asks for the reason when a lead is moved to "lost", then saves the stage.
export function useStageChange(onSaved) {
  const [ask, setAsk] = useState(null) // the lead waiting for a lost reason
  const [reason, setReason] = useState('')
  const [error, setError] = useState(null)

  const save = (lead, stage, lost_reason) =>
    api('PUT', `/leads/${lead.id}/stage`, stage === 'lost' ? { stage, lost_reason } : { stage }).then((l) => {
      setAsk(null)
      setReason('')
      onSaved(l)
    })

  const change = (lead, stage) => {
    if (stage === lead.stage) return
    setError(null)
    if (stage === 'lost') return setAsk(lead)
    save(lead, stage).catch((e) => onSaved(null, stage === 'ringing' && (e.fields?.stage || e.status === 400) ? { message: 'The server does not know the “Ringing” stage yet. The backend team has to add it.' } : e))
  }

  const dialog = ask && (
    <Modal
      title={`Mark ${ask.company} as lost`}
      onClose={() => setAsk(null)}
      footer={
        <>
          <button className="btn" onClick={() => setAsk(null)}>Cancel</button>
          <button className="btn btn-primary" disabled={!reason.trim()} onClick={() => save(ask, 'lost', reason.trim()).catch(setError)}>
            Mark as lost
          </button>
        </>
      }
    >
      {error && !error.fields && <ErrorBox error={error} />}
      <label className="field">
        <span>Why was it lost?</span>
        <textarea rows="3" maxLength={500} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
        <FieldError fields={error?.fields} name="lost_reason" />
      </label>
    </Modal>
  )
  return { change, dialog }
}

export default function StageSelect({ lead, onSaved }) {
  const { change, dialog } = useStageChange(onSaved)
  return (
    <>
      <select className="input" aria-label="Stage" value={lead.stage} onChange={(e) => change(lead, e.target.value)}>
        {STAGES.map((s) => (
          <option key={s} value={s}>{label(s)}</option>
        ))}
      </select>
      {dialog}
    </>
  )
}
