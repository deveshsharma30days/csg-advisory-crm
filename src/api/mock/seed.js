// SAMPLE DATA ONLY, used when VITE_API_MODE is not "http".
// Everything here is invented for demos and development: the users, the
// companies, the people, the CIN numbers, the prices and the bank details.
// Any match with a real person or company is chance.

// Demo sign-ins for the in-browser mock. They open nothing real.
export const DEMO_USERS = [
  { email: 'superadmin.demo@example.com', password: 'demo-super-admin-password', name: 'Demo Super Admin', role: 'super_admin', designation: 'Managing Director', phone: '+91 00000 00000' },
  { email: 'admin.demo@example.com', password: 'demo-admin-password', name: 'Demo Admin', role: 'admin', designation: 'Director', phone: '+91 00000 00001' },
  { email: 'agent.demo@example.com', password: 'demo-agent-password', name: 'Demo Agent', role: 'agent', designation: 'Compliance Manager', phone: '+91 00000 00002' },
  { email: 'agent2.demo@example.com', password: 'demo-agent-two-password', name: 'Demo Agent Two', role: 'agent', designation: 'Compliance Executive', phone: '+91 00000 00003' },
]

const uid = () => crypto.randomUUID()
const day = 86400000

const section = (heading = '', points = [], text = '') => ({ heading, text, points })

function defaultContent(type) {
  const llp = type === 'llp'
  const price = { private_limited: 1500000, opc: 1850000, llp: 1450000 }[type]
  return {
    recipient_company: '',
    recipient_name: '',
    recipient_email: '',
    issued_on: null,
    valid_until: null,
    period: '',
    title: 'Compliance Framework for {period}',
    introduction:
      'We extend our best wishes on the incorporation of **{company}**. Below is the compliance framework we propose for {period}.',
    info_box: llp
      ? section('Good to know', [], 'An LLP must file Form 8 and Form 11 every year, even with no business activity.')
      : section(),
    next_steps: section('Immediate Next Steps', [
      llp ? 'Filing of the **LLP agreement** within 30 days.' : 'Appointment of the first **statutory auditor** within 30 days.',
      'Opening of the **bank account** and deposit of the capital.',
      'Registration for **GST**, if applicable.',
    ]),
    scope: {
      heading: 'Annual Mandatory Compliances – {period}',
      sections: [
        { heading: 'GST Filings (next 12 months)', points: ['GST advisory & facilitation', 'Monthly / quarterly returns'] },
        { heading: llp ? 'LLP Filings' : 'MCA Filings', points: llp ? ['Form 11', 'Form 8', 'DIR-3 KYC'] : ['AOC-4', 'MGT-7', 'DIR-3 KYC', 'ADT-1'] },
        { heading: 'Income Tax', points: ['Income tax return', 'TDS returns, where applicable'] },
      ],
    },
    add_ons: section('Add-On Services', ['Complimentary GST', 'Complimentary MSME'], 'Additional Services'),
    highlights: section('Key Highlights', ['Structured Compliance Calendar access.', 'A dedicated compliance manager.']),
    facts: [
      { label: 'Compliance Period', value: '12 Months' },
      { label: 'Turnover Assumption', value: 'Up to ₹20 lakh' },
      { label: 'B2B Transactions', value: 'Up to 200/pm' },
    ],
    fees_heading: 'Professional Fee Structure',
    package_label: 'Annual Mandatory Compliance Package',
    show_breakup: false,
    currency: 'INR',
    items: [{ description: 'Annual Mandatory Compliance Package', quantity: 1, unit_price: price }],
    discount: 0,
    tax_mode: 'gst',
    tax_bps: 1800,
    important_note: section('Important Note:', ['Government fees are excluded from the above quote.']),
    why_us: {
      heading: 'Why CSG Advisory?',
      text: 'One team for incorporation, compliance and tax, with a named manager for your company.',
      tags_heading: 'We handle',
      tags: ['Incorporation', 'MCA filings', 'GST', 'Income tax'],
    },
    resource: {
      heading: 'India Compliance Calendar',
      text: 'You can view the full compliance calendar on our website.',
      link_text: 'View Compliance Calendar →',
      link_url: 'https://csgadvisory.com/',
    },
    closing: 'We look forward to partnering with you on your compliance journey.',
  }
}

const companies = [
  // company, entity_type, state, city, sector, contacts, stage, source, days ago
  ['Meridian Spice Trading Private Limited', 'private_limited', 'Kerala', 'Kochi', 'Food & Beverages', ['Arjun Mehta', 'Kavya Mehta'], 'new', 'excel', 0],
  ['Harbourline Technologies Private Limited', 'private_limited', 'Karnataka', 'Bengaluru', 'Information Technology', ['Kelvin Dsouza'], 'new', 'excel', 0],
  ['Coastline Exports LLP', 'llp', 'Gujarat', 'Surat', 'Textiles', ['Priya Nair', 'Ravi Nair'], 'ringing', 'excel', 1],
  ['Northfield Labs (OPC) Private Limited', 'opc', 'Maharashtra', 'Pune', 'Healthcare', ['Oliver Fernandes'], 'new', 'whatsapp', 1],
  ['Crescent Peak Holdings Private Limited', 'private_limited', 'Delhi', 'New Delhi', 'Financial Services', ['Khalid Ansari'], 'ringing', 'referral', 2],
  ['Lotus Wellness Studio LLP', 'llp', 'Tamil Nadu', 'Chennai', 'Wellness', ['Meena Raman'], 'new', 'phone', 2],
  ['Falcon Route Logistics Private Limited', 'private_limited', 'Haryana', 'Gurugram', 'Logistics', ['Omar Siddiqui', 'Tara Siddiqui'], 'contacted', 'excel', 3],
  ['Brightwave Media Private Limited', 'private_limited', 'Maharashtra', 'Mumbai', 'Media', ['Farid Khan'], 'contacted', 'referral', 4],
  ['Saffron Thread Apparel LLP', 'llp', 'Rajasthan', 'Jaipur', 'Textiles', ['Lata Purohit'], 'contacted', 'excel', 5],
  ['Kernel Works Software Private Limited', 'private_limited', 'Telangana', 'Hyderabad', 'Information Technology', ['Jonas Reddy'], 'contacted', 'email', 6],
  ['Bright Path Tutors (OPC) Private Limited', 'opc', 'Uttar Pradesh', 'Noida', 'Education', ['Hannah Clarke'], 'contacted', 'event', 7],
  ['Pearl Avenue Retail Private Limited', 'private_limited', 'Delhi', 'New Delhi', 'Retail', ['Sara Malhotra'], 'qualified', 'phone', 8],
  ['Bluewater Ventures LLP', 'llp', 'Goa', 'Panaji', 'Hospitality', ['Daniel Pinto', 'Anita Pinto'], 'qualified', 'referral', 9],
  ['Evercare Pharma Private Limited', 'private_limited', 'Gujarat', 'Ahmedabad', 'Pharmaceuticals', ['Rachel Shah'], 'qualified', 'excel', 11],
  ['Pivot Robotics Private Limited', 'private_limited', 'Karnataka', 'Bengaluru', 'Manufacturing', ['Marcus Rao', 'Isha Rao'], 'qualified', 'whatsapp', 12],
  ['Golden Lotus Travel Private Limited', 'private_limited', 'Kerala', 'Thiruvananthapuram', 'Travel', ['Anand Pillai'], 'quoted', 'excel', 13],
  ['Summit Bridge Consulting LLP', 'llp', 'Maharashtra', 'Mumbai', 'Consulting', ['Hassan Qureshi'], 'quoted', 'email', 15],
  ['Southern Cross Energy Private Limited', 'private_limited', 'Tamil Nadu', 'Coimbatore', 'Energy', ['Emily Thomas'], 'quoted', 'phone', 16],
  ['Mar Azul Design Studio (OPC) Private Limited', 'opc', 'Goa', 'Margao', 'Design', ['Lucia Gomes'], 'won', 'excel', 18],
  ['Keystone Capital Advisors Private Limited', 'private_limited', 'Delhi', 'New Delhi', 'Financial Services', ['Vikram Iyer'], 'won', 'referral', 21],
  ['Nusantara Agro Exports Private Limited', 'private_limited', 'West Bengal', 'Kolkata', 'Agriculture', ['Bimal Sen'], 'won', 'whatsapp', 24],
  ['Cinnamon Leaf Designs LLP', 'llp', 'Karnataka', 'Mysuru', 'Design', ['Nimal Shetty'], 'lost', 'excel', 25],
  ['Torque Auto Components Private Limited', 'private_limited', 'Punjab', 'Ludhiana', 'Manufacturing', ['Rohit Bansal'], 'lost', 'email', 27],
  ['Desert Bloom Foods Private Limited', 'private_limited', 'Rajasthan', 'Jodhpur', 'Food & Beverages', ['Layla Hussain'], 'contacted', 'excel', 2],
]

const slug = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.|\.$/g, '')

export function buildSeed() {
  const now = Date.now()
  const iso = (ms) => new Date(ms).toISOString()
  const users = DEMO_USERS.map((u, i) => ({
    id: uid(), email: u.email, name: u.name, designation: u.designation, phone: u.phone, role: u.role,
    active: true, must_change_password: false, created_at: iso(now - (60 - i) * day), password: u.password,
  }))
  const [, admin, agent] = users
  const importId = uid()
  const db = {
    users, sessions: {}, leads: [], notes: [], tasks: [], timeline: [], quotations: [], emails: [], replies: [], escalations: [], outsourcing: [], docRequests: [], portalSessions: {},
    imports: [{
      id: importId, filename: 'sample-leads.xlsx', total_rows: 16, leads_created: 12, leads_skipped: 0, contacts_created: 16,
      problems: [], created_by: admin.id, created_at: iso(now - 27 * day),
    }],
    types: ['private_limited', 'opc', 'llp'].map((code) => ({
      code, name: { private_limited: 'Private Limited', opc: 'One Person Company', llp: 'LLP' }[code],
      content: defaultContent(code), updated_at: iso(now - 30 * day),
    })),
    settings: {
      reminder_days: 3,
      company_name: 'Sample Company Private Limited', cin: 'U00000XX0000XXX000000',
      address: '1 Sample Street,\nSample City 000000', website: 'www.example.com',
      signature_company: 'Sample Consultancies', email: 'info@example.com', phone: '+91 00000 00000',
      payment_note: 'Kindly initiate the payment to the account below.',
      bank_details: '**Beneficiary Name:** Sample Company\n**Account Number:** 0000000000\n**IFSC:** XXXX0000000',
      payment_follow_up: 'Once the payment is completed, please share the confirmation with us.',
      updated_at: iso(now - 30 * day),
    },
    nextRef: 1, nextQuote: 1001,
  }
  const log = (lead_id, at, actor, kind, data) =>
    db.timeline.push({ id: uid(), lead_id, kind, actor_id: actor.id, data, created_at: iso(at) })

  companies.forEach(([company, entity_type, state, city, sector, people, stage, source, daysAgo], i) => {
    const created = now - daysAgo * day - i * 3600000
    const owner = i % 3 === 0 ? admin : agent
    const assigned = stage === 'new' && i % 2 === 0 ? null : owner
    const lead = {
      id: uid(), reference: db.nextRef++, company, entity_type,
      entity_id: `${entity_type === 'llp' ? 'AAA-' : 'U00000XX2026PTC'}${String(1000 + i)}`,
      // spread out, so the Due dates page has companies due soon, late and far off
      incorporated_on: iso(now - [172, 158, 20, 191, 165, 60, 240, 12][i % 8] * day - i * day / 4).slice(0, 10), email: '', state, district: '', city,
      registered_address: '', roc: '', nic_code: '', industry: '', sector,
      paid_up_capital: (1 + (i % 5)) * 10000000, authorized_capital: null, profile_url: '',
      contacts: people.map((name, k) => ({ id: uid(), name, email: `${slug(name)}@example.com`, phone: `+91 00000 0${String(1000 + i * 2 + k)}` })),
      source, import_id: source === 'excel' ? importId : null, stage, lost_reason: stage === 'lost' ? 'Chose another firm' : '',
      assigned_to: assigned ? assigned.id : null, created_at: iso(created), updated_at: iso(created),
    }
    db.leads.push(lead)
    const span = now - created
    const at = (f) => created + span * f
    log(lead.id, created, admin, 'lead_created', { source, ...(lead.import_id ? { import_id: importId } : {}) })
    if (assigned) log(lead.id, at(0.1), admin, 'lead_assigned', { from: null, to: assigned.name })
    // A few escalations, so the pages have something to show.
    if (i === 3 || i === 7 || i === 12) {
      const raiser = i === 7 ? agent : admin
      const done = i === 12
      const e = {
        id: uid(), lead_id: lead.id, reason: ['Client has waited a week for a call back.', 'Director asked twice for the fee break-up and has not received it.', 'Documents were promised by Monday and are still pending.'][i % 3],
        raised_by: raiser.id, created_at: iso(at(0.7)), resolution: done ? 'Called the client and sent the documents.' : '',
        resolved_by: done ? agent.id : null, resolved_at: done ? iso(at(0.9)) : null,
      }
      db.escalations.push(e)
      log(lead.id, at(0.7), raiser, 'escalation_raised', { escalation_id: e.id, assignee: assigned ? assigned.name : null })
      if (done) log(lead.id, at(0.9), agent, 'escalation_resolved', { escalation_id: e.id, assignee: assigned ? assigned.name : null })
    }
    if (stage === 'new') return
    if (stage === 'ringing') {
      const n = { id: uid(), lead_id: lead.id, author_id: owner.id, body: 'Called twice, the phone rang but nobody picked up. Follow up tomorrow before noon.', created_at: iso(at(0.5)) }
      db.notes.push(n)
      log(lead.id, at(0.5), owner, 'stage_changed', { from: 'new', to: 'ringing' })
      log(lead.id, at(0.5), owner, 'note_added', { note_id: n.id, body: n.body })
      return
    }
    const note = { id: uid(), lead_id: lead.id, author_id: owner.id, body: 'Called the director. Explained the yearly compliances and asked for a convenient time to send the quotation.', created_at: iso(at(0.25)) }
    db.notes.push(note)
    log(lead.id, at(0.25), owner, 'note_added', { note_id: note.id, body: note.body })
    log(lead.id, at(0.26), owner, 'stage_changed', { from: 'new', to: 'contacted' })
    if (stage === 'contacted' || stage === 'qualified') {
      const task = { id: uid(), lead_id: lead.id, title: stage === 'contacted' ? 'Call back' : 'Send quotation', due_at: iso(now + ((i % 5) - 1) * day), assigned_to: owner.id, completed_at: null, created_at: iso(at(0.3)) }
      db.tasks.push(task)
      log(lead.id, at(0.3), owner, 'task_created', { task_id: task.id, title: task.title, due_at: task.due_at, assignee: owner.name })
    }
    if (stage === 'contacted') return
    if (stage === 'lost') {
      log(lead.id, at(0.6), owner, 'stage_changed', { from: 'contacted', to: 'lost', lost_reason: lead.lost_reason })
      return
    }
    log(lead.id, at(0.45), owner, 'stage_changed', { from: 'contacted', to: 'qualified' })
    if (stage === 'qualified') return
    const type = entity_type
    const content = {
      ...defaultContent(type), recipient_company: company, recipient_name: people[0], recipient_email: lead.contacts[0].email,
      issued_on: iso(at(0.6)).slice(0, 10), valid_until: iso(at(0.6) + 15 * day).slice(0, 10), period: 'FY 2026-27',
    }
    const q = {
      id: uid(), lead_id: lead.id, type, number: `Q-${db.nextQuote++}`, revision: 1,
      status: stage === 'won' ? 'accepted' : 'sent', rejection_reason: '', created_by: owner.id,
      created_at: iso(at(0.6)), updated_at: iso(at(0.65)), sent_at: iso(at(0.65)), decided_at: stage === 'won' ? iso(at(0.85)) : null, content,
    }
    db.quotations.push(q)
    const qEmail = { id: uid(), lead_id: lead.id, quotation_id: q.id, created_by: owner.id, method: 'file', status: 'sent', to: [content.recipient_email], cc: [], subject: `Compliance Framework for FY 2026-27 – ${company} (${q.number})`, outlook_url: '', created_at: iso(at(0.62)), sent_at: iso(at(0.65)) }
    db.emails.push(qEmail)
    // The client wrote back. Received by the agent the lead is with; a few are still unread.
    db.replies.push({
      id: uid(), lead_id: lead.id, email_id: qEmail.id, quotation_id: q.id,
      received_by: owner.id, is_read: i % 3 === 1, created_at: iso(at(0.75)),
    })
    const qd = { quotation_id: q.id, number: q.number, revision: 1, currency: 'INR', total: Math.round(content.items[0].unit_price * 1.18) }
    log(lead.id, at(0.6), owner, 'quotation_created', qd)
    log(lead.id, at(0.65), owner, 'quotation_sent', { ...qd, to: [content.recipient_email] })
    log(lead.id, at(0.65), owner, 'stage_changed', { from: 'qualified', to: 'quoted' })
    if (stage === 'won') {
      log(lead.id, at(0.85), owner, 'quotation_accepted', qd)
      log(lead.id, at(0.86), owner, 'stage_changed', { from: 'quoted', to: 'won' })
    }
  })
  return db
}
