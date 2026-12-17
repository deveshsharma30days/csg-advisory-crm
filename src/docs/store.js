// Asking a client for documents: a STAND-IN for a backend that does not exist
// yet. The CRM API has no endpoints for this, so requests are kept in this
// browser (localStorage) and uploaded files in this browser's own database
// (IndexedDB). Nothing leaves the computer. The functions below are shaped
// like the API calls proposed in BACKEND-REQUESTS.md, so that swapping them
// for real calls later touches only this file.
const KEY = 'csgcrm.docs.v1'
const uid = () => crypto.randomUUID()
const now = () => new Date().toISOString()
const wait = () => new Promise((r) => setTimeout(r, 120))
const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || [] } catch { return [] } }
const put = (list) => localStorage.setItem(KEY, JSON.stringify(list))
const fail = (message, code = 'invalid') => { throw { code, message } }

// ---- files (stand-in for a private S3 bucket) -------------------------------
const db = () => new Promise((resolve, reject) => {
  const open = indexedDB.open('csgcrm-docs', 1)
  open.onupgradeneeded = () => open.result.createObjectStore('files')
  open.onsuccess = () => resolve(open.result)
  open.onerror = () => reject(open.error)
})
const fileTx = async (mode, fn) => {
  const d = await db()
  return new Promise((resolve, reject) => {
    const tx = d.transaction('files', mode)
    const req = fn(tx.objectStore('files'))
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = () => reject(tx.error)
  })
}
export const getFile = (key) => fileTx('readonly', (s) => s.get(key))

const item = (name, extra = {}) => ({ id: uid(), name: name.trim(), note: '', required: true, status: 'pending', file: null, reason: '', ...extra })
const edit = (id, fn) => {
  const list = all()
  const r = list.find((x) => x.id === id) || fail('This request no longer exists', 'not_found')
  fn(r)
  r.updated_at = now()
  put(list)
  return r
}

// ---- CRM side -----------------------------------------------------------------
export async function listRequests(leadId) {
  await wait()
  return all().filter((r) => r.lead_id === leadId).sort((a, b) => b.created_at.localeCompare(a.created_at))
}
export async function createRequest(lead, user, input) {
  await wait()
  const names = input.items.map((i) => i.name.trim()).filter(Boolean)
  if (!input.title.trim()) fail('Give the request a name')
  if (!names.length) fail('Add at least one document')
  const contact = lead.contacts.find((c) => c.id === input.contact_id) || lead.contacts[0]
  const r = {
    id: uid(), token: uid().replace(/-/g, ''), lead_id: lead.id, company: lead.company, title: input.title.trim(), note: input.note || '',
    contact: { name: contact.name, email: contact.email, phone: contact.phone },
    items: input.items.filter((i) => i.name.trim()).map((i) => item(i.name, { note: i.note || '', required: i.required !== false })),
    status: 'open', created_by: user.name, created_at: now(), updated_at: now(), expires_at: new Date(Date.now() + (+input.days || 14) * 86400000).toISOString(),
  }
  put([...all(), r])
  return r
}
// Rename, add or remove documents later, change the note, close or reopen.
export async function updateRequest(id, patch) {
  await wait()
  return edit(id, (r) => {
    if (patch.title != null) r.title = patch.title.trim() || r.title
    if (patch.note != null) r.note = patch.note
    if (patch.status) r.status = patch.status
    if (patch.items) {
      r.items = patch.items.filter((i) => i.name.trim()).map((i) => {
        const old = r.items.find((x) => x.id === i.id)
        return old ? { ...old, name: i.name.trim(), note: i.note || '', required: i.required !== false } : item(i.name, { note: i.note || '', required: i.required !== false })
      })
    }
  })
}
export async function reviewItem(id, itemId, action, reason = '') {
  await wait()
  return edit(id, (r) => {
    const it = r.items.find((x) => x.id === itemId) || fail('Document not found', 'not_found')
    if (!it.file) fail('Nothing has been uploaded for this document yet')
    it.status = action === 'accept' ? 'accepted' : 'rejected'
    it.reason = action === 'accept' ? '' : reason.trim()
  })
}
export const portalLink = (r) => `${window.location.origin}/portal/${r.token}`

// ---- client portal ------------------------------------------------------------
const byToken = (token) => all().find((r) => r.token === token) || fail('This link is not valid. Please ask CSG Advisory for a new one.', 'not_found')
const mask = (c) => ({
  email: c.email ? c.email.replace(/^(.).*(@.*)$/, '$1•••$2') : '',
  phone: c.phone ? c.phone.replace(/\d(?=\d{3})/g, '•') : '',
})
const digits = (v) => String(v || '').replace(/\D/g, '')
const codes = {} // token -> code, in memory only
const sessKey = (token) => `csgcrm.portal.${token}`
const signedIn = (token) => sessionStorage.getItem(sessKey(token)) === '1'

// What anyone with the link may see before signing in: no documents, no full contact details.
export async function portalInfo(token) {
  await wait()
  const r = byToken(token)
  return { company: r.company, title: r.title, hint: mask(r.contact), closed: r.status !== 'open', expired: r.expires_at < now(), signedIn: signedIn(token) }
}
// The client proves who they are with the phone number or email the firm has on file.
export async function portalSendCode(token, value) {
  await wait()
  const r = byToken(token)
  const v = value.trim().toLowerCase()
  const ok = (r.contact.email && v === r.contact.email.toLowerCase()) || (r.contact.phone && digits(v).length >= 7 && digits(r.contact.phone).endsWith(digits(v).slice(-10)))
  if (!ok) fail('This does not match the phone number or email we have for you.')
  codes[token] = String(Math.floor(100000 + Math.random() * 900000))
  // The real system sends this by SMS or email and never shows it on screen.
  return { sent_to: v.includes('@') ? 'email' : 'phone', demo_code: codes[token] }
}
export async function portalVerify(token, code) {
  await wait()
  if (!codes[token] || code.trim() !== codes[token]) fail('That code is not right. Please check it and try again.')
  delete codes[token]
  sessionStorage.setItem(sessKey(token), '1')
}
export const portalSignOut = (token) => sessionStorage.removeItem(sessKey(token))
export async function portalRequest(token) {
  await wait()
  if (!signedIn(token)) fail('Please sign in again', 'unauthorized')
  const r = byToken(token)
  return { id: r.id, company: r.company, title: r.title, note: r.note, closed: r.status !== 'open' || r.expires_at < now(), items: r.items.map(({ id, name, note, required, status, file, reason }) => ({ id, name, note, required, status, reason, file: file && { name: file.name, size: file.size, uploaded_at: file.uploaded_at } })) }
}
export const MAX_FILE = 10 * 1024 * 1024
export const FILE_TYPES = ['application/pdf', 'image/jpeg', 'image/png']
export async function portalUpload(token, itemId, file) {
  if (!signedIn(token)) fail('Please sign in again', 'unauthorized')
  if (file.size > MAX_FILE) fail('This file is larger than 10 MB')
  if (!FILE_TYPES.includes(file.type)) fail('Please upload a PDF, JPG or PNG file')
  const r = byToken(token)
  const key = `${r.id}/${itemId}`
  await fileTx('readwrite', (s) => s.put(file, key)) // real system: straight to S3 with a one-time upload link
  edit(r.id, (x) => {
    const it = x.items.find((i) => i.id === itemId) || fail('Document not found', 'not_found')
    if (it.status === 'accepted') fail('This document was already accepted')
    it.file = { key, name: file.name, size: file.size, type: file.type, uploaded_at: now() }
    it.status = 'uploaded'
    it.reason = ''
  })
}
