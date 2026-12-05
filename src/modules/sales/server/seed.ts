import type {
  Activity,
  Company,
  Contact,
  Invoice,
  Lead,
  MessageTemplate,
  Notification,
  Order,
  Proof,
  Quote,
  QuoteLine,
  SalesUser,
  Sample,
  Target,
  Task,
  WebsiteLead,
} from '../types'
import { DEFAULT_SETTINGS } from '../config'
import { DEFAULT_ENGINE_SETTINGS } from '../engine/config'
import { hashPassword } from './password'
import { HTML_TEMPLATES } from '../email-templates'
import { EDITORIAL_TEMPLATES } from '../email-kit'

// Mock seed. Dates are relative to "now" so SLA timers, due tasks and
// expiring quotes always look alive in a demo.
const H = 3_600_000
const ago = (h: number) => new Date(Date.now() - h * H).toISOString()
const ahead = (h: number) => new Date(Date.now() + h * H).toISOString()
const prefs = { email: true, inApp: true, morningDigest: true }

export const SEED_USERS: SalesUser[] = [
  { id: 'u_ayesha', name: 'Ayesha Khan', email: 'ayesha@smartstitch.online', role: 'sales', isSalesManager: false, initials: 'AK', timezone: 'Asia/Karachi', phone: '+92 300 1112233', signature: 'Ayesha Khan\nSales, SmartStitch\nsmartstitch.online', notificationPrefs: prefs },
  { id: 'u_bilal', name: 'Bilal Ahmed', email: 'bilal@smartstitch.online', role: 'sales', isSalesManager: false, initials: 'BA', timezone: 'Asia/Karachi', phone: '+92 300 4445566', signature: 'Bilal Ahmed\nSales, SmartStitch', notificationPrefs: prefs },
  { id: 'u_sana', name: 'Sana Malik', email: 'sana@smartstitch.online', role: 'sales', isSalesManager: true, initials: 'SM', timezone: 'Asia/Karachi', signature: 'Sana Malik\nSales Manager, SmartStitch', notificationPrefs: prefs },
  { id: 'u_admin', name: 'Hamza Raza', email: 'admin@smartstitch.online', role: 'admin', isSalesManager: false, initials: 'HR', timezone: 'Asia/Karachi', signature: 'Hamza Raza\nSmartStitch', notificationPrefs: prefs },
]

export function buildDemoSeed() {
  const terms = DEFAULT_SETTINGS.defaultTerms

  const companies: Company[] = [
    { id: 'c_northline', name: 'Northline Athletics', country: 'US', ownerSalesId: 'u_ayesha', website: 'northline.example', address: '410 Market St, Austin, TX 78701, USA', createdAt: ago(24 * 60) },
    { id: 'c_dunes', name: 'Dunes Fitness FZE', country: 'AE', ownerSalesId: 'u_bilal', website: 'dunesfit.example', address: 'Al Quoz 3, Dubai, UAE', createdAt: ago(24 * 45) },
    { id: 'c_brick', name: 'Brick Lane Coffee Co', country: 'GB', ownerSalesId: 'u_ayesha', address: '12 Brick Ln, London E1 6RF, UK', createdAt: ago(24 * 30) },
    { id: 'c_campus', name: 'Campus Threads', country: 'US', ownerSalesId: 'u_bilal', address: '88 College Ave, Boston, MA, USA', createdAt: ago(24 * 20) },
    { id: 'c_oasis', name: 'Oasis Events LLC', country: 'AE', ownerSalesId: 'u_ayesha', address: 'Business Bay, Dubai, UAE', createdAt: ago(24 * 12) },
  ]
  const contacts: Contact[] = [
    { id: 'ct_jordan', companyId: 'c_northline', firstName: 'Jordan', lastName: 'Miles', email: 'jordan@northline.example', phone: '+1 512 555 0141', title: 'Merch lead', isPrimary: true },
    { id: 'ct_omar', companyId: 'c_dunes', firstName: 'Omar', lastName: 'Haddad', email: 'omar@dunesfit.example', phone: '+971 50 555 0192', title: 'Owner', isPrimary: true },
    { id: 'ct_ellie', companyId: 'c_brick', firstName: 'Ellie', lastName: 'Turner', email: 'ellie@bricklane.example', phone: '+44 7700 900123', title: 'Ops manager', isPrimary: true },
    { id: 'ct_mia', companyId: 'c_campus', firstName: 'Mia', lastName: 'Chen', email: 'mia@campusthreads.example', phone: '+1 617 555 0110', isPrimary: true },
    { id: 'ct_layla', companyId: 'c_oasis', firstName: 'Layla', lastName: 'Saeed', email: 'layla@oasisevents.example', phone: '+971 55 555 0177', isPrimary: true },
  ]

  const L = (o: Partial<Lead> & Pick<Lead, 'id' | 'number' | 'name' | 'companyName' | 'country' | 'product' | 'quantity' | 'source' | 'status' | 'createdAt'>): Lead => ({
    email: `${o.name.split(' ')[0]!.toLowerCase()}@${o.companyName.toLowerCase().replace(/[^a-z]/g, '')}.example`,
    phone: '+1 555 000 0000',
    message: '',
    assignedTo: null,
    firstResponseAt: null,
    stageChangedAt: o.createdAt,
    valueEstimateMinor: o.quantity * 1500,
    ...o,
  })

  const leads: Lead[] = [
    L({ id: 'l_1', number: 'L-1001', name: 'Priya Nair', companyName: 'Sunset Run Club', country: 'US', product: 'Oversized T-shirt', quantity: 150, source: 'website', status: 'new', createdAt: ago(0.4), message: 'Need 150 oversized tees for our marathon crew, 2 colours, front + back print. Can you deliver to Los Angeles by March?', phone: '+1 310 555 0199', websiteLeadId: 'wl_1' }),
    L({ id: 'l_2', number: 'L-1002', name: 'Khalid Al Mansoori', companyName: 'Falcon Padel Academy', country: 'AE', product: 'Polo shirt', quantity: 80, source: 'website', status: 'new', createdAt: ago(3.2), message: 'Polo shirts with embroidered logo for coaches and members. Please share price for 80.', phone: '+971 50 555 0133', websiteLeadId: 'wl_2' }),
    L({ id: 'l_3', number: 'L-1003', name: 'Tom Barker', companyName: 'Barker & Sons Builders', country: 'GB', product: 'Hoodie', quantity: 60, source: 'instagram', status: 'new', createdAt: ago(30), message: 'DM: hoodies for site team with hi-vis print on back', phone: '+44 7700 900456', assignedTo: 'u_ayesha' }),
    L({ id: 'l_4', number: 'L-1004', name: 'Jordan Miles', companyName: 'Northline Athletics', country: 'US', product: 'Hoodie', quantity: 300, source: 'referral', status: 'won', createdAt: ago(24 * 18), firstResponseAt: ago(24 * 18 - 1), stageChangedAt: ago(26), assignedTo: 'u_ayesha', companyId: 'c_northline', contactId: 'ct_jordan', email: 'jordan@northline.example', valueEstimateMinor: 570000 }),
    L({ id: 'l_5', number: 'L-1005', name: 'Omar Haddad', companyName: 'Dunes Fitness FZE', country: 'AE', product: 'Heavyweight T-shirt', quantity: 500, source: 'website', status: 'won', createdAt: ago(24 * 40), firstResponseAt: ago(24 * 40 - 0.5), stageChangedAt: ago(24 * 20), assignedTo: 'u_bilal', companyId: 'c_dunes', contactId: 'ct_omar', email: 'omar@dunesfit.example', valueEstimateMinor: 345000 }),
    L({ id: 'l_6', number: 'L-1006', name: 'Ellie Turner', companyName: 'Brick Lane Coffee Co', country: 'GB', product: 'Tote bag', quantity: 200, source: 'website', status: 'won', createdAt: ago(24 * 28), firstResponseAt: ago(24 * 28 - 1.5), stageChangedAt: ago(24 * 10), assignedTo: 'u_ayesha', companyId: 'c_brick', contactId: 'ct_ellie', email: 'ellie@bricklane.example', valueEstimateMinor: 100000 }),
    L({ id: 'l_7', number: 'L-1007', name: 'Mia Chen', companyName: 'Campus Threads', country: 'US', product: 'Sweatshirt', quantity: 250, source: 'alibaba', status: 'quote_sent', createdAt: ago(24 * 9), firstResponseAt: ago(24 * 9 - 3), stageChangedAt: ago(24 * 2), assignedTo: 'u_bilal', companyId: 'c_campus', contactId: 'ct_mia', email: 'mia@campusthreads.example', valueEstimateMinor: 387500 }),
    L({ id: 'l_8', number: 'L-1008', name: 'Layla Saeed', companyName: 'Oasis Events LLC', country: 'AE', product: 'Heavyweight T-shirt', quantity: 120, source: 'whatsapp', status: 'sample', createdAt: ago(24 * 11), firstResponseAt: ago(24 * 11 - 0.2), stageChangedAt: ago(24 * 4), assignedTo: 'u_ayesha', companyId: 'c_oasis', contactId: 'ct_layla', email: 'layla@oasisevents.example', valueEstimateMinor: 98400 }),
    L({ id: 'l_9', number: 'L-1009', name: 'Ryan Cole', companyName: 'Cole Esports', country: 'US', product: 'Varsity jacket', quantity: 40, source: 'website', status: 'lost', createdAt: ago(24 * 15), firstResponseAt: ago(24 * 15 - 2), stageChangedAt: ago(24 * 12), assignedTo: 'u_bilal', lostReason: 'moq_too_high', lostNote: 'Only needs 40', valueEstimateMinor: 168000 }),
    L({ id: 'l_10', number: 'L-1010', name: 'Hannah Wright', companyName: 'Wright Yoga Studio', country: 'GB', product: 'Joggers', quantity: 100, source: 'referral', status: 'contacted', createdAt: ago(24 * 2), firstResponseAt: ago(24 * 2 - 1), stageChangedAt: ago(24 * 2 - 1), assignedTo: 'u_ayesha', valueEstimateMinor: 150000 }),
    L({ id: 'l_11', number: 'L-1011', name: 'Faisal Qureshi', companyName: 'Qureshi Motors', country: 'AE', product: 'Polo shirt', quantity: 150, source: 'walk_in', status: 'qualified', createdAt: ago(24 * 5), firstResponseAt: ago(24 * 5), stageChangedAt: ago(24 * 1), assignedTo: 'u_bilal', valueEstimateMinor: 162000 }),
    L({ id: 'l_12', number: 'L-1012', name: 'Grace Lee', companyName: 'Sunset Run Club', country: 'US', product: 'Shorts', quantity: 150, source: 'instagram', status: 'negotiation', createdAt: ago(24 * 6), firstResponseAt: ago(24 * 6 - 4), stageChangedAt: ago(24 * 5), assignedTo: 'u_bilal', valueEstimateMinor: 142500 }),
  ]

  const websiteLeads: WebsiteLead[] = [leads[0]!, leads[1]!].map((l) => ({
    id: l.websiteLeadId!, name: l.name, email: l.email, phone: l.phone, company: l.companyName, country: l.country,
    product: l.product, quantity: l.quantity, message: l.message, source: 'website', createdAt: l.createdAt, importedLeadId: l.id,
  }))

  const ln = (o: Partial<QuoteLine> & Pick<QuoteLine, 'id' | 'product' | 'quantity' | 'unitPriceMinor'>): QuoteLine => ({
    fabric: 'Cotton', gsm: 240, fit: 'Regular', decoration: 'screen_print', colour: 'Black', designName: 'Design A', isSample: false, ...o,
  })

  const quotes: Quote[] = [
    { id: 'q_1', number: 'Q-2026-0001', version: 2, rootId: 'q_1v1', companyId: 'c_northline', contactId: 'ct_jordan', leadId: 'l_4', ownerSalesId: 'u_ayesha', currency: 'USD',
      lines: [ln({ id: 'ql1', product: 'Hoodie', fabric: 'Brushed fleece', gsm: 380, decoration: 'embroidery', designName: 'Crest', colour: 'Navy', quantity: 200, unitPriceMinor: 1850 }), ln({ id: 'ql2', product: 'Hoodie', fabric: 'Brushed fleece', gsm: 380, designName: 'Wordmark', colour: 'Heather grey', quantity: 100, unitPriceMinor: 1900 })],
      terms, validUntil: ahead(36), status: 'sent', notes: 'v2 after price push-back', createdAt: ago(24 * 6), updatedAt: ago(24 * 5), sentAt: ago(24 * 5) },
    { id: 'q_1v1', number: 'Q-2026-0001', version: 1, rootId: 'q_1v1', companyId: 'c_northline', contactId: 'ct_jordan', leadId: 'l_4', ownerSalesId: 'u_ayesha', currency: 'USD',
      lines: [ln({ id: 'ql1', product: 'Hoodie', gsm: 380, decoration: 'embroidery', designName: 'Crest', quantity: 200, unitPriceMinor: 1950 }), ln({ id: 'ql2', product: 'Hoodie', gsm: 380, designName: 'Wordmark', quantity: 100, unitPriceMinor: 1950 })],
      terms, validUntil: ahead(24 * 3), status: 'superseded', notes: '', createdAt: ago(24 * 12), updatedAt: ago(24 * 6), sentAt: ago(24 * 12) },
    { id: 'q_2', number: 'Q-2026-0002', version: 1, rootId: 'q_2', companyId: 'c_dunes', contactId: 'ct_omar', leadId: 'l_5', ownerSalesId: 'u_bilal', currency: 'AED',
      lines: [ln({ id: 'ql3', product: 'Heavyweight T-shirt', gsm: 260, designName: 'Club logo', colour: 'Sand', quantity: 500, unitPriceMinor: 2530 })],
      terms, validUntil: ago(24 * 10), status: 'accepted', notes: '', createdAt: ago(24 * 30), updatedAt: ago(24 * 22), sentAt: ago(24 * 29), acceptedAt: ago(24 * 22), acceptanceProof: 'Email from Omar, 22 days ago' },
    { id: 'q_3', number: 'Q-2026-0003', version: 1, rootId: 'q_3', companyId: 'c_brick', contactId: 'ct_ellie', leadId: 'l_6', ownerSalesId: 'u_ayesha', currency: 'GBP',
      lines: [ln({ id: 'ql4', product: 'Tote bag', fabric: 'Canvas', gsm: 340, designName: 'Bean logo', colour: 'Natural', quantity: 200, unitPriceMinor: 395 })],
      terms, validUntil: ago(24 * 2), status: 'accepted', notes: '', createdAt: ago(24 * 20), updatedAt: ago(24 * 12), sentAt: ago(24 * 19), acceptedAt: ago(24 * 12), acceptanceProof: 'Signed PDF' },
    { id: 'q_4', number: 'Q-2026-0004', version: 1, rootId: 'q_4', companyId: 'c_campus', contactId: 'ct_mia', leadId: 'l_7', ownerSalesId: 'u_bilal', currency: 'USD',
      lines: [ln({ id: 'ql5', product: 'Sweatshirt', gsm: 320, designName: 'Varsity arch', colour: 'Maroon', quantity: 250, unitPriceMinor: 1300 })],
      terms, validUntil: ahead(24 * 10), status: 'pending_approval', notes: 'Client asked for best price', createdAt: ago(24 * 2), updatedAt: ago(24 * 2),
      discountApproval: { requestedAt: ago(24 * 2), requestedBy: 'u_bilal', discountPct: 0.161 } },
    { id: 'q_5', number: 'Q-2026-0005', version: 1, rootId: 'q_5', companyId: 'c_oasis', contactId: 'ct_layla', leadId: 'l_8', ownerSalesId: 'u_ayesha', currency: 'AED',
      lines: [ln({ id: 'ql6', product: 'Heavyweight T-shirt', gsm: 260, designName: 'Event 2027', colour: 'White', quantity: 120, unitPriceMinor: 3050 }), ln({ id: 'ql7', product: 'Heavyweight T-shirt', designName: 'Event 2027', colour: 'White', quantity: 2, unitPriceMinor: 6000, isSample: true })],
      terms, validUntil: ahead(24 * 9), status: 'draft', notes: '', createdAt: ago(24 * 4), updatedAt: ago(24 * 4) },
  ]

  const orders: Order[] = [
    { id: 'o_1', number: 'SS-2026-0001', quoteId: 'q_2', companyId: 'c_dunes', contactId: 'ct_omar', ownerSalesId: 'u_bilal', status: 'IN_PRODUCTION', currency: 'AED', totalMinor: 500 * 2530,
      designs: [{ id: 'd1', name: 'Club logo', quantity: 500 }], requestedDeliveryDate: ahead(24 * 20).slice(0, 10), shippingAddress: 'Al Quoz 3, Warehouse 14, Dubai, UAE', notes: '', productionStatus: 'Cutting done, printing 60%', sampleIds: [], createdAt: ago(24 * 22) },
    { id: 'o_2', number: 'SS-2026-0002', quoteId: 'q_3', companyId: 'c_brick', contactId: 'ct_ellie', ownerSalesId: 'u_ayesha', status: 'READY_TO_SHIP', currency: 'GBP', totalMinor: 200 * 395,
      designs: [{ id: 'd2', name: 'Bean logo', quantity: 200 }], requestedDeliveryDate: ahead(24 * 7).slice(0, 10), shippingAddress: '12 Brick Ln, London E1 6RF, UK', notes: 'Deliver to the back door', productionStatus: 'Packed', sampleIds: ['s_1'], createdAt: ago(24 * 12) },
    { id: 'o_3', number: 'SS-2026-0003', quoteId: 'q_1', companyId: 'c_northline', contactId: 'ct_jordan', ownerSalesId: 'u_ayesha', status: 'PROOF_PENDING', currency: 'USD', totalMinor: 200 * 1850 + 100 * 1900,
      designs: [{ id: 'd3', name: 'Crest', quantity: 200 }, { id: 'd4', name: 'Wordmark', quantity: 100 }], shippingAddress: '410 Market St, Austin, TX 78701, USA', notes: '', productionStatus: 'Not started', sampleIds: [], createdAt: ago(24 * 1) },
    { id: 'o_4', number: 'SS-2026-0004', quoteId: 'q_2', companyId: 'c_dunes', contactId: 'ct_omar', ownerSalesId: 'u_bilal', status: 'BALANCE_PENDING', currency: 'AED', totalMinor: 300 * 2530,
      designs: [{ id: 'd5', name: 'Coach tee', quantity: 300 }], shippingAddress: 'Al Quoz 3, Warehouse 14, Dubai, UAE', notes: 'Repeat order', productionStatus: 'QC passed', sampleIds: [], createdAt: ago(24 * 15) },
  ]
  // Note: o_3 is linked to q_1 for demo, even though q_1 is still "sent".
  // The seed keeps it as a "client accepted in the client dashboard" case.
  quotes[0]!.status = 'accepted'
  quotes[0]!.acceptedAt = ago(26)
  quotes[0]!.acceptanceProof = 'Accepted in client dashboard'

  const half = (o: Order) => Math.round(o.totalMinor / 2)
  const invoices: Invoice[] = [
    { id: 'i_1', orderId: 'o_1', kind: 'advance', number: 'INV-2026-0001', amountMinor: half(orders[0]!), currency: 'AED', status: 'paid', issuedAt: ago(24 * 21), paidAt: ago(24 * 19) },
    { id: 'i_2', orderId: 'o_2', kind: 'advance', number: 'INV-2026-0002', amountMinor: half(orders[1]!) - 1200, currency: 'GBP', status: 'paid', issuedAt: ago(24 * 11), paidAt: ago(24 * 10) },
    { id: 'i_3', orderId: 'o_2', kind: 'balance', number: 'INV-2026-0003', amountMinor: half(orders[1]!), currency: 'GBP', status: 'paid', issuedAt: ago(24 * 3), paidAt: ago(24 * 1) },
    { id: 'i_4', orderId: 'o_4', kind: 'advance', number: 'INV-2026-0004', amountMinor: half(orders[3]!), currency: 'AED', status: 'paid', issuedAt: ago(24 * 14), paidAt: ago(24 * 13) },
    { id: 'i_5', orderId: 'o_4', kind: 'balance', number: 'INV-2026-0005', amountMinor: half(orders[3]!), currency: 'AED', status: 'issued', issuedAt: ago(24 * 2) },
    { id: 'i_6', orderId: 'o_3', kind: 'advance', number: 'INV-2026-0006', amountMinor: half(orders[2]!), currency: 'USD', status: 'issued', issuedAt: ago(24 * 3.5) },
  ]

  const samples: Sample[] = [
    { id: 's_1', number: 'S-0001', quoteId: 'q_3', companyId: 'c_brick', ownerSalesId: 'u_ayesha', items: [{ description: 'Tote bag, natural canvas, 1-colour print', quantity: 1 }], costMinor: 1200, currency: 'GBP', status: 'approved', trackingNumber: 'DHL 4829 1100 22', feedback: 'Loved the stitching', bulkOrderId: 'o_2', createdAt: ago(24 * 25) },
    { id: 's_2', number: 'S-0002', quoteId: 'q_5', leadId: 'l_8', companyId: 'c_oasis', ownerSalesId: 'u_ayesha', items: [{ description: 'Heavyweight tee, white, front print', quantity: 2 }], costMinor: 12000, currency: 'AED', status: 'shipped', trackingNumber: 'ARAMEX 3350 8812', feedback: '', createdAt: ago(24 * 4) },
    { id: 's_3', number: 'S-0003', leadId: 'l_11', ownerSalesId: 'u_bilal', items: [{ description: 'Polo, pique 220gsm, embroidered chest', quantity: 1 }], costMinor: 2500, currency: 'USD', status: 'requested', trackingNumber: '', feedback: '', createdAt: ago(24 * 1) },
  ]

  const proofs: Proof[] = [
    { id: 'p_1', orderId: 'o_3', designId: 'd3', version: 1, fileName: 'crest-v1.png', fileUrl: '/placeholder.svg', uploadedBy: 'u_ayesha', uploadedAt: ago(20), status: 'changes_requested', clientComment: 'Make the crest 10% smaller and use the darker navy.', decidedAt: ago(8) },
    { id: 'p_2', orderId: 'o_3', designId: 'd4', version: 1, fileName: 'wordmark-v1.png', fileUrl: '/placeholder.svg', uploadedBy: 'u_ayesha', uploadedAt: ago(20), status: 'pending' },
    { id: 'p_3', orderId: 'o_1', designId: 'd1', version: 1, fileName: 'club-logo-v1.pdf', fileUrl: '/placeholder.svg', uploadedBy: 'u_bilal', uploadedAt: ago(24 * 21), status: 'approved', decidedAt: ago(24 * 20) },
    { id: 'p_4', orderId: 'o_2', designId: 'd2', version: 1, fileName: 'bean-logo-v1.png', fileUrl: '/placeholder.svg', uploadedBy: 'u_ayesha', uploadedAt: ago(24 * 11), status: 'approved', decidedAt: ago(24 * 11 - 3) },
  ]

  const T = (o: Partial<Task> & Pick<Task, 'id' | 'title' | 'type' | 'dueAt' | 'assignedTo'>): Task => ({ done: false, createdAt: ago(24), ...o })
  const tasks: Task[] = [
    T({ id: 't_1', title: 'Call Jordan about crest proof changes', type: 'call', dueAt: ahead(2), assignedTo: 'u_ayesha', related: { kind: 'order', id: 'o_3' } }),
    T({ id: 't_2', title: 'Send quote to Hannah (joggers)', type: 'send_quote', dueAt: ago(5), assignedTo: 'u_ayesha', related: { kind: 'lead', id: 'l_10' } }),
    T({ id: 't_3', title: 'Chase sample feedback from Layla', type: 'follow_up', dueAt: ahead(26), assignedTo: 'u_ayesha', related: { kind: 'sample', id: 's_2' } }),
    T({ id: 't_4', title: 'Chase balance payment SS-2026-0004', type: 'chase_payment', dueAt: ahead(3), assignedTo: 'u_bilal', related: { kind: 'order', id: 'o_4' } }),
    T({ id: 't_5', title: 'Qualify Qureshi Motors sizes', type: 'call', dueAt: ago(20), assignedTo: 'u_bilal', related: { kind: 'lead', id: 'l_11' } }),
    T({ id: 't_6', title: 'Intro call with Ellie for reorder', type: 'call', dueAt: ago(24 * 3), assignedTo: 'u_ayesha', related: { kind: 'company', id: 'c_brick' }, done: true, doneAt: ago(24 * 3) }),
  ]

  const A = (id: string, kind: Activity['kind'], text: string, actorId: string | null, related: Activity['related'], h: number, companyId?: string): Activity => ({ id, kind, text, actorId, related, createdAt: ago(h), companyId })
  const activities: Activity[] = [
    A('a_1', 'lead_created', 'Lead arrived from website form', null, { kind: 'lead', id: 'l_1' }, 0.4),
    A('a_2', 'lead_created', 'Lead arrived from website form', null, { kind: 'lead', id: 'l_2' }, 3.2),
    A('a_3', 'lead_created', 'Lead added manually (Instagram DM)', 'u_ayesha', { kind: 'lead', id: 'l_3' }, 30),
    A('a_4', 'quote_sent', 'Quote Q-2026-0001 v2 emailed to jordan@northline.example', 'u_ayesha', { kind: 'quote', id: 'q_1' }, 24 * 5, 'c_northline'),
    A('a_5', 'call', 'Call with Jordan: happy with v2 price, wants proofs this week', 'u_ayesha', { kind: 'lead', id: 'l_4' }, 30, 'c_northline'),
    A('a_6', 'quote_accepted', 'Quote Q-2026-0001 accepted in client dashboard', null, { kind: 'quote', id: 'q_1' }, 26, 'c_northline'),
    A('a_7', 'order', 'Order SS-2026-0003 created (PROOF_PENDING)', null, { kind: 'order', id: 'o_3' }, 24, 'c_northline'),
    A('a_8', 'proof', 'Client requested changes on Crest v1', null, { kind: 'order', id: 'o_3' }, 8, 'c_northline'),
    A('a_9', 'sample', 'Sample S-0002 shipped (ARAMEX 3350 8812)', 'u_ayesha', { kind: 'sample', id: 's_2' }, 24 * 3, 'c_oasis'),
    A('a_10', 'note', 'Omar prefers WhatsApp over email', 'u_bilal', { kind: 'company', id: 'c_dunes' }, 24 * 25, 'c_dunes'),
    A('a_11', 'stage_change', 'Stage: Negotiation → Won', 'u_ayesha', { kind: 'lead', id: 'l_4' }, 26, 'c_northline'),
  ]

  const templates = builtInTemplates()

  const month = new Date().toISOString().slice(0, 7)
  const targets: Target[] = [
    { id: 'tg_1', userId: 'u_ayesha', month, revenueUsdMinor: 1_500_000, confirmedOrders: 4 },
    { id: 'tg_2', userId: 'u_bilal', month, revenueUsdMinor: 1_200_000, confirmedOrders: 3 },
    { id: 'tg_3', userId: 'u_sana', month, revenueUsdMinor: 500_000, confirmedOrders: 1 },
  ]

  const N = (id: string, userId: string, kind: string, text: string, link: string, h: number): Notification => ({ id, userId, kind, text, link, createdAt: ago(h), read: false })
  const notifications: Notification[] = [
    N('n_1', 'u_ayesha', 'proof', 'Jordan requested changes on Crest v1 (SS-2026-0003)', '/orders/o_3', 8),
    N('n_2', 'u_ayesha', 'payment', 'Balance confirmed for SS-2026-0002. You can ship now.', '/orders/o_2', 24),
    N('n_3', 'u_admin', 'discount', 'Bilal requests approval: 16.1% discount on Q-2026-0004', '/quotes/q_4', 48),
    N('n_4', 'u_sana', 'discount', 'Bilal requests approval: 16.1% discount on Q-2026-0004', '/quotes/q_4', 48),
  ]

  return {
    users: SEED_USERS.map((u) => ({ ...u, active: true, createdAt: ago(24 * 90), passwordHash: hashPassword(DEMO_PASSWORD) })),
    websiteLeads,
    leads,
    companies,
    contacts,
    quotes,
    samples,
    orders,
    proofs,
    shipments: [],
    invoices,
    tasks,
    activities,
    templates,
    targets,
    notifications,
    outbox: [],
    campaigns: [],
    suppressions: [],
    counters: { lead: 12, quote: 5, sample: 3, order: 4, invoice: 6 },
    ...engineEmpty(),
  }
}

/** Demo login password for DEMO_SEED=true only. */
export const DEMO_PASSWORD = 'demo-password'

function engineEmpty() {
  return { engineRuns: [], engineCompanies: [], engineContacts: [], engineSettings: structuredClone(DEFAULT_ENGINE_SETTINGS) }
}

/** Real start: no people, leads or orders. Only built-in message templates. */
export function buildStarterData() {
  return {
    users: [],
    websiteLeads: [],
    leads: [],
    companies: [],
    contacts: [],
    quotes: [],
    samples: [],
    orders: [],
    proofs: [],
    shipments: [],
    invoices: [],
    tasks: [],
    activities: [],
    templates: builtInTemplates(),
    targets: [],
    notifications: [],
    outbox: [],
    campaigns: [],
    suppressions: [],
    counters: { lead: 0, quote: 0, sample: 0, order: 0, invoice: 0 },
    ...engineEmpty(),
  }
}

/** Message templates shipped with the app (content, not demo data). */
export function builtInTemplates(): MessageTemplate[] {
  const tpl = (id: string, key: MessageTemplate['key'], name: string, channel: MessageTemplate['channel'], subject: string, body: string): MessageTemplate => ({ id, key, name, channel, subject, body, updatedAt: ago(24 * 30) })
  const templates: MessageTemplate[] = [
    tpl('tp_1', 'first_reply', 'First reply to a lead', 'email', 'Your SmartStitch enquiry', 'Hi {{contact.firstName}},\n\nThanks for reaching out to SmartStitch. I would love to help {{company.name}} with this order.\n\nCould you share your logo/artwork, preferred colours and the delivery city? I will send a quote within 24 hours. Every order includes a free digital proof before production.\n\nBest regards'),
    tpl('tp_2', 'first_reply', 'First reply (WhatsApp)', 'whatsapp', '', 'Hi {{contact.firstName}}, this is SmartStitch. Thanks for your enquiry for {{company.name}}! Can you send your logo and quantities per design? I will share a quote today.'),
    tpl('tp_3', 'quote_follow_up', 'Quote follow-up', 'email', 'Following up on quote {{quote.number}}', 'Hi {{contact.firstName}},\n\nJust checking in on quote {{quote.number}} ({{quote.total}}). Happy to adjust colours, quantities or decoration if that helps.\n\nBest regards'),
    tpl('tp_4', 'sample_follow_up', 'Sample follow-up', 'whatsapp', '', 'Hi {{contact.firstName}}, did the sample reach you? Tracking: {{tracking}}. Would love your feedback before we lock bulk.'),
    tpl('tp_5', 'proof_reminder', 'Proof reminder', 'email', 'Your proof for {{order.number}} is waiting', 'Hi {{contact.firstName}},\n\nYour digital proof for order {{order.number}} is ready in your SmartStitch dashboard. Please approve or request changes so we can book production.\n\nBest regards'),
    tpl('tp_6', 'advance_reminder', 'Advance payment reminder', 'email', 'Advance payment for {{order.number}}', 'Hi {{contact.firstName}},\n\nA friendly reminder that the 50% advance for order {{order.number}} is pending. You can pay by Payoneer or bank transfer; details are on the invoice.\n\nBest regards'),
    tpl('tp_8', 'announcement', 'Announcement: new collection', 'email', 'New from SmartStitch: {{announcement.title}}', 'Hi {{contact.firstName}},\n\nQuick update from SmartStitch for {{company.name}}: {{announcement.title}}.\n\n{{announcement.details}}\n\nAs always: 50 pieces per design MOQ, paid samples (adjusted on your first bulk order) and a free digital proof before production.\n\nReply to this email and I will send prices for your next drop.'),
    tpl('tp_9', 'announcement', 'Announcement: production slots open', 'email', 'Production slots open for {{announcement.title}}', 'Hi {{contact.firstName}},\n\nWe have opened production slots for {{announcement.title}}. Book before the slots fill so your order ships on time.\n\n{{announcement.details}}\n\nWant me to reserve a slot for {{company.name}}?'),
    tpl('tp_7', 'shipping_update', 'Shipping update', 'whatsapp', '', 'Hi {{contact.firstName}}, great news: order {{order.number}} has shipped. Tracking: {{tracking}}'),
  ]

  for (const h of EDITORIAL_TEMPLATES) templates.push({ id: h.id, key: 'announcement', name: h.name, channel: 'email', format: 'html', subject: h.subject, body: h.body, updatedAt: ago(1) })
  for (const h of HTML_TEMPLATES) templates.push({ id: h.id, key: 'announcement', name: h.name, channel: 'email', format: 'html', subject: h.subject, body: h.body, updatedAt: ago(24) })

  return templates
}
