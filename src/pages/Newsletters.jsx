import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Empty, ErrorBox, Modal, Pager, Tabs, Tag, useLoad } from '../components/ui.jsx'
import { fmtDate, fmtDateTime } from '../lib/format.js'
import { createNewsletter, listNewsletters } from '../lib/newslettersApi.js'
import { NEWS_TEMPLATES, newsPage, renderNewsletter, startForm } from '../news/render.js'

export const newsCtx = (s = {}) => ({ company: { name: s.company_name || 'CSG Advisory', address: s.address || '', website: s.website || '', email: s.email || '', phone: s.phone || '' } })

export default function Newsletters() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const [startError, setStartError] = useState(null)
  const status = params.get('status') || ''
  const offset = Number(params.get('offset')) || 0
  const [picking, setPicking] = useState(false)
  const { data, error } = useLoad(() => listNewsletters({ status, limit: 25, offset }), [status, offset])
  const settings = useLoad(() => api('GET', '/quotation-settings'), [])
  const start = (template) => createNewsletter({ template }, newsCtx(settings.data)).then((n) => navigate(`/newsletters/${n.id}`)).catch((e) => { setPicking(false); setStartError(e) })

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Newsletters</h1>
          <p className="crumbs">One email for many clients: pick a template, change the wording, choose who gets it.</p>
        </div>
        {isAdmin && <button className="btn btn-primary" onClick={() => setPicking(true)}>+ New newsletter</button>}
      </header>
      {!isAdmin && <p className="notice">You can read the newsletters here. Only an admin can write, change or send one.</p>}
      <ErrorBox error={startError} />
      <Tabs tabs={[['', 'All'], ['draft', 'Drafts'], ['sent', 'Sent']]} value={status} onChange={(s) => setParams(s ? { status: s } : {})} />
      <ErrorBox error={error} />
      {data && (
        <section className="card flush">
          <div className="table-wrap">
            <table>
              <thead><tr><th>Subject</th><th>Status</th><th>Written by</th><th>Last changed</th><th>Sent</th><th>Sent by</th></tr></thead>
              <tbody>
                {data.data.map((n) => (
                  <tr key={n.id} className="row-link" tabIndex={0} onClick={() => navigate(`/newsletters/${n.id}`)} onKeyDown={(e) => e.key === 'Enter' && navigate(`/newsletters/${n.id}`)}>
                    <td><strong>{n.subject || 'No subject yet'}</strong></td>
                    <td><Tag value={n.status} /></td>
                    <td>{n.creator_name || '—'}</td>
                    <td>{fmtDate(n.updated_at)}</td>
                    <td>{n.sent_at ? fmtDateTime(n.sent_at) : '—'}</td>
                    <td>{n.sender_name || '—'}</td>
                  </tr>
                ))}
                {data.data.length === 0 && <tr><td colSpan="6"><Empty>{isAdmin ? 'No newsletters here. Press “New newsletter” to start one from a template.' : 'No newsletters here yet.'}</Empty></td></tr>}
              </tbody>
            </table>
          </div>
          <Pager {...data} onChange={(o) => setParams({ ...(status ? { status } : {}), ...(o ? { offset: o } : {}) })} />
        </section>
      )}
      {picking && <NewsTemplatePicker ctx={newsCtx(settings.data)} onPick={start} onClose={() => setPicking(false)} />}
    </>
  )
}

// Every template drawn with its starter wording, or with the newsletter's own.
export function NewsTemplatePicker({ ctx, form, onPick, onClose }) {
  const current = form?.tpl
  const [pick, setPick] = useState(current || 'digest')
  const shots = useMemo(() => Object.fromEntries(Object.keys(NEWS_TEMPLATES).map((k) => {
    const f = form ? { ...form, tpl: k } : startForm(k)
    return [k, newsPage(renderNewsletter(f, ctx), NEWS_TEMPLATES[k].name)]
  })), [form, ctx])
  return (
    <Modal wide title="Choose a newsletter template" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={() => onPick(pick)}>{form ? (pick === current ? 'Keep this template' : `Use ${NEWS_TEMPLATES[pick].name}`) : `Start with ${NEWS_TEMPLATES[pick].name}`}</button></>}>
      <p className="muted gap-b">{form ? 'Each sample is your own newsletter in that layout. Nothing you typed is lost when you switch.' : 'Each template comes with sample wording that you replace with your own.'}</p>
      <div className="tpl-grid four">
        {Object.entries(NEWS_TEMPLATES).map(([key, t]) => (
          <button type="button" key={key} className={`tpl-card ${pick === key ? 'on' : ''}`} onClick={() => setPick(key)} onDoubleClick={() => onPick(key)} aria-pressed={pick === key}>
            <span className="tpl-shot"><iframe title={`${t.name} sample`} sandbox="" tabIndex={-1} srcDoc={shots[key]} /></span>
            <strong>{t.name}{key === current && <em> · in use</em>}</strong>
            <span className="muted small">{t.about}</span>
          </button>
        ))}
      </div>
    </Modal>
  )
}
