import { useState } from 'react'
import { api } from '../../api/client.js'
import { useAuth } from '../../auth/AuthContext.jsx'
import { Avatar, ErrorBox, Field, Modal, Tag, useLoad } from '../../components/ui.jsx'
import { fmtDate } from '../../lib/format.js'

export default function Users() {
  const { user: me, roles, roleName } = useAuth()
  const { data, error, reload } = useLoad(() => api('GET', '/users'), [])
  const [edit, setEdit] = useState(null) // null, 'new' or a user
  const [temp, setTemp] = useState(null) // { user, temporary_password }, shown once
  const [actionError, setActionError] = useState(null)
  const [resetFor, setResetFor] = useState(null)

  // May the signed-in user manage someone with this role? The server decides.
  const canManage = (u) => roles.find((r) => r.code === u.role)?.can_assign === true
  const canAdd = roles.some((r) => r.can_assign)

  const reset = () =>
    api('POST', `/users/${resetFor.id}/reset-password`).then((r) => { setTemp(r); setResetFor(null); reload() }).catch((e) => { setActionError(e); setResetFor(null) })

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Users</h1>
          <p className="crumbs">A user's name, designation, email and phone are printed at the bottom of the quotations they send.</p>
        </div>
        {canAdd && <button className="btn btn-primary" onClick={() => setEdit('new')}>Add a user</button>}
      </header>
      <ErrorBox error={error || actionError} />
      {roles.length === 0 && <p className="notice warn">The list of roles could not be loaded, so users cannot be added or changed right now. Reload the page to try again.</p>}
      <section className="card flush">
        <div className="table-wrap">
          <table>
            <thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Role</th><th>Status</th><th>Added</th><th /></tr></thead>
            <tbody>
              {data?.data.map((u) => (
                <tr key={u.id} className={u.active ? '' : 'faded'}>
                  <td><span className="who-cell"><Avatar name={u.name} size={24} /><span><strong>{u.name}</strong>{u.id === me.id && <span className="muted"> (you)</span>}<div className="muted small">{u.designation}</div></span></span></td>
                  <td>{u.email}</td>
                  <td>{u.phone || '—'}</td>
                  <td><Tag value={u.role}>{roleName(u.role)}</Tag></td>
                  <td>{!u.active ? 'Deactivated' : u.must_change_password ? 'Has a temporary password' : 'Active'}</td>
                  <td>{fmtDate(u.created_at)}</td>
                  <td className="row-actions">
                    {(canManage(u) || u.id === me.id) && <button className="btn btn-sm" onClick={() => setEdit(u)}>Edit</button>}
                    {canManage(u) && u.active && <button className="btn btn-sm" onClick={() => setResetFor(u)}>Reset password</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {edit && <UserModal user={edit === 'new' ? null : edit} isMe={edit?.id === me.id} canManage={edit === 'new' || canManage(edit)} onClose={() => setEdit(null)} onSaved={(r) => { setEdit(null); if (r.temporary_password) setTemp(r); reload() }} />}
      {resetFor && (
        <Modal title={`Reset the password of ${resetFor.name}?`} onClose={() => setResetFor(null)} footer={<><button className="btn" onClick={() => setResetFor(null)}>Cancel</button><button className="btn btn-primary" onClick={reset}>Reset password</button></>}>
          <p>They get a new temporary password and are signed out everywhere.</p>
        </Modal>
      )}
      {temp && <TempPassword data={temp} onClose={() => setTemp(null)} />}
    </>
  )
}

function TempPassword({ data, onClose }) {
  const [copied, setCopied] = useState(false)
  return (
    <Modal title={`Temporary password for ${data.user.name}`} onClose={onClose} footer={<button className="btn btn-primary" onClick={onClose}>I have passed it on</button>}>
      <p className="gap-b">It is shown only this once, and the CRM does not email it. Give it to {data.user.email} yourself. They must choose their own password when they first sign in.</p>
      <div className="secret">
        <code>{data.temporary_password}</code>
        <button className="btn btn-sm" onClick={() => navigator.clipboard.writeText(data.temporary_password).then(() => setCopied(true))}>{copied ? 'Copied' : 'Copy'}</button>
      </div>
    </Modal>
  )
}

// canManage is false only when an admin edits their own row: then just the
// name, designation and phone can change, and role and active are not sent.
function UserModal({ user, isMe, canManage, onClose, onSaved }) {
  const { roles, roleName } = useAuth()
  const options = roles.filter((r) => r.can_assign)
  const [form, setForm] = useState(
    user
      ? { name: user.name, designation: user.designation, phone: user.phone, role: user.role, active: user.active }
      : { email: '', name: '', role: options[0]?.code ?? '', designation: '', phone: '' },
  )
  const [error, setError] = useState(null)
  const f = error?.fields
  const put = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const save = (e) => {
    e.preventDefault()
    setError(null)
    const sendable = canManage ? ['name', 'designation', 'phone', 'role', 'active'] : ['name', 'designation', 'phone']
    const call = user
      ? api('PATCH', `/users/${user.id}`, Object.fromEntries(sendable.filter((k) => form[k] !== user[k]).map((k) => [k, form[k]])))
      : api('POST', '/users', { ...form, email: form.email.trim(), name: form.name.trim() })
    call.then(onSaved).catch(setError)
  }
  return (
    <Modal title={user ? `Edit ${user.name}` : 'Add a user'} onClose={onClose}>
      <form onSubmit={save}>
        {error && !f && <ErrorBox error={error} />}
        {user ? <p className="muted gap-b">{user.email} (an email address cannot be changed)</p> : (
          <Field label="Email *" name="email" fields={f}><input type="email" autoFocus value={form.email} onChange={put('email')} /></Field>
        )}
        <Field label="Name *" name="name" fields={f}><input maxLength={100} value={form.name} onChange={put('name')} /></Field>
        <Field label="Designation" name="designation" fields={f}><input maxLength={100} value={form.designation} onChange={put('designation')} /></Field>
        <Field label="Phone" name="phone" fields={f}><input maxLength={50} value={form.phone} onChange={put('phone')} /></Field>
        {canManage ? (
          <Field label="Role *" name="role" fields={f} hint={options.find((r) => r.code === form.role)?.description}>
            <select value={form.role} onChange={put('role')}>
              {options.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
            </select>
          </Field>
        ) : (
          <p className="muted gap-b">Role: <strong>{roleName(user.role)}</strong>. You cannot change this role.</p>
        )}
        {user && canManage && (
          <label className="check">
            <input type="checkbox" checked={form.active} disabled={isMe} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            Active. Unticking signs the user out at once and keeps their history. Users cannot be deleted.
          </label>
        )}
        <div className="modal-foot inline">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary">{user ? 'Save' : 'Add user'}</button>
        </div>
      </form>
    </Modal>
  )
}
