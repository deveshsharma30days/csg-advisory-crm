// SAMPLE DATA ONLY. Everything in this file is made up for local development.
// No real CSG Advisory leads, customers, prices or staff are in here. The
// people and companies below are invented; any match with a real one is chance.

// Local demo user, used only by the "Continue as demo executive" button that
// appears when no Google client ID is configured. Not a real account.
export const DEMO_USER = {
  id: 'u1',
  name: 'Demo Executive',
  email: 'executive.demo@example.com',
  role: 'Executive',
}

// Google accounts allowed to sign in while on the mock API. Put the executives'
// Google email addresses here in lower case. An empty list lets ANY Google
// account in, which is only acceptable for local testing.
export const ALLOWED_EMAILS = []

// Assumed statuses, to be confirmed with CSG Advisory.
export const LEAD_STATUSES = ['New', 'Contacted', 'Qualified', 'Quote Sent', 'Won', 'Lost']

// Assumed services and placeholder prices (USD), to be replaced with the real price list.
export const SERVICES = [
  { id: 's1', name: 'Company Registration', price: 1500 },
  { id: 's2', name: 'Bank Account Opening', price: 800 },
  { id: 's3', name: 'Company Secretarial (1 year)', price: 600 },
  { id: 's4', name: 'UAE Free Zone Setup', price: 3200 },
  { id: 's5', name: 'UAE Immigration / Visa', price: 1100 },
  { id: 's6', name: 'IT Consultancy', price: 900 },
]

export const COUNTRIES = [
  'Australia', 'British Virgin Islands', 'Dubai', 'Germany', 'Hong Kong', 'India', 'Indonesia',
  'Malaysia', 'Singapore', 'Spain', 'Sri Lanka', 'Thailand', 'United Kingdom', 'Vietnam',
]

// Assumed document checklist per service, to be confirmed with CSG Advisory.
export const DOC_CHECKLISTS = {
  s1: ['Passport copy of each director', 'Proof of residential address', 'Proposed company names', 'Business activity description', 'Shareholding structure'],
  s2: ['Passport copy of signatories', 'Certificate of incorporation', 'Business plan', 'Bank statements (last 6 months)', 'Proof of business address'],
  s3: ['Certificate of incorporation', 'Register of directors', 'Last annual return'],
  s4: ['Passport copy', 'Passport-size photo', 'Proposed trade names', 'Business activity list', 'NOC from current sponsor'],
  s5: ['Passport copy', 'Passport-size photo', 'Entry stamp or current visa page', 'Trade licence copy', 'Medical fitness result'],
  s6: ['Requirements brief', 'Current system overview', 'Signed NDA'],
}
const DEFAULT_CHECKLIST = ['Passport copy', 'Proof of address']

export const OWNERS = ['Demo Executive', 'Sample Executive A', 'Sample Executive B']

const rows = [
  // name, company, country, service, source, status, daysAgo, what they asked for
  ['Arjun Mehta', 'Meridian Spice Trading Pte Ltd', 'Singapore', 's1', 'Website form', 'New', 0, 'Wants to set up a Singapore company to import spices from India. Two directors, one of them resident.'],
  ['Layla Haddad', 'Desert Bloom Foods LLC', 'Dubai', 's4', 'WhatsApp', 'New', 1, 'Asking for the cost of a free zone licence for packaged food trading, with two visas.'],
  ['Kelvin Chau', 'Harbourline Technologies Ltd', 'Hong Kong', 's1', 'Website form', 'New', 1, 'Software start-up, single founder. Needs a Hong Kong company and a registered address.'],
  ['Priya Nair', 'Coastline Exports Pvt Ltd', 'India', 's2', 'Book a call', 'New', 2, 'Existing exporter, needs a multi-currency business account. Booked a call for this week.'],
  ['Oliver Bennett', 'Northfield Labs Ltd', 'United Kingdom', 's1', 'Email', 'New', 3, 'Wants a UK limited company for a testing laboratory. Asked about timelines.'],
  ['Omar Farouk', 'Falcon Route Logistics FZE', 'Dubai', 's5', 'WhatsApp', 'Contacted', 3, 'Needs investor visa plus three employee visas for a logistics firm.'],
  ['Mei Ling Tan', 'Lotus Wellness Studio Pte Ltd', 'Singapore', 's3', 'Website form', 'Contacted', 4, 'Current secretary is leaving. Wants us to take over annual filings.'],
  ['Farid Rahman', 'Brightwave Media Sdn Bhd', 'Malaysia', 's1', 'Referral', 'Contacted', 5, 'Referred by an existing client. Setting up a digital media agency.'],
  ['Linh Pham', 'Saigon Thread Apparel Co', 'Vietnam', 's1', 'Website form', 'Contacted', 6, 'Garment maker wants a foreign-owned company in Vietnam. Unsure about capital rules.'],
  ['Jonas Keller', 'Kernwerk Software GmbH', 'Germany', 's6', 'Email', 'Contacted', 8, 'Wants help choosing accounting and payroll software for a 12-person team.'],
  ['Sara Al Mansoori', 'Pearl Avenue Retail LLC', 'Dubai', 's4', 'Book a call', 'Qualified', 8, 'Opening a fashion retail outlet. Budget agreed on the call, needs licence and office space.'],
  ['Daniel Okafor', 'Bluewater Ventures Ltd', 'British Virgin Islands', 's1', 'Referral', 'Qualified', 9, 'Holding company for two operating businesses. Shareholders are in three countries.'],
  ['Rachel Lim', 'Evercare Pharma Pte Ltd', 'Singapore', 's2', 'Website form', 'Qualified', 11, 'Company already registered. Needs a corporate account that supports USD and EUR.'],
  ['Marcus Wong', 'Pivot Robotics Ltd', 'Hong Kong', 's1', 'WhatsApp', 'Qualified', 12, 'Hardware start-up with two founders and an investor. Wants to incorporate this month.'],
  ['Anan Srisai', 'Golden Lotus Travel Co Ltd', 'Thailand', 's1', 'Website form', 'Quote Sent', 13, 'Tour operator, needs a Thai company with a foreign shareholder.'],
  ['Hassan Qureshi', 'Summit Bridge Consulting FZ-LLC', 'Dubai', 's5', 'Email', 'Quote Sent', 15, 'Partner visa and two employee visas for a consulting firm.'],
  ['Emily Carter', 'Southern Cross Energy Pty Ltd', 'Australia', 's1', 'Book a call', 'Quote Sent', 16, 'Solar installer expanding from New Zealand. Needs an Australian company and a local director.'],
  ['Lucia Navarro', 'Estudio Mar Azul SL', 'Spain', 's3', 'Website form', 'Won', 18, 'Design studio needs yearly secretarial and filing support.'],
  ['Vikram Iyer', 'Keystone Capital Partners Pte Ltd', 'Singapore', 's1', 'Referral', 'Won', 21, 'Investment advisory firm. Incorporation with nominee director.'],
  ['Budi Santoso', 'Nusantara Agro Exports PT', 'Indonesia', 's1', 'WhatsApp', 'Won', 24, 'Coffee and cocoa exporter setting up a foreign-investment company.'],
  ['Nimal Perera', 'Cinnamon Leaf Designs (Pvt) Ltd', 'Sri Lanka', 's2', 'Website form', 'Lost', 25, 'Wanted a business account. Went with their existing bank.'],
  ['Rohit Bansal', 'Torque Auto Components Pvt Ltd', 'India', 's6', 'Email', 'Lost', 27, 'Asked about ERP selection. Budget was not approved.'],
  ['Hannah Clarke', 'Bright Path Tutors Ltd', 'United Kingdom', 's1', 'Website form', 'Contacted', 2, 'Online tutoring business. Needs a UK company and VAT advice.'],
  ['Khalid Al Suwaidi', 'Crescent Peak Holdings Ltd', 'Dubai', 's4', 'Referral', 'New', 0, 'Family holding company. Wants a free zone entity to hold property and shares.'],
]

const STEPS = ['New', 'Contacted', 'Qualified', 'Quote Sent', 'Won']
// How many checklist documents have come in at each stage (sample only).
const DOCS_IN = { New: 0, Contacted: 1, Qualified: 3, 'Quote Sent': 4, Won: 99, Lost: 1 }
const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function newChecklist(serviceId) {
  return (DOC_CHECKLISTS[serviceId] || DEFAULT_CHECKLIST).map((name, i) => ({
    id: `d${i + 1}`,
    name,
    status: 'Pending',
    fileName: '',
    receivedAt: '',
  }))
}

// Builds the sample leads with documents, activity history and quotes that
// match each lead's status, so the lead page has something realistic to show.
export function buildSeed() {
  const now = Date.now()
  const day = 86400000
  const quotes = []
  const leads = rows.map(([name, company, country, serviceId, source, status, daysAgo, message], i) => {
    const n = String(i + 1).padStart(2, '0')
    const id = `L-${1000 + i + 1}`
    const created = now - daysAgo * day - i * 3600000
    const service = SERVICES.find((s) => s.id === serviceId)
    const owner = OWNERS[i % OWNERS.length]
    const reached = status === 'Lost' ? 1 : STEPS.indexOf(status)
    // Spread the later steps between the day the lead came in and today.
    const at = (step) => new Date(created + ((now - created) * step) / (reached + 1.5)).toISOString()

    const docs = newChecklist(serviceId).map((d, k) => {
      if (k >= DOCS_IN[status]) return d
      return {
        ...d,
        status: status === 'Won' || k < DOCS_IN[status] - 1 ? 'Verified' : 'Received',
        fileName: `${slug(d.name)}.pdf`,
        receivedAt: at(1 + k * 0.3),
        sample: true,
      }
    })

    const activity = [{ at: new Date(created).toISOString(), by: 'System', text: `Lead received from ${source}.` }]
    if (reached >= 1) {
      activity.push({ at: at(1), by: owner, text: 'Called the client and confirmed the requirement. Sent the document checklist.' })
    }
    if (reached >= 2 && status !== 'Lost') {
      activity.push({ at: at(2), by: owner, text: 'Requirement and budget confirmed. Marked as qualified.' })
    }
    if (reached >= 3) {
      const quote = {
        id: `Q-${2000 + quotes.length + 1}`,
        leadId: id,
        leadName: name,
        items: [{ description: service.name, qty: 1, price: service.price }],
        currency: 'USD',
        total: service.price,
        validUntil: new Date(created + 30 * day).toISOString().slice(0, 10),
        notes: '',
        createdBy: owner,
        createdAt: at(3),
      }
      quotes.push(quote)
      activity.push({ at: at(3), by: owner, text: `Quote ${quote.id} sent for USD ${service.price.toLocaleString('en-US')}.` })
    }
    if (status === 'Won') activity.push({ at: at(4), by: owner, text: 'Client accepted the quote and paid the advance. Marked as won.' })
    if (status === 'Lost') activity.push({ at: at(2), by: owner, text: 'Client decided not to go ahead. Marked as lost.' })

    return {
      id,
      name,
      company,
      email: `${slug(name).replace(/-/g, '.')}@example.com`,
      phone: `+00 000 0000 0${n}`,
      country,
      serviceId,
      source,
      status,
      owner,
      message,
      createdAt: new Date(created).toISOString(),
      docs,
      activity: activity.reverse(),
    }
  })
  return { leads, quotes }
}
