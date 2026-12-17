import { useSearchParams } from 'react-router-dom'
import { api, qs } from '../api/client.js'
import TaskList from '../components/TaskList.jsx'
import { ErrorBox, Pager, Tabs, useLoad } from '../components/ui.jsx'

export default function Tasks() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') || 'open'
  const who = params.get('who') || 'me'
  const offset = Number(params.get('offset')) || 0
  const set = (patch) => setParams({ status, who, ...patch })
  const { data, error, reload } = useLoad(
    () => api('GET', '/tasks' + qs({ status, assigned_to: who === 'me' ? 'me' : '', limit: 25, offset })),
    [status, who, offset],
  )

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Tasks</h1>
          <p className="crumbs">Follow-ups on leads, soonest due first. Add a task from a lead's page.</p>
        </div>
        <div className="seg">
          <button className={who === 'me' ? 'on' : ''} onClick={() => set({ who: 'me' })}>Mine</button>
          <button className={who === 'all' ? 'on' : ''} onClick={() => set({ who: 'all' })}>Everyone's</button>
        </div>
      </header>
      <Tabs tabs={[['open', 'Open'], ['overdue', 'Overdue'], ['completed', 'Completed']]} value={status} onChange={(s) => set({ status: s })} />
      <ErrorBox error={error} />
      {data && (
        <section className="card">
          <TaskList tasks={data.data} onChanged={reload} empty="No tasks here." />
          <Pager {...data} onChange={(o) => set({ offset: o })} />
        </section>
      )}
    </>
  )
}
