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

  const loginWithGoogle = async (credential) => {
    const session = await api.loginWithGoogle(credential)
    setUser(session.user)
  }

  const loginDemo = async () => {
    const session = await api.loginDemo()
    setUser(session.user)
  }

  const logout = async () => {
    await api.logout()
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, ready, loginWithGoogle, loginDemo, logout }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
