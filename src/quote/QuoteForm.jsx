import { useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { BOLD, TAXES, WHOLE, plainB, spread } from './model.js'
import { TEMPLATES, templateOf } from './render.js'

// The quotation form: the same boxes, in the same order, as the CSG Quotation
// Generator, with its formatting bar. Boxes marked "this browser" have no
// field in the backend yet.
const keyOf = (el) => el.dataset.k || (el.dataset.f ? `${el.dataset.f}:${el.dataset.i}` : '')
const canFmt = (el) => !!el && !!el.matches && el.matches('.qf input[type=text], .qf textarea') && !!keyOf(el) && !el.readOnly

export default function QuoteForm({ form, setForm, errors = {}, settings, sender, isAdmin, onPickTemplate }) {
  const FB = useRef({ el: null, a: 0, b: 0 })
  const pending = useRef(null) // selection to restore after React has drawn the new text
  const [, tick] = useState(0)
  const redraw = () => tick((n) => n + 1)
  useLayoutEffect(() => {
    const p = pending.current
    if (p && FB.current.el) {
      FB.current.el.focus()
      FB.current.el.setSelectionRange(p[0], p[1])
      FB.current.a = p[0]; FB.current.b = p[1]
      pending.current = null
    }
  })

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const setItem = (i, patch) => setForm((f) => ({ ...f, items: f.items.map((x, n) => (n === i ? { ...x, ...patch } : x)) }))
  const valueOf = (key) => (key.includes(':') ? form.items[+key.split(':')[1]]?.d ?? '' : form[key] ?? '')
  const write = (key, text) => (key.includes(':') ? setItem(+key.split(':')[1], { d: text }) : set(key, text))
  const fmtOf = (key) => (form.fmt && form.fmt[key]) || {}
  const setFmt = (key, fn) => setForm((f) => {
    const cur = { ...((f.fmt || {})[key] || {}) }
    fn(cur)
    const fmt = { ...(f.fmt || {}) }
    if (Object.keys(cur).length) fmt[key] = cur; else delete fmt[key]
    return { ...f, fmt }
  })

  // ---- formatting bar: works on the box that was clicked last -------------
  const sel = (el) => {
    FB.current.el = el
    try { FB.current.a = el.selectionStart || 0; FB.current.b = el.selectionEnd || 0 } catch { FB.current.a = FB.current.b = 0 }
    redraw()
  }
  const el = FB.current.el && document.body.contains(FB.current.el) ? FB.current.el : null
  const key = el ? keyOf(el) : ''
  const part = !!el && FB.current.b > FB.current.a && !WHOLE.has(key)
  // the pair of tags right around the selected words, if there is one
  const around = (t) => {
    const v = el.value
    const o = t === 'b' ? /\*\*$|\[b\]$/ : new RegExp(`\\[${t}(=[^\\]]+)?\\]$`)
    const c = t === 'b' ? /^\*\*|^\[\/b\]/ : new RegExp(`^\\[\\/${t}\\]`)
    const x = v.slice(0, FB.current.a).match(o), y = v.slice(FB.current.b).match(c)
    return x && y ? [x[0], y[0]] : null
  }
  const replace = (a, b, text, sa, sb) => {
    const v = el.value
    pending.current = [sa, sb]
    write(key, v.slice(0, a) + text + v.slice(b))
  }
  const apply = (t, v) => {
    if (!el) return
    const { a, b } = FB.current
    if (part) {
      const val = el.value, x = around(t)
      if (x) {
        const inner = val.slice(a, b), o = v ? `[${t}=${v}]` : '', c = v ? `[/${t}]` : '', start = a - x[0].length
        replace(start, b + x[1].length, o + inner + c, start + o.length, start + o.length + inner.length)
      } else if (v !== '') {
        const o = t === 'b' ? '**' : v ? `[${t}=${v}]` : `[${t}]`, c = t === 'b' ? '**' : `[/${t}]`
        const s = val.slice(a, b), out = spread(key.includes(':') ? 'd' : key, s, o, c), one = !/\n/.test(s) && out === o + s + c
        replace(a, b, out, a + (one ? o.length : 0), a + (one ? o.length + s.length : out.length))
      }
    } else {
      setFmt(key, (f) => {
        if (t === 'b') { const d = BOLD.has(key), now = f.b != null ? !!f.b : d; if (!now === d) delete f.b; else f.b = now ? 0 : 1 }
        else if (t === 'size') { if (v) f.s = +v; else delete f.s }
        else if (t === 'color') f.c = v
        else if (f[t]) delete f[t]; else f[t] = 1
      })
      el.focus()
    }
  }
  const clear = () => {
    if (!el) return
    if (part) {
      let { a, b } = FB.current
      const s = el.value.slice(a, b)
      for (let n = 0; n < 6; n++) {
        const keep = [FB.current.a, FB.current.b]
        FB.current.a = a; FB.current.b = b
        const x = ['b', 'i', 'u', 'size', 'color'].map(around).find(Boolean)
        ;[FB.current.a, FB.current.b] = keep
        if (!x) break
        a -= x[0].length; b += x[1].length
      }
      const c = plainB(s)
      replace(a, b, c, a, a + c.length)
    } else {
      // first click removes the style of the box; a second click also removes styles on single words
      const had = Object.keys(fmtOf(key)).length
      setFmt(key, (f) => Object.keys(f).forEach((k) => delete f[k]))
      if (!had && !WHOLE.has(key) && plainB(el.value) !== el.value) { const c = plainB(el.value); replace(0, el.value.length, c, c.length, c.length) }
    }
  }
  const f = el ? fmtOf(key) : {}
  const on = el ? { b: part ? !!around('b') : f.b != null ? !!f.b : BOLD.has(key), i: part ? !!around('i') : !!f.i, u: part ? !!around('u') : !!f.u } : {}
  const size = !el ? '' : part ? (around('size') || [''])[0].match(/\d+/)?.[0] || '' : f.s || ''
  const colour = !el ? '#111111' : part ? (around('color') || [''])[0].slice(7, 14) || '#111111' : f.c || '#111111'
  const boxName = el ? (el.closest('label')?.firstChild?.textContent || '').replace(/\s*\(.*$/, '') : ''

  // ---- boxes ---------------------------------------------------------------
  const look = (k) => { const x = fmtOf(k); return { fontWeight: x.b ? 700 : undefined, fontStyle: x.i ? 'italic' : undefined, textDecoration: x.u ? 'underline' : undefined } }
  const err = (k) => (errors[k] ? <span className="field-error">{errors[k]}</span> : null)
  const box = (k, text, o = {}) => (
    <label>
      {text}{o.local && <em className="local" title="The backend has no field for this yet, so it is kept in this browser only.">this browser</em>}
      {o.area
        ? <textarea data-k={k} className={o.tall ? 'tall' : ''} style={{ ...look(k), minHeight: o.h }} value={form[k] ?? ''} placeholder={o.ph} onChange={(e) => set(k, e.target.value)} />
        : <input type={o.type || 'text'} data-k={k} style={look(k)} min={o.min} step={o.step} value={form[k] ?? ''} placeholder={o.ph} onChange={(e) => set(k, o.type === 'number' ? (e.target.value === '' ? '' : +e.target.value) : e.target.value)} />}
      {err(k)}
    </label>
  )
  const fixed = (text, value) => <label>{text}<input readOnly value={value || ''} tabIndex={-1} /></label>
  const T = TEMPLATES[templateOf(form)]
  const colourBox = (k, text) => (
    <label>{text}<em className="local">this browser</em>
      <input type="color" value={form[k] || T[k]} onChange={(e) => setForm((s) => ({ ...s, [k]: e.target.value, ...(k === 'color2' ? { dark: shade(e.target.value, 0.45) } : {}) }))} />
    </label>
  )
  const S = settings || {}

  return (
    <form className="qf" autoComplete="off" onSubmit={(e) => e.preventDefault()}
      onFocus={(e) => (canFmt(e.target) ? sel(e.target) : !e.target.closest('.fbar') && ((FB.current.el = null), redraw()))}
      onSelect={(e) => canFmt(e.target) && sel(e.target)} onKeyUp={(e) => canFmt(e.target) && sel(e.target)} onMouseUp={(e) => canFmt(e.target) && sel(e.target)}
      onKeyDown={(e) => { const t = (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && { b: 'b', i: 'i', u: 'u' }[e.key.toLowerCase()]; if (t && canFmt(e.target)) { e.preventDefault(); sel(e.target); apply(t) } }}>

      <div className="fbar" role="toolbar" aria-label="Text formatting" onMouseDown={(e) => e.target.closest('button') && e.preventDefault()}>
        <span className="fb-name" aria-live="polite">{!el ? 'Click in any box, then choose a style' : (part ? 'Selected words in: ' : 'Whole box: ') + boxName}</span>
        <div className="fb">
          {[['b', 'Bold', <b key="b">B</b>], ['i', 'Italic', <i key="i">I</i>], ['u', 'Underline', <u key="u">U</u>]].map(([t, name, face]) => (
            <button type="button" key={t} disabled={!el} aria-label={name} title={name} aria-pressed={!!on[t]} onClick={() => apply(t)}>{face}</button>
          ))}
          <select aria-label="Text size" title="Text size" disabled={!el} value={size} onChange={(e) => apply('size', e.target.value)}>
            <option value="">Size</option>
            {[10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36].map((n) => <option key={n}>{n}</option>)}
          </select>
          <input type="color" aria-label="Text colour" title="Text colour" disabled={!el} value={colour} onChange={(e) => apply('color', e.target.value)} />
          <button type="button" disabled={!el} onClick={clear}>Clear</button>
        </div>
      </div>
      <p className="hint">Click in a box to format all of it, or select some words to format only those. Boxes you leave empty are hidden from the quotation. Bold is stored by the server; italic, underline, size and colour are kept in this browser.</p>

      <details>
        <summary>1. Your firm and the look</summary>
        <label>Template
          <button type="button" className="btn tpl-btn" onClick={onPickTemplate}><strong>{T.name}</strong><span className="muted">Change template…</span></button>
        </label>
        <div className="row">{colourBox('color', 'Colour 1')}{colourBox('color2', 'Colour 2 (gradient)')}{colourBox('dark', 'Footer colour')}</div>
        {(form.color || form.color2 || form.dark) && <button type="button" className="btn btn-sm" onClick={() => setForm((s) => ({ ...s, color: '', color2: '', dark: '' }))}>Use the template’s own colours</button>}
        <div className="row">
          <label>Footer style<em className="local">this browser</em>
            <select value={form.ftStyle} onChange={(e) => set('ftStyle', e.target.value)}><option value="accent">Dark with brand accents</option><option value="gradient">Full brand gradient</option><option value="light">Light with brand text</option></select>
          </label>
          <label>Logo<em className="local">this browser</em>
            <select value={form.logoMode} onChange={(e) => set('logoMode', e.target.value)}><option value="image">CSG logo image</option><option value="text">Text logo</option></select>
          </label>
        </div>
        <div className="row">{box('logoA', 'Logo text (dark)', { local: 1, ph: 'CSG' })}{box('logoB', 'Logo text (colour)', { local: 1, ph: 'Advisory' })}</div>
        {box('logoUrl', 'Logo image link (for emails)', { local: 1, type: 'url', ph: 'https://…/logo.png' })}
        <p className="hint">The preview and the PDF use the built-in logo. Email apps block built-in images, so emails use this public link. Without a link, emails show the text logo.</p>
        {box('tagline', 'Line below the logo', { local: 1, area: 1, h: 56 })}
        <div className="row">{box('regL', 'Tax reg. label', { local: 1, ph: 'GSTIN / TRN' })}{box('gstin', 'Tax reg. no.', { local: 1 })}</div>
        <div className="row">{box('email2', 'Second email (optional)', { local: 1 })}{box('phone2', 'Second phone (optional)', { local: 1 })}</div>
        <p className="hint">From the server{isAdmin ? <> (change them under <Link to="/admin/settings">Quotation settings</Link> and <Link to="/admin/users">Users</Link>)</> : ' (an admin can change them)'}:</p>
        {fixed('Top right: company name and CIN', [S.company_name, S.cin && `CIN: ${S.cin}`].filter(Boolean).join(' · '))}
        {fixed('Top right: address and website', [String(S.address || '').replace(/\n/g, ' '), S.website].filter(Boolean).join(' · '))}
        {fixed('Signature', [sender?.name, sender?.designation, S.signature_company, sender?.email, sender?.phone].filter(Boolean).join(' · '))}
      </details>

      <details open>
        <summary>2. Client and introduction</summary>
        <div className="row">{box('dear', 'Salutation name', { ph: 'Founder / Mr. Sharma' })}{box('client', 'Client company')}</div>
        {box('email', 'Client email (needed to send)')}
        {box('title', 'Quote title (header)')}
        <div className="row">{box('date', 'Date', { type: 'date' })}{box('valid', 'Valid (days)', { type: 'number', min: 0 })}{box('period', 'Period', { ph: 'FY 2026-27' })}</div>
        <p className="hint">Write {'{period}'}, {'{company}'} or {'{contact}'} in any text and it is filled in for you.</p>
        {box('intro', 'Intro (leave a blank line to start a new paragraph)', { area: 1, tall: 1 })}
      </details>

      <details>
        <summary>3. Highlight box</summary>
        {box('infoT', 'Heading')}{box('infoP', 'Paragraph', { area: 1 })}{box('infoL', 'Bullet points (one per line)', { area: 1 })}
      </details>

      <details>
        <summary>4. Next steps</summary>
        {box('stepT', 'Heading')}{box('stepP', 'Paragraph (optional)', { area: 1, h: 56 })}{box('steps', 'Steps (one per line, numbered in the quotation)', { area: 1 })}
      </details>

      <details>
        <summary>5. Scope of work, add-ons and key highlights</summary>
        {box('scopeT', 'Heading')}
        {box('scope', 'Scope', { area: 1, tall: 1 })}
        <p className="hint">Start a line with "# " to make a numbered sub-heading (1., 2., …). Every other line becomes a bullet point.</p>
        {box('addT', 'Add-on services heading', { ph: 'Add-On Services' })}{box('addBT', 'Add-on box title', { ph: 'Additional Services' })}{box('addL', 'Add-on services (one per line)', { area: 1, h: 56 })}
        {box('hlT', 'Key highlights heading', { ph: 'Key Highlights' })}{box('hlP', 'Key highlights paragraph (optional)', { area: 1, h: 56 })}{box('hlL', 'Key highlights (one per line)', { area: 1 })}
        {box('chips', 'Assumption boxes (one per line, as Label | Value, at most 6)', { area: 1 })}
      </details>

      <details open>
        <summary>6. Package and pricing</summary>
        {box('pkgT', 'Package heading')}
        <label>Pricing table layout
          <select value={form.tblMode} onChange={(e) => set('tblMode', e.target.value)}><option value="one">3 lines only: Package + Tax + Total</option><option value="items">Each item on its own line</option></select>
        </label>
        {box('comboL', 'Package line text (3-line layout)', { ph: 'Annual Compliance Package + Add on Services Total' })}
        <p className="hint">In the 3-line layout, all items below are added into one amount and the client does not see the breakup.</p>
        {err('items')}
        {form.items.map((it, i) => (
          <div className="it" key={i}>
            <label>Item {i + 1}<input type="text" data-i={i} data-f="d" style={look(`d:${i}`)} value={it.d} onChange={(e) => setItem(i, { d: e.target.value })} />{err(`d:${i}`)}</label>
            <label>Qty<input type="number" min="1" step="1" value={it.q} onChange={(e) => setItem(i, { q: e.target.value === '' ? '' : +e.target.value })} />{err(`q:${i}`)}</label>
            <label>Rate<input type="number" min="0" step="0.01" value={it.r} onChange={(e) => setItem(i, { r: e.target.value === '' ? '' : +e.target.value })} />{err(`r:${i}`)}</label>
            <button type="button" aria-label={`Remove item ${i + 1}`} onClick={() => setForm((s) => ({ ...s, items: s.items.length > 1 ? s.items.filter((_, n) => n !== i) : [{ d: '', q: 1, r: 0 }], fmt: Object.fromEntries(Object.entries(s.fmt || {}).filter(([k]) => !/^[dr]:/.test(k))) }))}>×</button>
          </div>
        ))}
        <button type="button" className="btn" onClick={() => setForm((s) => ({ ...s, items: [...s.items, { d: '', q: 1, r: 0 }] }))}>+ Add item</button>
        <div className="row">
          <label>Currency<select value={form.cur} onChange={(e) => set('cur', e.target.value)}><option value="AED">AED (UAE Dirham)</option><option value="INR">₹ INR</option><option value="USD">$ USD</option></select>{err('cur')}</label>
          <label>Tax
            <select value={form.tax} onChange={(e) => setForm((s) => ({ ...s, tax: e.target.value, ...(TAXES[e.target.value] ? { taxMode: TAXES[e.target.value].mode, taxRate: TAXES[e.target.value].bps / 100 } : {}) }))}>
              {Object.entries(TAXES).map(([k, v]) => <option key={k} value={k}>{v.text}</option>)}
              <option value="custom">Another rate…</option>
            </select>{err('tax')}
          </label>
          {box('disc', 'Discount (amount)', { type: 'number', min: 0, step: '0.01' })}
        </div>
        {form.tax === 'custom' && (
          <div className="row">
            <label>Shown as<select value={form.taxMode === 'none' ? 'gst' : form.taxMode} onChange={(e) => set('taxMode', e.target.value)}><option value="gst">GST (one line)</option><option value="cgst_sgst">CGST + SGST (two lines)</option><option value="vat">VAT (one line)</option></select></label>
            {box('taxRate', 'Rate % (the full rate)', { type: 'number', min: 0, step: '0.01' })}
          </div>
        )}
        <label className="check"><input type="checkbox" checked={form.payQr !== 'off'} onChange={(e) => set('payQr', e.target.checked ? '' : 'off')} /> Show the Pay Now button. It opens our payment page with a UPI QR code for this quotation's total (rupee quotations only).</label>
        <div className="row">{box('pay', 'Your own payment link, used in place of our page', { local: 1, type: 'url', ph: 'https://…' })}{box('payL', 'Button text', { local: 1 })}</div>
        {fixed('Bank details and the lines around them (from the server)', [S.payment_note, plainB(S.bank_details).replace(/\n/g, ' · '), S.payment_follow_up].filter(Boolean).join(' — '))}
      </details>

      <details>
        <summary>7. Notes, "Why us" and resource box</summary>
        {box('noteT', 'Notes heading', { ph: 'Important Note:' })}{box('noteP', 'Notes paragraph (optional)', { area: 1, h: 56 })}{box('notes', 'Important notes (one per line, numbered)', { area: 1 })}
        {box('aboutT', '"Why us" heading')}
        {box('about', '"Why us" text (leave a blank line to start a new paragraph)', { area: 1, tall: 1 })}
        {box('aboutTags', 'Services we handle (separate with commas, shown as tags)', { area: 1 })}
        {box('aboutTagsT', 'Tags heading', { ph: 'We handle' })}
        {box('aboutL', '"Why us" key points (one per line, shown with ticks)', { local: 1, area: 1 })}
        {box('trust', 'Stats (separate with · and put the number in **stars**, e.g. **500+** clients · **98%** satisfaction)', { local: 1 })}
        {box('resT', 'Resource box heading')}{box('resP', 'Resource box text')}
        <div className="row">{box('resL', 'Link text')}{box('resU', 'Link URL', { type: 'url', ph: 'https://…' })}</div>
        <p className="hint">Leave the link URL empty to link to your website.</p>
        {box('closing', 'Closing line')}
      </details>
    </form>
  )
}

const shade = (h, t) => (/^#[0-9a-f]{6}$/i.test(h || '') ? '#' + [1, 3, 5].map((i) => Math.round(parseInt(h.substr(i, 2), 16) * (1 - t)).toString(16).padStart(2, '0')).join('') : h)
