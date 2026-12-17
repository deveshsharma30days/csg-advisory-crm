import { createContext, useContext, useEffect, useState } from 'react'
import { api, getToken, setAuthHandlers, setToken } from '../api/client.js'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    setAuthHandlers({
      // The session ended (12 hours unused, 7 days, or signed out elsewhere).
      onSignedOut: () => {
        setToken(null)
        setUser(null)
      },
      onPasswordChange: () => setUser((u) => (u ? { ...u, must_change_password: true } : u)),
    })
    if (!getToken()) return setReady(true)
    api('GET', '/auth/me')
      .then(setUser)
      .catch(() => {})
      .finally(() => setReady(true))
  }, [])

  const value = {
    user,
    ready,
    isAdmin: user?.role === 'admin',
    async login(email, password) {
      const res = await api('POST', '/auth/login', { email, password })
      setToken(res.token)
      setUser(res.user)
    },
    async changePassword(current_password, new_password) {
      await api('POST', '/auth/change-password', { current_password, new_password })
      setUser((u) => ({ ...u, must_change_password: false }))
    },
    async logout() {
      await api('POST', '/auth/logout').catch(() => {})
      setToken(null)
      setUser(null)
    },
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
