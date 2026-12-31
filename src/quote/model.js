// The quotation as the editor sees it, and how it maps to the backend.
//
// The editor works on a flat "form" (one key per box, the same boxes as the
// CSG Quotation Generator). Most boxes are stored by the backend as the
// quotation's content. A few things the backend has no field for yet are kept
// in this browser only ("extras"): they are listed in EXTRA_QUOTE and
// EXTRA_FIRM below and in BACKEND-REQUESTS.md.

// ---- defaults for what the backend does not hold --------------------------
// Brand colours of the generator: RGB 71,41,242 / 27,15,117 / 8,37,54.
export const BRAND = { color: '#4729f2', color2: '#1b0f75', dark: '#082536' }
// Empty colours mean "the template's own colours".
export const FIRM_DEFAULTS = {
  color: '', color2: '', dark: '', ftStyle: 'accent',
  logoMode: 'image', logoUrl: 'https://csgadvisory.com/wp-content/uploads/2026/08/csg_advisory_logo_new.png',
  logoA: 'CSG', logoB: 'Advisory', tagline: '', email2: '', phone2: '', regL: 'TRN', gstin: '',
}
// Kept once per browser, for every quotation.
export const EXTRA_FIRM = Object.keys(FIRM_DEFAULTS)
// Kept per quotation.
export const EXTRA_QUOTE = ['tpl', 'pay', 'payL', 'payQr', 'aboutL', 'trust']

const FIRM_KEY = 'csgcrm.quote.firm'
const TPL_KEY = 'csgcrm.quote.tpl' // the template picked last, used for the next new quotation
const xKey = (id) => `csgcrm.quote.x.${id}`
const snapKey = (id) => `csgcrm.quote.snap.${id}`
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback
  } catch {
    return fallback
  }
}
const write = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage full or blocked: the extras are then not kept */
  }
}
export const loadFirm = () => ({ ...FIRM_DEFAULTS, ...read(FIRM_KEY, {}) })
export const loadExtras = (id) => ({ tpl: read(TPL_KEY, 'executive'), pay: '', payL: 'Pay Now', payQr: '', aboutL: '', trust: '', fmt: {}, rich: {}, richItems: {}, ...read(xKey(id), {}) })

// ---- small text helpers (same rules as the generator) ----------------------
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
export const lines = (v) => String(v || '').split('\n').map((x) => x.trim()).filter(Boolean)
export const paras = (v) => String(v || '').split(/\n\s*\n/).map((x) => x.trim()).filter(Boolean)
export const okUrl = (u) => /^https?:\/\//i.test(String(u || '').trim())

// Formatting inside a box uses small tags, such as [i]word[/i] or
// [size=20]word[/size]. Bold is **word**, which the backend understands too.
export const TAGS = /\[(\/?)(b|i|u|n|size|color)(?:=(#[0-9a-f]{6}|\d{1,2}))?\]/gi
const openTag = (t, v) =>
  t === 'b' || t === 'i' || t === 'u' ? `<${t}>`
    : t === 'n' ? '<span style="font-weight:400">'
      : t === 'size' && +v >= 8 && +v <= 60 ? `<span style="font-size:${+v}px;line-height:${Math.round(v * 1.4)}px">`
        : t === 'color' && /^#/.test(v || '') ? `<span style="color:${v}">` : ''
// Turns tags into HTML. A missing or stray closing tag can never break the layout.
export function tagHtml(h) {
  if (h.indexOf('[') < 0) return h
  const st = []
  const shut = (t) => (/^[biu]$/.test(t) ? `</${t}>` : '</span>')
  const out = h.replace(TAGS, (m, end, t, v) => {
    t = t.toLowerCase()
    if (!end) {
      const o = openTag(t, v)
      if (o) st.push(t)
      return o
    }
    const at = st.lastIndexOf(t)
    if (at < 0) return ''
    let r = ''
    while (st.length > at) r += shut(st.pop())
    return r
  })
  return out + st.reverse().map(shut).join('')
}
// Text without any formatting marks.
export const plainB = (v) => String(v ?? '').replace(/\*\*(.+?)\*\*/g, '$1').replace(TAGS, '')
// Text as the backend can store it: bold stays as **bold**, other marks go.
export const serverText = (v) => String(v ?? '').replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '**$1**').replace(TAGS, '')

// A style for a whole box: { b: 1|0, i: 1, u: 1, s: size, c: '#rrggbb' }.
export const fmTags = (f) => {
  if (!f) return ['', '']
  const a = []
  if (f.b === 1) a.push(['b'])
  if (f.b === 0) a.push(['n'])
  if (f.i) a.push(['i'])
  if (f.u) a.push(['u'])
  if (f.s) a.push(['size', f.s])
  if (f.c) a.push(['color', f.c])
  return [a.map((x) => `[${x[0]}${x[1] ? '=' + x[1] : ''}]`).join(''), a.reverse().map((x) => `[/${x[0]}]`).join('')]
}
export const sty = (f, h) => {
  const [o, c] = fmTags(f)
  return o && h ? tagHtml(o + h + c) : h
}
const HEADK = ['stepT', 'scopeT', 'addT', 'pkgT']
// Puts tags around each line (and each side of "Label | Value" or "Title – part"),
// because the quotation is built line by line.
export const spread = (k, text, o, c) =>
  String(text).split('\n').map((l) => {
    if (!l.trim()) return l
    const m = l.match(/^(\s*(?:#+\s*)?)([\s\S]*?)(\s*)$/)
    const w = (x) => (x.trim() ? x.replace(/^(\s*)([\s\S]*?)(\s*)$/, (q, a, b, d) => a + o + b + c + d) : x)
    const pre = k === 'scope' ? m[1] : ''
    const body = k === 'scope' ? m[2] + m[3] : l
    if (k === 'chips') return body.split('|').map(w).join('|')
    const h = HEADK.includes(k) && body.match(/^(.*?)(\s+[–—-]\s+)(.+)$/)
    return h ? w(h[1]) + h[2] + w(h[3]) : pre + w(body)
  }).join('\n')
// Boxes that can only be formatted as a whole (names, contact details, numbers).
export const WHOLE = new Set(['client', 'dear', 'email', 'period', 'regL', 'gstin', 'logoA', 'logoB', 'email2', 'phone2', 'payL', 'resL', 'aboutTags', 'aboutTagsT', 'trust', 'date', 'valid', 'disc'])
// Boxes that are bold in the quotation unless you switch it off.
export const BOLD = new Set(['title', 'client', 'dear', 'infoT', 'stepT', 'scopeT', 'addT', 'addBT', 'addL', 'hlT', 'pkgT', 'noteT', 'aboutT', 'aboutTagsT', 'resT', 'resL', 'payL', 'logoA', 'logoB'])
// The form with whole-box styles written into the text, ready to draw.
export function styled(form) {
  const q = { ...form }
  const f = form.fmt || {}
  Object.keys(f).forEach((k) => {
    if (WHOLE.has(k) || typeof q[k] !== 'string' || !q[k]) return
    const [o, c] = fmTags(f[k])
    if (o) q[k] = spread(k, q[k], o, c)
  })
  q.items = form.items.map((i, n) => {
    const [o, c] = fmTags(f[`d:${n}`])
    return o && i.d ? { ...i, d: spread('d', i.d, o, c) } : i
  })
  return q
}

// ---- dates and tax ----------------------------------------------------------
const pd = (s) => {
  const [y, m, d] = String(s).split('-').map(Number)
  return new Date(y, m - 1, d)
}
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const today = () => iso(new Date())
export const addDays = (date, days) => {
  if (!date || days === '' || days == null || isNaN(+days)) return null
  const d = pd(date)
  d.setDate(d.getDate() + Math.round(+days))
  return iso(d)
}
const dayDiff = (a, b) => (a && b ? Math.round((pd(b) - pd(a)) / 86400000) : '')
export const fmtDate = (s) => (s ? pd(s).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

// The generator's four tax choices, plus "custom" for any other rate the backend allows.
export const TAXES = {
  vat5: { mode: 'vat', bps: 500, text: 'VAT @5% (UAE)' },
  igst: { mode: 'gst', bps: 1800, text: 'GST @18% (one line)' },
  cgst: { mode: 'cgst_sgst', bps: 1800, text: 'CGST 9% + SGST 9%' },
  none: { mode: 'none', bps: 0, text: 'No tax' },
}
const taxKey = (mode, bps) => (mode === 'none' ? 'none' : Object.keys(TAXES).find((k) => TAXES[k].mode === mode && TAXES[k].bps === bps) || 'custom')

// ---- backend content <-> form ----------------------------------------------
const join = (a) => (a || []).join('\n')
const scopeText = (sections) => (sections || []).map((s) => [s.heading ? `# ${s.heading}` : '', ...(s.points || [])].filter(Boolean).join('\n')).join('\n')
function scopeSections(text) {
  const out = []
  lines(text).forEach((l) => {
    if (l.startsWith('#')) out.push({ heading: l.replace(/^#+\s*/, ''), points: [] })
    else {
      if (!out.length) out.push({ heading: '', points: [] })
      out[out.length - 1].points.push(l)
    }
  })
  return out
}

export function fromContent(c, extras = loadExtras(''), firm = loadFirm()) {
  const form = {
    dear: c.recipient_name || '', client: c.recipient_company || '', email: c.recipient_email || '',
    title: c.title || '', period: c.period || '', date: c.issued_on || '', valid: dayDiff(c.issued_on, c.valid_until),
    intro: c.introduction || '',
    infoT: c.info_box.heading, infoP: c.info_box.text, infoL: join(c.info_box.points),
    stepT: c.next_steps.heading, stepP: c.next_steps.text, steps: join(c.next_steps.points),
    scopeT: c.scope.heading, scope: scopeText(c.scope.sections),
    addT: c.add_ons.heading, addBT: c.add_ons.text, addL: join(c.add_ons.points),
    hlT: c.highlights.heading, hlP: c.highlights.text, hlL: join(c.highlights.points),
    chips: (c.facts || []).map((f) => `${f.label} | ${f.value}`).join('\n'),
    pkgT: c.fees_heading, comboL: c.package_label, tblMode: c.show_breakup ? 'items' : 'one',
    items: c.items.map((i) => ({ d: i.description, q: i.quantity, r: i.unit_price / 100 })),
    cur: c.currency, disc: c.discount / 100,
    tax: taxKey(c.tax_mode, c.tax_bps), taxMode: c.tax_mode, taxRate: c.tax_bps / 100,
    noteT: c.important_note.heading, noteP: c.important_note.text, notes: join(c.important_note.points),
    aboutT: c.why_us.heading, about: c.why_us.text, aboutTagsT: c.why_us.tags_heading, aboutTags: (c.why_us.tags || []).join(', '),
    resT: c.resource.heading, resP: c.resource.text, resL: c.resource.link_text, resU: c.resource.link_url,
    closing: c.closing || '',
  }
  // Formatting the backend cannot store comes back from this browser, but
  // only while the words themselves are still the same as on the server.
  Object.entries(extras.rich || {}).forEach(([k, rich]) => {
    if (typeof form[k] === 'string' && serverText(rich) === form[k]) form[k] = rich
  })
  Object.entries(extras.richItems || {}).forEach(([i, rich]) => {
    if (form.items[i] && serverText(rich) === form.items[i].d) form.items[i].d = rich
  })
  EXTRA_QUOTE.forEach((k) => (form[k] = extras[k] ?? ''))
  EXTRA_FIRM.forEach((k) => (form[k] = firm[k] ?? ''))
  form.fmt = extras.fmt || {}
  return form
}

export function toContent(f) {
  const L = (v) => lines(serverText(v))
  const tax = f.tax === 'custom' ? { mode: f.taxMode === 'none' ? 'gst' : f.taxMode, bps: Math.round((+f.taxRate || 0) * 100) } : TAXES[f.tax] || TAXES.none
  return {
    recipient_company: plainB(f.client).trim(), recipient_name: plainB(f.dear).trim(), recipient_email: String(f.email || '').trim(),
    issued_on: f.date || null, valid_until: addDays(f.date, f.valid), period: f.period,
    title: serverText(f.title), introduction: serverText(f.intro),
    info_box: { heading: serverText(f.infoT), text: serverText(f.infoP), points: L(f.infoL) },
    next_steps: { heading: serverText(f.stepT), text: serverText(f.stepP), points: L(f.steps) },
    scope: { heading: serverText(f.scopeT), sections: scopeSections(serverText(f.scope)) },
    add_ons: { heading: serverText(f.addT), text: serverText(f.addBT), points: L(f.addL) },
    highlights: { heading: serverText(f.hlT), text: serverText(f.hlP), points: L(f.hlL) },
    facts: lines(serverText(f.chips)).map((l) => {
      const [a, ...b] = l.split('|')
      return { label: a.trim(), value: b.join('|').trim() }
    }),
    fees_heading: serverText(f.pkgT), package_label: serverText(f.comboL), show_breakup: f.tblMode === 'items', currency: f.cur,
    items: f.items.map((i) => ({ description: serverText(i.d).trim(), quantity: +i.q || 0, unit_price: Math.round((+i.r || 0) * 100) })),
    discount: Math.round((+f.disc || 0) * 100), tax_mode: tax.mode, tax_bps: tax.bps,
    important_note: { heading: serverText(f.noteT), text: serverText(f.noteP), points: L(f.notes) },
    why_us: { heading: serverText(f.aboutT), text: serverText(f.about), tags_heading: plainB(f.aboutTagsT), tags: String(plainB(f.aboutTags) || '').split(',').map((x) => x.trim()).filter(Boolean) },
    resource: { heading: serverText(f.resT), text: serverText(f.resP), link_text: plainB(f.resL), link_url: String(f.resU || '').trim() },
    closing: serverText(f.closing),
  }
}

// Saves what the backend has no field for. Called on every change, like the
// generator's "everything is saved automatically in this browser".
export function saveLocal(id, form) {
  const rich = {}
  Object.entries(form).forEach(([k, v]) => {
    if (typeof v === 'string' && v !== serverText(v)) rich[k] = v
  })
  const richItems = {}
  form.items.forEach((i, n) => {
    if (i.d !== serverText(i.d)) richItems[n] = i.d
  })
  const x = { fmt: form.fmt || {}, rich, richItems }
  EXTRA_QUOTE.forEach((k) => (x[k] = form[k] ?? ''))
  write(xKey(id), x)
  if (form.tpl) write(TPL_KEY, form.tpl)
  write(FIRM_KEY, Object.fromEntries(EXTRA_FIRM.map((k) => [k, form[k] ?? ''])))
}

// Where the backend's "fields" messages belong in the form.
const ERR = [
  ['recipient_name', 'dear'], ['recipient_company', 'client'], ['recipient_email', 'email'], ['issued_on', 'date'], ['valid_until', 'valid'],
  ['period', 'period'], ['title', 'title'], ['introduction', 'intro'], ['info_box.heading', 'infoT'], ['info_box.text', 'infoP'], ['info_box', 'infoL'],
  ['next_steps.heading', 'stepT'], ['next_steps.text', 'stepP'], ['next_steps', 'steps'], ['scope.heading', 'scopeT'], ['scope', 'scope'],
  ['add_ons.heading', 'addT'], ['add_ons.text', 'addBT'], ['add_ons', 'addL'], ['highlights.heading', 'hlT'], ['highlights.text', 'hlP'], ['highlights', 'hlL'],
  ['facts', 'chips'], ['fees_heading', 'pkgT'], ['package_label', 'comboL'], ['show_breakup', 'tblMode'], ['currency', 'cur'], ['discount', 'disc'],
  ['tax_', 'tax'], ['important_note.heading', 'noteT'], ['important_note.text', 'noteP'], ['important_note', 'notes'],
  ['why_us.heading', 'aboutT'], ['why_us.text', 'about'], ['why_us.tags_heading', 'aboutTagsT'], ['why_us', 'aboutTags'],
  ['resource.heading', 'resT'], ['resource.text', 'resP'], ['resource.link_text', 'resL'], ['resource', 'resU'], ['closing', 'closing'],
]
// { "items[0].quantity": "…" } -> { "q:0": "…" }, { "valid_until": "…" } -> { valid: "…" }
export function formErrors(fields) {
  const out = {}
  Object.entries(fields || {}).forEach(([k, v]) => {
    const item = k.match(/^items\[(\d+)\]\.(\w+)/)
    if (item) return (out[`${{ description: 'd', quantity: 'q', unit_price: 'r' }[item[2]] || 'd'}:${item[1]}`] = v)
    if (k === 'items') return (out.items = v)
    const hit = ERR.find(([prefix]) => k.startsWith(prefix))
    out[hit ? hit[1] : k] = out[hit ? hit[1] : k] || v
  })
  return out
}

// Everything the templates need besides the form: who sends it, the firm's
// details from the backend's quotation settings, and the server's totals.
export function buildCtx({ quotation, settings, sender, totals, form }) {
  const s = settings || {}
  return {
    number: quotation.revision > 1 ? `${quotation.number}-R${quotation.revision}` : quotation.number,
    validUntil: addDays(form.date, form.valid),
    totals: totals || quotation.totals,
    company: { name: s.company_name || '', cin: s.cin || '', address: s.address || '', website: s.website || '', signature: s.signature_company || '', email: s.email || '', phone: s.phone || '' },
    bank: { note: s.payment_note || '', details: s.bank_details || '', after: s.payment_follow_up || '' },
    sender: { name: sender?.name || '', designation: sender?.designation || '', email: sender?.email || '', phone: sender?.phone || '' },
  }
}

// ---- earlier versions, kept in this browser --------------------------------
export const getSnaps = (id) => read(snapKey(id), [])
export function saveSnap(id, form, why) {
  const list = getSnaps(id)
  const data = JSON.stringify(form)
  if (list[0] && JSON.stringify(list[0].form) === data) return
  const at = new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
  list.unshift({ name: why, at, form: JSON.parse(data) })
  write(snapKey(id), list.slice(0, 15))
}

// ---- presets that exist only in this screen ---------------------------------
// The backend has one default per company type (Private Limited, OPC, LLP).
// These three come from the generator. They replace the quotation's wording
// and prices, and keep the client, the dates and the firm's own sections.
const P = (o) => ({ infoT: '', infoP: '', infoL: '', stepT: '', stepP: '', steps: '', scopeT: '', scope: '', addT: '', addBT: '', addL: '', hlT: '', hlP: '', hlL: '', chips: '', noteT: 'Important Note:', noteP: '', notes: '', disc: 0, tblMode: 'items', comboL: '', ...o })
export const LOCAL_PRESETS = {
  uae: {
    name: 'UAE Free Zone company setup (sample)',
    form: P({
      title: 'Proposal – UAE Free Zone Company Setup', cur: 'AED', tax: 'vat5',
      intro: 'Thank you for considering **CSG Advisory** for your business setup in the UAE.\n\nBased on our discussion, please find below the scope, timeline and fees for setting up your company. Our team will handle the process end-to-end, from name approval to bank account opening.',
      infoT: 'Why set up in a UAE Free Zone?', infoL: '**100% foreign ownership** of your company\n**Simple setup** with remote options in many free zones\n**Access to UAE banking** and residence visas for owners and staff',
      stepT: 'How it works', steps: '**Consultation** – we confirm your activity, free zone and visa needs\n**Documentation** – passport copies and application forms\n**Licence issuance** – trade licence and company documents\n**Post-setup** – visa processing and bank account opening support',
      scopeT: 'Scope of Services', scope: '# Company Formation\nTrade name reservation and initial approval\nPreparation and submission of incorporation documents\nIssuance of trade licence and certificate of incorporation\n# Visa & Immigration\nEstablishment card\nInvestor / partner residence visa processing\n# Banking\nCorporate bank account opening support',
      chips: 'Jurisdiction | UAE Free Zone (to be confirmed)\nLicence Validity | 1 year\nVisa Quota | Up to 1 visa',
      pkgT: 'Company Setup Package', comboL: 'UAE Company Setup Package + Add on Services Total',
      items: [{ d: 'Free zone licence and company formation', q: 1, r: 12500 }, { d: 'CSG professional service fee', q: 1, r: 3500 }, { d: 'Investor residence visa', q: 1, r: 4500 }],
      notes: 'Free zone and government fees are as per current rates and may change at the time of application.\nVisa medical, Emirates ID and courier charges are excluded unless listed above.\nPrices are for the jurisdiction and package stated; any change in activity or visa count may change the fees.',
    }),
  },
  saas: {
    name: 'Software subscription (sample)',
    form: P({
      title: 'Software Subscription Proposal – 12 Months', cur: 'INR', tax: 'igst',
      intro: 'Thank you for your interest in our platform.\n\nPlease find the commercial proposal below. Implementation starts within **7 working days** of the advance payment.',
      infoT: 'What you get', infoL: 'Cloud hosting and maintenance\nUp to 5 user logins\nEmail and phone support (10am–7pm, Mon–Sat)',
      stepT: 'Next Steps', steps: 'Confirm the proposal and pay the advance\nShare your admin contact and data for migration\nTraining session for your team',
      chips: 'Term | 12 months\nUsers | 5\nSupport | Mon–Sat', pkgT: 'Commercials', comboL: 'Subscription Total',
      items: [{ d: 'Annual subscription', q: 1, r: 60000 }, { d: 'One-time implementation', q: 1, r: 15000 }, { d: 'Additional user licence', q: 2, r: 3000 }],
      notes: 'Prices exclude any third-party API charges.\nSubscription renews annually unless cancelled 30 days in advance.',
    }),
  },
  blank: {
    name: 'Blank',
    form: P({ title: 'Quotation', intro: '', pkgT: 'Commercials', comboL: 'Package Total', items: [{ d: 'Professional fee', q: 1, r: 0 }], cur: 'INR', tax: 'igst', noteT: '' }),
  },
}
// What a preset never touches: who it is for, when, and the firm's own boxes.
export const PRESET_KEEPS = ['tpl', 'dear', 'client', 'email', 'date', 'valid', 'period', 'aboutT', 'about', 'aboutTags', 'aboutTagsT', 'aboutL', 'trust', 'resT', 'resP', 'resL', 'resU', 'closing', 'pay', 'payL', ...EXTRA_FIRM]
export function applyPreset(form, preset) {
  const next = { ...form, ...structuredClone(preset), fmt: {} }
  PRESET_KEEPS.forEach((k) => (next[k] = form[k]))
  if (preset.tax && preset.tax !== 'custom') Object.assign(next, { taxMode: TAXES[preset.tax].mode, taxRate: TAXES[preset.tax].bps / 100 })
  return next
}

// ---- amount in words (used by the demo; the real server sends its own) -----
const A = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen']
const B = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']
const two = (n) => (n < 20 ? A[n] : B[Math.floor(n / 10)] + (n % 10 ? ' ' + A[n % 10] : ''))
const three = (n) => (n >= 100 ? A[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' : '') : '') + (n % 100 ? two(n % 100) : '')
function wordsIndian(n) {
  if (n === 0) return 'Zero'
  let s = ''
  const cr = Math.floor(n / 1e7); n %= 1e7
  const l = Math.floor(n / 1e5); n %= 1e5
  const t = Math.floor(n / 1e3); n %= 1e3
  if (cr) s += (cr > 99 ? wordsIndian(cr) : two(cr)) + ' Crore '
  if (l) s += two(l) + ' Lakh '
  if (t) s += two(t) + ' Thousand '
  if (n) s += three(n)
  return s.trim()
}
function wordsIntl(n) {
  if (n === 0) return 'Zero'
  let s = ''
  for (const [v, w] of [[1e9, 'Billion'], [1e6, 'Million'], [1e3, 'Thousand']]) {
    const q = Math.floor(n / v)
    if (q) { s += three(q) + ' ' + w + ' '; n %= v }
  }
  if (n) s += three(n)
  return s.trim()
}
export const CUR = {
  INR: { s: '₹', l: 'en-IN', w: ['Rupees', 'Paise'], ind: 1 },
  AED: { s: 'AED ', l: 'en-AE', w: ['UAE Dirhams', 'Fils'] },
  USD: { s: '$', l: 'en-US', w: ['US Dollars', 'Cents'] },
}
// minor = whole number in the smallest unit (paise, fils, cents)
export function inWords(minor, currency) {
  const c = CUR[currency] || CUR.INR
  const r = Math.floor(minor / 100)
  const p = minor % 100
  return `${c.w[0]} ${c.ind ? wordsIndian(r) : wordsIntl(r)}${p ? ` and ${two(p)} ${c.w[1]}` : ''} Only`
}
export const money = (minor, currency) => {
  const c = CUR[currency] || CUR.INR
  return c.s + (minor / 100).toLocaleString(c.l, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
