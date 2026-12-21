import { Link } from 'react-router-dom'
import { api, isMock } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import TaskList from '../components/TaskList.jsx'
import { Avatar, Empty, ErrorBox, SampleChip, Stage, Tag, useLoad } from '../components/ui.jsx'
import { fmtDate, label } from '../lib/format.js'

export default function Dashboard() {
  const { user, stages } = useAuth()
  const STAGES = stages.map((s) => s.value)
  const { data, error, reload } = useLoad(async () => {
    const [counts, tasks, mine, latest] = await Promise.all([
      Promise.all(STAGES.map((s) => api('GET', `/leads?stage=${s}&limit=1`).then((r) => r.total))),
      api('GET', '/tasks?assigned_to=me&status=open&limit=8'),
      api('GET', '/leads?assigned_to=me&stage=new&limit=6'),
      api('GET', '/leads?limit=6'),
    ])
    return { counts: Object.fromEntries(STAGES.map((s, i) => [s, counts[i]])), tasks, mine, latest }
  }, [STAGES.join()])

  if (error && !data) return <ErrorBox error={error} />
  if (!data) return <p className="muted">Loading…</p>
  const total = STAGES.reduce((s, k) => s + data.counts[k], 0)
  const n = (v) => data.counts[v] ?? 0
  const open = total - n('won') - n('lost')

  return (
    <>
      <header className="page-head">
        <div>
          <h1>My day {isMock && <SampleChip />}</h1>
          <p className="crumbs">Hello {user.name.split(' ')[0]}. Here is what needs you today.</p>
        </div>
        <div className="head-actions">
          <Link to="/import" className="btn">Import from Excel</Link>
          <Link to="/leads/new" className="btn btn-primary">Add a lead</Link>
        </div>
      </header>

      <section className="tiles">
        <Link to="/leads?view=table" className="tile"><span>Total leads in</span><strong>{total}</strong><small>{open} still open</small></Link>
        <Link to="/leads?view=table&stage=new" className="tile"><span>New, not yet contacted</span><strong>{n('new')}</strong><small>{data.mine.total} assigned to you</small></Link>
        <Link to="/leads?view=table&stage=quoted" className="tile"><span>Quoted, waiting for the client</span><strong>{n('quoted')}</strong></Link>
        <Link to="/leads?view=table&stage=won" className="tile"><span>Won</span><strong>{n('won')}</strong><small>{n('lost')} lost</small></Link>
      </section>

      <section className="card">
        <h2>Leads by status</h2>
        <div className="stack" aria-hidden="true">
          {STAGES.filter((s) => data.counts[s] > 0).map((s) => (
            <span key={s} style={{ flex: data.counts[s], background: stages.find((x) => x.value === s).color }} />
          ))}
        </div>
        <div className="stage-rows">
          {STAGES.map((s) => (
            <Link to={`/leads?view=table&stage=${s}`} className="stage-row" key={s}>
              <Stage stage={s} />
              <strong>{data.counts[s]}</strong>
              <span className="muted">{total ? Math.round((data.counts[s] / total) * 100) : 0}%</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="two-col">
        <section className="card">
          <div className="card-head"><h2>My open tasks</h2><Link to="/tasks" className="small">All tasks ({data.tasks.total})</Link></div>
          <TaskList tasks={data.tasks.data} onChanged={reload} empty="Nothing due. Add a task from a lead." />
        </section>
        <section className="card">
          <div className="card-head"><h2>My new leads</h2><Link to="/leads?view=table&assigned_to=me&stage=new" className="small">All ({data.mine.total})</Link></div>
          {data.mine.data.length === 0 && <Empty>No new leads are assigned to you.</Empty>}
          <ul className="mini-list">
            {data.mine.data.map((l) => (
              <li key={l.id}>
                <Link to={`/leads/${l.id}`}><strong>{l.company}</strong></Link>
                <span className="muted small">{l.contacts[0]?.name} · {l.city || l.state || '—'}</span>
                <Tag value={l.entity_type} />
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="card flush">
        <div className="card-head"><h2>Latest leads</h2><Link to="/leads?view=table" className="small">View all {total}</Link></div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Company</th><th>Main contact</th><th>Source</th><th>Added</th><th>Assigned to</th><th>Stage</th></tr></thead>
            <tbody>
              {data.latest.data.map((l) => (
                <tr key={l.id}>
                  <td><Link to={`/leads/${l.id}`}><strong>{l.company}</strong></Link></td>
                  <td>{l.contacts[0]?.name}</td>
                  <td>{label(l.source)}</td>
                  <td>{fmtDate(l.created_at)}</td>
                  <td><span className="who-cell"><Avatar name={l.assignee_name} size={22} />{l.assignee_name || 'Nobody'}</span></td>
                  <td><Stage stage={l.stage} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
