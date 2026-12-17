import { useState } from 'react'
import { api } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { fmtDateTime } from '../lib/format.js'
import { Empty, ErrorBox, useLoad } from './ui.jsx'

// Notes of one lead, shown like a conversation, with a box to add one.
// Notes are plain text: React escapes them, so typed HTML stays text.
export default function Notes({ leadId, onAdded }) {
  const { user } = useAuth()
  const { data, error, reload } = useLoad(() => api('GET', `/leads/${leadId}/notes?limit=100`), [leadId])
  const [body, setBody] = useState('')
  const [sendError, setSendError] = useState(null)

  const add = async (e) => {
    e.preventDefault()
    if (!body.trim()) return
    try {
      await api('POST', `/leads/${leadId}/notes`, { body: body.trim() })
      setBody('')
      setSendError(null)
      reload()
      onAdded?.()
    } catch (err) {
      setSendError(err.fields?.body ? { message: `Note ${err.fields.body}` } : err)
    }
  }

  return (
    <div className="notes">
      <ErrorBox error={error || sendError} />
      <div className="bubbles">
        {data?.data.length === 0 && <Empty>No notes yet.</Empty>}
        {data && data.total > data.data.length && <Empty>Showing the latest {data.data.length} of {data.total} notes.</Empty>}
        {data && [...data.data].reverse().map((n) => (
          <div key={n.id} className={`bubble ${n.author_id === user.id ? 'mine' : ''}`}>
            <p>{n.body}</p>
            <span>{n.author_name} · {fmtDateTime(n.created_at)}</span>
          </div>
        ))}
      </div>
      <form className="composer" onSubmit={add}>
        <input placeholder="Write a note…" aria-label="Write a note" maxLength={10000} value={body} onChange={(e) => setBody(e.target.value)} />
        <button className="btn btn-primary btn-sm" disabled={!body.trim()}>Add</button>
      </form>
    </div>
  )
}
