import { useCallback, useEffect, useState } from 'react'
import { label } from '../lib/format.js'

// Loads data on mount and whenever deps change. Old data stays on screen
// while a reload runs, so lists do not flicker.
export function useLoad(fn, deps = []) {
  const [state, set] = useState({ data: null, error: null })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(fn, deps)
  const reload = useCallback(() => {
    let live = true
    run().then((data) => live && set({ data, error: null })).catch((error) => live && set((s) => ({ ...s, error })))
    return () => (live = false)
  }, [run])
  useEffect(() => reload(), [reload])
  return { ...state, reload, setData: (data) => set({ data, error: null }) }
}

export const ErrorBox = ({ error }) => (error ? <div className="error" role="alert">{error.message || String(error)}</div> : null)

// The server's text for one field, shown next to its input.
export const FieldError = ({ fields, name }) => (fields?.[name] ? <span className="field-error">{fields[name]}</span> : null)

export function Field({ label: text, name, fields, children, wide, hint }) {
  return (
    <label className={`field ${wide ? 'wide' : ''}`}>
      <span>{text}</span>
      {children}
      {hint && <small className="muted">{hint}</small>}
      <FieldError fields={fields} name={name} />
    </label>
  )
}

const TONES = ['blue', 'green', 'orange', 'purple', 'coral', 'teal']
const tone = (text) => TONES[[...String(text)].reduce((s, c) => s + c.charCodeAt(0), 0) % TONES.length]
const TAG_TONES = {
  private_limited: 'blue', llp: 'purple', opc: 'orange', other: 'grey',
  excel: 'green', phone: 'teal', whatsapp: 'green', email: 'blue', referral: 'coral', event: 'orange',
  draft: 'grey', ready: 'orange', sent: 'blue', accepted: 'green', rejected: 'coral', superseded: 'grey',
  super_admin: 'coral', admin: 'purple', agent: 'blue',
}
export const Tag = ({ value, children }) => <span className={`tag ${TAG_TONES[value] || 'grey'}`}>{children ?? label(value)}</span>

export const STAGE_COLORS = { new: '#ef4444', ringing: '#06b6d4', contacted: '#f59e0b', qualified: '#8b5cf6', quoted: '#3b82f6', won: '#22c55e', lost: '#9ca3af' }
export const StageDot = ({ stage }) => <span className="dot" style={{ background: STAGE_COLORS[stage] || '#9ca3af' }} />
export const Stage = ({ stage }) => (
  <span className="stage-badge"><StageDot stage={stage} />{label(stage)}</span>
)

export function Avatar({ name, size = 26 }) {
  if (!name) return <span className="avatar none" style={{ width: size, height: size }} title="Not assigned">–</span>
  const initials = name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase()
  return <span className={`avatar ${tone(name)}`} style={{ width: size, height: size, fontSize: size * 0.38 }} title={name}>{initials}</span>
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([key, text, count]) => (
        <button key={key} role="tab" aria-selected={value === key} className={value === key ? 'on' : ''} onClick={() => onChange(key)}>
          {text}
          {count > 0 && <span className="count">{count}</span>}
        </button>
      ))}
    </div>
  )
}

export function Modal({ title, children, onClose, footer, wide }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  )
}

export function Pager({ total, limit, offset, onChange }) {
  if (total <= limit) return null
  const pageNo = Math.floor(offset / limit) + 1
  const pages = Math.ceil(total / limit)
  return (
    <div className="pager">
      <span className="muted">{offset + 1}–{Math.min(total, offset + limit)} of {total}</span>
      <button className="btn btn-sm" disabled={pageNo <= 1} onClick={() => onChange(offset - limit)}>Previous</button>
      <span className="muted">Page {pageNo} of {pages}</span>
      <button className="btn btn-sm" disabled={pageNo >= pages} onClick={() => onChange(offset + limit)}>Next</button>
    </div>
  )
}

export const Empty = ({ children }) => <p className="empty">{children}</p>
export const SampleChip = () => <span className="sample-chip" title="Demo data in this browser. Not connected to the real server.">Demo data</span>

// A contact's mobile number and email, always shown in full, each with a
// one-click copy. "Not given" is shown rather than hiding the line.
export function ContactLines({ contact }) {
  const [copied, setCopied] = useState('')
  const copy = (what, text) => navigator.clipboard.writeText(text).then(() => { setCopied(what); setTimeout(() => setCopied(''), 2000) }, () => {})
  const row = (what, text, value, href) => (
    <div className="contact-line">
      <span>{text}</span>
      {value ? <a href={href}>{value}</a> : <em>Not given</em>}
      {value && <button type="button" className="btn btn-sm" onClick={() => copy(what, value)}>{copied === what ? 'Copied' : 'Copy'}</button>}
    </div>
  )
  return (
    <div className="contact-lines">
      {row('phone', 'Mobile', contact?.phone, `tel:${String(contact?.phone || '').replace(/[^+\d]/g, '')}`)}
      {row('email', 'Email', contact?.email, `mailto:${contact?.email}`)}
    </div>
  )
}
