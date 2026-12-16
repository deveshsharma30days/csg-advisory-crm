import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../api/index.js'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    api.getSession().then((s) => {
      setUser(s?.user ?? null)
      setReady(true)
    })
  }, [])

  const login = async (email, password) => {
    const session = await api.login(email, password)
    setUser(session.user)
  }

  const logout = async () => {
    await api.logout()
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, ready, login, logout }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
