import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../api/client.js'
import { ErrorBox, Field, FieldError } from '../components/ui.jsx'
import { ENTITY_TYPES, SOURCES, fromMinor, label, toMinor } from '../lib/format.js'

const TEXT = ['company', 'entity_id', 'email', 'state', 'district', 'city', 'registered_address', 'roc', 'nic_code', 'industry', 'sector', 'profile_url']
const blank = {
  source: 'phone', entity_type: 'private_limited', incorporated_on: '', paid_up_capital: '', authorized_capital: '',
  contacts: [{ name: '', email: '', phone: '' }], ...Object.fromEntries(TEXT.map((k) => [k, ''])),
}
// Lead as the API gives it -> what the form holds (rupees, '' for empty).
const toForm = (l) => ({
  ...Object.fromEntries(TEXT.map((k) => [k, l[k] || ''])),
  entity_type: l.entity_type, incorporated_on: l.incorporated_on || '',
  paid_up_capital: fromMinor(l.paid_up_capital), authorized_capital: fromMinor(l.authorized_capital),
  contacts: l.contacts.map(({ name, email, phone }) => ({ name, email, phone })),
})
// What the form holds -> what the API takes.
const toApi = (f) => ({
  ...Object.fromEntries(TEXT.map((k) => [k, f[k].trim()])),
  entity_type: f.entity_type, incorporated_on: f.incorporated_on || null,
  paid_up_capital: toMinor(f.paid_up_capital), authorized_capital: toMinor(f.authorized_capital),
  contacts: f.contacts.map((c) => ({ name: c.name.trim(), email: c.email.trim(), phone: c.phone.trim() })),
})

export default function LeadForm() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [form, setForm] = useState(id ? null : blank)
  const [original, setOriginal] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!id) return
    api('GET', `/leads/${id}`).then((l) => {
      setForm(toForm(l))
      setOriginal(toApi(toForm(l)))
    }).catch(setError)
  }, [id])

  if (!form) return error ? <ErrorBox error={error} /> : <p className="muted">Loading…</p>
  const f = error?.fields
  const put = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const input = (k, text, props = {}) => (
    <Field label={text} name={k} fields={f} {...(props.wide ? { wide: true } : {})}>
      <input value={form[k]} onChange={put(k)} {...props} wide={undefined} />
    </Field>
  )
  const setContact = (i, patch) => setForm({ ...form, contacts: form.contacts.map((c, k) => (k === i ? { ...c, ...patch } : c)) })

  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    setBusy(true)
    try {
      const body = toApi(form)
      let lead
      if (id) {
        // Send only what changed. Unchanged values (such as a mistyped
        // imported email) are then never checked again.
        const patch = Object.fromEntries(Object.entries(body).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(original[k])))
        lead = Object.keys(patch).length ? await api('PATCH', `/leads/${id}`, patch) : { id }
      } else {
        lead = await api('POST', '/leads', { source: form.source, ...body })
      }
      navigate(`/leads/${lead.id}`)
    } catch (err) {
      setError(err.code === 'entity_exists' ? { ...err, message: 'A lead with this CIN or LLPIN already exists. Search for the number on the Leads page to find it.' } : err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="narrow">
      <header className="page-head">
        <div>
          <h1>{id ? 'Edit lead' : 'Add a lead'}</h1>
          <p className="crumbs"><Link to="/leads">Leads</Link> / {id ? form.company : 'New'}</p>
        </div>
        <div className="head-actions">
          <Link to={id ? `/leads/${id}` : '/leads'} className="btn">Cancel</Link>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Saving…' : 'Save lead'}</button>
        </div>
      </header>
      {error && <ErrorBox error={error} />}

      <section className="card">
        <h2>Company</h2>
        <div className="form-grid">
          {input('company', 'Company name *', { wide: true, maxLength: 300 })}
          <Field label="Type of company" name="entity_type" fields={f} hint="Decides which quotation is used.">
            <select value={form.entity_type} onChange={put('entity_type')}>
              {ENTITY_TYPES.map((t) => <option key={t} value={t}>{label(t)}</option>)}
            </select>
          </Field>
          {!id && (
            <Field label="Source *" name="source" fields={f}>
              <select value={form.source} onChange={put('source')}>
                {SOURCES.filter((s) => s !== 'excel').map((s) => <option key={s} value={s}>{label(s)}</option>)}
              </select>
            </Field>
          )}
          {input('entity_id', 'CIN or LLPIN', { maxLength: 50 })}
          {input('incorporated_on', 'Incorporated on', { type: 'date' })}
          {input('paid_up_capital', 'Paid-up capital (₹)', { type: 'number', min: 0, step: '0.01' })}
          {input('authorized_capital', 'Authorised capital (₹)', { type: 'number', min: 0, step: '0.01' })}
          {input('sector', 'Sector', { maxLength: 200 })}
          {input('industry', 'Industry', { maxLength: 500 })}
          {input('email', "Company's own email", { type: 'text' })}
          {input('profile_url', 'Profile link', { placeholder: 'https://' })}
        </div>
      </section>

      <section className="card">
        <h2>Contacts</h2>
        <p className="muted small gap-b">The first contact is the main one. Each needs a name and an email or a phone number.</p>
        <FieldError fields={f} name="contacts" />
        {form.contacts.map((c, i) => (
          <div className="contact-row" key={i}>
            <Field label={i === 0 ? 'Name * (main contact)' : 'Name *'} name={`contacts[${i}].name`} fields={f}>
              <input value={c.name} maxLength={200} onChange={(e) => setContact(i, { name: e.target.value })} />
            </Field>
            <Field label="Email" name={`contacts[${i}].email`} fields={f}>
              <input value={c.email} onChange={(e) => setContact(i, { email: e.target.value })} />
            </Field>
            <Field label="Phone" name={`contacts[${i}].phone`} fields={f}>
              <input value={c.phone} maxLength={50} onChange={(e) => setContact(i, { phone: e.target.value })} />
            </Field>
            <button type="button" className="icon-btn" aria-label="Remove contact" disabled={form.contacts.length === 1} onClick={() => setForm({ ...form, contacts: form.contacts.filter((_, k) => k !== i) })}>✕</button>
          </div>
        ))}
        <button type="button" className="btn btn-sm" disabled={form.contacts.length >= 50} onClick={() => setForm({ ...form, contacts: [...form.contacts, { name: '', email: '', phone: '' }] })}>Add a contact</button>
      </section>

      <section className="card">
        <h2>Address</h2>
        <div className="form-grid">
          {input('state', 'State', { maxLength: 100 })}
          {input('district', 'District', { maxLength: 100 })}
          {input('city', 'City', { maxLength: 100 })}
          {input('roc', 'ROC', { maxLength: 200 })}
          {input('nic_code', 'NIC code', { maxLength: 20 })}
          <Field label="Registered address" name="registered_address" fields={f} wide>
            <textarea rows="2" maxLength={1000} value={form.registered_address} onChange={put('registered_address')} />
          </Field>
        </div>
      </section>
    </form>
  )
}
