import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../api/client.js'
import { fmtDateTime } from '../lib/format.js'
import TaskModal from './TaskModal.jsx'
import { Avatar, Empty } from './ui.jsx'

// A list of tasks with a tick box to complete or reopen each one.
export default function TaskList({ tasks, onChanged, showLead = true, empty = 'No tasks.' }) {
  const [edit, setEdit] = useState(null)
  if (!tasks.length) return <Empty>{empty}</Empty>
  const toggle = (t) => api('PATCH', `/tasks/${t.id}`, { completed: !t.completed_at }).then(onChanged)
  const now = new Date().toISOString()
  return (
    <>
    <ul className="task-list">
      {tasks.map((t) => {
        const overdue = !t.completed_at && t.due_at < now
        return (
          <li key={t.id} className={t.completed_at ? 'done' : ''}>
            <input type="checkbox" checked={!!t.completed_at} onChange={() => toggle(t)} aria-label={`Done: ${t.title}`} />
            <div className="task-main">
              <strong>{t.title}</strong>
              <span className="muted small">
                {showLead && <><Link to={`/leads/${t.lead_id}`}>{t.lead_name}</Link> · </>}
                <span className={overdue ? 'overdue' : ''}>{overdue ? 'Overdue, was due ' : 'Due '}{fmtDateTime(t.due_at)}</span>
              </span>
            </div>
            <button className="btn btn-sm" onClick={() => setEdit(t)}>Edit</button>
            <Avatar name={t.assignee_name} />
          </li>
        )
      })}
    </ul>
    {edit && <TaskModal task={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); onChanged() }} />}
    </>
  )
}
