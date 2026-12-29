// Newsletters, on the server (part 1 of BACKEND-NEWSLETTERS.md, as the backend
// built it on 29 Dec 2026). The server only saves them; it emails nobody yet.
//
//   GET    /newsletters?status=draft|sent&limit=&offset=  -> { data, total, limit, offset }
//                                                            newest first, no html, text or content
//   POST   /newsletters { subject, html, text, content }  -> 201 Newsletter (a draft)
//   GET    /newsletters/{id}                              -> Newsletter
//   PATCH  /newsletters/{id} { subject, html, text, content } -> Newsletter (drafts only,
//                                                            content is replaced whole)
//   DELETE /newsletters/{id}                              -> 204 (drafts only)
//   POST   /newsletters/{id}/mark-sent   no body          -> Newsletter (cannot be undone)
//
//   Newsletter: { id, subject, status: draft | sent, html, text, content,
//                 sent_at, sent_by, sender_name, created_by, creator_name,
//                 created_at, updated_at }
//
// Everyone signed in can list and open. Only admins create, edit, delete and
// mark as sent (403 forbidden otherwise). Errors: 400 bad_request,
// 404 not_found, 409 already_sent, 413 too_large, 422 validation_failed.
//
// "content" is ours: the editor's form. The template is content.tpl. Who it
// went to is kept in content.sent ({ audience, recipients, method }), saved
// just before mark-sent, because mark-sent itself takes no body.
//
// Not on the server yet, so not used here: sending and picture upload.
// Finding who gets it uses GET /leads.
import { api, qs } from '../api/client.js'
import { newsSubject, newsText, renderNewsletter, startForm } from '../news/render.js'

export const NEWS_STATUSES = ['draft', 'sent']
export const SUBJECT_MAX = 300

// What goes to the server for one form: subject, the finished email and the form itself.
const body = (form, ctx) => ({
  subject: (newsSubject(form) || 'Untitled newsletter').replace(/\s+/g, ' ').trim().slice(0, SUBJECT_MAX),
  html: renderNewsletter(form, ctx, 'paste'),
  text: newsText(form, ctx),
  content: form,
})

export const listNewsletters = ({ status = '', limit = 25, offset = 0 } = {}) => api('GET', '/newsletters' + qs({ status, limit, offset }))
export const getNewsletter = (id) => api('GET', `/newsletters/${id}`)
export const createNewsletter = ({ template, content }, ctx) => {
  const form = { ...(content || startForm(template)) }
  delete form.sent
  return api('POST', '/newsletters', body(form, ctx))
}
export const saveNewsletter = (id, form, ctx) => api('PATCH', `/newsletters/${id}`, body(form, ctx))
export const deleteNewsletter = (id) => api('DELETE', `/newsletters/${id}`)
// Keeps who it went to with the draft, then marks it sent. Cannot be undone.
export const markNewsletterSent = async (id, form, sent, ctx) => {
  await api('PATCH', `/newsletters/${id}`, body({ ...form, sent }, ctx))
  return api('POST', `/newsletters/${id}/mark-sent`)
}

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
