// In-browser stand-in for the CSG Advisory CRM API, used when VITE_API_MODE is
// not "http". It answers the same paths with the same shapes as the API guide,
// so the screens run unchanged against the real server. It is a demo aid, not
// a copy of the server: validation is lighter, the "PDF" is an HTML page,
// Outlook is "not configured", and an Excel import is only pretended.
import { buildSeed } from './seed.js'

const KEY = 'csgcrm.mock.v3'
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
const leadView = (db, l) => ({ ...l, assignee_name: nameOf(db, l.assigned_to) })
const taskView = (db, t) => ({ ...t, lead_name: db.leads.find((l) => l.id === t.lead_id)?.company || '', assignee_name: nameOf(db, t.assigned_to) })
const noteView = (db, n) => ({ ...n, author_name: nameOf(db, n.author_id) })
const emailView = (db, e) => ({ ...e, creator_name: nameOf(db, e.created_by) })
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
  return { subtotal, discount: c.discount, taxes, total: base + taxes.reduce((s, t) => s + t.amount, 0), in_words: '' }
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
  return { ...quoteListView(db, q), content: q.content, totals: totals(q.content), email: email ? emailView(db, email) : null }
}
const quoteData = (q) => ({ quotation_id: q.id, number: q.number, revision: q.revision, currency: q.content.currency, total: totals(q.content).total })

const log = (db, lead_id, user, kind, data) =>
  db.timeline.push({ id: uid(), lead_id, kind, actor_id: user.id, data, created_at: now() })

// ---- the quotation drawn as a page ------------------------------------
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
function draw(db, q, c) {
  const t = totals(c)
  const user = db.users.find((u) => u.id === q.created_by) || {}
  const s = db.settings
  const money = (n) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: c.currency }).format(n / 100)
  const text = (v) =>
    esc(v)
      .replaceAll('{company}', esc(c.recipient_company))
      .replaceAll('{contact}', esc(c.recipient_name))
      .replaceAll('{period}', esc(c.period))
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/\n\s*\n/g, '</p><p>')
      .replace(/\n/g, '<br>')
  const sec = (x, ordered) => {
    if (!x || (!x.text && !x.points?.length)) return ''
    const tag = ordered ? 'ol' : 'ul'
    return `<h2>${text(x.heading)}</h2>${x.text ? `<p>${text(x.text)}</p>` : ''}${x.points?.length ? `<${tag}>${x.points.map((p) => `<li>${text(p)}</li>`).join('')}</${tag}>` : ''}`
  }
  const rows = c.show_breakup
    ? c.items.map((i) => `<tr><td>${text(i.description)}${i.quantity > 1 ? ` × ${i.quantity}` : ''}</td><td class="n">${money(i.quantity * i.unit_price)}</td></tr>`).join('')
    : `<tr><td>${text(c.package_label)}</td><td class="n">${money(t.subtotal)}</td></tr>`
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
body{font:14px/1.55 system-ui,sans-serif;color:#1f2937;max-width:720px;margin:0 auto;padding:28px}
h1{font-size:20px;margin:18px 0 4px}h2{font-size:14px;margin:22px 0 6px;color:#111827}h3{font-size:13px;margin:12px 0 2px}
header{border-bottom:3px solid #e11d48;padding-bottom:10px;font-size:12px;color:#6b7280}header b{font-size:16px;color:#111827}
table{width:100%;border-collapse:collapse}td{padding:7px 0;border-bottom:1px solid #e5e7eb}.n{text-align:right}
.tot td{font-weight:700;border-top:2px solid #111827;border-bottom:0}.facts{display:flex;gap:8px;flex-wrap:wrap}
.facts div{border:1px solid #e5e7eb;border-radius:6px;padding:8px 12px;font-size:12px}.facts b{display:block;font-size:13px}
.box{background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:4px 14px}.muted{color:#6b7280;font-size:12px}
.tags span{display:inline-block;border:1px solid #e5e7eb;border-radius:99px;padding:1px 9px;margin:2px;font-size:12px}
</style></head><body>
<header><b>${esc(s.company_name)}</b><br>${esc(s.address).replace(/\n/g, '<br>')}<br>${esc(s.website)}</header>
<h1>${text(c.title)}</h1>
<p class="muted">For ${esc(c.recipient_company)} · ${esc(q.number)}${q.revision > 1 ? `-R${q.revision}` : ''} · Issued ${esc(c.issued_on)} · Valid until ${esc(c.valid_until)}</p>
<p>Dear ${esc(c.recipient_name)},</p><p>${text(c.introduction)}</p>
${c.info_box.text || c.info_box.points.length ? `<div class="box">${sec(c.info_box)}</div>` : ''}
${sec(c.next_steps, true)}
${c.scope.sections.length ? `<h2>${text(c.scope.heading)}</h2><ol>${c.scope.sections.map((x) => `<li><b>${text(x.heading)}</b><ul>${x.points.map((p) => `<li>${text(p)}</li>`).join('')}</ul></li>`).join('')}</ol>` : ''}
${sec(c.add_ons)}${sec(c.highlights)}
${c.facts.length ? `<div class="facts">${c.facts.map((f) => `<div>${text(f.label)}<b>${text(f.value)}</b></div>`).join('')}</div>` : ''}
<h2>${text(c.fees_heading)}</h2>
<table>${rows}${t.discount ? `<tr><td>Discount</td><td class="n">− ${money(t.discount)}</td></tr>` : ''}
${t.taxes.map((x) => `<tr><td>${esc(x.label)}</td><td class="n">${money(x.amount)}</td></tr>`).join('')}
<tr class="tot"><td>Total</td><td class="n">${money(t.total)}</td></tr></table>
<p>${text(s.payment_note)}</p><p>${text(s.bank_details)}</p><p>${text(s.payment_follow_up)}</p>
${sec(c.important_note)}
${c.why_us.text || c.why_us.tags.length ? `<h2>${text(c.why_us.heading)}</h2><p>${text(c.why_us.text)}</p><p class="tags">${esc(c.why_us.tags_heading)} ${c.why_us.tags.map((x) => `<span>${esc(x)}</span>`).join('')}</p>` : ''}
${c.resource.text ? `<h2>${text(c.resource.heading)}</h2><p>${text(c.resource.text)}<br><a href="${esc(c.resource.link_url)}">${esc(c.resource.link_text)}</a></p>` : ''}
<p>${text(c.closing)}</p>
<p><b>${esc(user.name)}</b><br>${esc(user.designation)}<br>${esc(s.signature_company)}<br>${esc(user.email)} · ${esc(user.phone)}</p>
<p class="muted">Demo rendering. The real server draws the final design.</p>
</body></html>`
  const subject = `${c.title.replaceAll('{period}', c.period)} – ${c.recipient_company} (${q.number}${q.revision > 1 ? `-R${q.revision}` : ''})`
  return { html, subject, totals: t }
}

// ---- small checks -------------------------------------------------------
const LEAD_FIELDS = ['company', 'entity_type', 'entity_id', 'incorporated_on', 'email', 'state', 'district', 'city', 'registered_address', 'roc', 'nic_code', 'industry', 'sector', 'paid_up_capital', 'authorized_capital', 'profile_url', 'contacts']
const NULLABLE = ['incorporated_on', 'paid_up_capital', 'authorized_capital']
const STAGES = ['new', 'contacted', 'qualified', 'quoted', 'won', 'lost']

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
const admin = (ctx) => ctx.user.role === 'admin' || fail(403, 'forbidden', 'Only an admin can do this')
const lead = (db, id) => db.leads.find((l) => l.id === id) || notFound()
const quote = (db, id) => db.quotations.find((q) => q.id === id) || notFound()
const newerExists = (db, q) => db.quotations.some((x) => x.number === q.number && x.revision > q.revision)
const tempPassword = () => Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10)
const waitingEmail = (db, q) => db.emails.find((e) => e.quotation_id === q.id && e.status === 'draft')

function markSent(db, user, q) {
  const email = waitingEmail(db, q) || fail(409, 'no_email', 'No email is waiting to be sent')
  const resent = q.status !== 'ready'
  email.status = 'sent'
  email.sent_at = now()
  if (!resent) {
    q.status = 'sent'
    q.sent_at = now()
    db.quotations.filter((x) => x.number === q.number && x.revision < q.revision && x.status === 'sent').forEach((x) => (x.status = 'superseded'))
    const l = lead(db, q.lead_id)
    if (['new', 'contacted', 'qualified'].includes(l.stage)) {
      log(db, l.id, user, 'stage_changed', { from: l.stage, to: 'quoted' })
      l.stage = 'quoted'
    }
  }
  q.updated_at = now()
  log(db, q.lead_id, user, resent ? 'quotation_resent' : 'quotation_sent', { ...quoteData(q), to: email.to })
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
  ['POST', '/users', (ctx) => {
    admin(ctx)
    const { db, body } = ctx
    const f = {}
    if (!/^\S+@\S+\.\S+$/.test(body.email || '')) f.email = 'must be a valid email address'
    if (!body.name?.trim()) f.name = 'is required'
    if (!['admin', 'agent'].includes(body.role)) f.role = 'must be admin or agent'
    if (Object.keys(f).length) invalid(f)
    if (db.users.some((u) => u.email === body.email.toLowerCase())) fail(409, 'email_taken', 'A user with this email exists')
    const password = tempPassword()
    const u = { id: uid(), email: body.email.toLowerCase(), name: body.name.trim(), designation: body.designation || '', phone: body.phone || '', role: body.role, active: true, must_change_password: true, created_at: now(), password }
    db.users.push(u)
    return [201, { user: userView(u), temporary_password: password }]
  }],
  ['PATCH', '/users/:id', (ctx, id) => {
    admin(ctx)
    const { db, body } = ctx
    const u = db.users.find((x) => x.id === id) || notFound()
    const next = { ...u }
    for (const k of ['name', 'designation', 'phone', 'role', 'active']) if (body[k] != null) next[k] = body[k]
    if (!next.name.trim()) invalid({ name: 'is required' })
    const adminsLeft = db.users.filter((x) => (x.id === id ? next : x).active && (x.id === id ? next : x).role === 'admin').length
    if (!adminsLeft) fail(409, 'last_admin', 'The last active admin must stay')
    Object.assign(u, next)
    if (!u.active) for (const t of Object.keys(db.sessions)) if (db.sessions[t] === id) delete db.sessions[t]
    return userView(u)
  }],
  ['POST', '/users/:id/reset-password', (ctx, id) => {
    admin(ctx)
    const u = ctx.db.users.find((x) => x.id === id) || notFound()
    u.password = tempPassword()
    u.must_change_password = true
    return { user: userView(u), temporary_password: u.password }
  }],

  ['GET', '/leads', ({ db, user, query: q }) => {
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
        (!q.incorporated_from || (l.incorporated_on && l.incorporated_on >= q.incorporated_from)) &&
        (!q.incorporated_to || (l.incorporated_on && l.incorporated_on <= q.incorporated_to)) &&
        (!q.created_from || l.created_at >= new Date(q.created_from).toISOString()) &&
        (!q.created_to || l.created_at < new Date(q.created_to).toISOString()))
      .sort(byNewest)
    const p = page(list, q)
    return { ...p, data: p.data.map((l) => leadView(db, l)) }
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
    if (to && to !== user.id && user.role !== 'admin') fail(403, 'forbidden', 'Only an admin can do this')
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
    return draw(db, q, content)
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
    if (body.method === 'outlook') fail(409, 'outlook_not_configured', 'The server is not set up for Outlook')
    const to = body.to?.length ? body.to : [q.content.recipient_email].filter(Boolean)
    const f = {}
    if (!to.length) f.recipient_email = 'is required'
    if ([...to, ...(body.cc || [])].some((a) => !/^\S+@\S+\.\S+$/.test(a))) f.to = 'invalid email address'
    if (!totals(q.content).total) f.items = 'the total is zero'
    if (q.content.valid_until < today()) f.valid_until = q.status === 'draft' ? 'has passed. Set a new date' : 'has passed. Create a revision'
    if (Object.keys(f).length) invalid(f)
    db.emails.filter((e) => e.quotation_id === id && e.status === 'draft').forEach((e) => (e.status = 'discarded'))
    const e = { id: uid(), lead_id: q.lead_id, quotation_id: id, created_by: user.id, method: 'file', status: 'draft', to, cc: body.cc || [], subject: draw(db, q, q.content).subject, outlook_url: '', created_at: now(), sent_at: null }
    db.emails.push(e)
    if (q.status === 'draft') q.status = 'ready'
    q.updated_at = now()
    log(db, q.lead_id, user, 'quotation_email_prepared', { ...quoteData(q), to, method: 'file' })
    return [201, emailView(db, e)]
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
    const eml = `To: ${e.to.join(', ')}\r\n${e.cc.length ? `Cc: ${e.cc.join(', ')}\r\n` : ''}Subject: ${e.subject}\r\nX-Unsent: 1\r\nMIME-Version: 1.0\r\nContent-Type: text/html; charset=utf-8\r\n\r\n${draw(db, q, q.content).html}`
    return { blob: new Blob([eml], { type: 'message/rfc822' }) }
  }],

  ['GET', '/outlook', () => ({ configured: false, connected: false, mailbox: '', connected_at: null })],
  ['POST', '/outlook/connect', () => fail(409, 'outlook_not_configured', 'The server is not set up for Outlook')],
  ['POST', '/outlook/callback', () => fail(409, 'outlook_not_configured', 'The server is not set up for Outlook')],
  ['DELETE', '/outlook', () => undefined],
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
    if (e instanceof ApiError) return { status: e.status, data: e.body }
    throw e
  }
}

export function resetMock() {
  localStorage.removeItem(KEY)
}
