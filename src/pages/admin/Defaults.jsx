import { useEffect, useMemo, useState } from 'react'
import { api } from '../../api/client.js'
import ContentEditor, { cleanContent } from '../../components/ContentEditor.jsx'
import { ErrorBox, Tabs, useLoad } from '../../components/ui.jsx'
import { fmtDateTime, money } from '../../lib/format.js'

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

export default function Defaults() {
  const types = useLoad(() => api('GET', '/quotation-types'), [])
  const [code, setCode] = useState('private_limited')
  const [content, setContent] = useState(null)
  const [error, setError] = useState(null)
  const [saved, setSaved] = useState(false)
  const [name, setName] = useState('')
  const type = types.data?.data.find((t) => t.code === code)

  useEffect(() => {
    if (type) setContent(type.content)
    if (type) setName(type.name)
    setError(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, type?.updated_at])

  const changes = useMemo(() => {
    if (!type || !content) return {}
    const clean = cleanContent(content)
    return Object.fromEntries(Object.entries(clean).filter(([k, v]) => !same(v, type.content[k])))
  }, [type, content])
  const renamed = !!type && name.trim() !== '' && name.trim() !== type.name
  const dirty = Object.keys(changes).length > 0 || renamed

  const save = () => {
    setError(null)
    // Here the fields go inside "content", unlike when editing a quotation.
    api('PATCH', `/quotation-types/${code}`, { ...(renamed ? { name: name.trim() } : {}), ...(Object.keys(changes).length ? { content: changes } : {}) })
      .then(() => { setSaved(true); types.reload() })
      .catch(setError)
  }

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Quotation defaults</h1>
          <p className="crumbs">The text and price every new quotation starts with. Existing quotations are not affected.</p>
        </div>
        <button className="btn btn-primary" disabled={!dirty} onClick={save}>{dirty ? 'Save defaults' : saved ? 'Saved' : 'No changes'}</button>
      </header>
      <ErrorBox error={types.error} />
      {error && !error.fields && <ErrorBox error={error} />}
      {error?.fields && <div className="error">Some fields are invalid. They are marked below.</div>}
      {types.data && (
        <Tabs tabs={types.data.data.map((t) => [t.code, t.name])} value={code} onChange={(c) => { if (!dirty || window.confirm('Discard the unsaved changes?')) { setSaved(false); setCode(c) } }} />
      )}
      {type && content && (
        <div className="narrow wide-ed">
          <p className="muted small gap-b">Last changed {fmtDateTime(type.updated_at)}. Default total with tax: {money(type.totals.total, type.content.currency)}.</p>
          <section className="card">
            <label className="field"><span>Name of this quotation type</span><input value={name} onChange={(e) => { setSaved(false); setName(e.target.value) }} /></label>
          </section>
          <ContentEditor forDefaults prefix="content." content={content} fields={error?.fields} onChange={(k, v) => { setSaved(false); setContent((c) => ({ ...c, [k]: v })) }} />
        </div>
      )}
    </>
  )
}
