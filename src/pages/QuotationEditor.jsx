import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, isMock, saveBlob } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { ErrorBox, Field, Modal, SampleChip, Tag } from '../components/ui.jsx'
import TaskModal from '../components/TaskModal.jsx'
import { PaymentModal, ReminderModal } from '../components/QuotePayments.jsx'
import { QUOTE_PAYMENTS, canRecordPayment } from '../lib/quotePaymentsApi.js'
import { arr, fmtDate, fmtDateTime, label, leadsChanged, money } from '../lib/format.js'
import QuoteForm from '../quote/QuoteForm.jsx'
import { LOCAL_PRESETS, applyPreset, buildCtx, formErrors, fromContent, getSnaps, loadExtras, loadFirm, saveLocal, saveSnap, toContent } from '../quote/model.js'
import { TEMPLATES, copyRich, docPage, emlFile, fileName, mailPage, outlookDraft, plainText, printQuotation, renderQuotation, subjectLine, templateOf } from '../quote/render.js'

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const addresses = (text) => text.split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean)
// Until the backend keeps a send log, this browser remembers what was sent.
const logKey = (id) => `csgcrm.quote.sent.${id}`
const readLog = (id) => { try { return JSON.parse(localStorage.getItem(logKey(id))) || [] } catch { return [] } }

export default function QuotationEditor() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, isAdmin } = useAuth()
  const [q, setQ] = useState(null)
  const [side, setSide] = useState({ settings: null, users: [], types: [] })
  const [form, setForm] = useState(null)
  const [base, setBase] = useState(null) // the content as saved on the server
  const [live, setLive] = useState(null) // totals and subject from the server's preview
  const [fields, setFields] = useState(null)
  const [view, setView] = useState('doc')
  const [modal, setModal] = useState('')
  const [error, setError] = useState(null)
  const [toast, setToast] = useState('')
  const [busy, setBusy] = useState('')
  const [log, setLog] = useState([])
  const seq = useRef(0)
  const say = (text) => { setToast(text); clearTimeout(say.t); say.t = setTimeout(() => setToast(''), 5000) }

  const adopt = (next, keepForm) => {
    setQ(next)
    setLive(null)
    setFields(null)
    const f = keepForm || fromContent(next.content, loadExtras(next.id), loadFirm())
    if (!keepForm) setForm(f)
    setBase(toContent(f))
  }
  const load = () => api('GET', `/quotations/${id}`).then((n) => adopt(n)).catch(setError)
  useEffect(() => {
    setQ(null); setForm(null); setError(null); setLog(readLog(id))
    load()
    Promise.all([api('GET', '/quotation-settings'), api('GET', '/users'), api('GET', '/quotation-types')])
      .then(([settings, users, types]) => setSide({ settings, users: users.data, types: types.data }))
      .catch(setError)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const isDraft = q?.status === 'draft'
  const content = useMemo(() => (form ? toContent(form) : null), [form])
  // Only the fields that differ from the saved quotation are sent.
  const changes = useMemo(() => (isDraft && content && base ? Object.fromEntries(Object.entries(content).filter(([k, v]) => !same(v, base[k]))) : {}), [isDraft, content, base])
  const dirty = Object.keys(changes).length > 0

  // What the backend cannot store is kept in this browser on every change.
  useEffect(() => { if (form && q) saveLocal(q.id, form) }, [form, q])

  // The server checks the fields and does the sums, half a second after the last change.
  useEffect(() => {
    if (!q || !isDraft) return
    const mine = ++seq.current
    const timer = setTimeout(() => {
      api('POST', `/quotations/${id}/preview`, changes)
        .then((p) => { if (mine === seq.current) { setLive(p); setFields(null) } })
        .catch((e) => mine === seq.current && (e.fields ? setFields(e.fields) : setError(e)))
    }, 500)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q?.id, isDraft, JSON.stringify(changes)])

  const sender = side.users.find((u) => u.id === q?.created_by) || user
  const ctx = useMemo(() => (q && form ? buildCtx({ quotation: q, settings: side.settings, sender, totals: live?.totals, form }) : null), [q, form, side.settings, sender, live])
  const subject = ctx ? subjectLine(form, ctx) : ''
  const html = useMemo(() => (ctx ? (view === 'mail' ? mailPage(renderQuotation(form, ctx, 'paste'), subject) : docPage(renderQuotation(form, ctx), { title: subject })) : ''), [form, ctx, view, subject])

  if (!q || !form || !ctx) return error ? <><Link to="/quotations" className="back">← Quotations</Link><ErrorBox error={error} /></> : <p className="muted">Loading…</p>

  const run = async (name, fn) => {
    setError(null)
    setBusy(name)
    try { await fn() } catch (e) {
      if (e.fields) setFields(e.fields)
      if (e.status === 409) load() // not possible in the current state: show why and reload
      setError(e.fields ? { message: 'Some boxes need fixing: ' + Object.entries(e.fields).map(([k, v]) => `${label(k)} ${v}`).join('; ') } : e)
    } finally { setBusy('') }
  }
  const save = () => (dirty ? api('PATCH', `/quotations/${id}`, changes).then((n) => adopt(n, form)) : Promise.resolve())
  const act = (name, path, body) => run(name, () => api('POST', `/quotations/${id}/${path}`, body).then((n) => adopt(n)))
  const revise = () => run('revise', () => api('POST', `/quotations/${id}/revise`).then((n) => {
    // the new revision starts with the same look and extras
    localStorage.setItem(`csgcrm.quote.x.${n.id}`, localStorage.getItem(`csgcrm.quote.x.${id}`) || '{}')
    navigate(`/quotations/${n.id}`)
  }))
  const totals = ctx.totals
  const cur = form.cur

  // ---- making: the generator's outputs ------------------------------------
  const mailHtml = (mode) => mailPage(renderQuotation(form, ctx, mode), subject)
  const out = {
    copyMail: async () => {
      const ok = await copyRich(mailHtml('paste'), plainText(form, ctx))
      if (!ok) return say('The browser blocked the copy. Click the page once and try again')
      if (localStorage.getItem('csgcrm.quote.pasteSet')) say('Copied. Click in a new Outlook email and paste (Ctrl+V, or Cmd+V on a Mac)')
      else setModal('paste')
    },
    copySig: async () => { const ok = await copyRich(mailHtml('email'), plainText(form, ctx)); setModal(ok ? 'sig' : ''); if (!ok) say('The browser blocked the copy. Click the page once and try again') },
    copyText: () => navigator.clipboard.writeText('Subject: ' + subject + '\n\n' + plainText(form, ctx)).then(() => say('Plain text copied'), () => say('The browser blocked the copy')),
    copyCode: () => navigator.clipboard.writeText(mailHtml('email')).then(() => say('Email HTML code copied'), () => say('The browser blocked the copy')),
    eml: (to = []) => { const name = fileName(form, ctx, 'eml'); saveBlob(emlFile(form, { ...ctx, subject }, to), name); say(`Saved ${name}. Double-click it: Outlook opens it as a new email with the logo.`) },
    pdf: () => { say('In the print window choose “Save as PDF” as the printer'); return printQuotation(renderQuotation(form, ctx), fileName(form, ctx, 'pdf').replace(/\.pdf$/, '')) },
  }

  const pickPreset = (value) => {
    if (!value) return
    const [kind, key] = value.split(':')
    const preset = kind === 'type' ? fromContent(side.types.find((t) => t.code === key).content, {}, {}) : LOCAL_PRESETS[key].form
    const name = kind === 'type' ? side.types.find((t) => t.code === key).name : LOCAL_PRESETS[key].name
    saveSnap(id, form, 'Before “' + name + '”')
    setForm(applyPreset(form, preset))
    say(`Loaded “${name}”. Your earlier wording is under Earlier versions. Check the amounts.`)
  }
  const restore = (i) => {
    const snap = getSnaps(id)[+i]
    if (!snap) return
    saveSnap(id, form, 'Before going back')
    setForm({ ...snap.form, tpl: form.tpl })
    say('Opened: ' + snap.name)
  }
  const snaps = getSnaps(id)
  const email = q.email
  const canMarkSent = q.status === 'ready' || (['sent', 'accepted'].includes(q.status) && ['draft', 'missing'].includes(email?.status))
  const T = TEMPLATES[templateOf(form)]
  // Edit: a waiting quotation is reopened; a sent or declined one gets a new revision.
  const canEdit = ['ready', 'sent', 'rejected'].includes(q.status)
  const editHint = q.status === 'ready' ? 'Reopen this quotation to change it' : 'Start a new revision; this one is kept for the record'
  const canSend = ['draft', 'ready', 'sent', 'accepted'].includes(q.status)

  return (
    <>
      <header className="page-head">
        <div>
          <h1>{ctx.number} <Tag value={q.status} />{q.expired && <Tag value="rejected">Expired</Tag>} {isMock && <SampleChip />}</h1>
          <p className="crumbs"><Link to="/quotations">Quotations</Link> / <Link to={`/leads/${q.lead_id}`}>{q.company}</Link> / {label(q.type)} · {T.name} template</p>
        </div>
      </header>

      {/* One short row of actions. Everything else is under the three dots. */}
      <nav className="qbar" aria-label="Quotation actions" onClick={(e) => { if (e.target.closest('.menu')) e.currentTarget.querySelectorAll('details[open]').forEach((d) => d.removeAttribute('open')) }}>
        {isDraft
          ? <button disabled={!dirty || !!busy} onClick={() => run('save', save)}>{busy === 'save' ? 'Saving…' : dirty ? 'Save' : 'Saved'}</button>
          : <button disabled={!canEdit || !!busy} title={canEdit ? editHint : 'This quotation can no longer be changed'} onClick={q.status === 'ready' ? () => act('reopen', 'reopen') : revise}>Edit</button>}
        <button className={isDraft || q.status === 'ready' ? 'main' : ''} disabled={!canSend || !!busy} onClick={() => setModal('send')}>{['sent', 'accepted'].includes(q.status) ? 'Send again' : 'Send Email'}</button>
        <details className="more">
          <summary>Share</summary>
          <div className="menu">
            <button onClick={out.copyMail}>Copy for email</button>
            <button onClick={out.copyText}>Copy as plain text</button>
            <button onClick={() => out.eml()}>File for Outlook desktop app (.eml)</button>
          </div>
        </details>
        <button onClick={() => setModal(QUOTE_PAYMENTS ? 'reminders' : 'remind')}>{QUOTE_PAYMENTS ? 'Reminders' : 'Reminder'}</button>
        <button onClick={out.pdf}>PDF / Print</button>
        {QUOTE_PAYMENTS && <button disabled={!canRecordPayment(q)} title={canRecordPayment(q) ? '' : 'After the quotation has been sent'} onClick={() => setModal('pay')}>Record Payment</button>}
        <details className="more">
          <summary aria-label="More actions">⋯</summary>
          <div className="menu">
            {q.status === 'sent' && <>
              <button disabled={!!busy} onClick={() => act('accept', 'accept')}>Client accepted</button>
              <button disabled={!!busy} onClick={() => setModal('reject')}>Client declined</button>
            </>}
            {canMarkSent && q.status !== 'ready' && <button disabled={!!busy} onClick={() => act('sent', 'mark-sent')}>I have sent it</button>}
            <button onClick={() => setModal('tpl')}>Change template</button>
            <button onClick={out.copySig}>Copy for Outlook signature</button>
            <button onClick={out.copyCode}>Copy email HTML code</button>
            {isDraft && <button className="danger" onClick={() => setModal('delete')}>Delete</button>}
          </div>
        </details>
      </nav>

      <ErrorBox error={error} />
      {q.status === 'ready' && email?.method === 'outlook' && <p className="notice">A draft for {arr(email.to).join(', ')} is in your Outlook. {email.outlook_url && <a href={email.outlook_url} target="_blank" rel="noopener noreferrer">Open the draft</a>} Press Send there; the CRM notices by itself and marks this quotation as sent.</p>}
      {q.status === 'ready' && email?.method !== 'outlook' && <p className="notice">Prepared for {arr(email?.to).join(', ')} but not yet recorded as sent. Press “Send Email” to finish, or “Edit” to change it.</p>}
      {q.status === 'sent' && <p className="notice">Sent {fmtDateTime(q.sent_at)}. Valid until {fmtDate(q.valid_until)}. Record the client's answer under ⋯ above.</p>}
      {q.status === 'accepted' && <p className="notice ok">Accepted {fmtDateTime(q.decided_at)}. The lead's stage does not change by itself: <Link to={`/leads/${q.lead_id}`}>open the lead</Link> to move it to Won.</p>}
      {q.status === 'rejected' && <p className="notice">Declined {fmtDateTime(q.decided_at)}: {q.rejection_reason}</p>}
      {q.status === 'superseded' && <p className="notice">A newer revision was sent. This one is kept for the record.</p>}

      <div className={isDraft ? 'qgrid' : 'qgrid one'}>
        {isDraft && (
          <div className="qleft">
            <div className="start">
              <select className="input" aria-label="Start from a preset" value="" onChange={(e) => pickPreset(e.target.value)}>
                <option value="">Load a preset…</option>
                <optgroup label="Defaults from the CRM">{side.types.map((t) => <option key={t.code} value={`type:${t.code}`}>{t.name}</option>)}</optgroup>
                <optgroup label="Built into this screen">{Object.entries(LOCAL_PRESETS).map(([k, p]) => <option key={k} value={`local:${k}`}>{p.name}</option>)}</optgroup>
              </select>
              <select className="input" aria-label="Earlier versions" value="" disabled={!snaps.length} onChange={(e) => restore(e.target.value)}>
                <option value="">Earlier versions ({snaps.length})…</option>
                {snaps.map((s, i) => <option key={i} value={i}>{s.name} · {s.at}</option>)}
              </select>
            </div>
            <div className="tot"><span>Total payable</span><b>{money(totals.total, cur)}</b></div>
            <QuoteForm form={form} setForm={setForm} errors={formErrors(fields)} settings={side.settings} sender={sender} isAdmin={isAdmin} onPickTemplate={() => setModal('tpl')} />
          </div>
        )}
        <section className="pv" aria-label="Quotation preview">
          <div className="bar">
            <span className="seg" role="group" aria-label="Preview">
              <button type="button" className={view === 'doc' ? 'on' : ''} onClick={() => setView('doc')}>Quotation / PDF</button>
              <button type="button" className={view === 'mail' ? 'on' : ''} onClick={() => setView('mail')}>Email version</button>
            </span>
          </div>
          <p className="muted small subject">Subject: {subject}</p>
          {fields && <p className="notice">Some boxes need fixing, so the totals shown are from the last valid version.</p>}
          <iframe className="doc" title="Quotation preview" sandbox="" srcDoc={html} />
          {log.length > 0 && (
            <div className="card sendlog">
              <h2>Send log (this browser)</h2>
              {log.map((l, i) => <p key={i} className="small"><strong>{l.file}</strong> · to {arr(l.to).join(', ')}{arr(l.cc).length ? `, cc ${arr(l.cc).join(', ')}` : ''} · {l.how} · {l.template} template · {fmtDateTime(l.at)}</p>)}
            </div>
          )}
        </section>
      </div>

      {toast && <div className="toast" role="status">{toast}</div>}
      {modal === 'tpl' && <TemplatePicker form={form} ctx={ctx} onClose={() => setModal('')} onPick={(tpl) => { setForm((f) => ({ ...f, tpl, color: '', color2: '', dark: '' })); setModal(''); say(`${TEMPLATES[tpl].name} template applied to this quotation`) }} />}
      {modal === 'send' && (
        <SendModal q={q} form={form} out={out} pdfName={fileName(form, ctx, 'pdf')} subject={subject} onClose={() => setModal('')}
          draft={async (to, cc, sendNow) => {
            // Our template goes along, so the email is the quotation on screen:
            // nothing is copied or pasted by hand. sendNow: the server sends it
            // from the agent's mailbox at once; otherwise it leaves a draft there.
            await save()
            let mail
            try {
              mail = await api('POST', `/quotations/${id}/email`, { method: 'outlook', to, ...(cc.length ? { cc } : {}), ...(sendNow ? { send: true } : {}), ...outlookDraft(form, { ...ctx, subject }) })
            } catch (e) {
              // A failed send can still leave the quotation ready, with the email
              // in Drafts: show what the server has now.
              load()
              throw e
            }
            if (sendNow) leadsChanged()
            const entry = { at: new Date().toISOString(), to, cc, how: sendNow ? 'Sent from the CRM' : 'Outlook draft', file: fileName(form, ctx, 'pdf'), template: T.name }
            const next = [entry, ...readLog(id)]
            localStorage.setItem(logKey(id), JSON.stringify(next))
            setLog(next)
            load()
            return mail
          }}
          prepare={async (to, cc) => {
            // Leaves the quotation "waiting to be sent" with a copy of the email
            // on the server, where the CSG panel inside Outlook picks it up.
            await save()
            const mail = await api('POST', `/quotations/${id}/email`, { method: 'file', to, ...(cc.length ? { cc } : {}), ...outlookDraft(form, { ...ctx, subject }) })
            load()
            return mail
          }}
          record={(to, cc, how) => run('send', async () => {
            await save()
            // The same content goes along as for Outlook, so the CRM keeps a copy
            // of what was sent by hand too.
            await api('POST', `/quotations/${id}/email`, { method: 'file', to, ...(cc.length ? { cc } : {}), ...outlookDraft(form, { ...ctx, subject }) })
            const n = await api('POST', `/quotations/${id}/mark-sent`)
            leadsChanged() // the server moves an early-stage lead to Quoted by itself
            const entry = { at: new Date().toISOString(), to, cc, how, file: fileName(form, ctx, 'pdf'), template: T.name }
            const next = [entry, ...readLog(id)]
            localStorage.setItem(logKey(id), JSON.stringify(next))
            setLog(next)
            adopt(n)
            setModal('')
            say('Recorded as sent to ' + to.join(', '))
          })} />
      )}
      {modal === 'paste' && (
        <Modal title="Copied. One setting to check first" onClose={() => setModal('')} footer={<><button className="btn" onClick={() => setModal('')}>Close</button><button className="btn btn-primary" onClick={() => { localStorage.setItem('csgcrm.quote.pasteSet', '1'); setModal('') }}>I’ve set it, don’t show again</button></>}>
          <p className="gap-b">In Outlook, go to <b>Settings → Email → Compose → Pasting from other apps</b>, choose <b>Keep source formatting</b> and save. With “Merge formatting”, Outlook drops the colours and text sizes.</p>
          <p>Then click in a new email and paste with <b>Ctrl+V</b> (<b>Cmd+V</b> on a Mac).</p>
        </Modal>
      )}
      {modal === 'sig' && (
        <Modal title="Add to your Outlook signature" onClose={() => setModal('')} footer={<><a className="btn" href="https://outlook.office.com/mail/" target="_blank" rel="noopener noreferrer">Outlook not open? Open it</a><button className="btn btn-primary" onClick={() => setModal('')}>Done</button></>}>
          <p className="gap-b">Quotation copied. A web page cannot save an Outlook signature for you, so finish it in Outlook:</p>
          <ol className="steps"><li>Open <b>Settings</b> (the gear) <b>→ Account → Signatures</b>.</li><li>Add a new signature and give it a name.</li><li>Click in the empty box, paste with <b>Ctrl+V</b> (<b>Cmd+V</b> on a Mac) and save.</li></ol>
          <p className="muted small">First time only: under Settings → Email → Compose → Pasting from other apps, choose “Keep source formatting”. The signature is a copy; if you change the quotation, paste it again.</p>
        </Modal>
      )}
      {modal === 'remind' && <TaskModal leadId={q.lead_id} title={`Follow up on quotation ${ctx.number}`} onClose={() => setModal('')} onSaved={() => { setModal(''); say('Reminder added to the lead’s tasks') }} />}
      {modal === 'reminders' && <ReminderModal quotation={q} number={ctx.number} say={say} onClose={() => setModal('')} onTask={() => setModal('remind')} />}
      {modal === 'pay' && <PaymentModal quotation={q} number={ctx.number} onClose={() => setModal('')} />}
      {modal === 'reject' && <RejectModal onClose={() => setModal('')} onSave={(reason) => api('POST', `/quotations/${id}/reject`, { reason }).then((n) => { adopt(n); setModal('') })} />}
      {modal === 'delete' && (
        <Modal title={`Delete ${ctx.number}?`} onClose={() => setModal('')} footer={<><button className="btn" onClick={() => setModal('')}>Keep it</button><button className="btn btn-danger" onClick={() => run('delete', () => api('DELETE', `/quotations/${id}`).then(() => navigate(`/leads/${q.lead_id}`)))}>Delete for good</button></>}>
          <p>This draft is removed for good and cannot be brought back.</p>
        </Modal>
      )}
    </>
  )
}

// "These are the samples": every template drawn with this quotation's own details.
function TemplatePicker({ form, ctx, onPick, onClose }) {
  const current = templateOf(form)
  const [pick, setPick] = useState(current)
  return (
    <Modal wide title="Choose a quotation template" onClose={onClose}
      footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" onClick={() => onPick(pick)}>{pick === current ? 'Keep this template' : `Use ${TEMPLATES[pick].name}`}</button></>}>
      <p className="muted gap-b">Each sample below is your own quotation, with your company and client details already placed in that template. Pick one; you can switch again at any time and nothing you typed is lost.</p>
      <div className="tpl-grid">
        {Object.entries(TEMPLATES).map(([key, t]) => (
          <button type="button" key={key} className={`tpl-card ${pick === key ? 'on' : ''}`} onClick={() => setPick(key)} aria-pressed={pick === key}>
            <span className="tpl-shot"><iframe title={`${t.name} sample`} sandbox="" tabIndex={-1} srcDoc={docPage(renderQuotation({ ...form, tpl: key, color: '', color2: '', dark: '' }, ctx))} /></span>
            <strong>{t.name}{key === current && <em> · in use</em>}</strong>
            <span className="muted small">{t.about}</span>
          </button>
        ))}
      </div>
    </Modal>
  )
}

// Sending is done from the agent's own mailbox. The CRM records who it went to.
// What the server answers when an email cannot go out, in the agent's words.
const SEND_ERRORS = {
  outlook_not_configured: () => 'Outlook is not set up on the server yet. Use one of the other ways below for now.',
  outlook_not_connected: () => 'Your Outlook is not connected, or the connection has ended. Connect it and send again.',
  being_sent: () => 'An earlier attempt may still be going out. Wait two minutes before trying again, so the client does not get it twice.',
  already_sent: () => 'This quotation was sent in the meantime. The page now shows it as sent.',
  outlook_refused: (e) => 'Outlook refused the email: ' + e.message,
  outlook_unavailable: (e) => `${e.message} It may have been sent all the same: look in your Outlook Sent Items before sending again.`,
}

function SendModal({ prepare, q, form, out, pdfName, subject, record, draft, onClose }) {
  const [to, setTo] = useState(arr(q.email?.to).join(', ') || form.email)
  const [cc, setCc] = useState(arr(q.email?.cc).join(', ') || '')
  const [how, setHow] = useState('')
  // The agent's own Outlook connection: null while loading.
  const [outlook, setOutlook] = useState(null)
  const [made, setMade] = useState(null) // the draft the server created
  const [draftError, setDraftError] = useState(null)
  const [working, setWorking] = useState(false)
  useEffect(() => { api('GET', '/outlook').then(setOutlook).catch(() => setOutlook({ configured: false, connected: false, failed: true })) }, [])
  const makeDraft = (sendNow) => {
    setWorking(sendNow ? 'send' : 'draft')
    setDraftError(null)
    draft(toList, ccList, sendNow).then((m) => setMade({ ...m, sentNow: sendNow })).catch((e) => {
      if (e.code === 'outlook_not_connected') setOutlook((o) => ({ ...o, configured: true, connected: false }))
      if (e.code === 'outlook_not_configured') setOutlook((o) => ({ ...o, configured: false, connected: false }))
      setDraftError({ message: SEND_ERRORS[e.code]?.(e)
        ?? (e.fields ? 'This cannot be sent yet: ' + Object.entries(e.fields).map(([k, v]) => `${label(k)} ${v}`).join('; ')
          : e.status === 400 ? 'The server did not accept the quotation. Reload the page and try again.'
            : e.message) })
    }).finally(() => setWorking(''))
  }
  const toList = addresses(to), ccList = addresses(cc)
  const [panel, setPanel] = useState('')
  const openInOutlook = () => {
    // The tab is opened at the press itself, or the browser blocks it.
    const tab = window.open('', '_blank')
    setWorking('panel'); setDraftError(null); setPanel('')
    prepare(toList, ccList).then(() => {
      if (tab) tab.location = compose
      setPanel(tab ? 'open' : 'blocked')
    }, (e) => {
      tab?.close()
      setDraftError({ message: e.fields ? 'This cannot be sent yet: ' + Object.entries(e.fields).map(([k, v]) => `${label(k)} ${v}`).join('; ') : e.message })
    }).finally(() => setWorking(''))
  }
  // Straight to the host Outlook really runs on: the old address forwards there and drops the new-email part.
  const compose = `https://outlook.cloud.microsoft/mail/deeplink/compose?to=${encodeURIComponent(toList.join(';'))}${ccList.length ? `&cc=${encodeURIComponent(ccList.join(';'))}` : ''}&subject=${encodeURIComponent(subject)}`
  return (
    <Modal title="Send to client" onClose={onClose}>
      {made?.sentNow ? (
        <>
          <p className="notice ok">Sent to {arr(made.to).join(', ')} from {outlook?.mailbox || 'your mailbox'}, with the quotation as the email and the PDF attached.</p>
          <p className="gap-b">The CRM has recorded it: you can read the email again under the lead’s Emails tab. A copy is also in your Outlook Sent Items.</p>
          <div className="choice col"><button className="btn btn-primary" onClick={onClose}>Done</button></div>
        </>
      ) : made ? (
        <>
          <p className="notice ok">The draft is in your Outlook{outlook?.mailbox ? ` (${outlook.mailbox})` : ''}, addressed to {arr(made.to).join(', ')}.</p>
          <p className="gap-b">Check it and press <b>Send</b> in Outlook. The CRM notices by itself and marks the quotation as sent; you do not need to record it here.</p>
          <div className="choice col">
            {made.outlook_url && <a className="btn btn-primary" href={made.outlook_url} target="_blank" rel="noopener noreferrer">Open the draft in Outlook</a>}
            <button className="btn" onClick={onClose}>Done</button>
          </div>
        </>
      ) : (<>
      <p className="muted gap-b">The CRM sends the quotation from your own mailbox, exactly as it looks on screen, and keeps a record of it.</p>
      <Field label="To"><input value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      <Field label="Cc" hint="Several addresses: separate them with commas. At most 10."><input value={cc} onChange={(e) => setCc(e.target.value)} /></Field>
      <div className="panel-label left">From the CRM, through your Outlook</div>
      <ErrorBox error={draftError} />
      <div className="choice col gap-b">
        <button className="btn btn-primary" disabled={!outlook?.connected || !toList.length || !!working} onClick={() => makeDraft(true)}>
          {working === 'send' ? 'Sending…' : 'Send now'}
          <small>{!outlook ? 'Checking your Outlook…'
            : outlook.connected ? `Quotation as the email, PDF attached · from ${outlook.mailbox}`
              : outlook.configured ? 'Your Outlook is not connected yet'
                : 'Outlook is not set up on the server yet'}</small>
        </button>
        <button className="btn" disabled={!outlook?.connected || !toList.length || !!working} onClick={() => makeDraft(false)}>
          {working === 'draft' ? 'Putting the draft into Outlook…' : 'Put a draft in my Outlook instead'}
          <small>To read it once more in Outlook before it goes</small>
        </button>
        {outlook && outlook.configured && !outlook.connected && <Link className="btn" to="/outlook">Connect my Outlook</Link>}
      </div>
      {['draft', 'ready'].includes(q.status) && <>
      <div className="panel-label left">With the CSG panel inside Outlook</div>
      {panel === 'open' && <p className="notice ok">Outlook has opened in another tab with a new email. There, open <b>Apps → CSG CRM</b> and press <b>Put it in this email</b>. If you only see your inbox, press <b>New email</b> first: the panel fills in the client, subject, quotation and PDF. The quotation is now under “Waiting to be sent”.</p>}
      {panel === 'blocked' && <p className="notice warn">The browser blocked the new tab. The quotation is ready: open Outlook yourself, start a new email and open <b>Apps → CSG CRM</b>.</p>}
      <div className="choice col gap-b">
        <button className="btn" disabled={!toList.length || !!working} onClick={openInOutlook}>
          {working === 'panel' ? 'Preparing…' : 'Open in Outlook'}
          <small>The panel puts the quotation and the PDF into the email, and tells the CRM when it is sent</small>
        </button>
        <Link className="small" to="/outlook">Add the CSG panel to your Outlook (once)</Link>
      </div>
      </>}
      <details className="byhand" open={outlook ? !outlook.connected : false}>
      <summary>Other ways, by hand</summary>
      <p className="muted small gap-b">A backup for when Outlook cannot be used. Pasting depends on your Outlook’s own paste setting, which can drop the colours and layout; sending from the CRM does not.</p>
      <div className="panel-label left">1. Put it into an email</div>
      <div className="choice col">
        <button className="btn" onClick={() => { out.copyMail(); setHow('Copied into Outlook') }}>Copy for email, then paste it into Outlook</button>
        <a className="btn" href={compose} target="_blank" rel="noopener noreferrer">Open a new Outlook email (To and subject filled in)</a>
        <button className="btn" onClick={() => { out.eml(toList); setHow('Outlook file') }}>Download as an Outlook file (.eml)</button>
        <button className="btn" onClick={() => out.pdf()}>Save the PDF to attach<small>{pdfName}</small></button>
      </div>
      <div className="panel-label left">2. After you have pressed Send in Outlook</div>
      <button className="btn btn-primary btn-block" disabled={!toList.length} onClick={() => record(toList, ccList, how || 'Sent by the agent')}>Record as sent</button>
      <small className="muted">The CRM keeps the recipients, the date and a copy of the quotation, so it can be read again under the lead’s Emails tab.</small>
      </details>
      </>)}
    </Modal>
  )
}

function RejectModal({ onClose, onSave }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState(null)
  return (
    <Modal title="The client declined" onClose={onClose} footer={<><button className="btn" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={!reason.trim()} onClick={() => onSave(reason.trim()).catch(setError)}>Save</button></>}>
      {error && !error.fields && <ErrorBox error={error} />}
      <Field label="Reason *" name="reason" fields={error?.fields}><textarea rows="3" maxLength={500} autoFocus placeholder="Too expensive" value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Modal>
  )
}
