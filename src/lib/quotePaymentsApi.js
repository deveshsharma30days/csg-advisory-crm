// Payments against a quotation and reminder emails to the client.
// Matches the backend's documentation of 22 Dec 2026. Every path and field
// name the screens use for these two features is in this one file.
//
//   GET  /quotations/{id}/payments
//     -> { data: [Payment, latest first], summary: { currency, total, paid, balance } }
//   POST /quotations/{id}/payments
//     { id, amount, method, paid_on, reference, note }
//     -> 201 { payment, summary }      (200 if the same id was already saved)
//   Payment: { id, quotation_id, amount, paid_on, method, reference, note,
//              created_by, creator_name, created_at }
//   Amounts are in paise. Only an accepted quotation takes payments.
//   409 not_accepted, 409 id_taken, 422 validation_failed with error.fields.
//   A payment cannot be edited or deleted.
//
//   GET /quotations/{id} has "reminders" when the status is "sent", else null:
//     { enabled, status, next_at, sent, last_sent_at }
//   PUT /quotations/{id}/reminders { enabled } -> the full quotation. 409 not_sent.
//   The server sends the emails itself. How often is one setting for everyone:
//   PATCH /quotation-settings { reminder_days }   (0 to 30, 0 = off for everyone)
import { api } from '../api/client.js'
import { fmtDateTime } from './format.js'

export const PAYMENT_METHODS = [
  ['bank_transfer', 'Bank transfer'],
  ['upi', 'UPI'],
  ['cash', 'Cash'],
  ['cheque', 'Cheque'],
  ['card', 'Card'],
  ['other', 'Other'],
]
export const methodName = (code) => PAYMENT_METHODS.find(([c]) => c === code)?.[1] ?? code

export const canRecordPayment = (q) => q.status === 'accepted'

export const listPayments = (quotationId) => api('GET', `/quotations/${quotationId}/payments`)
// `id` is made by the screen, and sent again on a retry so nothing is saved twice.
export const addPayment = (quotationId, { id, amount, method, paid_on, reference, note }) =>
  api('POST', `/quotations/${quotationId}/payments`, {
    id, amount, method, paid_on,
    ...(reference ? { reference } : {}),
    ...(note ? { note } : {}),
  })

export const setReminders = (quotationId, enabled) => api('PUT', `/quotations/${quotationId}/reminders`, { enabled })

// reminders.status in plain words.
export function reminderStatusText(r) {
  switch (r.status) {
    case 'scheduled': return r.next_at ? `On. The next reminder goes out on ${fmtDateTime(r.next_at)}.` : 'On. The next reminder is scheduled.'
    case 'off': return 'Off for this quotation.'
    case 'disabled': return 'Reminders are switched off for everyone in the quotation settings. An admin can turn them on there.'
    case 'ended': return 'No more reminders: the quotation’s validity ends before the next one is due.'
    case 'lead_lost': return 'No reminders: the lead is marked lost.'
    case 'being_revised': return 'Paused: a new revision of this quotation is being prepared.'
    case 'not_connected': return 'Reminders cannot go out: the Outlook of the agent who sent this quotation is not connected.'
    default: return r.enabled ? 'On.' : 'Off.'
  }
}
