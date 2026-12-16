// Skeleton for a real backend. NOT wired to anything yet: the endpoint paths
// below are placeholders to be matched to the real API once it exists.
// It must expose the same methods as src/api/mock/mockApi.js.
const BASE = import.meta.env.VITE_API_BASE_URL || ''
const SESSION_KEY = 'csgcrm.session'

const readSession = () => {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY))
  } catch {
    return null
  }
}

async function call(path, { method = 'GET', body } = {}) {
  const session = readSession()
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(session?.token ? { Authorization: `Bearer ${session.token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  })
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || `Request failed (${res.status})`)
  return res.status === 204 ? null : res.json()
}

export const httpApi = {
  isMock: false,
  async login(email, password) {
    const session = await call('/auth/login', { method: 'POST', body: { email, password } })
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    return session
  },
  async getSession() {
    return readSession()
  },
  async logout() {
    localStorage.removeItem(SESSION_KEY)
  },
  getMeta: () => call('/meta'),
  listLeads: () => call('/leads'),
  getLeadStats: () => call('/leads/stats'),
  createLead: (input) => call('/leads', { method: 'POST', body: input }),
  createQuote: (input) => call('/quotes', { method: 'POST', body: input }),
  listQuotes: () => call('/quotes'),
}
