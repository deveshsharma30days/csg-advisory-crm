// Where "Pay Now" on a quotation leads: our own page with a UPI QR code.
//
// PLACEHOLDER: the UPI ID is fixed here (or set at build time) until the
// server keeps it with the other payment settings. It is the same account as
// the QR picture Devesh gave on 31 Dec 2026. The payee name is needed inside
// the UPI link, but the page never shows it or the UPI ID.
//
// Nothing here takes or confirms a payment: the client's own UPI app does
// that. The CRM learns of a payment only when someone records it.
export const UPI_ID = import.meta.env.VITE_UPI_ID || 'giridhart@nyes'
export const UPI_NAME = import.meta.env.VITE_UPI_NAME || 'GIRIDHAR TECHNOLOGY PVT LTD'
const SITE = () => (import.meta.env.VITE_PUBLIC_URL || (typeof window !== 'undefined' ? window.location.origin : '')).replace(/\/$/, '')

// Only what a quotation number looks like, so nothing odd is drawn on the page.
export const cleanRef = (v) => String(v || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 30)
// Amount in paise; anything that is not a sensible amount becomes 0 (no amount).
export const cleanAmount = (v) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n > 0 && n < 1e11 ? n : 0 }

// The link a UPI app understands. With an amount, the app opens with it filled in.
export function upiLink({ amount = 0, ref = '' } = {}) {
  // The @ of a UPI ID stays as it is, the way the bank's own QR code writes it.
  const p = [`pa=${encodeURIComponent(UPI_ID).replace(/%40/g, '@')}`, `pn=${encodeURIComponent(UPI_NAME)}`]
  const a = cleanAmount(amount), r = cleanRef(ref)
  if (a) p.push(`am=${(a / 100).toFixed(2)}`, 'cu=INR')
  if (r) p.push(`tn=${encodeURIComponent('Quotation ' + r)}`)
  return 'upi://pay?' + p.join('&')
}

// The address of our payment page for one quotation. Holds only the quotation
// number and the amount, no names.
export function payPageUrl({ amount = 0, ref = '' } = {}) {
  const q = [cleanRef(ref) && `q=${cleanRef(ref)}`, cleanAmount(amount) && `a=${cleanAmount(amount)}`].filter(Boolean).join('&')
  return `${SITE()}/pay${q ? '?' + q : ''}`
}
