import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { api, getToken, setAuthHandlers, setToken } from '../api/client.js'
import { setStages as keepStages } from '../lib/format.js'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [roles, setRoles] = useState([]) // from GET /roles, in the server's order
  const [stages, setStages] = useState([]) // lead statuses from GET /lead-stages, in the server's order
  const [ready, setReady] = useState(false)
  const lastRefresh = useRef(0)

  const loadRoles = () => api('GET', '/roles').then((r) => setRoles(r.data)).catch(() => setRoles([]))
  const loadStages = () => api('GET', '/lead-stages').then((r) => { keepStages(r.data); setStages(r.data) }).catch(() => { keepStages([]); setStages([]) })
  const signedOut = () => {
    setToken(null)
    setUser(null)
    setRoles([])
    keepStages([])
    setStages([])
  }

  useEffect(() => {
    setAuthHandlers({
      // The session ended (12 hours unused, 7 days, or signed out elsewhere).
      onSignedOut: signedOut,
      onPasswordChange: () => setUser((u) => (u ? { ...u, must_change_password: true } : u)),
      // A call was refused. The user's own role may have changed, so who they
      // are and which roles they may give are loaded again (at most every 5 s).
      onForbidden: () => {
        if (!getToken() || Date.now() - lastRefresh.current < 5000) return
        lastRefresh.current = Date.now()
        api('GET', '/auth/me').then(setUser).catch(() => {})
        loadRoles()
      },
    })
    if (!getToken()) return setReady(true)
    api('GET', '/auth/me')
      .then(async (me) => {
        // The statuses are there before any screen draws.
        if (!me.must_change_password) { loadRoles(); await loadStages() }
        setUser(me)
      })
      .catch(() => {})
      .finally(() => setReady(true))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Save a sign-in result and load what the first screen needs. Used by the
  // password form and by signing in with a code: both return the same body.
  const acceptSession = async (res) => {
    setToken(res.token)
    if (!res.user.must_change_password) { loadRoles(); await loadStages() }
    setUser(res.user)
  }

  const role = user?.role
  const value = {
    user,
    ready,
    roles,
    stages,
    isAdmin: role === 'admin' || role === 'super_admin',
    isSuperAdmin: role === 'super_admin',
    // The name the server gives a role. Its code is shown if the list is not there.
    roleName: (code) => roles.find((r) => r.code === code)?.name ?? code,
    acceptSession,
    async login(email, password) {
      await acceptSession(await api('POST', '/auth/login', { email, password }))
    },
    async changePassword(current_password, new_password) {
      await api('POST', '/auth/change-password', { current_password, new_password })
      await loadStages()
      setUser((u) => ({ ...u, must_change_password: false }))
      loadRoles()
    },
    async logout() {
      await api('POST', '/auth/logout').catch(() => {})
      signedOut()
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
