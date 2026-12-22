// PLACEHOLDER — A GUESS, AWAITING THE BACKEND'S DOCUMENTATION.
//
// Payments against a quotation and reminder emails to the client do not exist
// on the server yet. Every path, field name and answer shape the screens use
// for them is in this one file. When the documentation arrives, change this
// file to match it exactly; the screens should need no change.
//
// What is assumed:
//
//   GET  /quotations/{id}/payments
//     -> { data: [Payment], total, paid, balance, currency }     (newest first)
//   POST /quotations/{id}/payments
//     { amount, paid_on, mode, reference, note }   -> 201, the same shape as GET
//   Payment: { id, amount, paid_on: "2026-12-22", mode, reference, note,
//              recorded_by, recorder_name, created_at }
//   Amounts are in paise, like the rest of the CRM. A payment is allowed on a
//   sent or accepted quotation. 422 gives fields.amount and so on.
//
//   GET  /quotations/{id}/reminders
//     -> { enabled, every_days, max_count, sent_count, next_at, last_sent_at }
//   PUT  /quotations/{id}/reminders
//     { enabled, every_days, max_count }           -> 200, the same shape
//   The server sends the emails, and stops by itself when the quotation is
//   accepted, declined or replaced by a newer revision.
import { api, isMock } from '../api/client.js'

// One switch for both features. Off on the live site until the server has them,
// so nobody gets a button that fails. On in the demo, which has its own copy.
// To turn it on for a build: VITE_QUOTE_PAYMENTS=true
export const QUOTE_PAYMENTS = isMock || import.meta.env.VITE_QUOTE_PAYMENTS === 'true'

export const PAYMENT_MODES = [
  ['bank_transfer', 'Bank transfer'],
  ['upi', 'UPI'],
  ['cheque', 'Cheque'],
  ['cash', 'Cash'],
  ['card', 'Card'],
  ['other', 'Other'],
]
export const modeName = (code) => PAYMENT_MODES.find(([c]) => c === code)?.[1] ?? code

export const REMINDER_GAPS = [2, 3, 5, 7, 14] // days between reminders
export const REMINDER_COUNTS = [1, 2, 3, 5]

// Payments can be recorded once the client has the quotation.
export const canRecordPayment = (q) => ['sent', 'accepted'].includes(q.status)
// Reminders only make sense while the client has not answered.
export const canRemindClient = (q) => q.status === 'sent'

export const listPayments = (quotationId) => api('GET', `/quotations/${quotationId}/payments`)
export const addPayment = (quotationId, { amount, paid_on, mode, reference, note }) =>
  api('POST', `/quotations/${quotationId}/payments`, {
    amount, paid_on, mode,
    ...(reference ? { reference } : {}),
    ...(note ? { note } : {}),
  })

export const getReminders = (quotationId) => api('GET', `/quotations/${quotationId}/reminders`)
export const setReminders = (quotationId, { enabled, every_days, max_count }) =>
  api('PUT', `/quotations/${quotationId}/reminders`, { enabled, every_days, max_count })
