import { useState } from 'react'
import { api } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { ErrorBox, Field, Modal, useLoad } from './ui.jsx'

// <input type="datetime-local"> wants local time without a zone.
const toLocal = (d) => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)

// Adds a task to a lead, or edits one when `task` is given.
export default function TaskModal({ leadId, task, title = '', onClose, onSaved }) {
  const { user } = useAuth()
  const users = useLoad(() => api('GET', '/users'), [])
  const tomorrow = new Date(Date.now() + 86400000)
  tomorrow.setHours(10, 0, 0, 0)
  const [form, setForm] = useState(
    task ? { title: task.title, due: toLocal(new Date(task.due_at)), assigned_to: task.assigned_to } : { title, due: toLocal(tomorrow), assigned_to: user.id },
  )
  const [error, setError] = useState(null)

  const save = (e) => {
    e.preventDefault()
    const due_at = form.due ? new Date(form.due).toISOString() : ''
    let call
    if (task) {
      // Only what changed is sent.
      const patch = {}
      if (form.title.trim() !== task.title) patch.title = form.title.trim()
      if (due_at && new Date(due_at).getTime() !== new Date(task.due_at).getTime()) patch.due_at = due_at
      if (form.assigned_to !== task.assigned_to) patch.assigned_to = form.assigned_to
      call = Object.keys(patch).length ? api('PATCH', `/tasks/${task.id}`, patch) : Promise.resolve(task)
    } else {
      call = api('POST', `/leads/${leadId}/tasks`, { title: form.title.trim(), due_at, assigned_to: form.assigned_to })
    }
    call.then(onSaved).catch(setError)
  }

  return (
    <Modal title={task ? 'Edit task' : 'Add a task'} onClose={onClose}>
      <form onSubmit={save}>
        {error && !error.fields && <ErrorBox error={error} />}
        <Field label="What needs doing? *" name="title" fields={error?.fields}>
          <input autoFocus maxLength={300} placeholder="Call back" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
        </Field>
        <Field label="Due *" name="due_at" fields={error?.fields}>
          <input type="datetime-local" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} />
        </Field>
        <Field label="For" name="assigned_to" fields={error?.fields}>
          <select value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })}>
            {(users.data?.data || []).filter((u) => u.active || u.id === form.assigned_to).map((u) => (
              <option key={u.id} value={u.id}>{u.name}{u.id === user.id ? ' (me)' : ''}</option>
            ))}
          </select>
        </Field>
        <div className="modal-foot inline">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={!form.title.trim()}>{task ? 'Save' : 'Add task'}</button>
        </div>
      </form>
    </Modal>
  )
}
