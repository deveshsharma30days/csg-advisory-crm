// Draws a quotation. The templates are made here, in the UI: the backend only
// stores the wording and the numbers. Everything is tables with styles written
// on each cell, so the same output works on screen, on paper and in an email.
import LOGO from './logo.js'
import { BRAND, esc, fmtDate, lines, money, okUrl, paras, plainB, sty, styled, tagHtml } from './model.js'
import { qrImg } from './qr.js'
import { payPageUrl, upiLink } from '../lib/payConfig.js'

// Each template is a different document, not a recolour.
export const TEMPLATES = {
  executive: { name: 'Executive', about: 'Navy title band, serif headline and a ledger-style fee table. Calm and corporate.', color: BRAND.color, color2: BRAND.color2, dark: BRAND.dark },
  letterhead: { name: 'Letterhead', about: 'A formal letter on white: serif type, thin rules and almost no colour.', color: '#1f2a44', color2: '#1f2a44', dark: '#111827' },
  vivid: { name: 'Vivid', about: 'Rounded cards and the logo’s pink-to-purple gradient. Friendly and bold.', color: '#e8436b', color2: '#8e44c9', dark: '#2a1245' },
}
export const templateOf = (form) => (TEMPLATES[form.tpl] ? form.tpl : 'executive')

const hx = (v) => /^#[0-9a-f]{6}$/i.test(v || '')
const mix = (h, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(h.substr(i, 2), 16) * (1 - t) + 255 * t).toString(16).padStart(2, '0')).join('')
const dk = (h, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(h.substr(i, 2), 16) * (1 - t)).toString(16).padStart(2, '0')).join('')

export const subjectLine = (form, ctx) =>
  plainB(fill(form.title || 'Quotation', form)) + (form.client ? ' – ' + plainB(form.client) : '') + (ctx.number ? ` (${ctx.number})` : '')
// {company}, {contact} and {period} are filled in, as the backend does. {client} is the generator's older name.
// Anything else typed in braces, such as {12 Months}, is plain wording: it prints without the braces.
const fill = (text, f) =>
  String(text ?? '').replace(/\{(company|client)\}/g, plainB(f.client) || 'your company').replace(/\{contact\}/g, plainB(f.dear) || 'Sir/Madam').replace(/\{period\}/g, f.period || '').replace(/\{([^{}\n]{1,80})\}/g, '$1')

// mode: 'doc' (screen and print), 'paste' (copy into an email), 'email' (HTML code), 'eml' (Outlook file, logo attached)
// href: where the Pay Now button goes. scan: what the small QR beside it holds
// (the UPI link itself for our page, so scanning from the PDF pays directly).
export function payTarget(S, ctx) {
  if (okUrl(S.pay)) return { href: S.pay.trim(), scan: S.pay.trim() }
  const total = ctx?.totals?.total
  if (S.payQr === 'off' || (S.cur && S.cur !== 'INR') || !(total > 0)) return null
  const one = { amount: total, ref: ctx.number }
  return { href: payPageUrl(one), scan: upiLink(one) }
}

export function renderQuotation(form, ctx, mode = 'doc') {
  const S = styled(form)
  const tpl = templateOf(form)
  const T = TEMPLATES[tpl]
  const em = mode !== 'doc'
  const L = tpl === 'letterhead', V = tpl === 'vivid'
  const col = hx(S.color) ? S.color : T.color, col2 = hx(S.color2) ? S.color2 : T.color2, dark = hx(S.dark) ? S.dark : T.dark
  const T1 = mix(col, 0.95), B1 = mix(col, 0.82), LI = mix(col, 0.55)
  const TXT = '#333b47', MUTE = '#6b7280', LINE = '#e1e4e9'
  const W = em ? 640 : 760, PAD = em ? 28 : 40, IN = W - PAD * 2
  const R = L ? 0 : V ? 14 : 4
  const SANS = em ? "'Segoe UI',Arial,sans-serif" : "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif"
  const SERIF = "Georgia,'Times New Roman',serif"
  const BODY = L ? SERIF : SANS, HEAD = V ? SANS : SERIF
  const BS = em ? 15 : 14.5
  const G = col === col2 ? '' : `background-image:linear-gradient(90deg,${col},${col2});`
  const GD = `background-image:linear-gradient(100deg,${dark},${L ? dark : col2});`

  const f = (sz, clr, x = '', fam = BODY) => `font-family:${fam};font-size:${sz}px;line-height:${Math.round(sz * 1.55)}px;color:${clr};${x}`
  const fm = (v) => tagHtml(esc(fill(v, form)).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'))
  const Wk = (k, h) => sty(S.fmt && S.fmt[k], h)
  const white = (h) => `<font color="#ffffff">${h}</font>`
  const wd = (px) => (em ? [` width="${px}"`, `width:${px}px;`] : [' width="100%"', 'width:100%;'])
  const tb = (rows, px = IN, st = '', at = '') => `<table role="presentation"${wd(px)[0]} cellpadding="0" cellspacing="0" border="0"${at} style="${wd(px)[1]}border-collapse:separate;border-spacing:0;${st}">${rows}</table>`
  const td = (st, html, at = '') => `<td${at} style="${st}">${html}</td>`
  const rows = []
  const sec = (html, top = 22, cls = '') => rows.push(`<tr${cls ? ` class="${cls}"` : ''}>${td(`padding:${top}px ${PAD}px 0;${f(BS, TXT)}`, html, ' align="left" valign="top"')}</tr>`)
  const p = (t, mb = 10) => `<p style="margin:0 0 ${mb}px;${f(BS, TXT)}">${t}</p>`
  // n equal cells in a row; px widths for email, percentages on screen
  const cols = (cells, gap = 0, total = IN) => {
    const n = cells.length, cw = Math.floor((total - gap * (n - 1)) / n)
    return cells.map((c, i) => (i && gap ? `<td width="${gap}" style="width:${gap}px;font-size:1px;line-height:1px">&nbsp;</td>` : '') + c(em ? [` width="${cw}"`, `width:${cw}px;`] : ['', `width:${Math.floor(100 / n)}%;`], i)).join('')
  }
  const bullets = (a, glyph = L ? '–' : '•', clr = col) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%">${a.map((l) => `<tr>${td(`width:18px;padding:0 4px 5px 0;${f(BS, clr, 'font-weight:700;')}`, glyph, ' width="18" valign="top"')}${td(`padding:0 0 5px;${f(BS, TXT)}`, fm(l), ' valign="top"')}</tr>`).join('')}</table>`

  // A heading. In "Title – part", the part after the dash takes the accent colour.
  const headTxt = (t) => {
    const m = String(t).match(/^(.*?)(\s+[–—-]\s+)(.+)$/)
    return m && !L ? `${fm(m[1])}<span style="color:${col}">${esc(m[2])}${fm(m[3])}</span>` : fm(t)
  }
  const head = (t, top = 30) => {
    if (!t) return
    const h = L
      ? `<div style="${f(11.5, dark, 'font-weight:700;letter-spacing:.14em;text-transform:uppercase;', SANS)}padding:0 0 6px;border-bottom:1px solid ${dark}">${headTxt(t)}</div>`
      : V
        ? `<div style="${f(18, col, 'font-weight:800;', SANS)}"><span style="display:inline-block;width:9px;height:9px;border-radius:50%;background-color:${col2};margin:0 9px 2px 0;vertical-align:middle"></span>${headTxt(t)}</div>`
        : `<div style="width:32px;height:3px;line-height:3px;font-size:1px;background-color:${col};margin:0 0 8px">&nbsp;</div><div style="${f(16.5, dark, 'font-weight:700;', SANS)}">${headTxt(t)}</div>`
    rows.push(`<tr class="hd">${td(`padding:${top}px ${PAD}px 0`, h, ' align="left"')}</tr>`)
  }
  // A panel: tinted, outlined or rounded, by template.
  const panel = (html, kind = 'tint') => {
    const st = kind === 'dash' ? `background-color:#f8f9fb;border:1px dashed #aeb5c0;`
      : kind === 'note' ? `background-color:#fffaf0;border-left:3px solid #d97706;`
        : kind === 'plain' ? `background-color:#f8f9fb;border:1px solid ${LINE};`
          : L ? `border:1px solid ${dark};` : V ? `background-color:${T1};border:1px solid ${B1};` : `background-color:${T1};border-left:3px solid ${col};`
    const bg = (st.match(/background-color:(#[0-9a-f]{6})/i) || [])[1]
    return tb(`<tr>${td(`padding:16px 18px;${st}${R && kind !== 'note' ? `border-radius:${R}px;` : ''}${f(BS, TXT)}`, html, `${bg ? ` bgcolor="${bg}"` : ''} align="left"`)}</tr>`)
  }
  const ph = (t, clr = L ? dark : V ? col : col2) => `<div style="${f(15.5, clr, 'font-weight:700;', SANS)}margin:0 0 6px">${t}</div>`
  const btn = (href, label, bg, ink) =>
    `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center"><tr>${td(`padding:12px 28px;background-color:${bg};${bg === col ? G : ''}border-radius:${V ? 999 : R}px;text-align:center`, `<a href="${esc(href)}" style="${f(15, ink, 'font-weight:700;text-decoration:none;', SANS)}"><font color="${ink}"><b>${label}</b></font></a>`, ` bgcolor="${bg}" align="center"`)}</tr></table>`

  // ---- letterhead --------------------------------------------------------
  const name = ((S.logoA || '') + ' ' + (S.logoB || '')).trim() || ctx.company.name
  const lsrc = S.logoMode === 'text' ? '' : mode === 'eml' ? 'cid:csglogo@quote' : mode === 'email' ? (okUrl(S.logoUrl) ? S.logoUrl.trim() : '') : mode === 'paste' ? (okUrl(S.logoUrl) ? S.logoUrl.trim() : LOGO) : LOGO
  const logo = lsrc
    ? `<img src="${esc(lsrc)}" alt="${esc(name)}" width="168" style="display:block;width:168px;height:auto;border:0">`
    : `<span style="${f(23, dark, 'font-weight:800;letter-spacing:-.3px;', SANS)}">${Wk('logoA', esc(S.logoA))}</span>${S.logoB ? ` <span style="${f(23, col, 'font-weight:800;', SANS)}">${Wk('logoB', esc(S.logoB))}</span>` : ''}`
  const web = String(ctx.company.website || '').trim()
  const webHref = web ? (okUrl(web) ? web : 'https://' + web) : ''
  const Rt = (x, st = '') => `<div align="right" style="text-align:right;${f(11.5, MUTE, st, SANS)}">${x}</div>`
  const corp = [
    ctx.company.cin && Rt('CIN: ' + esc(ctx.company.cin)),
    ctx.company.address && Rt(esc(ctx.company.address).replace(/\n/g, '<br>')),
    web && Rt(`<a href="${esc(webHref)}" style="color:${col};text-decoration:none;font-weight:600">${esc(web)}</a>`, 'margin-top:4px;'),
  ].filter(Boolean).join('')
  if (!L && !V) rows.push(`<tr>${td(`height:6px;line-height:6px;font-size:1px;background-color:${col};${G}`, '&nbsp;', ` bgcolor="${col}"`)}</tr>`)
  rows.push(`<tr>${td(`padding:${L ? 34 : 26}px ${PAD}px ${L ? 14 : 20}px`, tb(`<tr>${td('', logo, ' valign="middle" align="left"')}${td('text-align:right', corp, ' valign="middle" align="right"')}</tr>`) + (S.tagline ? `<div style="${f(13.5, TXT)}margin:10px 0 0">${fm(S.tagline).replace(/\n/g, '<br>')}</div>` : ''))}</tr>`)

  // ---- title -------------------------------------------------------------
  const meta = [['Quotation no.', ctx.number && esc(ctx.number)], ['Date', S.date && Wk('date', fmtDate(S.date))], ['Valid until', ctx.validUntil && Wk('valid', fmtDate(ctx.validUntil))], ['Period', S.period && Wk('period', esc(S.period))]].filter((x) => x[1])
  const title = fm(S.title || 'Quotation')
  if (L) {
    rows.push(`<tr>${td(`padding:0 ${PAD}px`, `<div style="border-top:3px double ${dark};font-size:1px;line-height:1px">&nbsp;</div>`)}</tr>`)
    rows.push(`<tr>${td(`padding:20px ${PAD}px 0`, tb(`<tr>${td(f(BS, TXT), `<div style="${f(11, MUTE, 'letter-spacing:.14em;text-transform:uppercase;', SANS)}">Prepared for</div><div style="${f(17, dark, 'font-weight:700;')}">${Wk('client', esc(S.client || '—'))}</div><div style="${f(13.5, TXT)}">Kind attention: ${Wk('dear', esc(S.dear || 'Sir/Madam'))}</div>`, ' valign="top" align="left"')}${td('text-align:right', meta.map((x) => Rt(`${x[0]}: <b style="color:${dark}">${x[1]}</b>`, 'font-size:12.5px;')).join(''), ' valign="top" align="right"')}</tr>`))}</tr>`)
    rows.push(`<tr>${td(`padding:24px ${PAD}px 0;text-align:center`, `<div style="${f(11, MUTE, 'letter-spacing:.3em;text-transform:uppercase;', SANS)}">Quotation</div><div style="${f(25, dark, 'font-weight:700;')}margin-top:4px">${title}</div><div style="width:64px;height:1px;line-height:1px;font-size:1px;background-color:${dark};margin:12px auto 0">&nbsp;</div>`, ' align="center"')}</tr>`)
  } else if (V) {
    const chip = (x) => `<span style="display:inline-block;background-color:#ffffff;border-radius:999px;padding:3px 12px;margin:10px 6px 0 0;${f(12, dark, 'font-weight:700;', SANS)}">${x[0]}: ${x[1]}</span>`
    rows.push(`<tr>${td(`padding:0 ${em ? 16 : 20}px`, tb(`<tr>${td(`padding:28px 26px;background-color:${col};${G}border-radius:${R + 4}px`, `<div style="${f(12, '#ffffff', 'font-weight:700;letter-spacing:.16em;text-transform:uppercase;', SANS)}">${white('Quotation')}</div><div style="${f(28, '#ffffff', 'font-weight:800;line-height:34px;', SANS)}margin-top:4px">${white(title)}</div>${S.client ? `<div style="${f(15, '#ffffff', 'font-weight:700;', SANS)}margin-top:8px">${white('Prepared for ' + Wk('client', esc(S.client)))}</div>` : ''}${em ? `<div style="${f(13, '#ffffff', '', SANS)}margin-top:8px">${white(meta.map((x) => x[0] + ': ' + x[1]).join(' &nbsp;|&nbsp; '))}</div>` : `<div>${meta.map(chip).join('')}</div>`}`, ` bgcolor="${col}" align="left"`)}</tr>`, W - (em ? 32 : 40)))}</tr>`)
  } else {
    rows.push(`<tr>${td(`padding:30px ${PAD}px 28px;background-color:${dark};${GD}`, `<div style="${f(11, LI, 'font-weight:700;letter-spacing:.2em;text-transform:uppercase;', SANS)}"><font color="${LI}">Quotation</font></div><div style="${f(29, '#ffffff', 'font-weight:700;line-height:36px;', HEAD)}margin-top:6px">${white(title)}</div>${S.client ? `<div style="${f(15, '#ffffff', '', SANS)}margin-top:10px">${white('Prepared for <b>' + Wk('client', esc(S.client)) + '</b>')}</div>` : ''}`, ` bgcolor="${dark}" align="left"`)}</tr>`)
    if (meta.length) rows.push(`<tr>${td(`padding:0 ${PAD}px`, tb(`<tr>${cols(meta.map((x) => ([wa, ws], i) => td(`${ws}padding:14px 0 14px ${i ? 16 : 0}px;border-bottom:1px solid ${LINE};${i ? `border-left:1px solid ${LINE};` : ''}`, `<div style="${f(10.5, MUTE, 'letter-spacing:.12em;text-transform:uppercase;', SANS)}">${x[0]}</div><div style="${f(14.5, dark, 'font-weight:700;', SANS)}">${x[1]}</div>`, `${wa} valign="top" align="left"`)))}</tr>`))}</tr>`)
  }

  // ---- letter --------------------------------------------------------------
  sec(p(`Dear <b>${Wk('dear', esc(S.dear || 'Sir/Madam'))}</b>,`) + paras(S.intro).map((x) => p(fm(x).replace(/\n/g, '<br>'))).join(''), 26)
  const il = lines(S.infoL)
  if (S.infoT || S.infoP || il.length) sec(panel((S.infoT ? ph(fm(S.infoT)) : '') + (S.infoP ? p(fm(S.infoP), il.length ? 10 : 0) : '') + (il.length ? bullets(il) : '')), 12, 'qk')

  const st = lines(S.steps)
  if (st.length || S.stepP) {
    head(S.stepT)
    const tile = (i) => L ? `<span style="${f(BS, dark, 'font-weight:700;')}">${i + 1}.</span>`
      : `<div style="width:28px;height:28px;line-height:28px;text-align:center;border-radius:${V ? 14 : 5}px;background-color:${col};${G}${f(12, '#ffffff', 'font-weight:700;line-height:28px;', SANS)}">${white(String(i + 1).padStart(2, '0'))}</div>`
    sec((S.stepP ? p(fm(S.stepP)) : '') + tb(st.map((l, i) => `<tr>${td(`width:${L ? 24 : 40}px;padding:0 0 9px`, tile(i), ` width="${L ? 24 : 40}" valign="top" align="left"`)}${td(`padding:${L ? 0 : 3}px 0 9px;${f(BS, TXT)}`, fm(l), ' valign="top" align="left"')}</tr>`).join('')), 12, st.length <= 6 ? 'qk' : '')
  }

  if (lines(S.scope).length) {
    head(S.scopeT)
    let buf = [], n = 0, out = ''
    const flush = () => { if (buf.length) out += bullets(buf); buf = [] }
    lines(S.scope).forEach((l) => {
      if (l.startsWith('#')) {
        flush(); n++
        out += `<div style="${f(15, dark, 'font-weight:700;', L ? SERIF : SANS)}margin:${out ? 14 : 0}px 0 6px"><span style="color:${col}">${L ? ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][n - 1] || n : n}.</span> ${fm(l.replace(/^#+\s*/, ''))}</div>`
      } else buf.push(l)
    })
    flush()
    sec(out, 12)
  }

  const adl = lines(S.addL), hll = lines(S.hlL)
  if (adl.length) { head(S.addT || 'Add-On Services'); sec(panel((S.addBT ? `<div style="${f(15, dark, 'font-weight:700;', SANS)}margin:0 0 4px">${fm(S.addBT)}</div>` : '') + adl.map((l) => `<div style="${f(BS, TXT, 'font-weight:600;')}">${fm(l)}</div>`).join(''), 'dash'), 12, 'qk') }
  if (hll.length || S.hlP) sec(panel(ph(fm(S.hlT || 'Key Highlights')) + (S.hlP ? p(fm(S.hlP)) : '') + bullets(hll, '✓')), 20, 'qk')

  const chips = lines(S.chips).map((l) => l.split('|'))
  for (let i = 0; i < chips.length; i += 3) {
    const part = chips.slice(i, i + 3)
    sec(tb(`<tr>${cols(part.map((x) => ([wa, ws], k) => td(`${ws}padding:12px 14px;${V ? `background-color:${T1};border:1px solid ${B1};border-top:4px solid ${col2};border-radius:12px;` : `border-top:${L ? 1 : 3}px solid ${L ? dark : col2};border-bottom:1px solid ${LINE};${k ? `border-left:1px solid ${LINE};` : ''}`}`, `<div style="${f(10.5, MUTE, 'letter-spacing:.1em;text-transform:uppercase;', SANS)}">${fm(x[0].trim())}</div><div style="${f(14.5, dark, 'font-weight:700;', SANS)}">${fm((x[1] || '').trim())}</div>`, `${wa} valign="top" align="left"${V ? ` bgcolor="${T1}"` : ''}`)), V ? 8 : 0)}</tr>`), i ? 8 : 22, 'qk')
  }

  // ---- fees: the numbers come from the server's totals, never from here ----
  head(S.pkgT || 'Commercials')
  const t = ctx.totals, cur = S.cur, m = (v) => money(v, cur).replace(/ /g, '&nbsp;')
  const its = S.items.filter((i) => i.d || +i.r), pr = []
  if (S.tblMode === 'items') {
    its.forEach((i, n) => { const q = +i.q || 0, r = Math.round((+i.r || 0) * 100); pr.push([fm(i.d) + (q !== 1 ? ` <span style="color:${MUTE}">(${esc(q)} × ${m(r)})</span>` : ''), sty(S.fmt && S.fmt[`r:${n}`], m(q * r))]) })
    if (its.length > 1 || t.discount) pr.push(['Subtotal', m(t.subtotal)])
    if (t.discount) pr.push(['Discount', Wk('disc', '−&nbsp;' + m(t.discount))])
  } else pr.push([fm(S.comboL || (S.pkgT || 'Package') + ' Total'), m(t.subtotal - t.discount)])
  t.taxes.forEach((x) => pr.push([esc(x.label), m(x.amount)]))
  const aw = em ? 170 : 0
  const line = (l, v, o = {}) => {
    const pad = `padding:${o.big ? 14 : 11}px 14px;${o.bg ? `background-color:${o.bg};` : ''}${o.rule || ''}`
    const at = o.bg ? ` bgcolor="${o.bg}"` : ''
    const fs = f(o.big ? 16 : o.caps ? 11 : BS, o.ink || TXT, (o.bold ? 'font-weight:700;' : '') + (o.caps ? 'letter-spacing:.12em;text-transform:uppercase;' : ''), o.caps || o.big ? SANS : BODY)
    const w = (x) => (o.ink === '#ffffff' ? white(o.bold ? `<b>${x}</b>` : x) : x)
    return `<tr>${td(`${pad}${o.gl || ''}${fs}text-align:left`, w(l), ` align="left" valign="top"${at}${aw ? ` width="${IN - aw - 30}"` : ''}`)}${td(`${pad}${o.gr || ''}${fs}text-align:right;white-space:nowrap`, w(v), ` align="right" valign="top" nowrap${at}${aw ? ` width="${aw}"` : ''}`)}</tr>`
  }
  const rule = `border-bottom:1px solid ${LINE};`
  const gp = (a, b, pos) => (a === b ? '' : `background-image:linear-gradient(90deg,${a},${b});background-size:200% 100%;background-position:${pos} 0;`)
  const headRow = L ? line('Particulars', 'Amount', { caps: 1, bold: 1, ink: dark, rule: `border-top:2px solid ${dark};border-bottom:1px solid ${dark};` })
    : line('Particulars', 'Amount', { caps: 1, bold: 1, ink: '#ffffff', bg: dark, gl: gp(V ? dk(col, 0.35) : dark, dark, '0'), gr: gp(V ? dk(col, 0.35) : dark, dark, '100%') })
  const totalRow = L ? line('Total payable', m(t.total), { big: 1, bold: 1, ink: dark, rule: `border-top:1px solid ${dark};border-bottom:3px double ${dark};` })
    : line('Total payable', m(t.total), { big: 1, bold: 1, ink: '#ffffff', bg: col, gl: gp(col, col2, '0'), gr: gp(col, col2, '100%') })
  sec(tb(headRow + pr.map((x, i) => line(x[0], x[1], { rule: i === pr.length - 1 && !L ? '' : rule })).join('') + totalRow, IN, L ? '' : `border:1px solid ${LINE};${V ? 'border-radius:12px;overflow:hidden;' : ''}`)
    + (t.in_words ? `<div style="${f(12.5, MUTE, 'font-style:italic;')}margin:8px 0 0">${esc(t.in_words)}</div>` : ''), 12, S.tblMode !== 'items' || its.length <= 8 ? 'qk' : '')

  // Pay online: the amount on the left, the button on the right, and below the
  // button a QR code of the same payment link to scan from a phone. Shown only
  // when the quotation has a payment link; the link itself comes from the
  // payment gateway, which the CRM does not create. The QR is drawn here from
  // the link (no network); it shows on screen and on the printed/saved PDF, and
  // in email where the client allows inline images, otherwise the button link
  // still works.
  // Where Pay Now leads: a payment link typed into the quotation wins;
  // otherwise, for a rupee quotation, our own page with the UPI QR code
  // (src/pages/Pay.jsx), unless it is switched off for this quotation.
  const pay = payTarget(S, ctx)
  if (pay) {
    const payQr = (() => { try { return qrImg(pay.scan, { px: 104, dark, alt: 'Scan this code to pay' }) } catch { return '' } })()
    const scanCap = `<div style="${f(10, MUTE, 'letter-spacing:.08em;text-transform:uppercase;font-weight:700;', SANS)}margin:5px 0 0;text-align:center">Scan to pay</div>`
    const payRight = btn(pay.href, Wk('payL', esc(S.payL || 'Pay Now')) + ' &rarr;', col, '#ffffff')
      + (payQr ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:12px auto 0"><tr>${td('text-align:center', payQr + scanCap, ' align="center" valign="top"')}</tr></table>` : '')
    rows.push(`<tr class="qk">${td(`padding:22px ${PAD}px 0`, `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;background-color:#ffffff;border:1px solid ${B1};border-radius:${R}px"><tr>`
      + td(`padding:14px 16px;${f(13, MUTE, '', SANS)}`, `<div style="${f(10.5, MUTE, 'letter-spacing:.12em;text-transform:uppercase;font-weight:700;', SANS)}margin:0 0 2px">Pay online</div><div style="${f(19, dark, 'font-weight:800;line-height:24px;', SANS)}">${m(t.total)}</div>`, ' align="left" valign="middle"')
      + td('padding:12px 16px;text-align:right', payRight, ' align="right" valign="top"')
      + '</tr></table>', ' align="left"')}</tr>`)
  }
  const bank = lines(ctx.bank.details)
  if (bank.length) {
    sec(panel((ctx.bank.note ? p(`<b style="color:${dark}">${fm(ctx.bank.note)}</b>`) : '') + `<div style="${f(10.5, MUTE, 'letter-spacing:.12em;text-transform:uppercase;font-weight:700;', SANS)}margin:0 0 4px">Bank details</div>${bank.map(fm).join('<br>')}`, 'plain'), 22, 'qk')
    if (ctx.bank.after) sec(`<b style="color:${dark}">${fm(ctx.bank.after)}</b>`, 10)
  }
  const nt = lines(S.notes)
  if (nt.length || S.noteP) sec(panel(`<b style="color:${dark}">${fm(S.noteT || 'Important Note:')}</b>${S.noteP ? `<br>${fm(S.noteP)}` : ''}${nt.length ? '<br>' + nt.map((x, i) => `${i + 1}. ${fm(x)}`).join('<br>') : ''}`, 'note'), 22, 'qk')

  // ---- why us ---------------------------------------------------------------
  const ab = paras(S.about), al = lines(S.aboutL), tg = String(S.aboutTags || '').split(',').map((x) => x.trim()).filter(Boolean)
  if (ab.length || al.length || S.trust || tg.length) {
    const half = Math.ceil(al.length / 2)
    const tick = (l) => (l == null ? '<td></td><td></td>' : td(`width:22px;padding:0 6px 6px 0;${f(14, col, 'font-weight:700;', SANS)}`, '✓', ' width="22" valign="top"') + td(`padding:0 12px 6px 0;${f(14, TXT)}`, fm(l), ' valign="top" width="50%"'))
    const pts = al.length ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;margin-top:10px">${al.slice(0, half).map((l, i) => `<tr>${tick(l)}${tick(al[half + i])}</tr>`).join('')}</table>` : ''
    const stats = String(S.trust || '').split('·').map((x) => x.trim()).filter(Boolean).map((x) => { const mm = x.match(/^\*\*(.+?)\*\*\s*(.*)$/); return mm ? [mm[1], mm[2]] : null })
    const statH = !S.trust ? '' : stats.every(Boolean)
      ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;margin-top:14px"><tr>${stats.map((x, i) => (i ? '<td width="8" style="width:8px">&nbsp;</td>' : '') + td(`width:${Math.floor(100 / stats.length)}%;padding:12px;background-color:#ffffff;border:1px solid ${B1};border-radius:${R}px;text-align:center`, `<div style="${f(23, col, 'font-weight:800;line-height:26px;', SANS)}">${Wk('trust', esc(x[0]))}</div><div style="${f(12, MUTE, '', SANS)}">${Wk('trust', esc(x[1]))}</div>`, ' bgcolor="#ffffff" align="center" valign="top"')).join('')}</tr></table>`
      : p(Wk('trust', fm(S.trust)), 0)
    const tagH = !tg.length ? '' : `<div style="${f(14.5, dark, 'font-weight:700;', SANS)}margin:8px 0 6px">${Wk('aboutTagsT', esc(S.aboutTagsT || 'We handle'))}</div><div style="${f(13.5, TXT, '', SANS)}">${tg.map((x) => em || L
      ? `<span style="color:${col}">▪</span>&nbsp;${Wk('aboutTags', esc(x).replace(/ /g, '&nbsp;'))}`
      : `<span style="display:inline-block;background-color:#ffffff;border:1px solid ${B1};color:${dark};border-radius:999px;padding:2px 9px;margin:0 5px 5px 0;font-size:12px;line-height:18px;white-space:nowrap">${Wk('aboutTags', esc(x))}</span>`).join(em || L ? ' &nbsp; ' : '')}</div>`
    // A paragraph that starts with a marker (◆ • ▪ -) is a point: the marker
    // sits in its own narrow column, so wrapped lines line up under the text.
    const POINT = /^\s*[◆•▪-]\s+/
    const body = []
    ab.forEach((x) => {
      if (!POINT.test(x)) return body.push(p(fm(x), 8))
      const row = `<tr>${td(`width:18px;padding:0 0 5px;${f(11, col, 'line-height:21px;', SANS)}`, '◆', ' width="18" valign="top"')}${td(`padding:0 0 5px;${f(BS, TXT)}`, fm(x.replace(POINT, '')), ' valign="top"')}</tr>`
      const last = body[body.length - 1]
      if (last && last.rows) last.rows.push(row); else body.push({ rows: [row] })
    })
    const abH = body.map((b) => (b.rows ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="width:100%;margin:0 0 6px">${b.rows.join('')}</table>` : b)).join('')
    sec(panel(ph(fm(S.aboutT || 'Why ' + name + '?')) + abH + tagH + pts + statH), 26)
  }
  if (S.resT || S.resP) {
    const url = okUrl(S.resU) ? S.resU.trim() : webHref
    const inner = (S.resT ? `<div style="${f(17, L ? dark : '#ffffff', 'font-weight:700;', SANS)}margin:0 0 4px">${L ? fm(S.resT) : white(`<b>${fm(S.resT)}</b>`)}</div>` : '') + (S.resP ? `<div style="${f(BS, L ? TXT : '#ffffff')}margin:0 0 12px">${L ? fm(S.resP) : white(fm(S.resP))}</div>` : '')
    const link = url ? (L ? `<a href="${esc(url)}" style="${f(BS, dark, 'font-weight:700;')}">${Wk('resL', esc(S.resL || url))}</a>` : btn(url, Wk('resL', esc(S.resL || url)), '#ffffff', col).replace(' align="center"', '')) : ''
    sec(L ? panel(inner + link) : tb(`<tr>${td(`padding:20px;background-color:${col};${G}border-radius:${R}px`, inner + link, ` bgcolor="${col}" align="left"`)}</tr>`), 22, 'qk')
  }
  if (S.closing) sec(p(fm(S.closing), 0), 22)

  // ---- signature ----------------------------------------------------------------
  const sg = ctx.sender, ft = L ? 'light' : S.ftStyle || 'accent', lt = ft === 'light'
  const bg = L ? '#ffffff' : lt ? T1 : ft === 'gradient' ? col : dark, ink = lt ? dark : '#ffffff', sub = lt ? '#4b5563' : '#ffffff'
  const fw = (x) => (lt ? x : white(x))
  const a = (v, u) => (u ? `<a href="${esc(u)}" style="color:${sub};text-decoration:none">${fw(esc(v))}</a>` : fw(esc(v)))
  const uniq = (list) => [...new Set(list.map((x) => String(x || '').trim()).filter(Boolean))]
  const con = [['Email', uniq([sg.email, ctx.company.email, S.email2]).map((v) => a(v, 'mailto:' + v))], ['Phone', uniq([sg.phone, ctx.company.phone, S.phone2]).map((v) => a(v))], ['Website', web ? [a(web, webHref)] : []]].filter((x) => x[1].length)
  const who = `${fw(L ? 'Yours sincerely,' : 'Best regards,')}<br><b style="${f(16, lt ? (L ? dark : col) : '#ffffff', 'font-weight:700;')}">${fw(esc(sg.name))}</b>${sg.designation ? fw(', ' + esc(sg.designation)) : ''}<br><span style="font-weight:600">${fw(esc(ctx.company.signature || ctx.company.name))}</span>${S.gstin ? fw(` &nbsp;|&nbsp; ${Wk('regL', esc(S.regL || 'Tax No.'))}: ${Wk('gstin', esc(S.gstin))}`) : ''}`
  const contact = con.length ? `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin-top:12px"><tr>${con.map((x) => td(`padding:0 30px 0 0;${f(13.5, sub, '', SANS)}`, `<div style="${f(10.5, lt ? col : LI, 'font-weight:700;letter-spacing:.1em;text-transform:uppercase;', SANS)}"><font color="${lt ? col : LI}">${x[0]}</font></div>${x[1].join('<br>')}`, ' valign="top" align="left"')).join('')}</tr></table>` : ''
  rows.push('<tr><td style="font-size:1px;line-height:28px;height:28px">&nbsp;</td></tr>')
  rows.push(`<tr class="qk">${td(`padding:24px ${PAD}px 26px;background-color:${bg};${L ? `border-top:1px solid ${dark};` : lt ? `border-top:4px solid ${col};` : ft === 'gradient' ? G : GD}${f(14, ink)}`, who + contact, ` bgcolor="${bg}" align="left"`)}</tr>`)

  const page = `<table role="presentation" width="${W}" cellpadding="0" cellspacing="0" border="0" align="center" bgcolor="#ffffff" style="width:${em ? W + 'px' : '100%'};max-width:${W}px;margin:0 auto;background-color:#ffffff;border-collapse:separate;border-spacing:0;${em ? `border:1px solid ${LINE};` : ''}">${rows.join('')}</table>`
  return page.replace(/\n/g, '')
}

// A whole page around the quotation, for the preview frame and for printing.
export const docPage = (body, { zoom = 1, title = 'Quotation' } = {}) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
html,body{margin:0;padding:0}body{background:#e9ebef;padding:22px 12px}.sheet{max-width:760px;margin:0 auto;background:#fff;box-shadow:0 2px 14px rgba(16,24,40,.12)}
@page{size:A4;margin:8mm}
@media print{html{zoom:${zoom}}body{background:#fff;padding:0}.sheet{max-width:none;box-shadow:none}*{-webkit-print-color-adjust:exact;print-color-adjust:exact}tr.qk,tr.qk td,p,li{break-inside:avoid}tr.hd{break-after:avoid}}
</style></head><body><div class="sheet">${body}</div></body></html>`
export const mailPage = (body, title) => `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body style="margin:0;padding:0;background:#f3f4f6"><!--StartFragment-->${body}<!--EndFragment--></body></html>`

// ---- plain text (for "Copy as plain text") -------------------------------------
export function plainText(form, ctx) {
  const S = form, L = [], add = (...x) => L.push(...x), pl = (v) => plainB(fill(v, form)), t = ctx.totals, m = (v) => money(v, S.cur)
  add('Dear ' + (pl(S.dear) || 'Sir/Madam') + ',', '')
  paras(S.intro).forEach((x) => add(pl(x), ''))
  const block = (title, text, list, mark = '• ') => { if (!text && !lines(list).length) return; if (title) add(pl(title).toUpperCase()); if (text) add(pl(text)); lines(list).forEach((l) => add(mark + pl(l))); add('') }
  block(S.infoT, S.infoP, S.infoL)
  block(S.stepT, S.stepP, S.steps)
  if (lines(S.scope).length) { if (S.scopeT) add(pl(S.scopeT).toUpperCase()); let n = 0; lines(S.scope).forEach((l) => add(l.startsWith('#') ? `\n${++n}. ${pl(l.replace(/^#+\s*/, ''))}` : '• ' + pl(l))); add('') }
  if (lines(S.addL).length) block(S.addT || 'Add-On Services', S.addBT, S.addL)
  block(lines(S.hlL).length || S.hlP ? S.hlT || 'Key Highlights' : '', S.hlP, S.hlL)
  lines(S.chips).forEach((l) => { const x = l.split('|'); add(pl(x[0].trim()) + ': ' + pl((x[1] || '').trim())) })
  if (S.chips) add('')
  add(pl(S.pkgT || 'Commercials').toUpperCase())
  if (S.tblMode === 'items') { S.items.filter((i) => i.d || +i.r).forEach((i) => add(`${pl(i.d)}${(+i.q || 0) !== 1 ? ` (${i.q} x ${m(Math.round((+i.r || 0) * 100))})` : ''}: ${m(Math.round((+i.q || 0) * (+i.r || 0) * 100))}`)); if (t.discount) add('Discount: -' + m(t.discount)) } else add(pl(S.comboL || 'Package Total') + ': ' + m(t.subtotal - t.discount))
  t.taxes.forEach((x) => add(x.label + ': ' + m(x.amount)))
  add('Total Payable: ' + m(t.total), ...(t.in_words ? [t.in_words] : []), '')
  if (payTarget(S, ctx)) add((S.payL || 'Pay Now') + ': ' + payTarget(S, ctx).href, '')
  if (lines(ctx.bank.details).length) { if (ctx.bank.note) add(pl(ctx.bank.note)); add('Bank details:', ...lines(ctx.bank.details).map(pl), ''); if (ctx.bank.after) add(pl(ctx.bank.after), '') }
  if (lines(S.notes).length || S.noteP) { add(pl(S.noteT || 'Important Note:')); if (S.noteP) add(pl(S.noteP)); lines(S.notes).forEach((x, i) => add(i + 1 + '. ' + pl(x))); add('') }
  if (S.about || S.aboutL || S.aboutTags) { add(pl(S.aboutT || 'Why us').toUpperCase()); paras(S.about).forEach((x) => add(pl(x))); if (S.aboutTags) add((S.aboutTagsT || 'We handle') + ': ' + S.aboutTags); lines(S.aboutL).forEach((l) => add('✓ ' + pl(l))); if (S.trust) add(pl(S.trust)); add('') }
  if (S.resL && (okUrl(S.resU) || ctx.company.website)) add(pl(S.resL) + ' ' + (okUrl(S.resU) ? S.resU.trim() : ctx.company.website), '')
  if (S.closing) add(pl(S.closing), '')
  const sg = ctx.sender
  add('Best regards,', sg.name + (sg.designation ? ', ' + sg.designation : ''), ctx.company.signature || ctx.company.name, [sg.email, ctx.company.email, S.email2, ctx.company.website].filter(Boolean).join(' | '), [sg.phone, ctx.company.phone, S.phone2].filter(Boolean).join(' | '))
  return L.join('\n')
}

// ---- Outlook file (.eml): opens as a new, unsent email with the logo attached --
const b64utf8 = (str) => { const b = new TextEncoder().encode(str); let out = ''; for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(out) }
const wrap76 = (x) => x.replace(/(.{76})/g, '$1\r\n')
export function emlFile(form, ctx, to = []) {
  const subject = ctx.subject || subjectLine(form, ctx)
  const html = mailPage(renderQuotation(form, ctx, form.logoMode !== 'text' ? 'eml' : 'email'), subject)
  const B = '=_csgquote_' + Date.now().toString(36)
  const parts = ['X-Unsent: 1', ...(to.length ? ['To: ' + to.join(', ')] : []), 'Subject: =?UTF-8?B?' + b64utf8(subject) + '?=', 'MIME-Version: 1.0', `Content-Type: multipart/related; boundary="${B}"; type="text/html"`, '',
    '--' + B, 'Content-Type: text/html; charset="utf-8"', 'Content-Transfer-Encoding: base64', '', wrap76(b64utf8(html)), '']
  const mm = form.logoMode !== 'text' && LOGO.match(/^data:(image\/[a-z]+);base64,(.*)$/)
  if (mm) parts.push('--' + B, `Content-Type: ${mm[1]}; name="logo.png"`, 'Content-Transfer-Encoding: base64', 'Content-ID: <csglogo@quote>', 'Content-Disposition: inline; filename="logo.png"', '', wrap76(mm[2]), '')
  parts.push('--' + B + '--', '')
  return new Blob([parts.join('\r\n')], { type: 'message/rfc822' })
}

// What the server needs to put this quotation into the agent's Outlook as a
// draft: the email body with our template, the logo as an inline picture, and
// the page the PDF attachment is made from.
export function outlookDraft(form, ctx) {
  const subject = ctx.subject || subjectLine(form, ctx)
  const logo = form.logoMode !== 'text' && LOGO.match(/^data:(image\/[a-z]+);base64,(.*)$/)
  return {
    subject,
    html: mailPage(renderQuotation(form, ctx, logo ? 'eml' : 'email'), subject),
    inline_images: logo ? [{ cid: 'csglogo@quote', name: 'logo.png', content_type: logo[1], data: logo[2] }] : [],
    pdf_html: docPage(renderQuotation(form, ctx), { title: subject }),
    file_name: fileName(form, ctx, 'pdf'),
    template: templateOf(form),
  }
}

// The name the PDF and the .eml get, and the name that is logged when it is sent.
export const fileName = (form, ctx, ext) => (`${ctx.number || 'quotation'}_${plainB(form.client) || 'client'}`).replace(/[^A-Za-z0-9._-]+/g, '_') + '.' + ext

// ---- print / save as PDF --------------------------------------------------------
// The largest text size at which the quotation fits on two A4 pages (never below 62%).
const PAGE_RATIO = 281 / 194 // A4 minus 8mm margins
export function printQuotation(body, title, { dryRun = false } = {}) {
  return new Promise((resolve) => {
    const frame = document.createElement('iframe')
    frame.setAttribute('aria-hidden', 'true')
    frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:900px;height:1200px;border:0'
    document.body.appendChild(frame)
    const doc = frame.contentDocument
    doc.open(); doc.write(docPage(body, { title })); doc.close()
    const done = (zoom) => { if (dryRun) frame.remove(); else setTimeout(() => frame.remove(), 60000); resolve(zoom) }
    const go = () => {
      let pick = 0.62
      const sheet = doc.querySelector('.sheet')
      doc.body.style.padding = '0'; sheet.style.maxWidth = 'none'
      for (const z of [1, 0.9, 0.8, 0.77, 0.74, 0.71, 0.68, 0.65, 0.62]) {
        const w = Math.round(733 / z)
        frame.style.width = w + 'px'
        if (sheet.getBoundingClientRect().height <= w * PAGE_RATIO * 2 * 0.955) { pick = z; break }
      }
      const st = doc.createElement('style'); st.textContent = `@media print{html{zoom:${pick}!important}}`; doc.head.appendChild(st)
      if (!dryRun) { frame.contentWindow.focus(); frame.contentWindow.print() }
      done(pick)
    }
    const imgs = [...doc.images].filter((i) => !i.complete)
    if (!imgs.length) return setTimeout(go, 50)
    let left = imgs.length
    imgs.forEach((i) => (i.onload = i.onerror = () => --left || go()))
  })
}

// Copies formatted content. Resolves true only when the browser confirms the copy.
export async function copyRich(html, text) {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })])
    return true
  } catch { /* fall through to the older way */ }
  const on = (e) => { e.preventDefault(); e.clipboardData.setData('text/html', html); e.clipboardData.setData('text/plain', text) }
  document.addEventListener('copy', on)
  try { return document.execCommand('copy') } catch { return false } finally { document.removeEventListener('copy', on) }
}
