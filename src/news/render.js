// Draws a newsletter. Like the quotation, it is tables with styles written on
// each cell, so the same output works on screen, pasted into Outlook and as
// an Outlook file.
import LOGO from '../quote/logo.js'
import { FIRM_DEFAULTS, esc, lines, okUrl, paras, plainB, tagHtml } from '../quote/model.js'
import { TEMPLATES as LOOKS } from '../quote/render.js'

// The same three colour sets as the quotation templates.
export const NEWS_LOOKS = Object.fromEntries(Object.entries(LOOKS).map(([k, t]) => [k, t.name]))

const FOOT = 'You receive this email because you are in touch with CSG Advisory. To stop these emails, reply with "Unsubscribe".'
const month = () => new Date(Date.now() + 5 * 864e5).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
const base = (o) => ({ look: 'executive', name: 'CSG Advisory Insights', subject: '', issue: month(), title: '', hero: '', heroAlt: '', tipT: '', tip: '', links: '', greet: 'Dear Sir/Madam,', intro: '', articles: [], datesT: '', dates: '', btnL: '', btnU: '', closing: '', sign: 'Team CSG Advisory', footer: FOOT, ...o })

// Each template is its own layout with starter wording. The wording is a
// sample: the agent replaces it.
export const NEWS_TEMPLATES = {
  digest: {
    name: 'Monthly update',
    about: 'Masthead, cover picture, “In this issue”, a lead story and shorter stories with pictures, a tip box and a button.',
    start: () => base({
      subject: `CSG Advisory update: ${month()}`,
      title: 'What changed this month, and what to do about it',
      intro: 'Here is a short round-up of what matters for your company this month. Each item takes a minute to read.',
      articles: [
        { t: 'The lead story of this issue', p: 'Two or three lines on what changed and who it affects. Keep it short: the link carries the detail.', l: 'Read more', u: '', img: '' },
        { t: 'Second news item', p: 'What the client should do, and by when.', l: '', u: '' },
        { t: 'From our desk', p: 'A line about the firm: a new service, a new office, or a client story.', l: '', u: '' },
      ],
      tipT: 'Advisor’s tip',
      tip: 'One practical tip the reader can use this month.',
      btnL: 'Talk to your advisor',
      closing: 'If any of this applies to you, reply to this email and we will take it from there.',
    }),
  },
  calendar: {
    name: 'Compliance calendar',
    about: 'Masthead, then the month’s due dates as a table, a short note and a button. For the monthly list of filings and payments.',
    start: () => base({
      subject: `Due dates for ${month()}`,
      title: `Compliance calendar: ${month()}`,
      intro: 'These are the filings and payments due this month. Tell us early if you need help with any of them.',
      datesT: 'Due this month',
      dates: '7 | TDS deposit for last month | All deductors\n11 | GSTR-1 | Monthly filers\n20 | GSTR-3B | Monthly filers',
      articles: [{ t: 'A note on late fees', p: 'One or two lines on what a missed date costs, or on a change in the rules.', l: '', u: '' }],
      btnL: 'Ask us to file it',
      closing: 'Dates can change by government notification. We will write again if they do.',
    }),
  },
  announce: {
    name: 'Announcement',
    about: 'A big headline, one picture, one message and one button, centred. For a new service, an offer or an event.',
    start: () => base({
      look: 'vivid',
      subject: 'News from CSG Advisory',
      issue: '',
      title: 'The one thing we want you to know',
      intro: 'Say it in two or three lines: what is new, who it is for, and why it helps them.',
      articles: [{ t: 'What you get', p: 'The details: price, dates, or what is included.', l: '', u: '' }],
      btnL: 'Know more',
      closing: 'Reply to this email if you would like us to call you.',
    }),
  },
  greeting: {
    name: 'Festive greeting',
    about: 'A warm, centred note with no news in it. For festivals and the new year.',
    start: () => base({
      look: 'letterhead',
      subject: 'Warm wishes from CSG Advisory',
      issue: '',
      title: 'Wishing you a happy and prosperous New Year',
      greet: '',
      intro: 'Thank you for your trust this year. We wish you, your family and your team good health and a successful year ahead.',
      closing: 'With warm regards,',
    }),
  },
}
export const newsTemplateOf = (f) => (NEWS_TEMPLATES[f?.tpl] ? f.tpl : 'digest')
export const startForm = (tpl) => ({ tpl, ...NEWS_TEMPLATES[tpl].start() })

const mix = (h, t) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(h.substr(i, 2), 16) * (1 - t) + 255 * t).toString(16).padStart(2, '0')).join('')
// **word** is bold; the quotation's small tags such as [i]word[/i] work too.
const rt = (v) => tagHtml(esc(v).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>'))
const SANS = "'Segoe UI',Arial,Helvetica,sans-serif"
const SERIF = "Georgia,'Times New Roman',serif"

export const newsSubject = (f) => plainB(f.subject || f.title || 'Newsletter')
export const dateRows = (f) => lines(f.dates).map((l) => l.split('|').map((x) => x.trim()))
const liveArticles = (f) => (f.articles || []).filter((a) => (a.t || '').trim() || (a.p || '').trim())
export const footLinks = (f) => lines(f.links).map((l) => l.split('|').map((x) => x.trim())).filter(([t, u]) => t && okUrl(u))
// Where a template expects a picture and none is given yet. Shown on screen only, never sent.
const gap = (h, text) => `<div style="height:${h}px;background:#f3f4f6;border:2px dashed #cbd2dc;color:#8b93a1;font:13px/${h}px ${SANS};text-align:center">${text}</div>`

// mode: 'doc' (screen), 'paste' (copy into an email), 'eml' (Outlook file, logo attached)
export function renderNewsletter(f, ctx, mode = 'doc') {
  const tpl = newsTemplateOf(f)
  const L = LOOKS[f.look] || LOOKS.executive
  const c = L.color, c2 = L.color2, dk = L.dark
  const centred = tpl === 'announce' || tpl === 'greeting'
  const font = tpl === 'greeting' || f.look === 'letterhead' ? SERIF : SANS
  const al = centred ? 'center' : 'left'
  const logo = mode === 'eml' ? 'cid:csglogo@quote' : mode === 'paste' ? FIRM_DEFAULTS.logoUrl : LOGO
  const co = ctx.company
  const row = (inner, style = '') => `<tr><td style="padding:0 32px;${style}">${inner}</td></tr>`
  const p = (text, style = '') => `<p style="margin:0 0 14px;font:15px/24px ${font};color:#374151;text-align:${al};${style}">${rt(text)}</p>`
  const out = []

  // logo line
  out.push(`<tr><td style="padding:22px 32px 18px;background:#ffffff"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td align="${centred ? 'center' : 'left'}"><img src="${logo}" alt="${esc(co.name || 'CSG Advisory')}" height="40" style="height:40px;border:0;display:inline-block">${centred && f.name ? `<div style="font:bold 11px/16px ${SANS};letter-spacing:2px;text-transform:uppercase;color:#6b7280;margin-top:8px">${esc(f.name)}</div>` : ''}</td>
${!centred && (f.issue || f.name) ? `<td align="right" style="font:13px/18px ${SANS};color:#6b7280">${f.name ? `<b style="color:${dk};font-size:14px">${esc(f.name)}</b><br>` : ''}${esc(f.issue || '')}</td>` : ''}</tr></table></td></tr>`)

  // title
  if (tpl === 'greeting') {
    out.push(`<tr><td style="padding:34px 40px 8px;border-top:6px solid ${c};text-align:center"><div style="font:20px/24px ${SERIF};color:${c}">✦ ✦ ✦</div><h1 style="margin:14px 0 0;font:normal 30px/40px ${SERIF};color:${c2}">${rt(f.title)}</h1></td></tr>`)
  } else if (tpl === 'announce') {
    out.push(`<tr><td style="padding:40px 36px;background:${c};text-align:center">${f.issue ? `<div style="font:bold 12px/16px ${SANS};letter-spacing:2px;text-transform:uppercase;color:${mix(c, 0.75)};margin-bottom:10px">${esc(f.issue)}</div>` : ''}<h1 style="margin:0;font:bold 30px/38px ${font};color:#ffffff">${rt(f.title)}</h1></td></tr>`)
  } else {
    const bg = tpl === 'calendar' ? c : dk
    out.push(`<tr><td style="padding:26px 32px;background:${bg}"><div style="font:bold 11px/16px ${SANS};letter-spacing:2px;text-transform:uppercase;color:${mix(bg, 0.65)};margin-bottom:8px">${tpl === 'calendar' ? 'Compliance calendar' : 'Cover story'}</div><h1 style="margin:0;font:bold 25px/33px ${font};color:#ffffff">${rt(f.title)}</h1></td></tr>`)
  }

  // cover picture
  if (okUrl(f.hero)) out.push(`<tr><td style="font-size:0;line-height:0"><img src="${esc(f.hero.trim())}" alt="${esc(f.heroAlt || '')}" width="640" style="display:block;width:100%;max-width:640px;height:auto;border:0"></td></tr>`)
  else if (mode === 'doc' && (tpl === 'digest' || tpl === 'announce')) out.push(`<tr><td>${gap(170, 'Cover picture: add its link under “Cover picture”. This grey box is not sent.')}</td></tr>`)

  // opening
  out.push(row([f.greet ? p(f.greet, 'font-weight:600;color:#111827') : '', ...paras(f.intro).map((x) => p(x, tpl === 'greeting' ? 'font-size:17px;line-height:28px' : ''))].join(''), 'padding-top:26px'))

  const dates = () => {
    const rows = dateRows(f)
    if (!rows.length) return
    out.push(row(`${f.datesT ? `<h2 style="margin:8px 0 12px;font:bold 17px/24px ${font};color:${dk};text-align:${al}">${rt(f.datesT)}</h2>` : ''}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:1px solid #e5e7eb;border-radius:8px;margin-bottom:20px">${rows.map(([d, what, who], i) => `<tr>
<td width="86" valign="top" style="padding:12px 10px;background:${mix(c, 0.9)};font:bold 15px/20px ${SANS};color:${c};text-align:center;${i ? 'border-top:1px solid #e5e7eb' : ''}">${rt(d || '')}</td>
<td valign="top" style="padding:12px 14px;font:15px/20px ${font};color:#111827;${i ? 'border-top:1px solid #e5e7eb' : ''}"><b>${rt(what || '')}</b>${who ? `<div style="font:13px/18px ${SANS};color:#6b7280;margin-top:2px">${rt(who)}</div>` : ''}</td></tr>`).join('')}</table>`))
  }
  const contents = () => {
    const heads = liveArticles(f).map((a) => a.t).filter(Boolean)
    if (tpl !== 'digest' || heads.length < 2) return
    out.push(row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 22px;background:${mix(c, 0.93)};border-radius:8px"><tr><td style="padding:14px 18px"><div style="font:bold 11px/16px ${SANS};letter-spacing:2px;text-transform:uppercase;color:${c};margin-bottom:6px">In this issue</div>${heads.map((h, i) => `<div style="font:14px/22px ${SANS};color:#111827"><b style="color:${c}">${i + 1}.</b> ${rt(h)}</div>`).join('')}${dateRows(f).length ? `<div style="font:14px/22px ${SANS};color:#111827"><b style="color:${c}">${heads.length + 1}.</b> ${rt(f.datesT || 'Due dates')}</div>` : ''}</td></tr></table>`))
  }
  const articles = () => liveArticles(f).forEach((a, i) => {
    const lead = tpl === 'digest' && i === 0
    const pic = okUrl(a.img) ? a.img.trim() : ''
    const wide = pic && (lead || centred) ? `<img src="${esc(pic)}" alt="" width="576" style="display:block;width:100%;max-width:576px;height:auto;border:0;border-radius:8px;margin:0 0 12px">` : ''
    const link = okUrl(a.u) ? `<p style="margin:0 0 4px;font:bold 14px/20px ${SANS};text-align:${al}"><a href="${esc(a.u.trim())}" style="color:${c};text-decoration:none">${esc(a.l || 'Read more')} &rarr;</a></p>` : ''
    const body = `${wide}${a.t ? `<h2 style="margin:0 0 6px;font:bold ${lead ? 21 : tpl === 'calendar' ? 15 : 17}px/${lead ? 28 : 24}px ${font};color:${dk};text-align:${al}">${rt(a.t)}</h2>` : ''}${paras(a.p).map((x) => p(x, 'margin-bottom:8px')).join('')}${link}`
    out.push(row(centred || lead ? `<div style="margin-bottom:${lead ? 22 : 18}px${lead ? ';padding-bottom:20px;border-bottom:1px solid #e5e7eb' : ''}">${body}</div>`
      : pic ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:18px"><tr><td width="150" valign="top"><img src="${esc(pic)}" alt="" width="150" style="display:block;width:150px;height:auto;border:0;border-radius:8px"></td><td valign="top" style="padding-left:16px">${body}</td></tr></table>`
      : `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:18px"><tr><td width="3" style="background:${c};font-size:0;line-height:0">&nbsp;</td><td style="padding:2px 0 2px 14px">${body}</td></tr></table>`))
  })
  const tip = () => { if ((f.tip || '').trim()) out.push(row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 22px"><tr><td style="padding:14px 18px;background:${mix(c, 0.93)};border-left:4px solid ${c};text-align:${al}">${f.tipT ? `<div style="font:bold 12px/18px ${SANS};letter-spacing:1px;text-transform:uppercase;color:${c};margin-bottom:4px">${rt(f.tipT)}</div>` : ''}${paras(f.tip).map((x) => p(x, 'margin-bottom:0;color:#111827')).join('')}</td></tr></table>`)) }
  contents()
  if (tpl === 'calendar') { dates(); articles() } else { articles(); dates() }
  tip()

  if (f.btnL && okUrl(f.btnU)) out.push(row(`<table role="presentation" cellpadding="0" cellspacing="0" border="0" ${centred ? 'align="center"' : ''} style="margin:6px ${centred ? 'auto' : '0'} 22px"><tr><td style="background:${c};border-radius:6px"><a href="${esc(f.btnU.trim())}" style="display:inline-block;padding:12px 26px;font:bold 15px/20px ${SANS};color:#ffffff;text-decoration:none">${esc(f.btnL)}</a></td></tr></table>`))

  out.push(row([...paras(f.closing).map((x) => p(x)), f.sign ? p(f.sign, 'font-weight:600;color:#111827;margin-bottom:0') : ''].join(''), 'padding-bottom:28px'))

  // footer
  const contact = [co.website, co.email, co.phone].filter(Boolean).map(esc).join(' &nbsp;|&nbsp; ')
  out.push(`<tr><td style="padding:18px 32px;background:#f7f8fa;border-top:1px solid #e5e7eb;font:12px/18px ${SANS};color:#6b7280;text-align:center">
${co.name ? `<b style="color:#374151">${esc(co.name)}</b><br>` : ''}${co.address ? esc(co.address).replace(/\n/g, ', ') + '<br>' : ''}${contact ? contact + '<br>' : ''}${footLinks(f).length ? footLinks(f).map(([t, u]) => `<a href="${esc(u)}" style="color:${c};text-decoration:none;font-weight:bold">${esc(t)}</a>`).join(' &nbsp;·&nbsp; ') + '<br>' : ''}${f.footer ? `<span style="display:block;margin-top:8px">${rt(f.footer)}</span>` : ''}</td></tr>`)

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f4f6"><tr><td align="center" style="padding:20px 10px">
<table role="presentation" width="640" cellpadding="0" cellspacing="0" border="0" style="width:640px;max-width:100%;background:#ffffff;border:1px solid #e5e7eb">${out.join('\n')}</table></td></tr></table>`
}

export const newsPage = (body, title) => `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head><body style="margin:0;padding:0;background:#f3f4f6"><!--StartFragment-->${body}<!--EndFragment--></body></html>`

// The same newsletter as plain text, for mail programs that show no layout.
export function newsText(f, ctx) {
  const L = [], add = (...x) => L.push(...x), pl = (v) => plainB(v)
  add(pl(f.title).toUpperCase(), '')
  if (f.greet) add(pl(f.greet), '')
  paras(f.intro).forEach((x) => add(pl(x), ''))
  const dates = () => { const r = dateRows(f); if (!r.length) return; if (f.datesT) add(pl(f.datesT).toUpperCase()); r.forEach(([d, w, who]) => add(`${pl(d)}: ${pl(w || '')}${who ? ` (${pl(who)})` : ''}`)); add('') }
  const articles = () => liveArticles(f).forEach((a) => { if (a.t) add(pl(a.t)); paras(a.p).forEach((x) => add(pl(x))); if (okUrl(a.u)) add(`${a.l || 'Read more'}: ${a.u.trim()}`); add('') })
  if (newsTemplateOf(f) === 'calendar') { dates(); articles() } else { articles(); dates() }
  if ((f.tip || '').trim()) add(...(f.tipT ? [pl(f.tipT).toUpperCase()] : []), ...paras(f.tip).map(pl), '')
  if (f.btnL && okUrl(f.btnU)) add(`${f.btnL}: ${f.btnU.trim()}`, '')
  paras(f.closing).forEach((x) => add(pl(x)))
  if (f.sign) add(pl(f.sign))
  add('', [ctx.company.name, ctx.company.website, ctx.company.email, ctx.company.phone].filter(Boolean).join(' | '))
  footLinks(f).forEach(([t, u]) => add(`${t}: ${u}`))
  if (f.footer) add(pl(f.footer))
  return L.join('\n')
}

// ---- Outlook file (.eml): opens as a new, unsent email. The recipients go
// into Bcc, so they do not see each other's addresses.
export const b64utf8 = (str) => { const b = new TextEncoder().encode(str); let out = ''; for (let i = 0; i < b.length; i += 0x8000) out += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(out) }
export const wrap76 = (x) => x.replace(/(.{76})/g, '$1\r\n')
export function newsEml(f, ctx, bcc = []) {
  const subject = newsSubject(f)
  const html = newsPage(renderNewsletter(f, ctx, 'eml'), subject)
  const B = '=_csgnews_' + Date.now().toString(36)
  const parts = ['X-Unsent: 1', ...(bcc.length ? ['Bcc: ' + bcc.join(',\r\n ')] : []), 'Subject: =?UTF-8?B?' + b64utf8(subject) + '?=', 'MIME-Version: 1.0', `Content-Type: multipart/related; boundary="${B}"; type="text/html"`, '',
    '--' + B, 'Content-Type: text/html; charset="utf-8"', 'Content-Transfer-Encoding: base64', '', wrap76(b64utf8(html)), '']
  const mm = LOGO.match(/^data:(image\/[a-z]+);base64,(.*)$/)
  if (mm) parts.push('--' + B, `Content-Type: ${mm[1]}; name="logo.png"`, 'Content-Transfer-Encoding: base64', 'Content-ID: <csglogo@quote>', 'Content-Disposition: inline; filename="logo.png"', '', wrap76(mm[2]), '')
  parts.push('--' + B + '--', '')
  return new Blob([parts.join('\r\n')], { type: 'message/rfc822' })
}
