// Lead statuses come from the server (GET /lead-stages), in its order, with
// their labels and colours. They are loaded once after sign-in (AuthContext)
// and kept here so that plain functions can look them up too.
let stages = []
export const setStages = (list) => (stages = list || [])
export const stageOf = (value) => stages.find((s) => s.value === value)
// An unknown status is shown as its raw value, in grey.
export const stageLabel = (value) => stageOf(value)?.label ?? (value || '—')
export const stageColor = (value) => stageOf(value)?.color || '#9ca3af'
// Tell the sidebar that lead counts may have changed.
export const leadsChanged = () => window.dispatchEvent(new Event('crm:leads-changed'))
export const SOURCES = ['excel', 'phone', 'whatsapp', 'email', 'referral', 'event', 'other']
export const ENTITY_TYPES = ['private_limited', 'opc', 'llp', 'other']
export const QUOTE_STATUSES = ['draft', 'ready', 'sent', 'accepted', 'rejected', 'superseded']

const LABELS = {
  private_limited: 'Private Limited', opc: 'OPC', llp: 'LLP', whatsapp: 'WhatsApp', excel: 'Excel',
  cgst_sgst: 'CGST + SGST', gst: 'GST', vat: 'VAT', none: 'No tax',
}
export const label = (v) => LABELS[v] ?? (v ? v.charAt(0).toUpperCase() + v.slice(1).replace(/_/g, ' ') : '—')

// Money travels as whole numbers in the smallest unit (paise).
export const money = (minor, currency = 'INR') =>
  minor == null ? '—' : new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(minor / 100)
export const toMinor = (text) => (text === '' || text == null ? null : Math.round(Number(text) * 100))
export const fromMinor = (minor) => (minor == null ? '' : String(minor / 100))

export const fmtDate = (v) => (v ? new Date(v).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
export const fmtDateTime = (v) =>
  v ? new Date(v).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'

export const quoteName = (q) => (q.revision > 1 ? `${q.number}-R${q.revision}` : q.number)

const shown = (v) => (v === null || v === '' || v === undefined ? 'empty' : String(v))

// One sentence for a timeline entry. Unknown kinds are shown in a general way.
export function timelineText({ kind, data: d = {} }) {
  const q = d.number ? `Quotation ${quoteName(d)}` : 'Quotation'
  switch (kind) {
    case 'lead_created': return `Lead added from ${label(d.source)}.`
    case 'lead_updated': return 'Details changed: ' + Object.entries(d).map(([k, v]) => `${label(k)} from ${shown(v.from)} to ${shown(v.to)}`).join('; ') + '.'
    case 'stage_changed': return `Status changed from ${stageLabel(d.from)} to ${stageLabel(d.to)}.${d.lost_reason ? ` Reason: ${d.lost_reason}` : ''}`
    case 'lead_assigned': return `Assigned to ${d.to || 'nobody'}${d.from ? ` (was ${d.from})` : ''}.`
    case 'note_added': return `Note: ${d.body}`
    case 'task_created': return `Task added: ${d.title}, due ${fmtDateTime(d.due_at)}, for ${d.assignee}.`
    case 'task_updated': return `Task changed: ${d.title}, due ${fmtDateTime(d.due_at)}, for ${d.assignee}.`
    case 'task_completed': return `Task done: ${d.title}.`
    case 'task_reopened': return `Task reopened: ${d.title}.`
    case 'quotation_created': return `${q} started, ${money(d.total, d.currency)}.`
    case 'quotation_updated': return `${q} edited, ${money(d.total, d.currency)}.`
    case 'quotation_deleted': return `${q} deleted.`
    case 'quotation_revised': return `${q} created as a new revision.`
    case 'quotation_reopened': return `${q} reopened for editing.`
    case 'quotation_email_prepared': return `${q}: email prepared for ${(d.to || []).join(', ')} (${d.method === 'outlook' ? 'Outlook draft' : 'file'}).`
    case 'quotation_sent': return `${q} sent to ${(d.to || []).join(', ')}.`
    case 'quotation_resent': return `${q} sent again to ${(d.to || []).join(', ')}.`
    case 'quotation_accepted': return `${q} accepted by the client.`
    case 'quotation_rejected': return `${q} declined by the client.${d.reason ? ` Reason: ${d.reason}` : ''}`
    case 'payment_recorded': return `Payment recorded${d.amount ? ` of ${money(d.amount, d.currency)}` : ''}${d.number ? ` against ${q}` : ''}${d.method ? `, by ${label(d.method).toLowerCase()}` : ''}.`
    case 'quotation_reminder_sent': return `Reminder for ${q} emailed to the client${(d.to || []).length ? ` (${d.to.join(', ')})` : ''}.`
    case 'quotation_reminders_changed': return `Reminders to the client for ${q} ${typeof d.enabled === 'boolean' ? (d.enabled ? 'turned on' : 'turned off') : 'changed'}.`
    case 'document_request_created': return `Documents asked from ${d.contact_name}: ${d.title}.`
    case 'document_request_updated': return `Document request changed: ${d.title}.`
    case 'document_request_closed': return `Document request closed: ${d.title}.`
    case 'document_request_reopened': return `Document request reopened: ${d.title}.`
    case 'document_item_added': return `Document added to “${d.title}”${d.document ? `: ${d.document}` : ''}.`
    case 'document_item_removed': return `Document removed from “${d.title}”${d.document ? `: ${d.document}` : ''}.`
    case 'document_uploaded': return `Uploaded ${d.file_name} for “${d.document}” (${d.title}).`
    case 'document_removed': return `Removed ${d.file_name} from “${d.document}” (${d.title}).`
    case 'document_reviewed': return `${d.status === 'accepted' ? 'Accepted' : 'Rejected'} ${d.file_name} for “${d.document}”${d.reason ? `: ${d.reason}` : ''}.`
    case 'documents_submitted': return `The client says all documents for “${d.title}” are uploaded.`
    case 'outsourcing_added': return `Outsourced work added: ${d.work} (${d.firm_name}), cost ${money(d.cost)}.`
    case 'outsourcing_updated': return `Outsourced work changed: ${d.work} (${d.firm_name})${d.changes ? ': ' + Object.keys(d.changes).map((k) => label(k).toLowerCase()).join(', ') : ''}.`
    case 'outsourcing_removed': return `Outsourced work removed: ${d.work} (${d.firm_name}).`
    case 'escalation_raised': return `Escalated: this lead needs attention${d.assignee ? ` (it is with ${d.assignee})` : ' (nobody is assigned)'}.`
    case 'escalation_resolved': return 'Escalation resolved.'
    default: return label(kind) + '.'
  }
}

// A list from the server that may be left out or null when it is empty.
export const arr = (v) => (Array.isArray(v) ? v : [])
