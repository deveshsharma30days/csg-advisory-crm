import { useEffect, useState } from 'react'
import { Field, FieldError } from './ui.jsx'
import { label } from '../lib/format.js'

// A number box that holds minor units (paise, or hundredths of a percent)
// but lets the user type rupees or percent with decimals.
export function ScaledInput({ value, onChange, ...props }) {
  const [text, setText] = useState(value == null ? '' : String(value / 100))
  useEffect(() => {
    if (Math.round(Number(text) * 100) !== value) setText(value == null ? '' : String(value / 100))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])
  return (
    <input
      type="number" min="0" step="0.01" {...props} value={text}
      onChange={(e) => {
        setText(e.target.value)
        onChange(Math.round(Number(e.target.value || 0) * 100))
      }}
    />
  )
}

const Lines = ({ value, onChange, rows = 4, ...props }) => (
  <textarea rows={Math.max(rows, value.length + 1)} value={value.join('\n')} onChange={(e) => onChange(e.target.value.split('\n'))} {...props} />
)

function Section({ title, name, value, onChange, fields, prefix, pointsLabel = 'Points, one per line', children }) {
  const [open, setOpen] = useState(false)
  const filled = value.text || value.points?.length || value.sections?.length || value.tags?.length
  const hasError = Object.keys(fields || {}).some((k) => k.startsWith(prefix + name))
  return (
    <section className={`card fold ${open || hasError ? 'open' : ''}`}>
      <button type="button" className="fold-head" onClick={() => setOpen(!open)} aria-expanded={open || hasError}>
        <strong>{title}</strong>
        <span className="muted small">{filled ? value.heading || 'Filled in' : 'Empty, so left out of the document'}</span>
        <span className="chev">{open || hasError ? '−' : '+'}</span>
      </button>
      {(open || hasError) && (
        <div className="fold-body">
          <Field label="Heading" name={`${prefix}${name}.heading`} fields={fields}>
            <input maxLength={200} value={value.heading} onChange={(e) => onChange({ ...value, heading: e.target.value })} />
          </Field>
          {children ?? (
            <>
              <Field label="Text" name={`${prefix}${name}.text`} fields={fields}>
                <textarea rows="2" maxLength={5000} value={value.text} onChange={(e) => onChange({ ...value, text: e.target.value })} />
              </Field>
              <Field label={pointsLabel} name={`${prefix}${name}.points`} fields={fields}>
                <Lines value={value.points} onChange={(points) => onChange({ ...value, points })} />
              </Field>
            </>
          )}
        </div>
      )}
    </section>
  )
}

// Removes blank lines before the content is sent.
export function cleanContent(c) {
  const lines = (a) => a.map((x) => x.trim()).filter(Boolean)
  const out = { ...c }
  for (const k of ['info_box', 'next_steps', 'add_ons', 'highlights', 'important_note']) if (out[k]) out[k] = { ...out[k], points: lines(out[k].points) }
  if (out.scope) out.scope = { ...out.scope, sections: out.scope.sections.map((s) => ({ ...s, points: lines(s.points) })) }
  if (out.why_us) out.why_us = { ...out.why_us, tags: lines(out.why_us.tags) }
  return out
}

// The form for a quotation's content. With forDefaults it edits the default
// text of a company type, which has no client, dates or period.
export default function ContentEditor({ content: c, onChange, fields, prefix = '', forDefaults = false }) {
  const set = (k) => (v) => onChange(k, v)
  const text = (k, title, props = {}) => (
    <Field label={title} name={prefix + k} fields={fields} wide={props.wide}>
      {props.rows ? (
        <textarea rows={props.rows} value={c[k] ?? ''} onChange={(e) => onChange(k, e.target.value)} />
      ) : (
        <input type={props.type || 'text'} value={c[k] ?? ''} onChange={(e) => onChange(k, e.target.value)} />
      )}
    </Field>
  )
  const setItem = (i, patch) => onChange('items', c.items.map((x, k) => (k === i ? { ...x, ...patch } : x)))
  const setFact = (i, patch) => onChange('facts', c.facts.map((x, k) => (k === i ? { ...x, ...patch } : x)))
  const setScope = (i, patch) => onChange('scope', { ...c.scope, sections: c.scope.sections.map((x, k) => (k === i ? { ...x, ...patch } : x)) })
  const sec = (name, title, extra = {}) => <Section title={title} name={name} value={c[name]} onChange={set(name)} fields={fields} prefix={prefix} {...extra} />

  return (
    <div className="editor">
      <p className="help">
        In any text: <code>**bold**</code> makes bold, a blank line starts a new paragraph, and <code>{'{company}'}</code>, <code>{'{contact}'}</code> and{' '}
        <code>{'{period}'}</code> are filled in automatically. Keep <code>{'{period}'}</code> in the texts, so changing the one Period field changes it everywhere.
      </p>

      <section className="card">
        <h2>Title and client</h2>
        <div className="form-grid">
          {text('title', 'Title *', { wide: true })}
          {!forDefaults && (
            <>
              {text('recipient_company', 'Client company *')}
              {text('recipient_name', 'Contact name *')}
              {text('recipient_email', 'Contact email (needed to send)')}
              {text('period', 'Period, such as FY 2026-27')}
              {text('issued_on', 'Issued on *', { type: 'date' })}
              {text('valid_until', 'Valid until *', { type: 'date' })}
            </>
          )}
          {text('introduction', 'Introduction', { rows: 3, wide: true })}
        </div>
      </section>

      <section className="card">
        <h2>Fees</h2>
        <div className="form-grid">
          {text('fees_heading', 'Heading *')}
          {text('package_label', 'Name of the single line *')}
        </div>
        <FieldError fields={fields} name={prefix + 'items'} />
        {c.items.map((it, i) => (
          <div className="item-row" key={i}>
            <Field label="Fee line *" name={`${prefix}items[${i}].description`} fields={fields}>
              <input maxLength={500} value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} />
            </Field>
            <Field label="Qty" name={`${prefix}items[${i}].quantity`} fields={fields}>
              <input type="number" min="1" max="10000" value={it.quantity} onChange={(e) => setItem(i, { quantity: Number(e.target.value) })} />
            </Field>
            <Field label={`Unit price (${c.currency})`} name={`${prefix}items[${i}].unit_price`} fields={fields}>
              <ScaledInput value={it.unit_price} onChange={(v) => setItem(i, { unit_price: v })} />
            </Field>
            <button type="button" className="icon-btn" aria-label="Remove line" disabled={c.items.length === 1} onClick={() => onChange('items', c.items.filter((_, k) => k !== i))}>✕</button>
          </div>
        ))}
        <button type="button" className="btn btn-sm" onClick={() => onChange('items', [...c.items, { description: '', quantity: 1, unit_price: 0 }])}>Add a fee line</button>
        <div className="form-grid top-gap">
          <Field label="Currency" name={prefix + 'currency'} fields={fields}>
            <select value={c.currency} onChange={(e) => onChange('currency', e.target.value)}>
              {['INR', 'AED', 'USD'].map((x) => <option key={x}>{x}</option>)}
            </select>
          </Field>
          <Field label={`Discount (${c.currency}, an amount, before tax)`} name={prefix + 'discount'} fields={fields}>
            <ScaledInput value={c.discount} onChange={set('discount')} />
          </Field>
          <Field label="Tax" name={prefix + 'tax_mode'} fields={fields}>
            <select value={c.tax_mode} onChange={(e) => onChange('tax_mode', e.target.value)}>
              {['gst', 'cgst_sgst', 'vat', 'none'].map((x) => <option key={x} value={x}>{label(x)}</option>)}
            </select>
          </Field>
          <Field label="Tax rate (%, the full rate)" name={prefix + 'tax_bps'} fields={fields}>
            <ScaledInput value={c.tax_bps} max="100" onChange={set('tax_bps')} disabled={c.tax_mode === 'none'} />
          </Field>
          <label className="check wide">
            <input type="checkbox" checked={c.show_breakup} onChange={(e) => onChange('show_breakup', e.target.checked)} />
            List every fee line in the document (otherwise one line with the name above)
          </label>
        </div>
      </section>

      {sec('info_box', 'Information box')}
      {sec('next_steps', 'Immediate next steps', { pointsLabel: 'Steps, one per line (numbered in the document)' })}

      <Section title="What is included" name="scope" value={c.scope} onChange={set('scope')} fields={fields} prefix={prefix}>
        {c.scope.sections.map((s, i) => (
          <div className="sub" key={i}>
            <Field label={`Section ${i + 1} heading`} name={`${prefix}scope.sections[${i}].heading`} fields={fields}>
              <input value={s.heading} onChange={(e) => setScope(i, { heading: e.target.value })} />
            </Field>
            <Field label="Points, one per line" name={`${prefix}scope.sections[${i}].points`} fields={fields}>
              <Lines rows={3} value={s.points} onChange={(points) => setScope(i, { points })} />
            </Field>
            <button type="button" className="btn btn-sm" onClick={() => onChange('scope', { ...c.scope, sections: c.scope.sections.filter((_, k) => k !== i) })}>Remove section</button>
          </div>
        ))}
        <button type="button" className="btn btn-sm" disabled={c.scope.sections.length >= 30} onClick={() => onChange('scope', { ...c.scope, sections: [...c.scope.sections, { heading: '', points: [] }] })}>Add a section</button>
      </Section>

      {sec('add_ons', 'Add-on services')}
      {sec('highlights', 'Key highlights')}

      <section className="card">
        <h2>Period, turnover, volume boxes</h2>
        <FieldError fields={fields} name={prefix + 'facts'} />
        {c.facts.map((x, i) => (
          <div className="item-row two" key={i}>
            <Field label="Label" name={`${prefix}facts[${i}].label`} fields={fields}>
              <input maxLength={60} value={x.label} onChange={(e) => setFact(i, { label: e.target.value })} />
            </Field>
            <Field label="Value" name={`${prefix}facts[${i}].value`} fields={fields}>
              <input maxLength={120} value={x.value} onChange={(e) => setFact(i, { value: e.target.value })} />
            </Field>
            <button type="button" className="icon-btn" aria-label="Remove box" onClick={() => onChange('facts', c.facts.filter((_, k) => k !== i))}>✕</button>
          </div>
        ))}
        <button type="button" className="btn btn-sm" disabled={c.facts.length >= 6} onClick={() => onChange('facts', [...c.facts, { label: '', value: '' }])}>Add a box</button>
      </section>

      {sec('important_note', 'Important note')}

      <Section title="Why CSG Advisory" name="why_us" value={c.why_us} onChange={set('why_us')} fields={fields} prefix={prefix}>
        <Field label="Text" name={`${prefix}why_us.text`} fields={fields}>
          <textarea rows="3" value={c.why_us.text} onChange={(e) => onChange('why_us', { ...c.why_us, text: e.target.value })} />
        </Field>
        <Field label="Heading of the tags" name={`${prefix}why_us.tags_heading`} fields={fields}>
          <input value={c.why_us.tags_heading} onChange={(e) => onChange('why_us', { ...c.why_us, tags_heading: e.target.value })} />
        </Field>
        <Field label="Tags, one per line" name={`${prefix}why_us.tags`} fields={fields}>
          <Lines rows={3} value={c.why_us.tags} onChange={(tags) => onChange('why_us', { ...c.why_us, tags })} />
        </Field>
      </Section>

      <Section title="Link to a resource" name="resource" value={c.resource} onChange={set('resource')} fields={fields} prefix={prefix}>
        {[['text', 'Text'], ['link_text', 'Link text'], ['link_url', 'Link address']].map(([k, title]) => (
          <Field key={k} label={title} name={`${prefix}resource.${k}`} fields={fields}>
            <input value={c.resource[k]} onChange={(e) => onChange('resource', { ...c.resource, [k]: e.target.value })} />
          </Field>
        ))}
      </Section>

      <section className="card">
        <h2>Closing line</h2>
        {text('closing', 'Closing', { rows: 2, wide: true })}
      </section>
    </div>
  )
}
