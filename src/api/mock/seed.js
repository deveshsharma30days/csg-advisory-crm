// SAMPLE DATA ONLY. Everything in this file is made up for local development.
// No real CSG Advisory leads, customers, prices or staff are in here.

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

const rows = [
  // name, company, country, service, source, status, daysAgo
  ['Sample Lead 01', 'Alpha Trading (sample)', 'Singapore', 's1', 'Website form', 'New', 0],
  ['Sample Lead 02', 'Beta Foods (sample)', 'Dubai', 's4', 'WhatsApp', 'New', 1],
  ['Sample Lead 03', 'Gamma Tech (sample)', 'Hong Kong', 's1', 'Website form', 'New', 1],
  ['Sample Lead 04', 'Delta Exports (sample)', 'India', 's2', 'Book a call', 'New', 2],
  ['Sample Lead 05', 'Epsilon Labs (sample)', 'United Kingdom', 's1', 'Email', 'New', 3],
  ['Sample Lead 06', 'Zeta Logistics (sample)', 'Dubai', 's5', 'WhatsApp', 'Contacted', 3],
  ['Sample Lead 07', 'Eta Wellness (sample)', 'Singapore', 's3', 'Website form', 'Contacted', 4],
  ['Sample Lead 08', 'Theta Media (sample)', 'Malaysia', 's1', 'Referral', 'Contacted', 5],
  ['Sample Lead 09', 'Iota Apparel (sample)', 'Vietnam', 's1', 'Website form', 'Contacted', 6],
  ['Sample Lead 10', 'Kappa Software (sample)', 'Germany', 's6', 'Email', 'Contacted', 8],
  ['Sample Lead 11', 'Lambda Retail (sample)', 'Dubai', 's4', 'Book a call', 'Qualified', 8],
  ['Sample Lead 12', 'Mu Ventures (sample)', 'British Virgin Islands', 's1', 'Referral', 'Qualified', 9],
  ['Sample Lead 13', 'Nu Pharma (sample)', 'Singapore', 's2', 'Website form', 'Qualified', 11],
  ['Sample Lead 14', 'Xi Robotics (sample)', 'Hong Kong', 's1', 'WhatsApp', 'Qualified', 12],
  ['Sample Lead 15', 'Omicron Travel (sample)', 'Thailand', 's1', 'Website form', 'Quote Sent', 13],
  ['Sample Lead 16', 'Pi Consulting (sample)', 'Dubai', 's5', 'Email', 'Quote Sent', 15],
  ['Sample Lead 17', 'Rho Energy (sample)', 'Australia', 's1', 'Book a call', 'Quote Sent', 16],
  ['Sample Lead 18', 'Sigma Studios (sample)', 'Spain', 's3', 'Website form', 'Won', 18],
  ['Sample Lead 19', 'Tau Finance (sample)', 'Singapore', 's1', 'Referral', 'Won', 21],
  ['Sample Lead 20', 'Upsilon Agro (sample)', 'Indonesia', 's1', 'WhatsApp', 'Won', 24],
  ['Sample Lead 21', 'Phi Designs (sample)', 'Sri Lanka', 's2', 'Website form', 'Lost', 25],
  ['Sample Lead 22', 'Chi Motors (sample)', 'India', 's6', 'Email', 'Lost', 27],
  ['Sample Lead 23', 'Psi Education (sample)', 'United Kingdom', 's1', 'Website form', 'Contacted', 2],
  ['Sample Lead 24', 'Omega Holdings (sample)', 'Dubai', 's4', 'Referral', 'New', 0],
]

export function buildSeedLeads() {
  const now = Date.now()
  return rows.map(([name, company, country, serviceId, source, status, daysAgo], i) => {
    const n = String(i + 1).padStart(2, '0')
    return {
      id: `L-${1000 + i + 1}`,
      name,
      company,
      email: `lead${n}@example.com`,
      phone: `+00 000 0000 0${n}`,
      country,
      serviceId,
      source,
      status,
      createdAt: new Date(now - daysAgo * 86400000 - i * 3600000).toISOString(),
    }
  })
}
