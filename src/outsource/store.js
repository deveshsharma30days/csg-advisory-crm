// Outsourced work on a lead: a STAND-IN for a backend that does not exist yet.
// The CRM API has no endpoints for this, so the entries are kept in this
// browser (localStorage). Nothing leaves the computer. The functions are
// shaped like the API calls proposed in BACKEND-REQUESTS.md (section 4), so
// that swapping them for real calls later touches only this file.
// Money is in paise, like everywhere else in the API.
const KEY = 'csgcrm.outsource.v1'
const uid = () => crypto.randomUUID()
const now = () => new Date().toISOString()
const wait = () => new Promise((r) => setTimeout(r, 120))
const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || [] } catch { return [] } }
const put = (list) => localStorage.setItem(KEY, JSON.stringify(list))

export const STATUSES = ['planned', 'in_progress', 'done', 'cancelled']
export const VENDOR_FIELDS = ['name', 'contact_name', 'phone', 'email', 'address', 'gstin', 'pan', 'bank_details']
export const blankVendor = () => Object.fromEntries(VENDOR_FIELDS.map((k) => [k, '']))

function check(body) {
  const fields = {}
  if (!body.work?.trim()) fields.work = 'is required'
  if (!body.vendor?.name?.trim()) fields['vendor.name'] = 'is required'
  if (!(body.cost >= 0)) fields.cost = 'is required'
  if (body.paid < 0 || body.paid > body.cost) fields.paid = 'must be between 0 and the cost'
  if (!STATUSES.includes(body.status)) fields.status = 'is not a status'
  if (Object.keys(fields).length) throw { code: 'validation_failed', message: 'Some fields are invalid', fields }
}
const clean = (b) => ({
  work: b.work.trim(), status: b.status, cost: b.cost, paid: b.paid || 0, due_on: b.due_on || null, notes: (b.notes || '').trim(),
  vendor: Object.fromEntries(VENDOR_FIELDS.map((k) => [k, (b.vendor[k] || '').trim()])),
})

// GET /leads/{id}/outsourcing
export async function listOutsourcing(leadId) {
  await wait()
  return all().filter((o) => o.lead_id === leadId).sort((a, b) => b.created_at.localeCompare(a.created_at))
}
// POST /leads/{id}/outsourcing
export async function createOutsourcing(leadId, body, userName) {
  await wait()
  check(body)
  const o = { id: uid(), lead_id: leadId, ...clean(body), created_by: userName, created_at: now(), updated_at: now() }
  put([...all(), o])
  return o
}
// PATCH /outsourcing/{id}
export async function updateOutsourcing(id, body) {
  await wait()
  check(body)
  const list = all()
  const o = list.find((x) => x.id === id)
  if (!o) throw { code: 'not_found', message: 'This entry no longer exists' }
  Object.assign(o, clean(body), { updated_at: now() })
  put(list)
  return o
}
// DELETE /outsourcing/{id}
export async function deleteOutsourcing(id) {
  await wait()
  put(all().filter((o) => o.id !== id))
}
// GET /outsourcing/vendors: the firms used before, newest details first, one per name.
export async function listVendors() {
  await wait()
  const seen = new Map()
  for (const o of all().sort((a, b) => b.updated_at.localeCompare(a.updated_at))) {
    const k = o.vendor.name.toLowerCase()
    if (!seen.has(k)) seen.set(k, o.vendor)
  }
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name))
}
// How many leads' entries are open, for the mark on a lead. Read without waiting.
export const outsourcedCount = (leadId) => all().filter((o) => o.lead_id === leadId && o.status !== 'cancelled').length
