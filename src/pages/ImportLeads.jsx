import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, apiUpload, isMock } from '../api/client.js'
import { useAuth } from '../auth/AuthContext.jsx'
import { Empty, ErrorBox, FieldError, Pager, useLoad } from '../components/ui.jsx'
import { fmtDateTime } from '../lib/format.js'

const MAX = 15 * 1024 * 1024
const REQUIRED = 'entityId, entityType, name, directorName, directorEmail, directorMobile'
const OPTIONAL = 'state, district, city, roc, nicCode, nicLabel, classOfCompany, dateOfIncorporation, paidUpCapital, authorizedCapital, email, registeredAddress, profileUrl, qorpiqAiSector'

export default function ImportLeads() {
  const { user, isAdmin } = useAuth()
  const [file, setFile] = useState(null)
  const [assignee, setAssignee] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const [offset, setOffset] = useState(0)
  const users = useLoad(() => api('GET', '/users'), [])
  const past = useLoad(() => api('GET', `/imports?limit=10&offset=${offset}`), [offset])

  const tooBig = file && file.size > MAX
  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    setResult(null)
    setBusy(true)
    try {
      const form = new FormData()
      form.append('file', file)
      if (assignee) form.append('assigned_to', assignee)
      setResult(await apiUpload('/imports', form))
      setFile(null)
      e.target.reset()
      past.reload()
    } catch (err) {
      setError(err)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="narrow">
      <header className="page-head">
        <div>
          <h1>Import leads from Excel</h1>
          <p className="crumbs"><Link to="/leads">Leads</Link> / Import</p>
        </div>
      </header>

      <form className="card" onSubmit={submit}>
        <h2>Choose the file</h2>
        {isMock && <p className="notice">Demo mode cannot read Excel. It adds one sample lead so you can see what happens.</p>}
        {error && !error.fields && <ErrorBox error={error} />}
        <label className="field">
          <span>Excel file (.xlsx, first sheet, up to 15 MB and 20,000 rows)</span>
          <input type="file" accept=".xlsx" onChange={(e) => setFile(e.target.files[0] || null)} />
          {tooBig && <span className="field-error">This file is larger than 15 MB. Split it into smaller files.</span>}
          <FieldError fields={error?.fields} name="file" />
        </label>
        <label className="field">
          <span>Give all the new leads to</span>
          <select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="">Nobody yet</option>
            {isAdmin
              ? users.data?.data.filter((u) => u.active).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)
              : <option value={user.id}>Me</option>}
          </select>
          <FieldError fields={error?.fields} name="assigned_to" />
        </label>
        <button className="btn btn-primary" disabled={!file || tooBig || busy}>{busy ? 'Importing… this can take a while' : 'Import'}</button>
        <details className="help-box">
          <summary>Which columns must the sheet have?</summary>
          <p><strong>Required</strong> (first row, any order): {REQUIRED}</p>
          <p><strong>Optional:</strong> {OPTIONAL}</p>
          <p>Rows with the same entityId become one lead with several contacts. Companies already in the CRM are skipped and never changed, so importing a file twice is safe. Capital is read as rupees.</p>
        </details>
      </form>

      {result && (
        <section className="card">
          <h2>Imported {result.filename}</h2>
          <div className="tiles small">
            <div className="tile"><span>Rows read</span><strong>{result.total_rows}</strong></div>
            <div className="tile"><span>Leads created</span><strong>{result.leads_created}</strong></div>
            <div className="tile"><span>Already in the CRM</span><strong>{result.leads_skipped}</strong></div>
            <div className="tile"><span>Contacts created</span><strong>{result.contacts_created}</strong></div>
          </div>
          <p className="top-gap"><Link to={`/leads?view=table&import_id=${result.id}`} className="btn">Show these leads</Link></p>
          {result.problems.length > 0 && (
            <>
              <h2 className="top-gap">Rows to check ({result.problems.length}{result.problems.length >= 200 ? ', only the first 200 are listed' : ''})</h2>
              <table>
                <thead><tr><th>Excel row</th><th>Column</th><th>Problem</th><th>Result</th></tr></thead>
                <tbody>
                  {result.problems.map((p, i) => (
                    <tr key={i}><td>{p.row}</td><td>{p.column}</td><td>{p.message}</td><td>{p.skipped ? 'Not imported' : 'Imported, please check'}</td></tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>
      )}

      <section className="card flush">
        <div className="card-head"><h2>Earlier imports</h2></div>
        <ErrorBox error={past.error} />
        <table>
          <thead><tr><th>File</th><th>By</th><th>When</th><th className="num">Created</th><th className="num">Skipped</th><th className="num">Problems</th></tr></thead>
          <tbody>
            {past.data?.data.map((i) => (
              <tr key={i.id}>
                <td><Link to={`/leads?view=table&import_id=${i.id}`}>{i.filename}</Link></td>
                <td>{i.creator_name}</td>
                <td>{fmtDateTime(i.created_at)}</td>
                <td className="num">{i.leads_created}</td>
                <td className="num">{i.leads_skipped}</td>
                <td className="num">{i.problems.length}</td>
              </tr>
            ))}
            {past.data?.data.length === 0 && <tr><td colSpan="6"><Empty>No imports yet.</Empty></td></tr>}
          </tbody>
        </table>
        {past.data && <Pager {...past.data} onChange={setOffset} />}
      </section>
    </div>
  )
}
