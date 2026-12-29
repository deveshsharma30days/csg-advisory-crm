// Due dates of company filings. Today: Form INC-20A (declaration for
// commencement of business).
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
//   PUT  /leads/{id}/filings/inc_20a         { filed_on, srn } -> Filing
//   GET  /filings?form=inc_20a&status=due_soon|overdue|later|filed&limit=&offset=
//   POST /leads/{id}/filings/inc_20a/reminders  -> sends the reminder to the client
//   Filing: { form, due_on, filed_on, srn, status, last_reminded_at, reminders_sent }
import { api, qs } from '../api/client.js'

export const isPlaceholder = true

// ---- the rule ----------------------------------------------------------------
// Section 10A of the Companies Act, 2013: a company with share capital,
// incorporated on or after 2 November 2018, files INC-20A within 180 days of
// incorporation. LLPs do not file it.
export const INC20A_DAYS = 180
export const REMIND_DAYS = 30
const RULE_FROM = '2018-11-02'
const APPLIES_TO = ['private_limited', 'opc']
const DAY = 86400000
const toUtc = (ymd) => { const [y, m, d] = String(ymd).slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d) }
const ymd = (ms) => new Date(ms).toISOString().slice(0, 10)
export const today = () => { const n = new Date(); return ymd(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())) }
export const addDays = (date, days) => ymd(toUtc(date) + days * DAY)
export const daysBetween = (from, to) => Math.round((toUtc(to) - toUtc(from)) / DAY)

// What INC-20A looks like for one lead. state is one of:
// not_needed, no_date, filed, overdue, due_soon, later
export function inc20a(lead, filing = getFiling(lead.id)) {
  if (!APPLIES_TO.includes(lead.entity_type)) return { state: 'not_needed', why: 'Only companies with share capital file INC-20A.' }
  if (!lead.incorporated_on) return { state: 'no_date', why: 'Add the incorporation date to see the due date.' }
  const inc = String(lead.incorporated_on).slice(0, 10)
  if (inc < RULE_FROM) return { state: 'not_needed', why: 'Incorporated before 2 November 2018, so INC-20A does not apply.' }
  const due_on = addDays(inc, INC20A_DAYS)
  const days_left = daysBetween(today(), due_on)
  const base = { due_on, days_left, incorporated_on: inc, filed_on: filing?.filed_on || null, srn: filing?.srn || '', reminders: filing?.reminders || [] }
  if (base.filed_on) return { ...base, state: 'filed', late_by: Math.max(0, daysBetween(due_on, base.filed_on)) }
  return { ...base, state: days_left < 0 ? 'overdue' : days_left <= REMIND_DAYS ? 'due_soon' : 'later' }
}
export const STATE_TEXT = { filed: 'Filed', overdue: 'Overdue', due_soon: 'Due soon', later: 'Not due yet', not_needed: 'Not needed', no_date: 'No date' }
export function daysText(f) {
  if (f.state === 'filed') return f.late_by ? `Filed ${f.late_by} day${f.late_by === 1 ? '' : 's'} late` : 'Filed in time'
  if (f.days_left === 0) return 'Due today'
  const n = Math.abs(f.days_left)
  return f.days_left < 0 ? `${n} day${n === 1 ? '' : 's'} late` : `${n} day${n === 1 ? '' : 's'} left`
}

// ---- placeholder store -------------------------------------------------------
const KEY = 'csgcrm.filings.inc20a'
const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {} } catch { return {} } }
const keep = (map) => localStorage.setItem(KEY, JSON.stringify(map))
const later = (fn) => new Promise((ok, fail) => { try { ok(fn()) } catch (e) { fail(e) } })
const snap = (lead) => ({ id: lead.id, reference: lead.reference, company: lead.company, entity_type: lead.entity_type, incorporated_on: lead.incorporated_on, contacts: (lead.contacts || []).slice(0, 1) })

export function getFiling(leadId) { return all()[leadId] || null }

// Writes down that the form was filed. filed_on is YYYY-MM-DD; srn is optional.
export const setFiled = (lead, { filed_on, srn = '' }) => later(() => {
  const f = {}
  if (!/^\d{4}-\d{2}-\d{2}$/.test(filed_on || '')) f.filed_on = 'Choose the date it was filed'
  else if (filed_on > today()) f.filed_on = 'This date is in the future'
  else if (lead.incorporated_on && filed_on < String(lead.incorporated_on).slice(0, 10)) f.filed_on = 'This is before the company was incorporated'
  if (Object.keys(f).length) throw Object.assign(new Error('Some fields are invalid'), { fields: f })
  const map = all()
  map[lead.id] = { ...(map[lead.id] || {}), lead: snap(lead), filed_on, srn: srn.trim() }
  keep(map)
  return map[lead.id]
})
export const clearFiled = (lead) => later(() => {
  const map = all()
  if (map[lead.id]) { delete map[lead.id].filed_on; delete map[lead.id].srn; keep(map) }
  return map[lead.id] || null
})
// Remembers that the client was reminded, and writes a note on the lead
// through the real notes API so the whole team sees it on the timeline.
export const noteReminder = async (lead, { to, due_on, how }) => {
  const map = all()
  const at = new Date().toISOString()
  map[lead.id] = { ...(map[lead.id] || {}), lead: snap(lead), reminders: [...(map[lead.id]?.reminders || []), { at, to, how }] }
  keep(map)
  await api('POST', `/leads/${lead.id}/notes`, { body: `INC-20A reminder sent to the client${to ? ` (${to})` : ''}, ${how}. Due on ${due_on}.` })
  return map[lead.id]
}

// ---- the list ----------------------------------------------------------------
// Reads the real leads whose incorporation date puts the INC-20A due date in
// the asked window, 100 at a time, and sorts them by due date.
//   due_soon: due today to 30 days from now
//   overdue:  due in the last 180 days and not marked filed
//   later:    due more than 30 days from now
//   filed:    marked filed in this browser
const WINDOWS = {
  due_soon: () => [addDays(today(), -INC20A_DAYS), addDays(today(), REMIND_DAYS - INC20A_DAYS)],
  overdue: () => [addDays(today(), -2 * INC20A_DAYS), addDays(today(), -INC20A_DAYS - 1)],
  later: () => [addDays(today(), REMIND_DAYS - INC20A_DAYS + 1), today()],
}
export const MAX_ROWS = 1000
export async function listInc20a(state, onProgress) {
  if (state === 'filed') {
    const rows = Object.values(all()).filter((x) => x.filed_on && x.lead).map((x) => ({ lead: x.lead, filing: inc20a(x.lead, x) }))
    return { rows: rows.sort((a, b) => (a.filing.filed_on < b.filing.filed_on ? 1 : -1)), total: rows.length, cut: false }
  }
  const [from, to] = WINDOWS[state]()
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
  const rows = found.map((lead) => ({ lead, filing: inc20a(lead) })).filter((r) => r.filing.state === state)
    .sort((a, b) => (a.filing.due_on < b.filing.due_on ? -1 : a.filing.due_on > b.filing.due_on ? 1 : 0))
  return { rows, total: rows.length, cut: total > offset }
}
