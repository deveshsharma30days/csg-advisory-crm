// The INC-20A reminder email to the client: wording, the finished email and
// the Outlook file. The CRM cannot send to a client by itself yet, so the
// email opens in the agent's own Outlook, addressed to the client.
import LOGO from '../quote/logo.js'
import { esc } from '../quote/model.js'
import { mailPage } from '../quote/render.js'
import { b64utf8, wrap76 } from '../news/render.js'
import { fmtDate } from './format.js'
import { addDays, daysText, today } from './complianceApi.js'

export const mailCtx = (s = {}) => ({ company: s.company_name || 'CSG Advisory', website: s.website || '', email: s.email || '', phone: s.phone || '' })

// The wording the agent starts from, per form. They can change it before it
// goes out. A line that starts with - or • becomes a bullet point.
const WORDING = {
  // Wording given by Himanshu (CSG), 29 Dec 2026. Only the names and dates are
  // filled in. "Please share by" is not a rule he gave: it starts as 15 days
  // before the due date (never earlier than 3 days from today) and the agent
  // can change it; once the form is overdue it reads "at the earliest".
  inc_20a: ({ lead, filing, late }) => {
    const shareBy = [addDays(filing.due_on, -15), addDays(today(), 3)].sort().pop()
    return [
      late
        ? `Reminder: INC-20A for ${lead.company} was due on ${fmtDate(filing.due_on)} and is not filed yet. You cannot start business or borrow before filing it.`
        : `Reminder: File INC-20A for ${lead.company} by ${fmtDate(filing.due_on)}. You cannot start business or borrow before filing it.`,
      [
        late || shareBy >= filing.due_on ? 'Please share at the earliest:' : `Please share by ${fmtDate(shareBy)}:`,
        '• Bank statement showing all subscribers’ share money',
        '• Inside photo: director at workstation with laptop, company board behind',
        '• Outside photo: registered office with company board',
        '• Director’s valid DSC',
      ].join('\n'),
      'Board must show: company name, CIN, registered address, phone and email.',
      'Delay: ₹50,000 penalty on company, ₹1,000/day per defaulting officer (max ₹1 lakh), late fees and strike-off risk.',
    ]
  },
  // Wording given by Himanshu (CSG), 29 Dec 2026. Only the names and dates are
  // filled in. Kept simple, as he asked: one due date 30 days after
  // incorporation, and the auditor's consent within the first 15 of those days.
  adt_1: ({ lead, filing }) => [
    `Reminder: ${lead.company} (incorporated ${fmtDate(filing.incorporated_on)}) is yet to appoint its first auditor and file Form ADT-1.`,
    [
      `• Due date: ${fmtDate(filing.due_on)}, within 30 days of incorporation (Sec. 139(6), Companies Act, 2013)`,
      addDays(filing.incorporated_on, 15) >= today()
        ? `• Auditor’s consent needed by: ${fmtDate(addDays(filing.incorporated_on, 15))}, within 15 days of incorporation`
        : `• Auditor’s consent: was needed by ${fmtDate(addDays(filing.incorporated_on, 15))}, please send it at the earliest`,
      '• We need: 2–3 working days for preparation',
      '• You provide: auditor’s details, consent and eligibility certificate, COI, PAN, office address, directors’ details and DSC',
    ].join('\n'),
    'Delay may attract penalties and late fees, and show as a compliance gap to banks and investors.',
  ],
}

// The auditor's consent, on its own. Drafted here from CSG's ADT-1 message
// (which lists "auditor's details, consent and eligibility certificate").
WORDING.adt_1_consent = ({ lead, filing, late }) => [
  late
    ? `Reminder: the auditor’s consent for ${lead.company} (incorporated ${fmtDate(filing.incorporated_on)}) was needed by ${fmtDate(filing.due_on)} and has not reached us yet.`
    : `Reminder: we need the auditor’s consent for ${lead.company} (incorporated ${fmtDate(filing.incorporated_on)}) by ${fmtDate(filing.due_on)}.`,
  `It is needed to appoint the first auditor and file Form ADT-1 by ${fmtDate(addDays(filing.incorporated_on, 30))}, within 30 days of incorporation.`,
  [
    late ? 'Please send at the earliest:' : 'Please send:',
    '• Auditor’s written consent to act as auditor',
    '• Auditor’s eligibility certificate',
    '• Auditor’s details: firm name, registration number, PAN, address and email',
  ].join('\n'),
  'Delay may attract penalties and late fees, and show as a compliance gap to banks and investors.',
]

export function startReminder(form, lead, filing, ctx, sender) {
  const who = lead.contacts?.[0]
  const late = filing.days_left < 0
  return {
    to: who?.email || lead.email || '',
    subject: `${late ? 'Overdue' : 'Reminder'}: ${form.title} for ${lead.company}, ${form.dueLabel.toLowerCase()} ${fmtDate(filing.due_on)}`,
    message: [
      `Dear ${who?.name || 'Sir/Madam'},`,
      ...(WORDING[form.id] || WORDING.inc_20a)({ lead, filing, who, late }),
      `Regards,\n${sender || ctx.company}\n${ctx.company}`,
    ].join('\n\n'),
  }
}

const para = (block) => {
  const rows = block.split('\n')
  const items = rows.filter((r) => /^\s*[-•]\s+/.test(r))
  const text = rows.filter((r) => !/^\s*[-•]\s+/.test(r)).map(esc).join('<br>')
  return (text ? `<p style="margin:0 0 14px;">${text}</p>` : '') +
    (items.length ? `<ul style="margin:0 0 14px;padding-left:20px;">${items.map((r) => `<li style="margin:0 0 4px;">${esc(r.replace(/^\s*[-•]\s+/, ''))}</li>`).join('')}</ul>` : '')
}

// mode: 'doc' (preview, logo embedded), 'paste' (no logo), 'eml' (logo by cid)
export function renderReminder(form, mail, lead, filing, ctx, mode = 'doc') {
  const logo = mode === 'eml' ? 'cid:csglogo@quote' : mode === 'doc' ? LOGO : ''
  const tone = filing.days_left < 0 ? '#b42318' : '#1e3a8a'
  const fact = (k, v) => `<tr><td style="padding:4px 14px 4px 0;color:#667085;white-space:nowrap;">${esc(k)}</td><td style="padding:4px 0;color:#101828;font-weight:600;">${esc(v)}</td></tr>`
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;"><tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:100%;background:#ffffff;border:1px solid #e4e7ec;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.55;color:#344054;">
<tr><td style="padding:20px 28px;border-bottom:3px solid ${tone};">${logo ? `<img src="${logo}" alt="${esc(ctx.company)}" height="36" style="height:36px;display:block;">` : `<strong style="font-size:16px;color:#101828;">${esc(ctx.company)}</strong>`}</td></tr>
<tr><td style="padding:24px 28px 6px;">
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 18px;background:#f9fafb;border:1px solid #e4e7ec;border-left:4px solid ${tone};width:100%;"><tr><td style="padding:12px 16px;">
<div style="font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${tone};font-weight:700;margin-bottom:6px;">${esc(form.title)} · ${esc(daysText(filing))}</div>
<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:13px;">${fact('Company', lead.company)}${lead.entity_id ? fact('CIN', lead.entity_id) : ''}${fact('Incorporated on', fmtDate(filing.incorporated_on))}${form.consentDays ? fact('Auditor’s consent by', fmtDate(addDays(filing.incorporated_on, form.consentDays))) : ''}${fact(form.dueLabel, fmtDate(filing.due_on))}</table>
</td></tr></table>
${mail.message.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean).map(para).join('')}
</td></tr>
<tr><td style="padding:14px 28px 20px;border-top:1px solid #e4e7ec;font-size:12px;color:#667085;">${[ctx.company, ctx.phone, ctx.email, ctx.website].filter(Boolean).map(esc).join(' · ')}</td></tr>
</table></td></tr></table>`
}

export const reminderText = (mail) => mail.message

export function reminderEml(form, mail, lead, filing, ctx) {
  const html = mailPage(renderReminder(form, mail, lead, filing, ctx, 'eml'), mail.subject)
  const B = '=_csgremind_' + Date.now().toString(36)
  const to = mail.to.split(/[\s,;]+/).filter(Boolean)
  const parts = ['X-Unsent: 1', ...(to.length ? ['To: ' + to.join(', ')] : []), 'Subject: =?UTF-8?B?' + b64utf8(mail.subject) + '?=', 'MIME-Version: 1.0', `Content-Type: multipart/related; boundary="${B}"`, '',
    '--' + B, 'Content-Type: text/html; charset="utf-8"', 'Content-Transfer-Encoding: base64', '', wrap76(b64utf8(html)), '']
  const mm = LOGO.match(/^data:(image\/[a-z]+);base64,(.*)$/)
  if (mm) parts.push('--' + B, `Content-Type: ${mm[1]}; name="logo.png"`, 'Content-Transfer-Encoding: base64', 'Content-ID: <csglogo@quote>', 'Content-Disposition: inline; filename="logo.png"', '', wrap76(mm[2]), '')
  parts.push('--' + B + '--', '')
  return new Blob([parts.join('\r\n')], { type: 'message/rfc822' })
}
