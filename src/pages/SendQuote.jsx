import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api } from '../api/index.js'
import Logo from '../components/Logo.jsx'

const CURRENCIES = ['USD', 'AED', 'SGD', 'INR', 'GBP', 'EUR']
const NEW = '__new__'
const inDays = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
const emptyLead = { name: '', company: '', email: '', phone: '', country: '' }
let rowId = 1
const newItem = (service) => ({
  key: rowId++,
  description: service?.name || '',
  qty: 1,
  price: service?.price ?? 0,
})

export default function SendQuote() {
  const [leads, setLeads] = useState([])
  const [meta, setMeta] = useState({ services: [], countries: [] })
  const [quotes, setQuotes] = useState([])
  const [leadId, setLeadId] = useState('')
  const [newLead, setNewLead] = useState(emptyLead)
  const [items, setItems] = useState([newItem()])
  const [currency, setCurrency] = useState('USD')
  const [validUntil, setValidUntil] = useState(inDays(14))
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(null)
  const [params] = useSearchParams()

  const refresh = () =>
    Promise.all([api.listLeads(), api.listQuotes()]).then(([l, q]) => {
      setLeads(l)
      setQuotes(q)
    })

  useEffect(() => {
    // Opened from a lead page as /send-quote?lead=L-1001: preselect that lead.
    Promise.all([api.getMeta(), api.listLeads(), api.listQuotes()])
      .then(([m, l, q]) => {
        setMeta(m)
        setLeads(l)
        setQuotes(q)
        const wanted = l.find((x) => x.id === params.get('lead'))
        if (wanted) {
          setLeadId(wanted.id)
          const svc = m.services.find((s) => s.id === wanted.serviceId)
          if (svc) setItems([newItem(svc)])
        }
      })
      .catch((e) => setError(e.message))
  }, [])

  const lead = leadId === NEW ? newLead : leads.find((l) => l.id === leadId)
  const total = useMemo(() => items.reduce((s, i) => s + (Number(i.qty) || 0) * (Number(i.price) || 0), 0), [items])
  const money = (n) =>
    new Intl.NumberFormat(undefined, { style: 'currency', currency, maximumFractionDigits: 2 }).format(n || 0)

  const pickLead = (id) => {
    setLeadId(id)
    setSaved(null)
    const l = leads.find((x) => x.id === id)
    const svc = meta.services.find((s) => s.id === l?.serviceId)
    if (svc) setItems([newItem(svc)])
  }

  const setItem = (key, patch) => setItems((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  const pickService = (key, id) => {
    const svc = meta.services.find((s) => s.id === id)
    if (svc) setItem(key, { description: svc.name, price: svc.price })
  }

  const valid = lead?.name && items.some((i) => i.description && Number(i.qty) > 0)

  const save = async () => {
    setError('')
    setBusy(true)
    try {
      let target = lead
      if (leadId === NEW) target = await api.createLead(newLead)
      const quote = await api.createQuote({
        leadId: target.id,
        leadName: target.name,
        items: items.filter((i) => i.description).map(({ description, qty, price }) => ({
          description,
          qty: Number(qty),
          price: Number(price),
        })),
        currency,
        total,
        validUntil,
        notes,
      })
      setSaved(quote)
      await refresh()
      if (leadId === NEW) {
        setLeadId(target.id)
        setNewLead(emptyLead)
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  // Plain-text version used for the email / WhatsApp drafts.
  const text = [
    `Dear ${lead?.name || ''},`,
    '',
    'Please find our quote below.',
    '',
    ...items.filter((i) => i.description).map((i) => `- ${i.description} x ${i.qty}: ${money(i.qty * i.price)}`),
    '',
    `Total: ${money(total)}`,
    `Valid until: ${validUntil}`,
    ...(notes ? ['', notes] : []),
    '',
    'CSG Advisory',
  ].join('\n')

  const mailto = `mailto:${encodeURIComponent(lead?.email || '')}?subject=${encodeURIComponent(
    'Your quote from CSG Advisory',
  )}&body=${encodeURIComponent(text)}`
  const whatsapp = `https://wa.me/${(lead?.phone || '').replace(/\D/g, '')}?text=${encodeURIComponent(text)}`

  return (
    <>
      <header className="page-head no-print">
        <div>
          <h1>
            Send quote
            {api.isMock && (
              <span className="sample-chip" title="Leads and prices are made up; no real backend is connected.">
                Sample data
              </span>
            )}
          </h1>
          <p className="muted">Pick a lead, add the services, check the preview, then send.</p>
        </div>
      </header>

      <div className="quote-grid">
        <div className="no-print">
          <section className="card">
            <h2><span className="step">1</span>Lead</h2>
            <label className="field">
              <span>Choose a lead</span>
              <select value={leadId} onChange={(e) => pickLead(e.target.value)}>
                <option value="">Select…</option>
                <option value={NEW}>+ Enter a new lead</option>
                {leads.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} · {l.company} · {l.status}
                  </option>
                ))}
              </select>
            </label>
            {leadId === NEW && (
              <div className="grid-2">
                {[
                  ['name', 'Name *', 'text'],
                  ['company', 'Company', 'text'],
                  ['email', 'Email', 'email'],
                  ['phone', 'Phone (with country code)', 'tel'],
                ].map(([k, label, type]) => (
                  <label className="field" key={k}>
                    <span>{label}</span>
                    <input
                      type={type}
                      value={newLead[k]}
                      onChange={(e) => setNewLead({ ...newLead, [k]: e.target.value })}
                    />
                  </label>
                ))}
                <label className="field">
                  <span>Country of interest</span>
                  <select value={newLead.country} onChange={(e) => setNewLead({ ...newLead, country: e.target.value })}>
                    <option value="">Select…</option>
                    {meta.countries.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}
          </section>

          <section className="card">
            <h2><span className="step">2</span>Services and price</h2>
            {items.map((it) => (
              <div className="item-row" key={it.key}>
                <label className="field">
                  <span>Service</span>
                  <select value="" onChange={(e) => pickService(it.key, e.target.value)}>
                    <option value="">Pick from list…</option>
                    {meta.services.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field grow">
                  <span>Description</span>
                  <input value={it.description} onChange={(e) => setItem(it.key, { description: e.target.value })} />
                </label>
                <label className="field narrow">
                  <span>Qty</span>
                  <input type="number" min="1" value={it.qty} onChange={(e) => setItem(it.key, { qty: e.target.value })} />
                </label>
                <label className="field price">
                  <span>Unit price</span>
                  <input type="number" min="0" value={it.price} onChange={(e) => setItem(it.key, { price: e.target.value })} />
                </label>
                <button
                  type="button"
                  className="icon-btn remove"
                  onClick={() => setItems((r) => (r.length > 1 ? r.filter((x) => x.key !== it.key) : r))}
                  aria-label="Remove line"
                >
                  ✕
                </button>
              </div>
            ))}
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setItems((r) => [...r, newItem()])}>
              Add line
            </button>

            <div className="grid-2 top-gap">
              <label className="field">
                <span>Currency</span>
                <select value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  {CURRENCIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Valid until</span>
                <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} />
              </label>
            </div>
            <label className="field">
              <span>Notes for the client</span>
              <textarea rows="3" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
          </section>
        </div>

        <div>
          <section className="card quote-preview">
            <div className="preview-head">
              <Logo size={20} />
              <span className="preview-ref">{saved ? `Quote ${saved.id}` : 'Quote preview'}</span>
            </div>
            <div className="preview-to">
              <span className="muted small">Prepared for</span>
              <strong>{lead?.name || 'No lead selected'}</strong>
              {lead?.company && <span>{lead.company}</span>}
              {lead?.email && <span className="muted small">{lead.email}</span>}
              {lead?.phone && <span className="muted small">{lead.phone}</span>}
            </div>
            <table>
              <thead>
                <tr>
                  <th>Service</th>
                  <th className="num">Qty</th>
                  <th className="num">Amount</th>
                </tr>
              </thead>
              <tbody>
                {items.filter((i) => i.description).map((i) => (
                  <tr key={i.key}>
                    <td>{i.description}</td>
                    <td className="num">{i.qty}</td>
                    <td className="num">{money(i.qty * i.price)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan="2">Total</td>
                  <td className="num">{money(total)}</td>
                </tr>
              </tfoot>
            </table>
            <p className="muted small">Valid until {validUntil}</p>
            {notes && <p className="notes">{notes}</p>}
          </section>

          <section className="card no-print">
            <h2><span className="step">3</span>Send</h2>
            {error && <div className="error">{error}</div>}
            {saved && (
              <div className="success" role="status">
                Quote {saved.id} saved and {saved.leadName} moved to “Quote Sent”. Nothing was emailed or messaged by the
                app.
              </div>
            )}
            <div className="actions">
              <button className="btn btn-primary" disabled={!valid || busy} onClick={save}>
                {busy ? 'Saving…' : 'Save quote & mark as sent'}
              </button>
              <button className="btn btn-outline" disabled={!valid} onClick={() => window.print()}>
                Print / save as PDF
              </button>
              <a className={`btn btn-outline ${!valid || !lead?.email ? 'disabled' : ''}`} href={mailto}>
                Open email draft
              </a>
              <a
                className={`btn btn-outline ${!valid || !lead?.phone ? 'disabled' : ''}`}
                href={whatsapp}
                target="_blank"
                rel="noreferrer"
              >
                Open WhatsApp draft
              </a>
            </div>
            <p className="hint">
              Email and WhatsApp only open a draft in your own app; you press send there yourself.
            </p>
          </section>

          {quotes.length > 0 && (
            <section className="card flush no-print">
              <h2>Quotes saved</h2>
              <table>
                <tbody>
                  {quotes.slice(0, 6).map((q) => (
                    <tr key={q.id}>
                      <td>
                        <strong>{q.id}</strong>
                      </td>
                      <td>{q.leadName}</td>
                      <td className="num">
                        {new Intl.NumberFormat(undefined, { style: 'currency', currency: q.currency }).format(q.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          )}
        </div>
      </div>
    </>
  )
}
