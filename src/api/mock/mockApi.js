// In-browser mock of the CRM API. Data lives in localStorage so it survives a
// reload. Every method returns a Promise, the same shape a real HTTP API would.
import { DEMO_USER, ALLOWED_EMAILS, LEAD_STATUSES, SERVICES, COUNTRIES, buildSeed, newChecklist } from './seed.js'

const DB_KEY = 'csgcrm.mock.db.v2'
const SESSION_KEY = 'csgcrm.session'

const wait = (ms = 200) => new Promise((r) => setTimeout(r, ms))

function loadDb() {
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) return JSON.parse(raw)
  } catch {
    /* fall through to a fresh copy */
  }
  const db = buildSeed()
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

function startSession(user) {
  const session = { token: `mock-${Math.random().toString(36).slice(2)}`, user }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session))
  return session
}

function log(lead, user, text) {
  lead.activity = [{ at: new Date().toISOString(), by: user.name, text }, ...(lead.activity || [])]
}

// Loads a lead, applies fn, saves, and returns the fresh lead with its quotes.
async function change(id, fn) {
  const { user } = requireSession()
  await wait(150)
  const db = loadDb()
  const lead = db.leads.find((l) => l.id === id)
  if (!lead) throw new Error('Lead not found')
  fn(lead, user)
  saveDb(db)
  return { ...lead, quotes: db.quotes.filter((q) => q.leadId === id).reverse() }
}

export const mockApi = {
  isMock: true,

  // Takes the ID token Google hands the browser. The mock only DECODES it; it
  // cannot verify Google's signature. A real backend must verify the token
  // before trusting it.
  async loginWithGoogle(credential) {
    await wait(200)
    let claims
    try {
      const b64 = credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
      claims = JSON.parse(decodeURIComponent(escape(atob(b64))))
    } catch {
      throw new Error('Could not read the Google sign-in response')
    }
    const email = String(claims.email || '').toLowerCase()
    if (!email || claims.email_verified === false) throw new Error('Google did not confirm this email address')
    if (ALLOWED_EMAILS.length && !ALLOWED_EMAILS.includes(email)) {
      throw new Error(`${email} is not on the list of CRM users`)
    }
    return startSession({ id: claims.sub, name: claims.name || email, email, role: 'Executive' })
  },

  // Local demo only, offered when no Google client ID is configured.
  async loginDemo() {
    await wait(200)
    return startSession(DEMO_USER)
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
      owner: requireSession().user.name,
      message: input.message || '',
      createdAt: new Date().toISOString(),
      docs: newChecklist(input.serviceId),
      activity: [{ at: new Date().toISOString(), by: requireSession().user.name, text: 'Lead added by executive.' }],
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
    if (lead) {
      if (!['Won', 'Lost'].includes(lead.status)) lead.status = 'Quote Sent'
      log(lead, user, `Quote ${quote.id} saved for ${quote.currency} ${Number(quote.total).toLocaleString('en-US')}.`)
    }
    saveDb(db)
    return quote
  },

  // One lead with its documents, activity history and quotes.
  async getLead(id) {
    requireSession()
    await wait()
    const db = loadDb()
    const lead = db.leads.find((l) => l.id === id)
    if (!lead) throw new Error('Lead not found')
    return { ...lead, quotes: db.quotes.filter((q) => q.leadId === id).reverse() }
  },

  async updateLeadStatus(id, status) {
    return change(id, (lead, user) => {
      if (!LEAD_STATUSES.includes(status) || lead.status === status) return
      log(lead, user, `Status changed from ${lead.status} to ${status}.`)
      lead.status = status
    })
  },

  async addLeadNote(id, text) {
    return change(id, (lead, user) => log(lead, user, text.trim()))
  },

  // Marks a checklist document Pending / Received / Verified. The mock keeps
  // only the file NAME; the file itself is not uploaded or stored anywhere.
  async setLeadDocument(id, docId, patch) {
    return change(id, (lead, user) => {
      const doc = lead.docs.find((d) => d.id === docId)
      if (!doc) throw new Error('Document not found')
      if (patch.status === 'Pending') Object.assign(doc, { status: 'Pending', fileName: '', receivedAt: '', sample: false })
      else {
        Object.assign(doc, { status: patch.status, sample: patch.fileName ? false : doc.sample })
        if (patch.fileName) doc.fileName = patch.fileName
        if (!doc.receivedAt) doc.receivedAt = new Date().toISOString()
      }
      log(lead, user, `${doc.name}: marked ${doc.status.toLowerCase()}.`)
    })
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
