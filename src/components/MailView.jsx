import { useState } from 'react'
import { api, apiBlob, saveBlob } from '../api/client.js'
import { arr, fmtDateTime } from '../lib/format.js'
import { Modal, useLoad } from './ui.jsx'

// Saves the PDF that went with an email. The server keeps it; there is no link
// to it, so it is fetched with the signed-in user's token and saved as a file.
export function PdfButton({ email, className = 'btn btn-sm' }) {
  const [state, setState] = useState('')
  if (!email.file_name) return null
  const get = () => {
    setState('busy')
    apiBlob(`/emails/${email.id}/pdf`).then((b) => { saveBlob(b, email.file_name); setState('') }, (e) => setState(e.message || 'The PDF could not be fetched'))
  }
  return (
    <>
      <button className={className} disabled={state === 'busy'} onClick={get} title={email.file_name}>{state === 'busy' ? 'Fetching…' : 'PDF'}</button>
      {state && state !== 'busy' && <div className="field-error">{state}</div>}
    </>
  )
}

// Reads an email again, as the client received it, from the CRM's own record.
export default function MailView({ email, onClose }) {
  const content = useLoad(() => api('GET', `/emails/${email.id}/content`), [email.id])
  const c = content.data
  const e = c || email
  return (
    <Modal wide title={e.subject} onClose={onClose}>
      <dl className="facts gap-b">
        <div><dt>To</dt><dd>{arr(e.to).join(', ')}</dd></div>
        {arr(e.cc).length > 0 && <div><dt>Cc</dt><dd>{arr(e.cc).join(', ')}</dd></div>}
        <div><dt>By</dt><dd>{e.creator_name || email.creator_name}</dd></div>
        <div><dt>{e.sent_at ? 'Sent' : 'Prepared'}</dt><dd>{fmtDateTime(e.sent_at || e.created_at)}</dd></div>
      </dl>
      {e.file_name && <p className="gap-b"><PdfButton email={e} className="btn btn-sm" /> <span className="muted small">{e.file_name}, the PDF that was attached</span></p>}
      {!c && !content.error && <p className="muted">Loading…</p>}
      {content.error && <p className="notice warn">{content.error.status === 404 ? 'The CRM has no copy of this email’s content. It was prepared before the server started keeping copies.' : content.error.message}</p>}
      {/* sandbox="": nothing in the stored email can run or reach the CRM */}
      {c?.html && <iframe className="mail-frame" title="The email" sandbox="" srcDoc={c.html} />}
    </Modal>
  )
}
