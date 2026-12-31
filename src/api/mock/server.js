// In-browser stand-in for the CSG Advisory CRM API, used when VITE_API_MODE is
// not "http". It answers the same paths with the same shapes as the API guide,
// so the screens run unchanged against the real server. It is a demo aid, not
// a copy of the server: validation is lighter, the "PDF" is an HTML page,
// Outlook is "not configured", and an Excel import is only pretended.
import { buildSeed } from './seed.js'
import { buildCtx, fromContent, inWords, loadExtras, loadFirm } from '../../quote/model.js'
import { docPage, emlFile, renderQuotation, subjectLine } from '../../quote/render.js'

const KEY = 'csgcrm.mock.v13'
const uid = () => crypto.randomUUID()
const now = () => new Date().toISOString()
const today = (plus = 0) => new Date(Date.now() + plus * 86400000).toISOString().slice(0, 10)

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    /* start fresh */
  }
  return buildSeed()
}
const save = (db) => localStorage.setItem(KEY, JSON.stringify(db))

// ---- sign in with a code / forgot password (demo stand-in) ----------------
// The real server emails a 6-digit code. The demo keeps it here so the screens
// can show it, and enforces the same rules: 10-minute life, one use, five wrong
// tries, a new code cancels the old one, and the rate limits that give a 429.
// Sign-in codes (kind "login") and password codes (kind "reset") are separate.
let lastDemoCode = null
export function peekDemoCode(email, kind) {
  const e = String(email || '').trim().toLowerCase()
  return lastDemoCode && lastDemoCode.email === e && lastDemoCode.kind === kind ? lastDemoCode.code : null
}
const failRetry = (retryAfter, message) => {
  const e = new ApiError(429, 'too_many_attempts', message)
  e.retryAfter = retryAfter
  throw e
}
const codeRec = (db, email, kind) => {
  const e = String(email || '').trim().toLowerCase()
  const store = ((db.authCodes ||= {})[e] ||= {})
  return (store[kind] ||= { requests: [], code: null, attempts: 0 })
}
// STEP 1: ask for a code. Always ends 204; a real active account also gets a code.
function issueCode(db, email, kind) {
  const e = String(email || '').trim().toLowerCase()
  const rec = codeRec(db, email, kind)
  const t = Date.now()
  rec.requests = rec.requests.filter((x) => t - x < 24 * 3600000)
  const sinceLast = rec.requests.length ? t - Math.max(...rec.requests) : Infinity
  if (sinceLast < 60000) failRetry(Math.max(1, Math.ceil((60000 - sinceLast) / 1000)), 'Please wait a minute before asking for another code.')
  if (rec.requests.length >= 10) failRetry(3 * 3600, 'Too many codes for this email today. Try again later, or sign in with your password.')
  rec.requests.push(t)
  const user = db.users.find((u) => u.email === e && u.active)
  if (user) {
    rec.code = String(Math.floor(100000 + Math.random() * 900000))
    rec.expires_at = t + 10 * 60000
    rec.attempts = 0
    rec.user_id = user.id
    lastDemoCode = { email: e, kind, code: rec.code }
  }
}
// STEP 2: check a code. Returns the user id, or throws 401 invalid_code.
function useCode(db, email, kind, code) {
  const rec = codeRec(db, email, kind)
  const clean = String(code || '').replace(/\s/g, '')
  const dead = () => { rec.code = null; fail(401, 'invalid_code', 'That code is wrong or has expired. Ask for a new one.') }
  if (!rec.code || Date.now() > rec.expires_at || rec.attempts >= 5) dead()
  if (clean !== rec.code) { rec.attempts++; if (rec.attempts >= 5) rec.code = null; fail(401, 'invalid_code', 'That code is wrong or has expired. Ask for a new one.') }
  rec.code = null // works once
  return rec.user_id
}
const okEmailAddr = (v) => /^\S+@\S+\.\S+$/.test(String(v || ''))

class ApiError {
  constructor(status, code, message, fields) {
    this.status = status
    this.body = { error: { code, message, ...(fields ? { fields } : {}) } }
  }
}
const fail = (status, code, message, fields) => {
  throw new ApiError(status, code, message, fields)
}
const invalid = (fields) => fail(422, 'validation_failed', 'Some fields are invalid', fields)
const notFound = () => fail(404, 'not_found', 'It does not exist')

const page = (list, q) => {
  const limit = Math.min(100, Math.max(1, Number(q.limit) || 25))
  const offset = Math.max(0, Number(q.offset) || 0)
  return { data: list.slice(offset, offset + limit), total: list.length, limit, offset }
}
const byNewest = (a, b) => b.created_at.localeCompare(a.created_at)

// ---- views -----------------------------------------------------------
const userView = ({ password, ...u }) => u
const sessionUser = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role, must_change_password: u.must_change_password })
const nameOf = (db, id) => db.users.find((u) => u.id === id)?.name ?? null
const leadView = (db, l) => ({ ...l, assignee_name: nameOf(db, l.assigned_to), open_escalations: db.escalations.filter((e) => e.lead_id === l.id && !e.resolved_at).length })
const escalationView = (db, e) => {
  const l = db.leads.find((x) => x.id === e.lead_id)
  return { ...e, lead_reference: l.reference, lead_name: l.company, assigned_to: l.assigned_to, assignee_name: nameOf(db, l.assigned_to), raiser_name: nameOf(db, e.raised_by), resolver_name: nameOf(db, e.resolved_by) }
}
// Who may read an escalation: admins, whoever raised it, and the agent the lead is with now.
const mayRead = (db, user, e) => isAdmin(user) || e.raised_by === user.id || db.leads.find((l) => l.id === e.lead_id)?.assigned_to === user.id
const replyView = (db, r) => {
  const l = db.leads.find((x) => x.id === r.lead_id)
  return {
    id: r.id, lead_id: r.lead_id, lead_reference: l?.reference ?? null, lead_name: l?.company ?? null,
    email_id: r.email_id, quotation_id: r.quotation_id ?? null,
    received_by: r.received_by, receiver_name: nameOf(db, r.received_by),
    received_at: r.created_at, is_read: !!r.is_read,
  }
}
const taskView = (db, t) => ({ ...t, lead_name: db.leads.find((l) => l.id === t.lead_id)?.company || '', assignee_name: nameOf(db, t.assigned_to) })
const noteView = (db, n) => ({ ...n, author_name: nameOf(db, n.author_id) })
// ---- the demo mailbox ----
const MAIL_FOLDERS = [['inbox', 'Inbox'], ['drafts', 'Drafts'], ['sent', 'Sent Items'], ['archive', 'Archive'], ['junk', 'Junk Email'], ['deleted', 'Deleted Items']]
const previewOf = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&\w+;/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 140)
function mailOf(db, user) {
  if (!db.outlook?.[user.id]) fail(409, 'outlook_not_connected', 'Connect your Outlook first')
  db.mail ||= {}
  if (db.mail[user.id]) return db.mail[user.id]
  const ago = (h) => new Date(Date.now() - h * 3600000).toISOString()
  const me = { name: user.name, email: user.email }
  const cs = db.leads.slice(0, 4).map((l) => ({ name: l.contacts[0].name, email: l.contacts[0].email || 'client@example.com', company: l.company }))
  const mk = (i, folder, from, to, hours, subject, html, more = {}) => ({ id: `demo-mail-${i}`, conversation_id: `demo-conv-${i}`, folder, subject, from, to, cc: [], received_at: folder === 'sent' || folder === 'drafts' ? null : ago(hours), sent_at: ago(hours), is_read: folder !== 'inbox' || i > 3, html, preview: previewOf(html), ...more })
  const c = (n) => ({ name: cs[n].name, email: cs[n].email })
  return (db.mail[user.id] = [
    mk(1, 'inbox', c(0), [me], 1, 'Re: Compliance quotation', `<p>Dear ${user.name},</p><p>Thank you for the quotation for ${cs[0].company}. Could you confirm whether the fee includes the DSC for both directors?</p><p>Regards,<br>${cs[0].name}</p>`),
    mk(2, 'inbox', c(1), [me], 5, 'Documents for the annual filing', `<p>Hello,</p><p>Please find the board resolution and the PAN copies attached. Tell me if anything else is needed.</p><p>${cs[1].name}</p>`, { has_attachments: true, attachments: [{ id: 'a1', name: 'Board_resolution.pdf', content_type: 'application/pdf', size: 184320 }, { id: 'a2', name: 'PAN_copies.zip', content_type: 'application/zip', size: 2411724 }] }),
    mk(3, 'inbox', { name: 'MCA Updates', email: 'newsletter@example.org' }, [me], 20, 'This week in company law', '<p>Three changes to note this week.</p><p><img src="https://example.org/banner.png" alt="Banner" width="560"></p><ul><li>Form filing dates extended</li><li>New LLP rules</li><li>Fee revision</li></ul>'),
    mk(4, 'inbox', c(2), [me, { name: 'Accounts', email: 'accounts@example.com' }], 30, 'Payment made', `<p>Hi,</p><p>We have paid the advance for ${cs[2].company} today by NEFT. Please share the receipt.</p><p>Thanks,<br>${cs[2].name}</p>`),
    mk(5, 'inbox', c(3), [me], 52, 'Meeting next week?', `<p>Can we speak on Tuesday about the registered office change?</p><p>${cs[3].name}</p>`),
    mk(6, 'sent', me, [c(0)], 26, 'Compliance quotation', `<p>Dear ${cs[0].name},</p><p>Please find our quotation for ${cs[0].company}. It is valid for 15 days.</p><p>Regards,<br>${user.name}</p>`),
    mk(7, 'sent', me, [c(2)], 49, 'Advance invoice', `<p>Dear ${cs[2].name},</p><p>The advance invoice is attached.</p>`, { has_attachments: true, attachments: [{ id: 'a1', name: 'Invoice_advance.pdf', content_type: 'application/pdf', size: 96211 }] }),
    mk(8, 'drafts', me, [c(3)], 3, 'Registered office change', '<p>Dear client,</p><p>The steps for the change are…</p>'),
  ])
}
function mailView(db, { html, attachments, folder, ...m }) {
  const emails = [m.from.email, ...m.to.map((t) => t.email)].map((e) => (e || '').toLowerCase())
  const lead = db.leads.find((l) => l.contacts.some((c) => c.email && emails.includes(c.email.toLowerCase())))
  return { has_attachments: false, is_draft: folder === 'drafts', ...m, folder, lead_id: lead?.id || null, lead_name: lead?.company || null }
}

const emailView = (db, { html, ...e }) => ({ file_name: '', template: '', kind: 'quotation', ...e, company: db.leads.find((l) => l.id === e.lead_id)?.company || '', creator_name: nameOf(db, e.created_by) })
const importView = (db, i) => ({ ...i, creator_name: nameOf(db, i.created_by) })

function totals(c) {
  const subtotal = c.items.reduce((s, i) => s + i.quantity * i.unit_price, 0)
  const base = subtotal - c.discount
  const pct = (bps) => `${bps / 100}%`
  const amount = Math.round((base * c.tax_bps) / 10000)
  let taxes = []
  if (c.tax_mode === 'gst') taxes = [{ label: `GST @${pct(c.tax_bps)}`, amount }]
  if (c.tax_mode === 'vat') taxes = [{ label: `VAT @${pct(c.tax_bps)}`, amount }]
  if (c.tax_mode === 'cgst_sgst') {
    const half = Math.round(amount / 2)
    taxes = [{ label: `CGST @${pct(c.tax_bps / 2)}`, amount: half }, { label: `SGST @${pct(c.tax_bps / 2)}`, amount: amount - half }]
  }
  const total = base + taxes.reduce((s, t) => s + t.amount, 0)
  return { subtotal, discount: c.discount, taxes, total, in_words: inWords(total, c.currency) }
}

const quoteListView = (db, q) => {
  const { content, ...rest } = q
  return {
    ...rest,
    company: db.leads.find((l) => l.id === q.lead_id)?.company || '',
    expired: ['ready', 'sent'].includes(q.status) && content.valid_until < today(),
    currency: content.currency,
    total: totals(content).total,
    valid_until: content.valid_until,
  }
}
const quoteView = (db, q) => {
  const email = db.emails.filter((e) => e.quotation_id === q.id).sort(byNewest)[0]
  return { ...quoteListView(db, q), content: q.content, totals: totals(q.content), email: email ? emailView(db, email) : null, reminders: reminderView(db, q) }
}
const paymentView = (db, p) => ({ ...p, creator_name: nameOf(db, p.created_by) })
const paymentsView = (db, q) => {
  const data = (db.payments || []).filter((p) => p.quotation_id === q.id).sort(byNewest).map((p) => paymentView(db, p))
  const total = totals(q.content).total
  const paid = data.reduce((sum, p) => sum + p.amount, 0)
  return { data, summary: { currency: q.content.currency || 'INR', total, paid, balance: Math.max(0, total - paid) } }
}
// Reminders are off for quotations sent before the feature; a new send turns them on.
const reminderView = (db, q) => {
  if (q.status !== 'sent') return null
  const r = (db.reminders || {})[q.id] || { enabled: false }
  const days = db.settings.reminder_days ?? 3
  const next = new Date(Date.now() + days * 86400000); next.setHours(10, 0, 0, 0)
  const status = !days ? 'disabled' : !r.enabled ? 'off'
    : db.leads.find((l) => l.id === q.lead_id)?.stage === 'lost' ? 'lead_lost'
      : !db.outlook?.[q.created_by] ? 'not_connected'
        : q.valid_until && next > new Date(q.valid_until) ? 'ended' : 'scheduled'
  return { enabled: r.enabled, status, next_at: status === 'scheduled' ? next.toISOString() : null, sent: 0, last_sent_at: null }
}
const quoteData = (q) => ({ quotation_id: q.id, number: q.number, revision: q.revision, currency: q.content.currency, total: totals(q.content).total })

const log = (db, lead_id, user, kind, data) =>
  db.timeline.push({ id: uid(), lead_id, kind, actor_id: user.id, data, created_at: now() })

// ---- the quotation drawn as a page ------------------------------------
// The demo draws with the same templates as the real screens (src/quote).
function draw(db, q, c) {
  const form = fromContent(c, loadExtras(q.id), loadFirm())
  const t = totals(c)
  const ctx = buildCtx({ quotation: q, settings: db.settings, sender: db.users.find((u) => u.id === q.created_by), totals: t, form })
  const subject = subjectLine(form, ctx)
  return { html: docPage(renderQuotation(form, ctx), { title: subject }), subject, totals: t, form, ctx }
}

// ---- small checks -------------------------------------------------------
const LEAD_FIELDS = ['company', 'entity_type', 'entity_id', 'incorporated_on', 'email', 'state', 'district', 'city', 'registered_address', 'roc', 'nic_code', 'industry', 'sector', 'paid_up_capital', 'authorized_capital', 'profile_url', 'contacts']
const NULLABLE = ['incorporated_on', 'paid_up_capital', 'authorized_capital']
const STAGES = ['new', 'ringing', 'contacted', 'qualified', 'quoted', 'won', 'lost']

function checkContacts(contacts, fields) {
  if (!Array.isArray(contacts) || contacts.length < 1) fields.contacts = 'at least one contact is required'
  else
    contacts.forEach((c, i) => {
      if (!c.name?.trim()) fields[`contacts[${i}].name`] = 'is required'
      if (!c.email?.trim() && !c.phone?.trim()) fields[`contacts[${i}].email`] = 'an email or a phone number is required'
    })
}
function onlyFields(body, allowed) {
  const extra = Object.keys(body || {}).find((k) => !allowed.includes(k))
  if (extra) fail(400, 'bad_request', `Unknown field "${extra}"`)
}
function checkContent(c, prefix = '') {
  const f = {}
  const p = (k) => prefix + k
  if (!c.title?.trim()) f[p('title')] = 'is required'
  if (!c.fees_heading?.trim()) f[p('fees_heading')] = 'is required'
  if (!c.package_label?.trim()) f[p('package_label')] = 'is required'
  if (!c.items?.length) f[p('items')] = 'at least one item is required'
  c.items?.forEach((i, k) => {
    if (!i.description?.trim()) f[p(`items[${k}].description`)] = 'is required'
    if (!(i.quantity >= 1 && i.quantity <= 10000)) f[p(`items[${k}].quantity`)] = 'must be between 1 and 10000'
    if (!(i.unit_price >= 0)) f[p(`items[${k}].unit_price`)] = 'must not be negative'
  })
  const sub = (c.items || []).reduce((s, i) => s + i.quantity * i.unit_price, 0)
  if (c.discount < 0 || c.discount > sub) f[p('discount')] = 'must be between 0 and the sum of the items'
  c.facts?.forEach((x, k) => {
    if (!x.label?.trim()) f[p(`facts[${k}].label`)] = 'is required'
    if (!x.value?.trim()) f[p(`facts[${k}].value`)] = 'is required'
  })
  return f
}
function checkQuoteContent(c) {
  const f = checkContent(c)
  if (!c.recipient_company?.trim()) f.recipient_company = 'is required'
  if (!c.recipient_name?.trim()) f.recipient_name = 'is required'
  if (!c.issued_on) f.issued_on = 'is required'
  if (!c.valid_until) f.valid_until = 'is required'
  else if (c.issued_on && c.valid_until < c.issued_on) f.valid_until = 'must not be before issued_on'
  if (Object.keys(f).length) invalid(f)
}
const CONTENT_FIELDS = ['recipient_company', 'recipient_name', 'recipient_email', 'issued_on', 'valid_until', 'period', 'title', 'introduction', 'info_box', 'next_steps', 'scope', 'add_ons', 'highlights', 'facts', 'fees_heading', 'package_label', 'show_breakup', 'currency', 'items', 'discount', 'tax_mode', 'tax_bps', 'important_note', 'why_us', 'resource', 'closing']
const tidy = (c) => {
  for (const k of ['info_box', 'next_steps', 'add_ons', 'highlights', 'important_note']) c[k] = { ...c[k], points: (c[k].points || []).filter((x) => x.trim()) }
  return c
}

// ---- routes -------------------------------------------------------------
const isAdmin = (u) => u.role === 'admin' || u.role === 'super_admin'
const admin = (ctx) => isAdmin(ctx.user) || fail(403, 'forbidden', 'Only an admin can do this')
const ROLES = [
  { code: 'agent', name: 'Agent', description: 'Works on all leads' },
  { code: 'admin', name: 'Admin', description: 'Also assigns leads, manages agents and changes quotation settings' },
  { code: 'super_admin', name: 'Super admin', description: 'Also manages admins' },
]
// May this user give the role to someone (and so manage people who have it)?
const canGive = (user, role) => (user.role === 'super_admin' ? true : user.role === 'admin' ? role === 'agent' : false)
const forbidden = () => fail(403, 'forbidden', 'You may not do this')

// ---- documents asked from a client ----------------------------------------
const DOC_LIMITS = { max_file_size: 26214400, max_files_per_document: 10, file_types: ['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic'] }
const liveFiles = (it) => it.files.filter((f) => f.status !== 'pending_upload')
const itemStatus = (it) => { const f = liveFiles(it); return !f.length ? 'pending' : f.some((x) => x.status === 'uploaded') ? 'uploaded' : f.some((x) => x.status === 'accepted') ? 'accepted' : 'rejected' }
const reqStatus = (r) => (r.closed_at ? 'closed' : r.expires_at < now() ? 'expired' : r.items.every((i) => !i.required || itemStatus(i) === 'accepted') ? 'complete' : 'open')
const fileView = (db, f, staff) => ({ id: f.id, file_name: f.file_name, content_type: f.content_type, size: f.size, status: f.status, rejection_reason: f.rejection_reason, uploaded_at: f.uploaded_at, ...(staff ? { reviewer_name: nameOf(db, f.reviewed_by), reviewed_at: f.reviewed_at } : {}) })
const itemView = (db, it, staff) => ({ id: it.id, name: it.name, note: it.note, required: it.required, status: itemStatus(it), files: liveFiles(it).map((f) => fileView(db, f, staff)) })
const docView = (db, r) => ({
  id: r.id, lead_id: r.lead_id, company: db.leads.find((l) => l.id === r.lead_id)?.company || '', code: r.code, link: `${location.origin}/u/${r.code}`,
  title: r.title, note: r.note, contact_name: r.contact_name, contact_email: r.contact_email, contact_phone: r.contact_phone, status: reqStatus(r),
  expires_at: r.expires_at, closed_at: r.closed_at, submitted_at: r.submitted_at, creator_name: nameOf(db, r.created_by), created_at: r.created_at, updated_at: r.updated_at,
  items: r.items.map((it) => itemView(db, it, true)),
})
const portalView = (db, r) => ({ company: db.leads.find((l) => l.id === r.lead_id)?.company || '', title: r.title, note: r.note, contact_name: r.contact_name, status: reqStatus(r), expires_at: r.expires_at, submitted_at: r.submitted_at, ...DOC_LIMITS, items: r.items.map((it) => itemView(db, it, false)) })
const docReq = (db, id) => db.docRequests.find((r) => r.id === id) || notFound()
const docOfItem = (db, itemId) => db.docRequests.find((r) => r.items.some((i) => i.id === itemId)) || notFound()
const docOfFile = (db, fileId) => db.docRequests.find((r) => r.items.some((i) => i.files.some((f) => f.id === fileId))) || notFound()
const docLog = (db, r, actor, kind, more = {}) => db.timeline.push({ id: uid(), lead_id: r.lead_id, kind, actor_id: actor ? actor.id : null, data: { title: r.title, contact_name: r.contact_name, ...more }, created_at: now() })
const days = (n) => new Date(Date.now() + n * 86400000).toISOString()
const validDays = (n) => (Number.isInteger(n) && n >= 1 && n <= 90) || invalid({ valid_days: 'must be from 1 to 90' })
const docItem = (b) => { if (!b.name?.trim()) invalid({ name: 'is required' }); return { id: uid(), name: b.name.trim(), note: (b.note || '').trim(), required: b.required !== false, files: [] } }
const digits = (v) => String(v || '').replace(/\D/g, '')

// The client's page: no staff sign-in, its own short-lived token.
function portal(db, method, pathname, body, token, form) {
  let m
  if ((m = pathname.match(/^\/portal\/links\/([^/]+)(\/session)?$/))) {
    const r = db.docRequests.find((x) => x.code === m[1]) || fail(404, 'link_not_found', 'This link does not exist')
    const status = reqStatus(r)
    if (!m[2] && method === 'GET') {
      const [u, d] = (r.contact_email || '').split('@')
      return { company: db.leads.find((l) => l.id === r.lead_id)?.company || '', title: r.title, contact_name: r.contact_name, status, expires_at: r.expires_at, email_hint: d ? `${u[0]}••••@${d}` : '', phone_hint: r.contact_phone ? '••••••' + digits(r.contact_phone).slice(-4) : '' }
    }
    if (m[2] && method === 'POST') {
      if (status === 'closed') fail(410, 'link_closed', 'This request has been closed')
      if (status === 'expired') fail(410, 'link_expired', 'This link has expired')
      const typed = String(body.identifier || '').trim().toLowerCase()
      const ok = typed && (typed === (r.contact_email || '').toLowerCase() || (digits(typed).length >= 7 && digits(r.contact_phone).endsWith(digits(typed).slice(-10))))
      if (!ok) fail(401, 'not_recognised', 'That phone number or email does not match what we have. Please check and try again.')
      const t = `portal-${uid()}`
      db.portalSessions[t] = { request_id: r.id, expires_at: new Date(Date.now() + 7200000).toISOString() }
      return [201, { token: t, expires_at: db.portalSessions[t].expires_at }]
    }
  }
  const s = db.portalSessions[token]
  const r = s && s.expires_at > now() && db.docRequests.find((x) => x.id === s.request_id)
  if (!r || ['closed', 'expired'].includes(reqStatus(r))) fail(401, 'portal_sign_in', 'Please confirm who you are again')
  if (method === 'GET' && pathname === '/portal/request') return portalView(db, r)
  if (method === 'POST' && pathname === '/portal/submit') { r.submitted_at = now(); docLog(db, r, null, 'documents_submitted'); return portalView(db, r) }
  if (method === 'POST' && (m = pathname.match(/^\/portal\/items\/([^/]+)\/files$/))) {
    const it = r.items.find((i) => i.id === m[1]) || notFound()
    const up = form?.get('file')
    if (!up || !up.size) invalid({ file: 'is empty' })
    if (!DOC_LIMITS.file_types.includes(up.type)) invalid({ file: 'is not an accepted type' })
    if (up.size > DOC_LIMITS.max_file_size) fail(413, 'too_large', 'The file is larger than 25 MB')
    if (liveFiles(it).length >= DOC_LIMITS.max_files_per_document) fail(409, 'too_many_files', 'This document already has 10 files')
    const file = { id: uid(), file_name: up.name, content_type: up.type, size: up.size, status: 'uploaded', rejection_reason: '', uploaded_at: now(), reviewed_by: null, reviewed_at: null }
    it.files.push(file)
    docLog(db, r, null, 'document_uploaded', { document: it.name, file_name: file.file_name })
    return [201, fileView(db, file, false)]
  }
  if ((m = pathname.match(/^\/portal\/files\/([^/]+)$/))) {
    const it = r.items.find((i) => i.files.some((f) => f.id === m[1])) || notFound()
    const file = it.files.find((f) => f.id === m[1])
    if (method === 'DELETE') {
      if (file.status === 'accepted') fail(409, 'accepted', 'An accepted file cannot be removed')
      it.files = it.files.filter((f) => f.id !== file.id)
      docLog(db, r, null, 'document_removed', { document: it.name, file_name: file.file_name })
      return undefined
    }
  }
  notFound()
}

// ---- outsourced work ---------------------------------------------------
const WORK_TEXT = ['work', 'firm_name', 'contact_person', 'mobile', 'email', 'gstin', 'pan', 'address', 'bank_details', 'notes']
const WORK_FIELDS = [...WORK_TEXT, 'cost', 'paid', 'status', 'due_on']
const workView = (db, o) => ({ ...o, creator_name: nameOf(db, o.created_by) })
function workBody(old, body) {
  const o = { cost: null, paid: 0, status: 'planned', due_on: null, ...Object.fromEntries(WORK_TEXT.map((k) => [k, ''])), ...Object.fromEntries(WORK_FIELDS.filter((k) => k in old).map((k) => [k, old[k]])) }
  for (const k of WORK_FIELDS) if (k in body) o[k] = WORK_TEXT.includes(k) ? String(body[k] ?? '').trim() : body[k]
  o.gstin = o.gstin.toUpperCase(); o.pan = o.pan.toUpperCase(); o.paid = o.paid ?? 0; o.status = o.status ?? 'planned'; o.due_on = o.due_on || null
  const f = {}
  if (!o.work) f.work = 'is required'
  if (!o.firm_name) f.firm_name = 'is required'
  if (o.cost == null) f.cost = 'is required'
  else if (o.cost < 0) f.cost = 'must not be negative'
  if (o.paid > o.cost) f.paid = 'must not be more than the cost'
  if (!['planned', 'in_progress', 'completed', 'cancelled'].includes(o.status)) f.status = 'is not a status'
  if (o.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(o.gstin)) f.gstin = 'must be a valid GSTIN'
  if (o.pan && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(o.pan)) f.pan = 'must be a valid PAN'
  if (o.email && !/^\S+@\S+\.\S+$/.test(o.email)) f.email = 'must be a valid email address'
  if (Object.keys(f).length) invalid(f)
  return o
}
// Revenue is the accepted quotations before tax; cancelled work does not count.
function pnlOf(db, leadId) {
  const accepted = db.quotations.filter((q) => q.lead_id === leadId && q.status === 'accepted')
  const inr = accepted.filter((q) => q.content.currency === 'INR')
  const revenue = inr.reduce((s, q) => { const t = totals(q.content); return s + t.subtotal - t.discount }, 0)
  const live = db.outsourcing.filter((o) => o.lead_id === leadId && o.status !== 'cancelled')
  const cost = live.reduce((s, o) => s + o.cost, 0), paid = live.reduce((s, o) => s + o.paid, 0)
  const other = {}
  for (const q of accepted.filter((x) => x.content.currency !== 'INR')) {
    const t = totals(q.content), c = (other[q.content.currency] ||= { currency: q.content.currency, quotations: 0, before_tax: 0, tax: 0, total: 0 })
    c.quotations++; c.before_tax += t.subtotal - t.discount; c.total += t.total; c.tax = c.total - c.before_tax
  }
  return { currency: 'INR', revenue, accepted_quotations: inr.length, outsourcing_cost: cost, outsourcing_paid: paid, outsourcing_due: cost - paid, profit: revenue - cost, margin_bps: revenue ? Math.round(((revenue - cost) / revenue) * 10000) : null, other_currencies: Object.values(other) }
}
const lead = (db, id) => db.leads.find((l) => l.id === id) || notFound()
const quote = (db, id) => db.quotations.find((q) => q.id === id) || notFound()
const newerExists = (db, q) => db.quotations.some((x) => x.number === q.number && x.revision > q.revision)
const tempPassword = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10)
const waitingEmail = (db, q) => db.emails.find((e) => e.quotation_id === q.id && e.status === 'draft')

function markSent(db, user, q) {
  ;(db.reminders ||= {})[q.id] = { enabled: true, set_at: now() } // reminders start with a send
  const email = waitingEmail(db, q) || fail(409, 'no_email', 'No email is waiting to be sent')
  const resent = q.status !== 'ready'
  email.status = 'sent'
  email.sent_at = now()
  if (!resent) {
    q.status = 'sent'
    q.sent_at = now()
    db.quotations.filter((x) => x.number === q.number && x.revision < q.revision && x.status === 'sent').forEach((x) => (x.status = 'superseded'))
    const l = lead(db, q.lead_id)
    if (['new', 'ringing', 'contacted', 'qualified'].includes(l.stage)) {
      log(db, l.id, user, 'stage_changed', { from: l.stage, to: 'quoted' })
      l.stage = 'quoted'
    }
  }
  q.updated_at = now()
  log(db, q.lead_id, user, resent ? 'quotation_resent' : 'quotation_sent', { ...quoteData(q), to: email.to })
}

const newsOf = (db, id) => (db.newsletters ||= []).find((n) => n.id === id) || fail(404, 'not_found', 'No such newsletter')
const newsView = (db, n) => ({ ...n, sender_name: nameOf(db, n.sent_by), creator_name: nameOf(db, n.created_by) })
function newsCheck(body, isNew) {
  onlyFields(body, ['subject', 'html', 'text', 'content'])
  const f = {}
  if (isNew || 'subject' in body) {
    const s = typeof body.subject === 'string' ? body.subject.trim() : ''
    if (!s) f.subject = 'is required'
    else if (s.length > 300 || /[\r\n]/.test(s)) f.subject = 'must be one line of up to 300 characters'
  }
  if ('html' in body && (typeof body.html !== 'string' || body.html.length > 5000000)) f.html = 'is too long'
  if ('text' in body && (typeof body.text !== 'string' || body.text.length > 200000)) f.text = 'is too long'
  if ('content' in body && (typeof body.content !== 'object' || body.content === null || Array.isArray(body.content))) f.content = 'must be an object'
  if (Object.keys(f).length) invalid(f)
}

const LEAD_FILTERS = ['q', 'stage', 'source', 'entity_type', 'state', 'sector', 'import_id', 'incorporated_from', 'incorporated_to', 'assigned_to', 'escalated', 'acted_by', 'created_from', 'created_to']
function leadsMatching(db, user, q) {
  if (q.stage && !STAGES.includes(q.stage)) fail(400, 'bad_request', 'stage has an invalid value')
  const needle = (q.q || '').toLowerCase()
  const who = q.assigned_to === 'me' ? user.id : q.assigned_to
  const list = db.leads
      .filter((l) =>
        (!needle || [l.company, l.entity_id, ...l.contacts.flatMap((c) => [c.name, c.email, c.phone])].join(' ').toLowerCase().includes(needle)) &&
        (!q.stage || l.stage === q.stage) &&
        (!q.source || l.source === q.source) &&
        (!q.entity_type || l.entity_type === q.entity_type) &&
        (!q.state || l.state.toLowerCase() === q.state.toLowerCase()) &&
        (!q.sector || l.sector.toLowerCase() === q.sector.toLowerCase()) &&
        (!who || (who === 'none' ? !l.assigned_to : l.assigned_to === who)) &&
        (!q.import_id || l.import_id === q.import_id) &&
        (!q.escalated || (q.escalated === 'true') === db.escalations.some((e) => e.lead_id === l.id && !e.resolved_at)) &&
        (!q.incorporated_from || (l.incorporated_on && l.incorporated_on >= q.incorporated_from)) &&
        (!q.incorporated_to || (l.incorporated_on && l.incorporated_on <= q.incorporated_to)) &&
        (!q.created_from || l.created_at >= new Date(q.created_from).toISOString()) &&
        (!q.created_to || l.created_at < new Date(q.created_to).toISOString()))
      .sort(byNewest)
    return list
}

const routes = [
  ['POST', '/auth/logout', ({ db, token }) => void delete db.sessions[token]],
  ['GET', '/auth/me', ({ user }) => sessionUser(user)],
  ['POST', '/auth/change-password', ({ db, user, body }) => {
    const f = {}
    if (body.current_password !== user.password) f.current_password = 'is wrong'
    const n = body.new_password || ''
    if (n.length < 12) f.new_password = 'must be at least 12 characters'
    else if (n.length > 128) f.new_password = 'must be at most 128 characters'
    else if (n === user.password) f.new_password = 'must differ from the current password'
    if (Object.keys(f).length) invalid(f)
    user.password = n
    user.must_change_password = false
  }],

  ['GET', '/users', ({ db }) => ({ data: [...db.users].sort((a, b) => b.active - a.active || a.name.localeCompare(b.name)).map(userView) })],
  ['GET', '/lead-stages', () => ({ data: [
    { value: 'new', label: 'New', description: 'Not called yet', color: '#E0524D', needs_reason: false },
    { value: 'ringing', label: 'Ringing', description: 'Called, but has not picked up', color: '#14B8A6', needs_reason: false },
    { value: 'contacted', label: 'Callback', description: 'Spoken to, to be called back', color: '#E9A23B', needs_reason: false },
    { value: 'qualified', label: 'Qualified', description: 'Interested, and a fit for our services', color: '#8B5CF6', needs_reason: false },
    { value: 'quoted', label: 'Quoted', description: 'A quotation was sent', color: '#4A80F0', needs_reason: false },
    { value: 'won', label: 'Won', description: 'Became a client', color: '#5DBE68', needs_reason: false },
    { value: 'lost', label: 'Lost', description: 'Will not go ahead', color: '#9CA3AF', needs_reason: true },
  ] })],
  ['GET', '/roles', ({ user }) => ({ data: ROLES.map((r) => ({ ...r, can_assign: canGive(user, r.code) })) })],
  ['POST', '/users', (ctx) => {
    admin(ctx)
    const { db, user, body } = ctx
    const f = {}
    if (!/^\S+@\S+\.\S+$/.test(body.email || '')) f.email = 'must be a valid email address'
    if (!body.name?.trim()) f.name = 'is required'
    if (!ROLES.some((r) => r.code === body.role)) f.role = 'is not a role'
    if (Object.keys(f).length) invalid(f)
    if (!canGive(user, body.role)) forbidden()
    if (db.users.some((u) => u.email === body.email.toLowerCase())) fail(409, 'email_taken', 'A user with this email exists')
    const password = tempPassword()
    const u = { id: uid(), email: body.email.toLowerCase(), name: body.name.trim(), designation: body.designation || '', phone: body.phone || '', role: body.role, active: true, must_change_password: true, created_at: now(), password }
    db.users.push(u)
    return [201, { user: userView(u), temporary_password: password }]
  }],
  ['PATCH', '/users/:id', (ctx, id) => {
    admin(ctx)
    const { db, user, body } = ctx
    onlyFields(body, ['name', 'designation', 'phone', 'role', 'active'])
    const u = db.users.find((x) => x.id === id) || notFound()
    // An admin cannot manage admins or super admins, except their own name,
    // designation and phone.
    if (!canGive(user, u.role) && !(u.id === user.id && !('role' in body) && !('active' in body))) forbidden()
    if ('role' in body && !ROLES.some((r) => r.code === body.role)) invalid({ role: 'is not a role' })
    if ('role' in body && body.role !== u.role && !canGive(user, body.role)) forbidden()
    const next = { ...u }
    for (const k of ['name', 'designation', 'phone', 'role', 'active']) if (body[k] != null) next[k] = body[k]
    if (!next.name.trim()) invalid({ name: 'is required' })
    const left = db.users.filter((x) => (x.id === id ? next : x).active && (x.id === id ? next : x).role === 'super_admin').length
    if (!left) fail(409, 'last_admin', 'The last active super admin cannot be demoted or deactivated')
    Object.assign(u, next)
    if (!u.active) for (const t of Object.keys(db.sessions)) if (db.sessions[t] === id) delete db.sessions[t]
    return userView(u)
  }],
  ['POST', '/users/:id/reset-password', (ctx, id) => {
    admin(ctx)
    const u = ctx.db.users.find((x) => x.id === id) || notFound()
    if (!canGive(ctx.user, u.role)) forbidden()
    u.password = tempPassword()
    u.must_change_password = true
    return { user: userView(u), temporary_password: u.password }
  }],

  ['GET', '/leads', ({ db, user, query: q }) => {
    const p = page(leadsMatching(db, user, q), q)
    return { ...p, data: p.data.map((l) => leadView(db, l)) }
  }],
  // Gives every lead that matches the filters to one person. All or nothing.
  ['PUT', '/leads/assignee/by-filter', (ctx) => {
    admin(ctx)
    const { db, user, body, query: q } = ctx
    const known = Object.keys(q).filter((k) => q[k] !== '')
    if (known.some((k) => !LEAD_FILTERS.includes(k))) fail(400, 'bad_request', 'There is a filter that is not known')
    if (known.length === 0) fail(400, 'bad_request', 'At least one filter is needed')
    onlyFields(body, ['user_id', 'expected_total'])
    if (!('user_id' in body)) invalid({ user_id: 'is required' })
    if (body.user_id && !db.users.some((u) => u.id === body.user_id && u.active)) invalid({ user_id: 'must be an active user' })
    const list = leadsMatching(db, user, q)
    if (body.expected_total != null && body.expected_total !== list.length) fail(409, 'total_changed', 'A different number of leads matches now')
    let assigned = 0, unchanged = 0
    for (const l of list) {
      if ((l.assigned_to || null) === (body.user_id || null)) { unchanged++; continue }
      log(db, l.id, user, 'lead_assigned', { from: nameOf(db, l.assigned_to), to: nameOf(db, body.user_id) })
      l.assigned_to = body.user_id || null
      l.updated_at = now()
      assigned++
    }
    return { assigned, unchanged }
  }],
  ['POST', '/leads', ({ db, user, body }) => {
    onlyFields(body, ['source', ...LEAD_FIELDS])
    const f = {}
    if (!['phone', 'whatsapp', 'email', 'referral', 'event', 'other'].includes(body.source)) f.source = 'is required'
    if (!body.company?.trim()) f.company = 'is required'
    checkContacts(body.contacts, f)
    if (Object.keys(f).length) invalid(f)
    if (body.entity_id && db.leads.some((l) => l.entity_id === body.entity_id)) fail(409, 'entity_exists', 'A lead with this CIN or LLPIN exists')
    const l = {
      id: uid(), reference: db.nextRef++, company: body.company.trim(), entity_type: body.entity_type || 'other', entity_id: body.entity_id || '',
      incorporated_on: body.incorporated_on || null, email: body.email || '', state: body.state || '', district: body.district || '', city: body.city || '',
      registered_address: body.registered_address || '', roc: body.roc || '', nic_code: body.nic_code || '', industry: body.industry || '', sector: body.sector || '',
      paid_up_capital: body.paid_up_capital ?? null, authorized_capital: body.authorized_capital ?? null, profile_url: body.profile_url || '',
      contacts: body.contacts.map((c) => ({ id: uid(), name: c.name.trim(), email: c.email || '', phone: c.phone || '' })),
      source: body.source, import_id: null, stage: 'new', lost_reason: '', assigned_to: null, created_at: now(), updated_at: now(),
    }
    db.leads.push(l)
    log(db, l.id, user, 'lead_created', { source: l.source })
    return [201, leadView(db, l)]
  }],
  ['GET', '/leads/:id', ({ db }, id) => leadView(db, lead(db, id))],
  ['PATCH', '/leads/:id', ({ db, user, body }, id) => {
    const l = lead(db, id)
    onlyFields(body, LEAD_FIELDS)
    const f = {}
    if ('company' in body && !body.company?.trim()) f.company = 'is required'
    if ('contacts' in body) checkContacts(body.contacts, f)
    if (Object.keys(f).length) invalid(f)
    if (body.entity_id && db.leads.some((x) => x.id !== id && x.entity_id === body.entity_id)) fail(409, 'entity_exists', 'A lead with this CIN or LLPIN exists')
    const changes = {}
    for (const [k, v] of Object.entries(body)) {
      const value = k === 'contacts' ? v.map((c) => ({ id: uid(), name: c.name.trim(), email: c.email || '', phone: c.phone || '' })) : v ?? (NULLABLE.includes(k) ? null : '')
      if (k !== 'contacts' && l[k] !== value) changes[k] = { from: l[k], to: value }
      l[k] = value
    }
    l.updated_at = now()
    if (Object.keys(changes).length) log(db, id, user, 'lead_updated', changes)
    return leadView(db, l)
  }],
  ['PUT', '/leads/:id/stage', ({ db, user, body }, id) => {
    const l = lead(db, id)
    const f = {}
    if (!STAGES.includes(body.stage)) f.stage = 'is not a stage'
    else if (body.stage === 'lost' && !body.lost_reason?.trim()) f.lost_reason = 'is required'
    else if (body.stage !== 'lost' && body.lost_reason) f.lost_reason = 'is only allowed for lost'
    if (Object.keys(f).length) invalid(f)
    if (l.stage !== body.stage) log(db, id, user, 'stage_changed', { from: l.stage, to: body.stage, ...(body.stage === 'lost' ? { lost_reason: body.lost_reason } : {}) })
    l.stage = body.stage
    l.lost_reason = body.stage === 'lost' ? body.lost_reason.trim() : ''
    l.updated_at = now()
    return leadView(db, l)
  }],
  ['PUT', '/leads/assignee', (ctx) => {
    admin(ctx)
    const { db, user, body } = ctx
    onlyFields(body, ['lead_ids', 'user_id'])
    const f = {}
    if (!('user_id' in body)) f.user_id = 'is required'
    else if (body.user_id && !db.users.some((u) => u.id === body.user_id && u.active)) f.user_id = 'must be an active user'
    if (!Array.isArray(body.lead_ids) || body.lead_ids.length < 1 || body.lead_ids.length > 500) f.lead_ids = 'must hold 1 to 500 leads'
    else if (body.lead_ids.some((id) => !db.leads.some((l) => l.id === id))) f.lead_ids = 'holds a lead that does not exist'
    if (Object.keys(f).length) invalid(f)
    let assigned = 0, unchanged = 0
    for (const id of new Set(body.lead_ids)) {
      const l = lead(db, id)
      if ((l.assigned_to || null) === (body.user_id || null)) { unchanged++; continue }
      log(db, id, user, 'lead_assigned', { from: nameOf(db, l.assigned_to), to: nameOf(db, body.user_id) })
      l.assigned_to = body.user_id || null
      l.updated_at = now()
      assigned++
    }
    return { assigned, unchanged }
  }],
  ['GET', '/leads/:id/document-requests', ({ db }, id) => { lead(db, id); return { data: db.docRequests.filter((r) => r.lead_id === id).sort(byNewest).map((r) => docView(db, r)) } }],
  ['POST', '/leads/:id/document-requests', ({ db, user, body }, id) => {
    const l = lead(db, id)
    onlyFields(body, ['title', 'note', 'contact_id', 'valid_days', 'items'])
    const f = {}
    if (!body.title?.trim() || body.title.length > 200) f.title = 'is required, up to 200 characters'
    const c = l.contacts.find((x) => x.id === body.contact_id)
    if (!c) f.contact_id = 'is not a contact of this lead'
    if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 30) f.items = 'must hold 1 to 30 documents'
    if (Object.keys(f).length) invalid(f)
    validDays(body.valid_days ?? 14)
    const r = { id: uid(), lead_id: id, code: uid().replace(/-/g, '').slice(0, 10), title: body.title.trim(), note: (body.note || '').trim(), contact_name: c.name, contact_email: c.email, contact_phone: c.phone, expires_at: days(body.valid_days ?? 14), closed_at: null, submitted_at: null, created_by: user.id, created_at: now(), updated_at: now(), items: body.items.map(docItem) }
    db.docRequests.push(r)
    docLog(db, r, user, 'document_request_created')
    return [201, docView(db, r)]
  }],
  ['PATCH', '/document-requests/:id', ({ db, user, body }, id) => {
    const r = docReq(db, id)
    onlyFields(body, ['title', 'note', 'valid_days', 'closed'])
    if ('title' in body && !body.title?.trim()) invalid({ title: 'is required' })
    if ('valid_days' in body) { validDays(body.valid_days); r.expires_at = days(body.valid_days) }
    if (body.closed === false && r.expires_at < now()) invalid({ valid_days: 'is needed: the link has expired' })
    if ('title' in body) r.title = body.title.trim()
    if ('note' in body) r.note = (body.note || '').trim()
    const was = !!r.closed_at
    if (body.closed === true) r.closed_at = r.closed_at || now()
    if (body.closed === false) r.closed_at = null
    r.updated_at = now()
    docLog(db, r, user, body.closed === true && !was ? 'document_request_closed' : body.closed === false && was ? 'document_request_reopened' : 'document_request_updated')
    return docView(db, r)
  }],
  ['POST', '/document-requests/:id/items', ({ db, user, body }, id) => {
    const r = docReq(db, id)
    onlyFields(body, ['name', 'note', 'required'])
    if (r.items.length >= 30) invalid({ items: 'at most 30 documents' })
    const it = docItem(body)
    r.items.push(it)
    docLog(db, r, user, 'document_item_added', { document: it.name })
    return [201, docView(db, r)]
  }],
  ['DELETE', '/document-items/:id', ({ db, user }, id) => {
    const r = docOfItem(db, id)
    const it = r.items.find((i) => i.id === id)
    if (liveFiles(it).length) fail(409, 'has_files', 'Files were uploaded for this document')
    if (r.items.length === 1) fail(409, 'last_document', 'It is the only document')
    r.items = r.items.filter((i) => i.id !== id)
    docLog(db, r, user, 'document_item_removed', { document: it.name })
  }],
  ['POST', '/document-files/:id/review', ({ db, user, body }, id) => {
    const r = docOfFile(db, id)
    const it = r.items.find((i) => i.files.some((f) => f.id === id))
    const file = it.files.find((f) => f.id === id)
    if (!['accepted', 'rejected'].includes(body.status)) invalid({ status: 'must be accepted or rejected' })
    if (body.status === 'rejected' && !body.reason?.trim()) invalid({ reason: 'is required' })
    Object.assign(file, { status: body.status, rejection_reason: body.status === 'rejected' ? body.reason.trim() : '', reviewed_by: user.id, reviewed_at: now() })
    docLog(db, r, user, 'document_reviewed', { document: it.name, file_name: file.file_name, status: file.status, reason: file.rejection_reason })
    return docView(db, r)
  }],
  // The demo keeps no file contents: the "download" is a small note.
  ['GET', '/document-files/:id/download', ({ db }, id) => {
    const r = docOfFile(db, id)
    const file = r.items.flatMap((i) => i.files).find((f) => f.id === id)
    return { url: URL.createObjectURL(new Blob([`Demo: "${file.file_name}" would open here. The demo does not keep uploaded files.`], { type: 'text/plain' })), expires_at: new Date(Date.now() + 300000).toISOString() }
  }],
  ['GET', '/leads/:id/outsourcing', ({ db }, id) => { lead(db, id); return { data: db.outsourcing.filter((o) => o.lead_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at)).map((o) => workView(db, o)), pnl: pnlOf(db, id) } }],
  ['GET', '/leads/:id/pnl', ({ db }, id) => { lead(db, id); return pnlOf(db, id) }],
  ['POST', '/leads/:id/outsourcing', ({ db, user, body }, id) => {
    lead(db, id)
    onlyFields(body, WORK_FIELDS)
    const o = { id: uid(), lead_id: id, ...workBody({}, body), created_by: user.id, created_at: now(), updated_at: now() }
    db.outsourcing.push(o)
    log(db, id, user, 'outsourcing_added', { work: o.work, firm_name: o.firm_name, cost: o.cost, status: o.status })
    return [201, workView(db, o)]
  }],
  ['PATCH', '/outsourcing/:id', ({ db, user, body }, id) => {
    const o = db.outsourcing.find((x) => x.id === id) || notFound()
    onlyFields(body, WORK_FIELDS)
    const next = workBody(o, body)
    const changes = Object.fromEntries(Object.keys(next).filter((k) => next[k] !== o[k]).map((k) => [k, { from: o[k], to: next[k] }]))
    Object.assign(o, next, { updated_at: now() })
    if (Object.keys(changes).length) log(db, o.lead_id, user, 'outsourcing_updated', { work: o.work, firm_name: o.firm_name, cost: o.cost, status: o.status, changes })
    return workView(db, o)
  }],
  ['DELETE', '/outsourcing/:id', ({ db, user }, id) => {
    const o = db.outsourcing.find((x) => x.id === id) || notFound()
    if (o.created_by !== user.id && !isAdmin(user)) forbidden()
    db.outsourcing = db.outsourcing.filter((x) => x.id !== id)
    log(db, o.lead_id, user, 'outsourcing_removed', { work: o.work, firm_name: o.firm_name, cost: o.cost, status: o.status })
  }],
  ['POST', '/leads/:id/escalations', ({ db, user, body }, id) => {
    const l = lead(db, id)
    onlyFields(body, ['reason'])
    const reason = (body.reason || '').trim()
    if (reason.length < 1 || reason.length > 5000) invalid({ reason: 'must be 1 to 5000 characters' })
    const e = { id: uid(), lead_id: id, reason, raised_by: user.id, created_at: now(), resolution: '', resolved_by: null, resolved_at: null }
    db.escalations.push(e)
    log(db, id, user, 'escalation_raised', { escalation_id: e.id, assignee: nameOf(db, l.assigned_to) })
    return [201, escalationView(db, e)]
  }],
  // Newsletters: saved only, the server does not email anyone yet.
  ['GET', '/newsletters', ({ db, query: q }) => {
    if (q.status && !['draft', 'sent'].includes(q.status)) fail(400, 'bad_request', 'status has an invalid value')
    const list = (db.newsletters ||= []).filter((n) => !q.status || n.status === q.status).sort(byNewest)
      .map(({ html, text, content, ...n }) => newsView(db, n))
    return page(list, q)
  }],
  ['POST', '/newsletters', (ctx) => {
    admin(ctx)
    const { db, user, body } = ctx
    newsCheck(body, true)
    const n = { id: uid(), subject: body.subject.trim(), html: body.html || '', text: body.text || '', content: body.content || {}, status: 'draft', sent_at: null, sent_by: null, created_by: user.id, created_at: now(), updated_at: now() }
    ;(db.newsletters ||= []).push(n)
    return [201, newsView(db, n)]
  }],
  ['GET', '/newsletters/:id', ({ db }, id) => newsView(db, newsOf(db, id))],
  ['PATCH', '/newsletters/:id', (ctx, id) => {
    admin(ctx)
    const { db, body } = ctx
    const n = newsOf(db, id)
    if (n.status === 'sent') fail(409, 'already_sent', 'This newsletter is already sent')
    newsCheck(body, false)
    if ('subject' in body) n.subject = body.subject.trim()
    for (const k of ['html', 'text', 'content']) if (k in body) n[k] = body[k]
    n.updated_at = now()
    return newsView(db, n)
  }],
  ['DELETE', '/newsletters/:id', (ctx, id) => {
    admin(ctx)
    const n = newsOf(ctx.db, id)
    if (n.status === 'sent') fail(409, 'already_sent', 'This newsletter is already sent')
    ctx.db.newsletters = ctx.db.newsletters.filter((x) => x.id !== id)
  }],
  ['POST', '/newsletters/:id/mark-sent', (ctx, id) => {
    admin(ctx)
    const n = newsOf(ctx.db, id)
    if (n.status === 'sent') fail(409, 'already_sent', 'This newsletter is already sent')
    Object.assign(n, { status: 'sent', sent_at: now(), sent_by: ctx.user.id, updated_at: now() })
    return newsView(ctx.db, n)
  }],
  ['GET', '/escalations', ({ db, user, query: q }) => {
    if (q.status && !['open', 'resolved'].includes(q.status)) fail(400, 'bad_request', 'status has an invalid value')
    const me = (v) => (v === 'me' ? user.id : v)
    const list = db.escalations
      .filter((e) => mayRead(db, user, e))
      .map((e) => escalationView(db, e))
      .filter((e) =>
        (!q.status || (q.status === 'open') === !e.resolved_at) &&
        (!q.lead_id || e.lead_id === q.lead_id) &&
        (!q.assigned_to || (q.assigned_to === 'none' ? !e.assigned_to : e.assigned_to === me(q.assigned_to))) &&
        (!q.raised_by || e.raised_by === me(q.raised_by)))
      .sort(byNewest)
    return page(list, q)
  }],
  // Clients' replies to our emails. assigned_to is who received it ('me' or a user id).
  ['GET', '/replies', ({ db, user, query: q }) => {
    if (q.unread && !['true', 'false'].includes(q.unread)) fail(400, 'bad_request', 'unread must be true or false')
    const me = (v) => (v === 'me' ? user.id : v)
    const list = (db.replies ||= [])
      .filter((r) => isAdmin(user) || r.received_by === user.id)
      .sort(byNewest)
      .map((r) => replyView(db, r))
      .filter((r) =>
        (!q.lead_id || r.lead_id === q.lead_id) &&
        (q.assigned_to == null || r.received_by === me(q.assigned_to)) &&
        (q.unread == null || (q.unread === 'true') === !r.is_read))
    return page(list, q)
  }],
  ['POST', '/escalations/:id/resolve', ({ db, user, body }, id) => {
    const e = db.escalations.find((x) => x.id === id)
    if (!e || !mayRead(db, user, e)) notFound()
    onlyFields(body, ['resolution'])
    const text = (body.resolution || '').trim()
    if (text.length < 1 || text.length > 5000) invalid({ resolution: 'must be 1 to 5000 characters' })
    if (e.resolved_at) fail(409, 'already_resolved', 'It is already resolved')
    Object.assign(e, { resolution: text, resolved_by: user.id, resolved_at: now() })
    log(db, e.lead_id, user, 'escalation_resolved', { escalation_id: e.id, assignee: nameOf(db, db.leads.find((l) => l.id === e.lead_id)?.assigned_to) })
    return escalationView(db, e)
  }],
  ['PUT', '/leads/:id/assignee', (ctx, id) => {
    admin(ctx)
    const { db, user, body } = ctx
    const l = lead(db, id)
    if (body.user_id && !db.users.some((u) => u.id === body.user_id && u.active)) invalid({ user_id: 'must be an active user' })
    log(db, id, user, 'lead_assigned', { from: nameOf(db, l.assigned_to), to: nameOf(db, body.user_id) })
    l.assigned_to = body.user_id || null
    l.updated_at = now()
    return leadView(db, l)
  }],
  ['GET', '/leads/:id/timeline', ({ db, query }, id) => {
    lead(db, id)
    const p = page(db.timeline.filter((t) => t.lead_id === id).sort(byNewest), query)
    return { ...p, data: p.data.map(({ lead_id, ...t }) => ({ ...t, actor_name: nameOf(db, t.actor_id) })) }
  }],
  ['GET', '/leads/:id/notes', ({ db, query }, id) => {
    const p = page(db.notes.filter((n) => n.lead_id === id).sort(byNewest), query)
    return { ...p, data: p.data.map((n) => noteView(db, n)) }
  }],
  ['POST', '/leads/:id/notes', ({ db, user, body }, id) => {
    lead(db, id)
    if (!body.body?.trim()) invalid({ body: 'is required' })
    const n = { id: uid(), lead_id: id, author_id: user.id, body: body.body.trim(), created_at: now() }
    db.notes.push(n)
    log(db, id, user, 'note_added', { note_id: n.id, body: n.body })
    return [201, noteView(db, n)]
  }],
  ['POST', '/leads/:id/tasks', ({ db, user, body }, id) => {
    lead(db, id)
    const f = {}
    if (!body.title?.trim()) f.title = 'is required'
    if (!body.due_at || isNaN(new Date(body.due_at))) f.due_at = 'is required'
    if (Object.keys(f).length) invalid(f)
    const t = { id: uid(), lead_id: id, title: body.title.trim(), due_at: new Date(body.due_at).toISOString(), assigned_to: body.assigned_to || user.id, completed_at: null, created_at: now() }
    db.tasks.push(t)
    log(db, id, user, 'task_created', { task_id: t.id, title: t.title, due_at: t.due_at, assignee: nameOf(db, t.assigned_to) })
    return [201, taskView(db, t)]
  }],
  ['GET', '/leads/:id/emails', ({ db, query }, id) => {
    const p = page(db.emails.filter((e) => e.lead_id === id).sort(byNewest), query)
    return { ...p, data: p.data.map((e) => emailView(db, e)) }
  }],
  ['POST', '/leads/:id/quotations', ({ db, user, body }, id) => {
    const l = lead(db, id)
    const type = body.type || (l.entity_type === 'other' ? invalid({ type: 'choose which quotation to use' }) : l.entity_type)
    const contact = body.contact_id ? l.contacts.find((c) => c.id === body.contact_id) || invalid({ contact_id: 'is not a contact of this lead' }) : l.contacts[0]
    const base = db.types.find((t) => t.code === type) || invalid({ type: 'choose which quotation to use' })
    const y = new Date().getMonth() >= 3 ? new Date().getFullYear() : new Date().getFullYear() - 1
    const content = tidy({
      ...structuredClone(base.content), recipient_company: l.company, recipient_name: contact.name, recipient_email: contact.email,
      issued_on: today(), valid_until: today(15), period: `FY ${y}-${String(y + 1).slice(2)}`, ...(body.content || {}),
    })
    checkQuoteContent(content)
    const q = { id: uid(), lead_id: id, type, number: `Q-${db.nextQuote++}`, revision: 1, status: 'draft', rejection_reason: '', created_by: user.id, created_at: now(), updated_at: now(), sent_at: null, decided_at: null, content }
    db.quotations.push(q)
    log(db, id, user, 'quotation_created', quoteData(q))
    return [201, quoteView(db, q)]
  }],

  ['GET', '/imports', ({ db, query }) => {
    const p = page([...db.imports].sort(byNewest), query)
    return { ...p, data: p.data.map((i) => importView(db, i)) }
  }],
  ['POST', '/imports', ({ db, user, form }) => {
    const file = form?.get('file')
    if (!file) invalid({ file: 'is required' })
    if (!/\.xlsx$/i.test(file.name)) invalid({ file: 'must be an .xlsx file' })
    const to = form.get('assigned_to') || null
    if (to && to !== user.id && !isAdmin(user)) fail(403, 'forbidden', 'Only an admin can do this')
    // The mock cannot read Excel. It adds one sample lead so the flow can be seen.
    const imp = { id: uid(), filename: file.name, total_rows: 3, leads_created: 1, leads_skipped: 1, contacts_created: 1,
      problems: [{ row: 4, column: 'dateOfIncorporation', message: '"31-31-2026" is not a date, so it was left empty', skipped: false }],
      created_by: user.id, created_at: now() }
    db.imports.push(imp)
    const l = { id: uid(), reference: db.nextRef++, company: `Sample Import ${db.nextRef} Private Limited`, entity_type: 'private_limited', entity_id: `U00000XX2026PTC${5000 + db.nextRef}`, incorporated_on: null, email: '', state: 'Delhi', district: '', city: 'New Delhi', registered_address: '', roc: '', nic_code: '', industry: '', sector: '', paid_up_capital: 10000000, authorized_capital: null, profile_url: '',
      contacts: [{ id: uid(), name: 'Sample Director', email: 'sample.director@example.com', phone: '' }], source: 'excel', import_id: imp.id, stage: 'new', lost_reason: '', assigned_to: to, created_at: now(), updated_at: now() }
    db.leads.push(l)
    log(db, l.id, user, 'lead_created', { source: 'excel', import_id: imp.id })
    return [201, importView(db, imp)]
  }],

  ['GET', '/tasks', ({ db, user, query: q }) => {
    const who = q.assigned_to === 'me' ? user.id : q.assigned_to
    const t0 = now()
    const list = db.tasks
      .filter((t) =>
        (!q.lead_id || t.lead_id === q.lead_id) && (!who || t.assigned_to === who) &&
        (!q.status || (q.status === 'completed' ? t.completed_at : !t.completed_at && (q.status === 'open' || t.due_at < t0))))
      .sort((a, b) => a.due_at.localeCompare(b.due_at))
    const p = page(list, q)
    return { ...p, data: p.data.map((t) => taskView(db, t)) }
  }],
  ['PATCH', '/tasks/:id', ({ db, user, body }, id) => {
    const t = db.tasks.find((x) => x.id === id) || notFound()
    if (body.title != null) t.title = body.title.trim() || invalid({ title: 'is required' })
    if (body.due_at != null) t.due_at = new Date(body.due_at).toISOString()
    if (body.assigned_to != null) t.assigned_to = body.assigned_to
    let kind = 'task_updated'
    if (body.completed === true && !t.completed_at) { t.completed_at = now(); kind = 'task_completed' }
    if (body.completed === false && t.completed_at) { t.completed_at = null; kind = 'task_reopened' }
    log(db, t.lead_id, user, kind, { task_id: t.id, title: t.title, due_at: t.due_at, assignee: nameOf(db, t.assigned_to) })
    return taskView(db, t)
  }],

  ['GET', '/quotation-types', ({ db }) => ({ data: db.types.map((t) => ({ ...t, totals: totals(t.content) })) })],
  ['PATCH', '/quotation-types/:code', (ctx, code) => {
    admin(ctx)
    const { db, body } = ctx
    const t = db.types.find((x) => x.code === code) || notFound()
    onlyFields(body, ['name', 'content'])
    onlyFields(body.content, CONTENT_FIELDS)
    const content = tidy({ ...t.content, ...(body.content || {}) })
    const f = checkContent(content, 'content.')
    if (Object.keys(f).length) invalid(f)
    if (body.name) t.name = body.name
    t.content = content
    t.updated_at = now()
    return { ...t, totals: totals(t.content) }
  }],
  ['GET', '/quotation-settings', ({ db }) => db.settings],
  ['PATCH', '/quotation-settings', (ctx) => {
    admin(ctx)
    const { db, body } = ctx
    onlyFields(body, Object.keys(db.settings).filter((k) => k !== 'updated_at'))
    const next = { ...db.settings }
    for (const [k, v] of Object.entries(body)) next[k] = v ?? ''
    const f = {}
    if (!next.company_name.trim()) f.company_name = 'is required'
    if (!next.signature_company.trim()) f.signature_company = 'is required'
    if (!Number.isInteger(next.reminder_days) || next.reminder_days < 0 || next.reminder_days > 30) f.reminder_days = 'must be a whole number from 0 to 30'
    if (Object.keys(f).length) invalid(f)
    db.settings = { ...next, updated_at: now() }
    return db.settings
  }],

  ['GET', '/quotations', ({ db, query: q }) => {
    const p = page(db.quotations.filter((x) => (!q.lead_id || x.lead_id === q.lead_id) && (!q.status || x.status === q.status)).sort(byNewest), q)
    return { ...p, data: p.data.map((x) => quoteListView(db, x)) }
  }],
  ['GET', '/quotations/:id', ({ db }, id) => quoteView(db, quote(db, id))],
  ['PATCH', '/quotations/:id', ({ db, user, body }, id) => {
    const q = quote(db, id)
    onlyFields(body, CONTENT_FIELDS)
    if (q.status !== 'draft') fail(409, 'not_draft', 'Only a draft can be changed or deleted')
    const content = tidy({ ...q.content, ...body })
    checkQuoteContent(content)
    q.content = content
    q.updated_at = now()
    log(db, q.lead_id, user, 'quotation_updated', quoteData(q))
    return quoteView(db, q)
  }],
  ['POST', '/quotations/:id/preview', ({ db, body }, id) => {
    const q = quote(db, id)
    onlyFields(body, CONTENT_FIELDS)
    if (Object.keys(body).length && q.status !== 'draft') fail(409, 'not_draft', 'Only a draft can be changed or deleted')
    const content = tidy({ ...q.content, ...body })
    checkQuoteContent(content)
    const d = draw(db, q, content)
    return { html: d.html, subject: d.subject, totals: d.totals }
  }],
  ['GET', '/quotations/:id/pdf', ({ db }, id) => {
    const q = quote(db, id)
    return { blob: new Blob([draw(db, q, q.content).html], { type: 'text/html' }) }
  }],
  ['DELETE', '/quotations/:id', ({ db, user }, id) => {
    const q = quote(db, id)
    if (q.status !== 'draft') fail(409, 'not_draft', 'Only a draft can be changed or deleted')
    db.quotations = db.quotations.filter((x) => x.id !== id)
    log(db, q.lead_id, user, 'quotation_deleted', quoteData(q))
  }],
  ['POST', '/quotations/:id/revise', ({ db, user }, id) => {
    const q = quote(db, id)
    if (!['sent', 'rejected'].includes(q.status)) fail(409, 'cannot_revise', 'Only sent or rejected ones can be revised')
    if (newerExists(db, q)) fail(409, 'newer_revision', 'There is a newer revision')
    const n = { ...structuredClone(q), id: uid(), revision: q.revision + 1, status: 'draft', rejection_reason: '', created_by: user.id, created_at: now(), updated_at: now(), sent_at: null, decided_at: null }
    n.content.issued_on = today()
    n.content.valid_until = today(15)
    db.quotations.push(n)
    log(db, q.lead_id, user, 'quotation_revised', quoteData(n))
    return [201, quoteView(db, n)]
  }],
  // ---- payments and client reminders, as in src/lib/quotePaymentsApi.js
  ['GET', '/quotations/:id/payments', ({ db }, id) => paymentsView(db, quote(db, id))],
  ['POST', '/quotations/:id/payments', ({ db, user, body }, id) => {
    const q = quote(db, id)
    onlyFields(body, ['id', 'amount', 'method', 'paid_on', 'reference', 'note'])
    const all = (db.payments ||= [])
    const before = body.id && all.find((p) => p.id === body.id)
    if (before && before.quotation_id !== q.id) fail(409, 'id_taken', 'This id was already used for another payment')
    if (before) return { payment: paymentView(db, before), summary: paymentsView(db, q).summary }
    if (q.status !== 'accepted') fail(409, 'not_accepted', 'The quotation is not accepted')
    const paid_on = body.paid_on || now().slice(0, 10)
    const fields = {}
    if (!Number.isInteger(body.amount) || body.amount <= 0) fields.amount = 'must be more than 0'
    else if (body.amount > paymentsView(db, q).summary.balance) fields.amount = 'is more than the balance'
    if (!['bank_transfer', 'upi', 'cash', 'cheque', 'card', 'other'].includes(body.method)) fields.method = 'is not a known way to pay'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paid_on)) fields.paid_on = 'is not a date'
    else if (new Date(paid_on).getTime() > Date.now() + 86400000) fields.paid_on = 'cannot be in the future'
    if (Object.keys(fields).length) invalid(fields)
    const p = { id: body.id || uid(), quotation_id: q.id, amount: body.amount, paid_on, method: body.method, reference: body.reference || '', note: body.note || '', created_by: user.id, created_at: now() }
    all.push(p)
    log(db, q.lead_id, user, 'payment_recorded', { ...quoteData(q), amount: p.amount, method: p.method })
    return { payment: paymentView(db, p), summary: paymentsView(db, q).summary }
  }],
  ['PUT', '/quotations/:id/reminders', ({ db, user, body }, id) => {
    const q = quote(db, id)
    onlyFields(body, ['enabled'])
    if (q.status !== 'sent') fail(409, 'not_sent', 'The quotation is not sent')
    ;(db.reminders ||= {})[q.id] = { enabled: !!body.enabled, set_at: now() }
    log(db, q.lead_id, user, 'quotation_reminders_changed', { ...quoteData(q), enabled: !!body.enabled })
    return quoteView(db, q)
  }],
  ['POST', '/quotations/:id/accept', ({ db, user }, id) => {
    const q = quote(db, id)
    if (q.status !== 'sent') fail(409, 'not_sent', 'Only a sent quotation can be decided')
    Object.assign(q, { status: 'accepted', decided_at: now(), updated_at: now() })
    log(db, q.lead_id, user, 'quotation_accepted', quoteData(q))
    return quoteView(db, q)
  }],
  ['POST', '/quotations/:id/reject', ({ db, user, body }, id) => {
    const q = quote(db, id)
    if (q.status !== 'sent') fail(409, 'not_sent', 'Only a sent quotation can be decided')
    if (!body.reason?.trim()) invalid({ reason: 'is required' })
    Object.assign(q, { status: 'rejected', rejection_reason: body.reason.trim(), decided_at: now(), updated_at: now() })
    log(db, q.lead_id, user, 'quotation_rejected', { ...quoteData(q), reason: q.rejection_reason })
    return quoteView(db, q)
  }],
  ['POST', '/quotations/:id/email', ({ db, user, body }, id) => {
    const q = quote(db, id)
    if (['rejected', 'superseded'].includes(q.status)) fail(409, 'not_current', 'Rejected or superseded')
    if (newerExists(db, q)) fail(409, 'newer_revision', 'There is a newer revision')
    const viaOutlook = body.method === 'outlook'
    if (viaOutlook && !db.outlook?.[user.id]) fail(409, 'outlook_not_connected', 'Connect your Outlook first')
    const to = body.to?.length ? body.to : [q.content.recipient_email].filter(Boolean)
    const f = {}
    if (!to.length) f.recipient_email = 'is required'
    if ([...to, ...(body.cc || [])].some((a) => !/^\S+@\S+\.\S+$/.test(a))) f.to = 'invalid email address'
    if (!totals(q.content).total) f.items = 'the total is zero'
    if (q.content.valid_until < today()) f.valid_until = q.status === 'draft' ? 'has passed. Set a new date' : 'has passed. Create a revision'
    if (Object.keys(f).length) invalid(f)
    db.emails.filter((e) => e.quotation_id === id && e.status === 'draft').forEach((e) => (e.status = 'discarded'))
    const e = { id: uid(), lead_id: q.lead_id, quotation_id: id, created_by: user.id, method: viaOutlook ? 'outlook' : 'file', status: 'draft', to, cc: body.cc || [], subject: body.subject || draw(db, q, q.content).subject, outlook_url: viaOutlook ? 'https://outlook.office.com/mail/drafts' : '', created_at: now(), sent_at: null,
      ...(body.html ? { html: body.html.split('cid:csglogo@quote').join((body.inline_images || []).map((i) => `data:${i.content_type};base64,${i.data}`)[0] || ''), file_name: body.file_name || '', template: body.template || '' } : {}) }
    db.emails.push(e)
    if (q.status === 'draft') q.status = 'ready'
    q.updated_at = now()
    log(db, q.lead_id, user, 'quotation_email_prepared', { ...quoteData(q), to, method: e.method })
    // send: true = the server sends it from the agent's mailbox at once.
    if (viaOutlook && body.send) markSent(db, user, q)
    return [201, emailView(db, e)]
  }],
  ['GET', '/emails/:id/content', ({ db }, id) => {
    const e = db.emails.find((x) => x.id === id) || notFound()
    if (!e.html) notFound()
    return { ...emailView(db, e), html: e.html }
  }],
  // The demo keeps no PDF: it hands back a one-line stand-in.
  ['GET', '/emails/:id/pdf', ({ db }, id) => {
    const e = db.emails.find((x) => x.id === id) || notFound()
    if (!e.file_name) notFound()
    const text = 'BT /F1 14 Tf 60 780 Td (Demo: the real server returns the quotation PDF here.) Tj ET'
    return { blob: new Blob([`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>>>>>>>endobj\n4 0 obj<</Length ${text.length}>>stream\n${text}\nendstream endobj\ntrailer<</Root 1 0 R>>\n%%EOF`], { type: 'application/pdf' }) }
  }],
  ['GET', '/emails', (ctx) => {
    admin(ctx)
    const { db, query: q } = ctx
    return page(db.emails.filter((e) =>
      (!q.user_id || e.created_by === q.user_id) && (!q.lead_id || e.lead_id === q.lead_id) && (!q.status || e.status === q.status) &&
      (!q.from || e.created_at >= q.from) && (!q.to || e.created_at <= q.to)).sort(byNewest).map((e) => emailView(db, e)), q)
  }],
  ['POST', '/quotations/:id/mark-sent', ({ db, user }, id) => {
    const q = quote(db, id)
    markSent(db, user, q)
    return quoteView(db, q)
  }],
  ['POST', '/quotations/:id/reopen', ({ db, user }, id) => {
    const q = quote(db, id)
    if (q.status !== 'ready') fail(409, q.status === 'sent' ? 'already_sent' : 'not_ready', 'It is not waiting to be sent')
    db.emails.filter((e) => e.quotation_id === id && e.status === 'draft').forEach((e) => (e.status = 'discarded'))
    q.status = 'draft'
    q.updated_at = now()
    log(db, q.lead_id, user, 'quotation_reopened', quoteData(q))
    return quoteView(db, q)
  }],
  ['GET', '/emails/:id/file', ({ db }, id) => {
    const e = db.emails.find((x) => x.id === id) || notFound()
    if (e.status === 'discarded') fail(409, 'discarded', 'This email was replaced or withdrawn')
    const q = quote(db, e.quotation_id)
    const d = draw(db, q, q.content)
    return { blob: emlFile(d.form, { ...d.ctx, subject: d.subject }, e.to) }
  }],

  // The demo pretends the server is set up for Outlook. "Connecting" skips
  // Microsoft and comes straight back; no mailbox is touched and nothing is sent.
  ['GET', '/outlook', ({ db, user }) => ({ configured: true, connected: !!db.outlook?.[user.id], mailbox: db.outlook?.[user.id] ? user.email : '', connected_at: db.outlook?.[user.id] || null })],
  ['POST', '/outlook/connect', () => ({ url: '/outlook?code=demo-' + uid() + '&state=demo' })],
  ['POST', '/outlook/callback', ({ db, user }) => {
    db.outlook = { ...db.outlook, [user.id]: now() }
    return { configured: true, connected: true, mailbox: user.email, connected_at: db.outlook[user.id] }
  }],
  ['DELETE', '/outlook', ({ db, user }) => { if (db.outlook) delete db.outlook[user.id] }],

  // The CRM's own mailbox. The demo makes up a few emails per person, some
  // from the contacts of real demo leads so the link to a lead can be seen.
  ['GET', '/outlook/folders', ({ db, user }) => {
    const box = mailOf(db, user)
    return { data: MAIL_FOLDERS.map(([id, name]) => ({ id, name, unread: box.filter((m) => m.folder === id && !m.is_read).length, total: box.filter((m) => m.folder === id).length })) }
  }],
  ['GET', '/outlook/messages', ({ db, user, query: q }) => {
    const folder = q.folder || 'inbox'
    if (!MAIL_FOLDERS.some(([id]) => id === folder)) invalid({ folder: 'is not a folder' })
    const needle = (q.q || '').toLowerCase()
    const all = mailOf(db, user).filter((m) => m.folder === folder && (!needle || [m.subject, m.preview, m.from.name, m.from.email, ...m.to.map((t) => t.email)].join(' ').toLowerCase().includes(needle)))
      .sort((a, b) => (b.received_at || b.sent_at).localeCompare(a.received_at || a.sent_at))
    const limit = Math.min(50, Math.max(1, Number(q.limit) || 25)), from = Number(q.cursor) || 0
    return { data: all.slice(from, from + limit).map((m) => mailView(db, m)), next: from + limit < all.length ? String(from + limit) : null }
  }],
  ['GET', '/outlook/messages/:id/attachments/:aid', ({ db, user }, id, aid) => {
    const m = mailOf(db, user).find((x) => x.id === id) || notFound()
    const a = (m.attachments || []).find((x) => x.id === aid) || notFound()
    return { blob: new Blob([`Demo attachment: ${a.name}\n`], { type: 'text/plain' }) }
  }],
  ['GET', '/outlook/messages/:id', ({ db, user }, id) => {
    const m = mailOf(db, user).find((x) => x.id === id) || notFound()
    return { ...mailView(db, m), html: m.html, attachments: m.attachments || [] }
  }],
  ['PATCH', '/outlook/messages/:id', ({ db, user, body }, id) => {
    const m = mailOf(db, user).find((x) => x.id === id) || notFound()
    if (typeof body.is_read !== 'boolean') invalid({ is_read: 'must be true or false' })
    m.is_read = body.is_read
    return mailView(db, m)
  }],
  ['POST', '/outlook/messages/:id/reply', ({ db, user, body }, id) => {
    const box = mailOf(db, user)
    const m = box.find((x) => x.id === id) || notFound()
    if (!body.html?.trim()) invalid({ html: 'is required' })
    const to = [m.from, ...(body.reply_all ? [...m.to, ...(m.cc || [])].filter((p) => p.email !== user.email) : [])]
    const out = { id: uid(), conversation_id: m.conversation_id, folder: 'sent', subject: /^re:/i.test(m.subject) ? m.subject : 'RE: ' + m.subject, from: { name: user.name, email: user.email }, to, cc: [], received_at: null, sent_at: now(), is_read: true,
      html: `${body.html}<hr><blockquote><p><b>From:</b> ${m.from.name} &lt;${m.from.email}&gt;</p>${m.html}</blockquote>` }
    out.preview = previewOf(body.html)
    box.push(out)
    return [201, mailView(db, out)]
  }],
  ['POST', '/outlook/messages', ({ db, user, body }) => {
    const f = {}
    if (!Array.isArray(body.to) || !body.to.length) f.to = 'at least one address is required'
    if ([...(body.to || []), ...(body.cc || [])].some((a) => !/^\S+@\S+\.\S+$/.test(a))) f.to = 'invalid email address'
    if (!body.subject?.trim()) f.subject = 'is required'
    if (!body.html?.trim()) f.html = 'is required'
    if (Object.keys(f).length) invalid(f)
    const out = { id: uid(), conversation_id: uid(), folder: 'sent', subject: body.subject.trim(), from: { name: user.name, email: user.email }, to: body.to.map((email) => ({ name: '', email })), cc: (body.cc || []).map((email) => ({ name: '', email })), received_at: null, sent_at: now(), is_read: true, html: body.html, preview: previewOf(body.html) }
    mailOf(db, user).push(out)
    return [201, mailView(db, out)]
  }],
].map(([method, path, fn]) => [method, new RegExp('^' + path.replace(/:\w+/g, '([^/]+)') + '$'), fn])

// One request in, one answer out: { status, data } or { status, blob }.
export async function handle({ method, path, body, form, token }) {
  await new Promise((r) => setTimeout(r, 120))
  const [pathname, search = ''] = path.split('?')
  const query = Object.fromEntries(new URLSearchParams(search))
  const db = load()
  try {
    if (method === 'POST' && pathname === '/auth/login') {
      const f = {}
      if (!body?.email) f.email = 'is required'
      if (!body?.password) f.password = 'is required'
      if (Object.keys(f).length) invalid(f)
      const u = db.users.find((x) => x.email === body.email.trim().toLowerCase() && x.password === body.password && x.active)
      if (!u) fail(401, 'unauthorized', 'Wrong email or password')
      const t = `mock-${uid()}`
      db.sessions[t] = u.id
      save(db)
      return { status: 200, data: { token: t, expires_at: new Date(Date.now() + 7 * 86400000).toISOString(), user: sessionUser(u) } }
    }
    // These four need no token. A 204 is returned whether or not the email has
    // an account, so none of them reveals who does.
    if (method === 'POST' && (pathname === '/auth/login-code' || pathname === '/auth/forgot-password')) {
      if (!okEmailAddr(body?.email)) invalid({ email: 'Enter a valid email address' })
      issueCode(db, body.email, pathname === '/auth/login-code' ? 'login' : 'reset')
      save(db)
      return { status: 204 }
    }
    if (method === 'POST' && pathname === '/auth/login-code/verify') {
      const f = {}
      if (!body?.email) f.email = 'is required'
      if (!body?.code) f.code = 'is required'
      if (Object.keys(f).length) invalid(f)
      const userId = useCode(db, body.email, 'login', body.code)
      const u = db.users.find((x) => x.id === userId && x.active) || fail(401, 'invalid_code', 'That code is wrong or has expired. Ask for a new one.')
      const t = `mock-${uid()}`
      db.sessions[t] = u.id
      save(db)
      return { status: 200, data: { token: t, expires_at: new Date(Date.now() + 7 * 86400000).toISOString(), user: sessionUser(u) } }
    }
    if (method === 'POST' && pathname === '/auth/reset-password') {
      const f = {}
      if (!body?.email) f.email = 'is required'
      const np = body?.new_password || ''
      if (np.length < 12) f.new_password = 'must be at least 12 characters'
      else if (np.length > 128) f.new_password = 'must be at most 128 characters'
      if (Object.keys(f).length) invalid(f) // checked before the code, so a weak password leaves the code usable
      const userId = useCode(db, body.email, 'reset', body.code)
      const u = db.users.find((x) => x.id === userId)
      if (u) {
        u.password = np
        u.must_change_password = false
        // Signed out on every device, and any earlier lockout is cleared.
        for (const tk of Object.keys(db.sessions)) if (db.sessions[tk] === u.id) delete db.sessions[tk]
      }
      save(db)
      return { status: 204 }
    }
    if (pathname.startsWith('/portal/')) {
      db.docRequests ||= []; db.portalSessions ||= {}
      const out = portal(db, method, pathname, body || {}, token, form)
      save(db)
      if (out === undefined) return { status: 204 }
      return Array.isArray(out) ? { status: out[0], data: out[1] } : { status: 200, data: out }
    }
    const user = db.users.find((u) => u.id === db.sessions[token] && u.active)
    if (!user) fail(401, 'unauthorized', 'Sign in to continue')
    if (user.must_change_password && !pathname.startsWith('/auth/')) fail(403, 'password_change_required', 'Change the temporary password first')
    for (const [m, re, fn] of routes) {
      const match = m === method && pathname.match(re)
      if (!match) continue
      const out = fn({ db, user, body: body || {}, form, query, token }, ...match.slice(1))
      save(db)
      if (out === undefined) return { status: 204 }
      if (out.blob) return { status: 200, blob: out.blob }
      return Array.isArray(out) ? { status: out[0], data: out[1] } : { status: 200, data: out }
    }
    notFound()
  } catch (e) {
    if (e instanceof ApiError) return { status: e.status, data: e.body, ...(e.retryAfter != null ? { retry_after: e.retryAfter } : {}) }
    throw e
  }
}

export function resetMock() {
  localStorage.removeItem(KEY)
}
