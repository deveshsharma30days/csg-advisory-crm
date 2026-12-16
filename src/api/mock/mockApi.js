// In-browser mock of the CRM API. Data lives in localStorage so it survives a
// reload. Every method returns a Promise, the same shape a real HTTP API would.
import { DEMO_USERS, LEAD_STATUSES, SERVICES, COUNTRIES, buildSeedLeads } from './seed.js'

const DB_KEY = 'csgcrm.mock.db.v1'
const SESSION_KEY = 'csgcrm.session'

const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))

function loadDb() {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    /* fall through to a fresh copy */
  }
  const db = { leads: buildSeedLeads(), quotes: [] }
  saveDb(db)
  return db
}

function saveDb(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db))
}

function requireSession() {
  const s = readSession()
  if (!s) throw new Error('Not signed in')
  return s
}

function readSession() {
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY))
  } catch {
    return null
  }
}

export const mockApi = {
  isMock: true,

  async login(email, password) {
    await wait(350)
    const user = DEMO_USERS.find(
      (u) => u.email.toLowerCase() === String(email).trim().toLowerCase() && u.password === password,
    )
    if (!user) throw new Error('Wrong email or password')
    const session = {
      token: `mock-${Math.random().toString(36).slice(2)}`,
      user: { id: user.id, name: user.name, email: user.email, role: user.role },
    }
    localStorage.setItem(SESSION_KEY, JSON.stringify(session))
    return session
  },

  async getSession() {
    return readSession()
  },

  async logout() {
    localStorage.removeItem(SESSION_KEY)
  },

  async getMeta() {
    return { statuses: LEAD_STATUSES, services: SERVICES, countries: COUNTRIES }
  },

  async listLeads() {
    requireSession()
    await wait()
    return [...loadDb().leads].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  },

  async getLeadStats() {
    requireSession()
    await wait()
    const { leads, quotes } = loadDb()
    const weekAgo = Date.now() - 7 * 86400000
    return {
      total: leads.length,
      newThisWeek: leads.filter((l) => new Date(l.createdAt).getTime() >= weekAgo).length,
      quotesSent: quotes.length,
      byStatus: LEAD_STATUSES.map((status) => ({
        status,
        count: leads.filter((l) => l.status === status).length,
      })),
    }
  },

  async createLead(input) {
    requireSession()
    await wait()
    const db = loadDb()
    const lead = {
      id: `L-${1000 + db.leads.length + 1}`,
      name: input.name,
      company: input.company || '',
      email: input.email || '',
      phone: input.phone || '',
      country: input.country || '',
      serviceId: input.serviceId || '',
      source: 'Added by executive',
      status: 'New',
      createdAt: new Date().toISOString(),
    }
    db.leads.push(lead)
    saveDb(db)
    return lead
  },

  // Records the quote and moves the lead to "Quote Sent".
  // The mock does NOT email or message anyone.
  async createQuote(input) {
    const { user } = requireSession()
    await wait(300)
    const db = loadDb()
    const quote = {
      ...input,
      id: `Q-${2000 + db.quotes.length + 1}`,
      createdBy: user.name,
      createdAt: new Date().toISOString(),
    }
    db.quotes.push(quote)
    const lead = db.leads.find((l) => l.id === input.leadId)
    if (lead && !['Won', 'Lost'].includes(lead.status)) lead.status = 'Quote Sent'
    saveDb(db)
    return quote
  },

  async listQuotes() {
    requireSession()
    await wait()
    return [...loadDb().quotes].reverse()
  },

  async resetSampleData() {
    localStorage.removeItem(DB_KEY)
    loadDb()
  },
}
