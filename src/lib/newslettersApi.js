// Newsletters. PLACEHOLDER: the server has no newsletter endpoints yet, so
// they are kept in this browser. Every path and field name the screens use
// for newsletters is in this one file; when the backend's documentation
// arrives, only this file changes. What we asked for is in
// BACKEND-NEWSLETTERS.md:
//
//   GET    /newsletters?status=&limit=&offset=   -> { data, total, limit, offset }
//   POST   /newsletters { template, content }    -> 201 Newsletter
//   GET    /newsletters/{id}                     -> Newsletter
//   PATCH  /newsletters/{id} { content }         -> Newsletter   (drafts only)
//   DELETE /newsletters/{id}                     -> 204          (drafts only)
//   POST   /newsletters/{id}/mark-sent { audience, recipients, method } -> Newsletter
//
//   Newsletter: { id, template, subject, title, status: draft | sent, content,
//                 created_by, creator_name, created_at, updated_at,
//                 sent_at, sender_name, audience, recipients, method }
//
// Finding who gets it uses the real GET /leads, which exists today.
import { api, qs } from '../api/client.js'
import { startForm } from '../news/render.js'

const KEY = 'csgcrm.newsletters'
const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) || [] } catch { return [] } }
const keep = (list) => localStorage.setItem(KEY, JSON.stringify(list))
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'n' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8))
const now = () => new Date().toISOString()
const missing = () => Object.assign(new Error('This newsletter does not exist in this browser.'), { status: 404, code: 'not_found' })
// Promises, so the screens are already written for a real server.
const later = (fn) => new Promise((ok, fail) => { try { ok(fn()) } catch (e) { fail(e) } })
const change = (id, fn) => later(() => {
  const list = all()
  const i = list.findIndex((n) => n.id === id)
  if (i < 0) throw missing()
  list[i] = { ...fn(list[i]), updated_at: now() }
  keep(list)
  return list[i]
})

export const NEWS_STATUSES = ['draft', 'sent']
export const isPlaceholder = true

export const listNewsletters = ({ status = '', limit = 25, offset = 0 } = {}) => later(() => {
  const rows = all().filter((n) => !status || n.status === status).sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1))
  return { data: rows.slice(offset, offset + limit), total: rows.length, limit, offset }
})
export const getNewsletter = (id) => later(() => { const n = all().find((x) => x.id === id); if (!n) throw missing(); return n })
export const createNewsletter = ({ template, content }, user) => later(() => {
  const c = content || startForm(template)
  const n = { id: uid(), template, subject: c.subject, title: c.title, status: 'draft', content: c, created_by: user?.id || null, creator_name: user?.name || '', created_at: now(), updated_at: now(), sent_at: null, sender_name: null, audience: '', recipients: 0, method: '' }
  keep([n, ...all()])
  return n
})
export const saveNewsletter = (id, content) => change(id, (n) => ({ ...n, content, template: content.tpl, subject: content.subject, title: content.title }))
export const deleteNewsletter = (id) => later(() => keep(all().filter((n) => n.id !== id)))
export const markNewsletterSent = (id, { audience, recipients, method }, user) =>
  change(id, (n) => ({ ...n, status: 'sent', sent_at: now(), sender_name: user?.name || '', audience, recipients, method }))

// ---- who gets it -------------------------------------------------------------
const MAIL = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/
export const addresses = (text) => [...new Set(String(text || '').split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter((x) => MAIL.test(x)))]

// Reads the matching leads page by page and collects every email on them.
// { stage, sector }: both optional; empty means every lead.
export async function findRecipients({ stage = '', sector = '' } = {}, onProgress) {
  const emails = new Set()
  let offset = 0, total = 0, without = 0
  do {
    const page = await api('GET', '/leads' + qs({ stage, sector, limit: 100, offset }))
    total = page.total
    for (const l of page.data) {
      const found = addresses([l.email, ...(l.contacts || []).map((c) => c.email)].filter(Boolean).join(' '))
      if (!found.length) without++
      found.forEach((e) => emails.add(e))
    }
    offset += page.data.length
    onProgress?.(offset, total)
    if (!page.data.length) break
  } while (offset < total && offset < 5000)
  return { emails: [...emails], leads: total, without, cut: total > offset }
}
