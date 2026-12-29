import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, saveBlob } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { ErrorBox, Field, Modal, Tag } from '../components/ui.jsx'
import { fmtDateTime } from '../lib/format.js'
import { addresses, createNewsletter, deleteNewsletter, findRecipients, getNewsletter, markNewsletterSent, saveNewsletter } from '../lib/newslettersApi.js'
import { NEWS_LOOKS, NEWS_TEMPLATES, newsEml, newsPage, newsSubject, newsTemplateOf, newsText, renderNewsletter } from '../news/render.js'
import { copyRich } from '../quote/render.js'
import { NewsTemplatePicker, newsCtx } from './Newsletters.jsx'

// Exchange Online refuses one email to more than 500 people.
const MAX_PER_EMAIL = 450

export default function NewsletterEditor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const [n, setN] = useState(null)
  const [form, setForm] = useState(null)
  const [settings, setSettings] = useState(null)
  const [error, setError] = useState(null)
  const [modal, setModal] = useState('')
  const [toast, setToast] = useState('')
  const say = (text) => { setToast(text); clearTimeout(say.t); say.t = setTimeout(() => setToast(''), 5000) }

  useEffect(() => {
    setN(null); setForm(null); setError(null)
    getNewsletter(id).then((x) => { setN(x); setForm(x.content) }).catch(setError)
    api('GET', '/quotation-settings').then(setSettings).catch(() => setSettings({}))
  }, [id])

  const ctx = useMemo(() => newsCtx(settings || {}), [settings])
  const dirty = n && form && JSON.stringify(form) !== JSON.stringify(n.content)
  const sent = n?.status === 'sent'
  // Agents may read; only admins write, send or delete. A sent one is read-only for everyone.
  const locked = sent || !isAdmin
  const page = useMemo(() => (form ? newsPage(renderNewsletter(form, ctx), newsSubject(form)) : ''), [form, ctx])

  // Leaving with unsaved wording asks first.
  useEffect(() => {
    if (!dirty || !isAdmin) return
    const ask = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [dirty, isAdmin])

  if (error) return <><ErrorBox error={error} /><p><Link to="/newsletters">Back to newsletters</Link></p></>
  if (!n || !form) return <p className="muted">Loading…</p>

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const setArticle = (i, k) => (e) => setForm({ ...form, articles: form.articles.map((a, j) => (j === i ? { ...a, [k]: e.target.value } : a)) })
  const save = () => {
    if (!newsSubject(form).trim()) return Promise.reject(new Error('Write a subject first. The server does not keep a newsletter without one.'))
    return dirty ? saveNewsletter(id, form, ctx).then((x) => { setN(x); return x }) : Promise.resolve(n)
  }
  // Someone else sent or removed it meanwhile: show it as it is now.
  const reload = () => getNewsletter(id).then((x) => { setN(x); setForm(x.content) }).catch(setError)
  const problem = (e) => {
    if (e.code === 'already_sent') { reload(); return 'This newsletter was already sent, so it can no longer be changed.' }
    if (e.code === 'forbidden') return 'Only an admin can do this.'
    if (e.code === 'too_large') return 'This newsletter is too large for the server (10 MB). Shorten it or use fewer pictures.'
    if (e.fields) return Object.entries(e.fields).map(([k, v]) => `${k[0].toUpperCase()}${k.slice(1)} ${v}`).join('. ') + '.'
    return e.message || 'That did not work. Try again.'
  }
  const run = (fn) => Promise.resolve().then(fn).catch((e) => say(problem(e)))
  const copy = () => copyRich(renderNewsletter(form, ctx, 'paste'), newsText(form, ctx)).then((ok) => say(ok ? 'Copied. Paste it into a new Outlook email.' : 'The browser did not allow the copy. Use the Outlook file instead.'))
  const fileName = (newsSubject(form).replace(/[^A-Za-z0-9._-]+/g, '_') || 'newsletter') + '.eml'
  const eml = (bcc = [], part = '') => saveBlob(newsEml(form, ctx, bcc), fileName.replace(/\.eml$/, `${part}.eml`))
  const again = () => createNewsletter({ template: form.tpl, content: form }, ctx).then((x) => navigate(`/newsletters/${x.id}`))
  const went = n.content?.sent
  const urlHint = (v) => (v && !/^https?:\/\//i.test(v.trim()) ? 'Start the link with https://' : undefined)

  return (
    <>
      <header className="page-head">
        <div>
          <Link className="back" to="/newsletters">← Newsletters</Link>
          <h1>{form.subject || 'Newsletter'} <Tag value={n.status} /></h1>
          <p className="crumbs">{NEWS_TEMPLATES[newsTemplateOf(form)].name}{sent ? ` · sent ${fmtDateTime(n.sent_at)} by ${n.sender_name || 'someone'}${went ? ` to ${went.recipients} (${went.audience})` : ''}` : !isAdmin ? ` · draft by ${n.creator_name || 'an admin'}` : dirty ? ' · changes not saved yet' : ' · saved'}</p>
        </div>
      </header>

      <div className="qbar">
        {sent ? (isAdmin && <button className="main" onClick={() => run(again)}>Use again as a new draft</button>) : isAdmin && (
          <>
            <button disabled={!dirty} onClick={() => run(() => save().then(() => say('Saved.')))}>Save</button>
            <button className="main" onClick={() => run(() => save().then(() => setModal('send')))}>Send…</button>
            <button onClick={() => setModal('tpl')}>Template</button>
          </>
        )}
        <button onClick={copy}>Copy for email</button>
        <button onClick={() => eml()}>Outlook file</button>
        {!locked && <button onClick={() => setModal('delete')}>Delete</button>}
      </div>

      <div className={`qgrid ${locked ? 'one' : ''}`}>
        {!locked && (
          <div className="qleft">
            <form className="qf" onSubmit={(e) => e.preventDefault()}>
              <details open>
                <summary>Subject and title</summary>
                <label>Subject of the email<input value={form.subject} maxLength={150} onChange={set('subject')} /></label>
                <label>Title in the newsletter<input value={form.title} maxLength={200} onChange={set('title')} /></label>
                <label>Name of the newsletter<input value={form.name || ''} placeholder="CSG Advisory Insights" maxLength={80} onChange={set('name')} /></label>
                <div className="row">
                  <label>Issue<input value={form.issue} placeholder="January 2027" maxLength={60} onChange={set('issue')} /></label>
                  <label>Colours<select value={form.look} onChange={set('look')}>{Object.entries(NEWS_LOOKS).map(([k, name]) => <option key={k} value={k}>{name}</option>)}</select></label>
                </div>
              </details>
              <details open={!!form.hero}>
                <summary>Cover picture</summary>
                <label>Link to the picture<input value={form.hero || ''} placeholder="https://" onChange={set('hero')} /></label>
                <label>What it shows, for readers whose mail hides pictures<input value={form.heroAlt || ''} maxLength={150} onChange={set('heroAlt')} /></label>
                <p className="hint">{urlHint(form.hero) || 'The picture must already be on the internet, such as on the CSG website: an email cannot carry a file from your computer yet. About 1280 pixels wide looks best.'}</p>
              </details>
              <details open>
                <summary>Opening</summary>
                <label>Greeting<input value={form.greet} maxLength={100} onChange={set('greet')} /></label>
                <label>Opening lines<textarea value={form.intro} onChange={set('intro')} /></label>
                <p className="hint">An empty line starts a new paragraph. **word** makes it bold.</p>
              </details>
              <details open={form.articles.length > 0}>
                <summary>News items ({form.articles.length})</summary>
                {form.articles.map((a, i) => (
                  <div key={i} className="news-item">
                    <label>Heading {i + 1}<input value={a.t} maxLength={200} onChange={setArticle(i, 't')} /></label>
                    <label>Text<textarea value={a.p} onChange={setArticle(i, 'p')} /></label>
                    <div className="row">
                      <label>Link label<input value={a.l} placeholder="Read more" maxLength={60} onChange={setArticle(i, 'l')} /></label>
                      <label>Link<input value={a.u} placeholder="https://" onChange={setArticle(i, 'u')} /></label>
                    </div>
                    <label>Picture link<input value={a.img || ''} placeholder="https://" onChange={setArticle(i, 'img')} /></label>
                    {(urlHint(a.u) || urlHint(a.img)) && <p className="hint">{urlHint(a.u) || urlHint(a.img)}</p>}
                    <button type="button" className="btn btn-sm" onClick={() => setForm({ ...form, articles: form.articles.filter((_, j) => j !== i) })}>Remove this item</button>
                  </div>
                ))}
                <button type="button" className="btn" disabled={form.articles.length >= 12} onClick={() => setForm({ ...form, articles: [...form.articles, { t: '', p: '', l: '', u: '', img: '' }] })}>+ Add a news item</button>
              </details>
              <details open={!!form.dates}>
                <summary>Due dates</summary>
                <label>Heading<input value={form.datesT} placeholder="Due this month" maxLength={100} onChange={set('datesT')} /></label>
                <label>Dates, one per line<textarea className="tall" value={form.dates} placeholder={'7 | TDS deposit | All deductors'} onChange={set('dates')} /></label>
                <p className="hint">Each line: date | what is due | who it applies to. Leave the box empty for no table.</p>
              </details>
              <details open={!!form.tip}>
                <summary>Tip box</summary>
                <label>Heading<input value={form.tipT || ''} placeholder="Advisor’s tip" maxLength={80} onChange={set('tipT')} /></label>
                <label>Text<textarea value={form.tip || ''} onChange={set('tip')} /></label>
                <p className="hint">A highlighted box after the news. Leave the text empty for no box.</p>
              </details>
              <details open={!!form.btnL}>
                <summary>Button</summary>
                <div className="row">
                  <label>Label<input value={form.btnL} maxLength={60} onChange={set('btnL')} /></label>
                  <label>Link<input value={form.btnU} placeholder="https://" onChange={set('btnU')} /></label>
                </div>
                <p className="hint">{urlHint(form.btnU) || (form.btnL && !form.btnU ? 'The button shows once it has a link.' : 'Where the button takes the reader.')}</p>
              </details>
              <details>
                <summary>Closing and footer</summary>
                <label>Closing lines<textarea value={form.closing} onChange={set('closing')} /></label>
                <label>Signed by<input value={form.sign} maxLength={100} onChange={set('sign')} /></label>
                <label>Links at the bottom, one per line<textarea value={form.links || ''} placeholder={'LinkedIn | https://\nWebsite | https://'} onChange={set('links')} /></label>
                <label>Small print at the bottom<textarea value={form.footer} onChange={set('footer')} /></label>
                <p className="hint">The company name, address and contacts under it come from Quotation settings.</p>
              </details>
            </form>
            <p className="hint">The wording a template starts with is a sample. Check every date and fact before sending.</p>
          </div>
        )}
        <div className="pv">
          <div className="bar"><span className="muted small subject">Subject: <b>{newsSubject(form)}</b></span></div>
          <iframe className="doc" title="Newsletter preview" sandbox="allow-popups" srcDoc={page} />
        </div>
      </div>

      {toast && <div className="toast" role="status">{toast}</div>}
      {modal === 'tpl' && <NewsTemplatePicker ctx={ctx} form={form} onClose={() => setModal('')} onPick={(tpl) => { setForm({ ...form, tpl }); setModal('') }} />}
      {modal === 'send' && <SendNews copy={copy} eml={eml} onClose={() => setModal('')}
        record={(audience, recipients, method) => markNewsletterSent(id, form, { audience, recipients, method }, ctx).then((x) => { setN(x); setForm(x.content); setModal(''); say('Recorded as sent.') }).catch((e) => { throw { message: problem(e) } })} />}
      {modal === 'delete' && (
        <Modal title="Delete this newsletter?" onClose={() => setModal('')} footer={<><button className="btn" onClick={() => setModal('')}>Keep it</button><button className="btn btn-danger" onClick={() => run(() => deleteNewsletter(id).then(() => navigate('/newsletters')))}>Delete for good</button></>}>
          <p>This draft is removed for good and cannot be brought back.</p>
        </Modal>
      )}
    </>
  )
}

// Who gets it, and getting it into Outlook. The CRM cannot send to many
// people by itself yet, so the email goes out from the agent's own Outlook
// with everyone in Bcc.
function SendNews({ copy, eml, record, onClose }) {
  const { stages } = useAuth()
  const [who, setWho] = useState('stage')
  const [stage, setStage] = useState('won')
  const [sector, setSector] = useState('')
  const [typed, setTyped] = useState('')
  const [found, setFound] = useState(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState(null)
  const [how, setHow] = useState('')
  const [copied, setCopied] = useState(false)
  const [sure, setSure] = useState(false)
  const [rec, setRec] = useState(false)
  const stageName = stages.find((s) => s.value === stage)?.label || stage
  const audience = who === 'all' ? 'All leads' : who === 'stage' ? `Status: ${stageName}` : who === 'sector' ? `Sector: ${sector.trim()}` : 'Typed addresses'
  const reset = (fn) => (v) => { fn(v); setFound(null); setError(null) }
  const find = () => {
    setError(null)
    if (who === 'typed') return setFound({ emails: addresses(typed), leads: 0, without: 0, typed: true })
    setBusy('Reading the leads…')
    findRecipients(who === 'stage' ? { stage } : who === 'sector' ? { sector: sector.trim() } : {}, (done, total) => setBusy(`Reading the leads… ${done} of ${total}`))
      .then(setFound).catch(setError).finally(() => setBusy(''))
  }
  const list = found?.emails || []
  const parts = []
  for (let i = 0; i < list.length; i += MAX_PER_EMAIL) parts.push(list.slice(i, i + MAX_PER_EMAIL))
  const copyList = () => navigator.clipboard.writeText(list.join('; ')).then(() => { setCopied(true); setTimeout(() => setCopied(false), 3000) }, () => setError({ message: 'The browser did not allow the copy.' }))

  return (
    <Modal title="Send the newsletter" onClose={onClose}>
      <div className="panel-label left">1. Who gets it</div>
      <Field label="Send to">
        <select value={who} onChange={(e) => reset(setWho)(e.target.value)}>
          <option value="stage">Leads with one status</option>
          <option value="sector">Leads in one sector</option>
          <option value="all">Every lead</option>
          <option value="typed">Only the addresses I type</option>
        </select>
      </Field>
      {who === 'stage' && <Field label="Status"><select value={stage} onChange={(e) => reset(setStage)(e.target.value)}>{stages.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></Field>}
      {who === 'sector' && <Field label="Sector" hint="The exact name, as on the lead."><input value={sector} onChange={(e) => reset(setSector)(e.target.value)} /></Field>}
      {who === 'typed' && <Field label="Addresses" hint="Separate them with commas, spaces or new lines."><textarea rows="3" value={typed} onChange={(e) => reset(setTyped)(e.target.value)} /></Field>}
      <ErrorBox error={error} />
      {!found && <button className="btn btn-primary btn-block" disabled={!!busy || (who === 'sector' && !sector.trim()) || (who === 'typed' && !addresses(typed).length)} onClick={find}>{busy || 'Find the email addresses'}</button>}

      {found && list.length === 0 && <p className="notice warn">No email address found{found.typed ? '' : ` on the ${found.leads} matching leads`}. Choose someone else above.</p>}
      {found && list.length > 0 && (
        <>
          <p className="notice ok"><b>{list.length}</b> email {list.length === 1 ? 'address' : 'addresses'}{found.typed ? '' : ` from ${found.leads} leads`}.{found.without > 0 && ` ${found.without} leads have no email and are left out.`}{found.cut && ' Only the first 5,000 leads were read.'}</p>
          <div className="panel-label left">2. Put it into Outlook</div>
          <p className="muted small gap-b">Everyone goes into <b>Bcc</b>, so no client sees another client’s address.{parts.length > 1 && ` Outlook takes at most 500 people in one email, so this is ${parts.length} files.`}</p>
          <div className="choice col gap-b">
            {parts.map((p, i) => (
              <button key={i} className={`btn ${i === 0 ? 'btn-primary' : ''}`} onClick={() => { eml(p, parts.length > 1 ? `_${i + 1}` : ''); setHow('Outlook file') }}>
                Download the Outlook file{parts.length > 1 ? ` ${i + 1} of ${parts.length}` : ''}
                <small>Opens as a new email with the newsletter and {p.length} in Bcc. Press Send in Outlook.</small>
              </button>
            ))}
            <button className="btn" onClick={() => { copy(); setHow('Copied into Outlook') }}>Copy the newsletter, then paste it into a new email</button>
            <button className="btn" onClick={copyList}>{copied ? 'Copied' : 'Copy the addresses, to paste into Bcc'}</button>
          </div>
          <div className="panel-label left">3. After you have pressed Send in Outlook</div>
          {sure ? (
            <div className="notice warn">
              <strong>Record it as sent to {list.length}?</strong> This cannot be undone. Afterwards the newsletter can no longer be changed or deleted.
              <div className="choice" style={{ marginTop: 10 }}>
                <button className="btn btn-primary" disabled={rec} onClick={() => { setRec(true); record(audience, list.length, how || 'Sent by hand').catch((e) => { setError(e); setSure(false); setRec(false) }) }}>{rec ? 'Recording…' : 'Yes, it is sent'}</button>
                <button className="btn" disabled={rec} onClick={() => setSure(false)}>Not yet</button>
              </div>
            </div>
          ) : (
            <button className="btn btn-primary btn-block" onClick={() => setSure(true)}>Record as sent</button>
          )}
          <small className="muted">The CRM keeps the date, who it went to and a copy of the newsletter. A sent newsletter can no longer be changed, but it can be used again as a new draft.</small>
        </>
      )}
    </Modal>
  )
}
