import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { api, canSwitchMode, isMock, leaveDemo } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { QUOTE_STATUSES, label } from '../lib/format.js'
import { Avatar, StageDot } from './ui.jsx'

const I = ({ d }) => (
  <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d.split('|').map((p, i) => <path key={i} d={p} />)}
  </svg>
)
const ICONS = {
  home: 'M4 4h6v8H4z|M14 4h6v5h-6z|M14 13h6v7h-6z|M4 16h6v4H4z',
  leads: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2|M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z|M22 21v-2a4 4 0 0 0-3-3.87|M16 3.13a4 4 0 0 1 0 7.75',
  quotes: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z|M14 2v6h6|M8 13h8|M8 17h5',
  tasks: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z|m8.5 12 2.5 2.5 4.5-5',
  import: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4|M17 8l-5-5-5 5|M12 3v12',
  mail: 'M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z|m3 7 9 6 9-6',
  admin: 'M4 6h10|M18 6h2|M4 12h4|M12 12h8|M4 18h12|M16 4v4|M10 10v4|M18 16v4',
  alert: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z|M12 9v4|M12 17h.01',
  news: 'M4 4h13v16H6a2 2 0 0 1-2-2z|M17 9h3v9a2 2 0 0 1-2 2|M8 8h5|M8 12h5|M8 16h5',
  due: 'M5 5h14v15H5z|M5 10h14|M9 3v4|M15 3v4|M12 13v3l2 1',
  out: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4|m16 17 5-5-5-5|M21 12H9',
  reply: 'M9 17l-6-5 6-5|M3 12h11a6 6 0 0 1 6 6v1',
}

const total = (path) => api('GET', path).then((r) => r.total).catch(() => null)

export default function Layout() {
  const { user, isAdmin, roleName, stages, logout } = useAuth()
  const [bump, setBump] = useState(0)
  useEffect(() => {
    const on = () => setBump((n) => n + 1)
    window.addEventListener('crm:leads-changed', on)
    return () => window.removeEventListener('crm:leads-changed', on)
  }, [])
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  const [counts, setCounts] = useState({})
  const [q, setQ] = useState('')
  const [menu, setMenu] = useState(false) // the sidebar as a drawer, on phones
  useEffect(() => setMenu(false), [pathname, search])

  // Counts for the sidebar. Refreshed when the page changes or a lead's status is saved.
  useEffect(() => {
    let live = true
    Promise.all([
      ...stages.map((s) => total(`/leads?stage=${s.value}&limit=1`)),
      total('/leads?assigned_to=me&stage=new&limit=1'),
      total('/tasks?assigned_to=me&status=open&limit=1'),
      total('/tasks?assigned_to=me&status=overdue&limit=1'),
      total('/quotations?status=draft&limit=1'),
      total('/quotations?status=ready&limit=1'),
    ]).then((r) => {
      if (!live) return
      const c = {}
      stages.forEach((s, i) => (c[s.value] = r[i]))
      const [myNew, myTasks, overdue, draft, ready] = r.slice(stages.length)
      Object.assign(c, { myNew, myTasks, overdue, draft, ready })
      setCounts(c)
    })
    return () => (live = false)
  }, [pathname, bump, stages])

  // Open escalations: for an agent those on their leads, for admins all.
  // The server does not push, so ask on each page, on focus and every minute.
  const [escalated, setEscalated] = useState(null)
  useEffect(() => {
    let live = true
    const ask = () => total(`/escalations?status=open${isAdmin ? '' : '&assigned_to=me'}&limit=1`).then((n) => live && setEscalated(n))
    ask()
    const timer = setInterval(ask, 60000)
    window.addEventListener('focus', ask)
    return () => { live = false; clearInterval(timer); window.removeEventListener('focus', ask) }
  }, [isAdmin, pathname])

  // Unread client replies for the badge. Like escalations, the server does not
  // push, so poll on each page, on focus and every 30 seconds.
  const [unreadReplies, setUnreadReplies] = useState(null)
  useEffect(() => {
    let live = true
    const ask = () => total('/replies?unread=true&assigned_to=me&limit=1').then((n) => live && setUnreadReplies(n))
    ask()
    const timer = setInterval(ask, 30000)
    window.addEventListener('focus', ask)
    return () => { live = false; clearInterval(timer); window.removeEventListener('focus', ask) }
  }, [pathname])

  const rail = [
    ['/', 'home', 'My day'],
    ['/leads', 'leads', 'Leads'],
    ['/quotations', 'quotes', 'Quotations'],
    ['/newsletters', 'news', 'Newsletters'],
    ['/tasks', 'tasks', 'Tasks'],
    ['/due-dates', 'due', 'Due dates'],
    ['/escalations', 'alert', 'Escalations'],
    ['/replies', 'reply', 'Client replies'],
    ['/import', 'import', 'Import from Excel'],
    ['/outlook', 'mail', 'My Outlook'],
    ...(isAdmin ? [['/admin/users', 'admin', 'Admin']] : []),
  ]
  const here = pathname + search
  const Item = ({ to, children, count, alert }) => (
    <NavLink to={to} className={() => `side-item ${here === to ? 'on' : ''}`}>
      {children}
      {count > 0 && <span className={`badge ${alert ? 'alert' : ''}`}>{count}</span>}
    </NavLink>
  )

  return (
    <div className="app">
      <nav className="rail" aria-label="Main">
        <div className="rail-logo" title="CSG Advisory CRM">C</div>
        {rail.map(([to, icon, text]) => (
          <NavLink key={to} to={to} end={to === '/'} className={`rail-link ${['/escalations', '/replies', '/import', '/outlook', '/admin/users', '/due-dates'].includes(to) ? 'm-hide' : ''}`} title={text} aria-label={text}>
            <I d={ICONS[icon]} />
            {to === '/tasks' && counts.overdue > 0 && <span className="rail-badge">{counts.overdue}</span>}
            {to === '/escalations' && escalated > 0 && <span className="rail-badge">{escalated}</span>}
            {to === '/replies' && unreadReplies > 0 && <span className="rail-badge">{unreadReplies}</span>}
          </NavLink>
        ))}
        <button className={`rail-link m-only ${menu ? 'active' : ''}`} onClick={() => setMenu(!menu)} aria-label="Menu" aria-expanded={menu}><I d="M4 7h16|M4 12h16|M4 17h16" /></button>
        <div className="rail-end">
          <Avatar name={user.name} size={30} />
          <button className="rail-link" onClick={logout} title="Sign out" aria-label="Sign out"><I d={ICONS.out} /></button>
        </div>
      </nav>

      <aside className={`side ${menu ? 'open' : ''}`}>
        <form className="side-search" onSubmit={(e) => { e.preventDefault(); navigate(`/leads?view=table&q=${encodeURIComponent(q)}`) }}>
          <input type="search" placeholder="Search leads…" aria-label="Search leads" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>

        <div className="side-label">My work</div>
        <Item to="/leads?view=table&assigned_to=me&stage=new" count={counts.myNew}><span className="shape star" />My new leads</Item>
        <Item to="/tasks" count={counts.myTasks} alert={counts.overdue > 0}><span className="shape ring" />My open tasks</Item>
        <Item to="/escalations" count={escalated} alert><span className="shape bang" />Escalations</Item>
        <Item to="/replies" count={unreadReplies} alert><span className="shape ring" />Client replies</Item>
        <Item to="/leads?view=table&assigned_to=none" ><span className="shape tri" />Not assigned</Item>
        <Item to="/due-dates"><span className="shape ring" />Filing due dates</Item>

        <div className="side-label">Leads by status</div>
        <Item to="/leads">All leads</Item>
        {stages.map((s) => (
          <Item key={s.value} to={`/leads?view=table&stage=${s.value}`} count={counts[s.value]}><StageDot stage={s.value} />{s.label}</Item>
        ))}

        <div className="side-label">Quotations</div>
        <Item to="/quotations?status=draft" count={counts.draft}><span className="shape sq" />Drafts</Item>
        <Item to="/quotations?status=ready" count={counts.ready} alert><span className="shape sq o" />Waiting to be sent</Item>
        {QUOTE_STATUSES.slice(2, 5).map((s) => (
          <Item key={s} to={`/quotations?status=${s}`}><span className="shape sq g" />{label(s)}</Item>
        ))}

        <div className="side-label">Newsletters</div>
        <Item to="/newsletters">All newsletters</Item>
        <Item to="/newsletters?status=draft"><span className="shape sq" />Drafts</Item>
        <Item to="/newsletters?status=sent"><span className="shape sq g" />Sent</Item>

        {isAdmin && (
          <>
            <div className="side-label">Admin</div>
            <Item to="/admin/users">Users</Item>
            <Item to="/admin/defaults">Quotation defaults</Item>
            <Item to="/admin/settings">Quotation settings</Item>
            <Item to="/admin/emails">Email log</Item>
          </>
        )}

        <div className="m-only-block">
          <div className="side-label">More</div>
          <Item to="/import">Import from Excel</Item>
          <Item to="/outlook">My Outlook</Item>
          <button className="side-item" onClick={logout}>Sign out</button>
        </div>
        <NavLink to="/leads/new" className="side-add">+ New lead</NavLink>
        <div className="side-user">
          {isMock && canSwitchMode && (
            <span className="demo-note">Demo data · <button className="link" onClick={leaveDemo}>Leave the demo</button></span>
          )}
          <strong>{user.name}</strong>
          <span>{user.email}</span>
          <span className="muted">{roleName(user.role)} · <NavLink to="/change-password">Change password</NavLink></span>
        </div>
      </aside>

      <main className="main">
        <Outlet />
      </main>
    </div>
  )
}
