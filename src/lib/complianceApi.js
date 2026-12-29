// Due dates of company filings. Each form is one entry in FORMS below; to add
// a form, add an entry there and its reminder wording in reminderMail.js.
//
// REAL, from the server as it is: each lead's incorporation date, company
// type and contacts, and GET /leads filtered by incorporated_from /
// incorporated_to. The due date is worked out here.
//
// PLACEHOLDER, kept in this browser until the server has it (see
// BACKEND-DUE-DATES.md): the date a filing was done, and when the client was
// last reminded. Every path and field name for that is in this one file.
//
// Planned:
//   GET  /leads/{id}/filings                 -> { data: [Filing] }
//   PUT  /leads/{id}/filings/{form}          { filed_on, srn } -> Filing
//   GET  /filings?form=&status=due_soon|overdue|later|filed&limit=&offset=
//   POST /leads/{id}/filings/{form}/reminders  -> sends the reminder to the client
//   Filing: { form, due_on, filed_on, srn, status, last_reminded_at, reminders_sent }
import { api, qs } from '../api/client.js'

export const isPlaceholder = true

// ---- the forms ---------------------------------------------------------------
// days: due this many days after incorporation. remind: "due soon" starts this
// many days before the due date. types: lead company types it applies to.
// since: only companies incorporated on or after this date.
export const FORMS = {
  inc_20a: {
    id: 'inc_20a', name: 'INC-20A', title: 'Form INC-20A', what: 'declaration for commencement of business',
    days: 180, remind: 30, types: ['private_limited', 'opc'], since: '2018-11-02', dueLabel: 'Due on',
    rule: 'Due 180 days after a company is incorporated (section 10A, Companies Act, 2013).',
    notFor: 'INC-20A is tracked here for private limited and OPC companies only.', key: 'csgcrm.filings.inc20a',
    mailHint: 'The “Please share by” date starts as 15 days before the due date, or 3 days from today when that has already passed. Change it in the message if you need another date.',
  },
  adt_1: {
    id: 'adt_1', name: 'ADT-1', title: 'Form ADT-1', what: 'appointment of the first auditor',
    days: 30, remind: 30, consentDays: 15, types: ['private_limited', 'opc'], since: '', dueLabel: 'Due on',
    rule: 'Due within 30 days of incorporation (section 139(6), Companies Act, 2013). Of those 30 days, the auditor’s consent is needed within the first 15.',
    notFor: 'ADT-1 is tracked here for private limited and OPC companies only.', key: 'csgcrm.filings.adt1',
  },
  // Not a form: the auditor's consent that ADT-1 needs, as its own date with
  // its own reminder (CSG, 29 Dec 2026). Counted from incorporation; "done"
  // means we have received it, so it is "received", not "filed", and has no SRN.
  adt_1_consent: {
    id: 'adt_1_consent', name: 'Auditor’s consent', title: 'Auditor’s consent (for ADT-1)', what: 'the auditor’s written consent and eligibility certificate',
    days: 15, remind: 15, types: ['private_limited', 'opc'], since: '', dueLabel: 'Needed by', done: 'Received', noSrn: true,
    rule: 'Needed within 15 days of incorporation, so that the first auditor can be appointed and ADT-1 filed within 30 days.',
    notFor: 'The auditor’s consent is tracked here for private limited and OPC companies only.', key: 'csgcrm.filings.adt1consent',
    mailHint: 'This wording was drafted in the CRM, not given by CSG. Change it as you need.',
  },
}
// "Filed" for a form, "Received" for a document we wait for.
export const doneWord = (form) => form.done || 'Filed'
export const FORM_LIST = Object.values(FORMS)
export const formOf = (id) => FORMS[id] || FORMS.inc_20a

const DAY = 86400000
const toUtc = (ymd) => { const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) }
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10)
export const today = () => { const n = new Date(); return ymd(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) }
export const addDays = (date, days) => ymd(toUtc(date) + days * DAY)
export const daysBetween = (from, to) => Math.round((toUtc(to) - toUtc(from)) / DAY)

// What one form looks like for one lead. state is one of:
// not_needed, no_date, filed, overdue, due_soon, later
export function filingOf(form, lead, stored = getFiling(form, lead.id)) {
  if (!form.types.includes(lead.entity_type)) return { form: form.id, state: 'not_needed', why: form.notFor, reminders: [] }
  if (!lead.incorporated_on) return { form: form.id, state: 'no_date', why: 'Add the incorporation date to see the due date.', reminders: [] }
  const inc = String(lead.incorporated_on).slice(0, 10)
  if (form.since && inc < form.since) return { form: form.id, state: 'not_needed', why: `Incorporated before ${form.since}, so ${form.name} does not apply.`, reminders: [] }
  const due_on = addDays(inc, form.days)
  const days_left = daysBetween(today(), due_on)
  const base = { form: form.id, done: doneWord(form), due_on, days_left, incorporated_on: inc, filed_on: stored?.filed_on || null, srn: stored?.srn || '', reminders: stored?.reminders || [] }
  if (base.filed_on) return { ...base, state: 'filed', late_by: Math.max(0, daysBetween(due_on, base.filed_on)) }
  return { ...base, state: days_left < 0 ? 'overdue' : days_left <= form.remind ? 'due_soon' : 'later' }
}
export const STATE_TEXT = { filed: 'Filed', overdue: 'Overdue', due_soon: 'Due soon', later: 'Not due yet', not_needed: 'Not needed', no_date: 'No date' }
export function daysText(f) {
  if (f.state === 'filed') return f.late_by ? `${f.done || 'Filed'} ${f.late_by} day${f.late_by === 1 ? '' : 's'} late` : `${f.done || 'Filed'} in time`
  if (f.days_left === 0) return 'Due today'
  const n = Math.abs(f.days_left)
  return f.days_left < 0 ? `${n} day${n === 1 ? '' : 's'} late` : `${n} day${n === 1 ? '' : 's'} left`
}

// ---- placeholder store -------------------------------------------------------
const all = (form) => { try { return JSON.parse(localStorage.getItem(form.key)) || {} } catch { return {} } }
const keep = (form, map) => localStorage.setItem(form.key, JSON.stringify(map))
const later = (fn) => new Promise((ok, fail) => { try { ok(fn()) } catch (e) { fail(e) } })
const snap = (lead) => ({ id: lead.id, reference: lead.reference, company: lead.company, entity_type: lead.entity_type, entity_id: lead.entity_id, incorporated_on: lead.incorporated_on, contacts: (lead.contacts || []).slice(0, 1) })

export function getFiling(form, leadId) { return all(form)[leadId] || null }

// Writes down that the form was filed. filed_on is YYYY-MM-DD; srn is optional.
export const setFiled = (form, lead, { filed_on, srn = '' }) => later(() => {
  const f = {}
  if (!/^\d{4}-\d{2}-\d{2}$/.test(filed_on || '')) f.filed_on = 'Choose the date'
  else if (filed_on > today()) f.filed_on = 'This date is in the future'
  else if (lead.incorporated_on && filed_on < String(lead.incorporated_on).slice(0, 10)) f.filed_on = 'This is before the company was incorporated'
  if (Object.keys(f).length) throw Object.assign(new Error('Some fields are invalid'), { fields: f })
  const map = all(form)
  map[lead.id] = { ...(map[lead.id] || {}), lead: snap(lead), filed_on, srn: srn.trim() }
  keep(form, map)
  return map[lead.id]
})
export const clearFiled = (form, lead) => later(() => {
  const map = all(form)
  if (map[lead.id]) { delete map[lead.id].filed_on; delete map[lead.id].srn; keep(form, map) }
  return map[lead.id] || null
})
// Remembers that the client was reminded, and writes a note on the lead
// through the real notes API so the whole team sees it on the timeline.
export const noteReminder = async (form, lead, { to, due_on, how }) => {
  const map = all(form)
  const at = new Date().toISOString()
  map[lead.id] = { ...(map[lead.id] || {}), lead: snap(lead), reminders: [...(map[lead.id]?.reminders || []), { at, to, how }] }
  keep(form, map)
  await api('POST', `/leads/${lead.id}/notes`, { body: `${form.name} reminder sent to the client${to ? ` (${to})` : ''}, ${how}. ${form.dueLabel} ${due_on}.` })
  return map[lead.id]
}

// ---- the list ----------------------------------------------------------------
// Reads the real leads whose incorporation date puts the form's due date in
// the asked window, 100 at a time, and sorts them by due date.
//   due_soon: due today up to form.remind days from now
//   overdue:  due in the last 180 days and not marked filed
//   later:    due further away than that
//   filed:    marked filed in this browser
const OVERDUE_BACK = 180
const windowOf = (form, state) => ({
  due_soon: [addDays(today(), -form.days), addDays(today(), form.remind - form.days)],
  overdue: [addDays(today(), -form.days - OVERDUE_BACK), addDays(today(), -form.days - 1)],
  later: [addDays(today(), form.remind - form.days + 1), today()],
}[state])
export const MAX_ROWS = 1000
export async function listFilings(form, state, onProgress) {
  if (state === 'filed') {
    const rows = Object.values(all(form)).filter((x) => x.filed_on && x.lead).map((x) => ({ lead: x.lead, filing: filingOf(form, x.lead, x) }))
    return { rows: rows.sort((a, b) => (a.filing.filed_on < b.filing.filed_on ? 1 : -1)), total: rows.length, cut: false }
  }
  const [from, to] = windowOf(form, state)
  if (from > to) return { rows: [], total: 0, cut: false } // a form due sooner than its reminder window has no "later"
  const found = []
  let offset = 0, total = 0
  do {
    const page = await api('GET', '/leads' + qs({ incorporated_from: from, incorporated_to: to, limit: 100, offset }))
    total = page.total
    found.push(...page.data)
    offset += page.data.length
    onProgress?.(offset, total)
    if (!page.data.length) break
  } while (offset < total && offset < MAX_ROWS)
  const rows = found.map((lead) => ({ lead, filing: filingOf(form, lead) })).filter((r) => r.filing.state === state)
    .sort((a, b) => (a.filing.due_on < b.filing.due_on ? -1 : a.filing.due_on > b.filing.due_on ? 1 : 0))
  return { rows, total: rows.length, cut: total > offset }
}
