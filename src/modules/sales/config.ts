import type {
  Currency,
  Decoration,
  LeadSource,
  LeadStage,
  LostReason,
  Market,
  OrderStatus,
  QuoteStatus,
  SalesSettings,
  SampleStatus,
  TaskType,
  Tier,
} from './types'

export const STAGES: { id: LeadStage; label: string }[] = [
  { id: 'new', label: 'New' },
  { id: 'contacted', label: 'Contacted' },
  { id: 'qualified', label: 'Qualified' },
  { id: 'quote_sent', label: 'Quote sent' },
  { id: 'sample', label: 'Sample' },
  { id: 'negotiation', label: 'Negotiation' },
  { id: 'won', label: 'Won' },
  { id: 'lost', label: 'Lost' },
]
export const STAGE_LABEL = Object.fromEntries(STAGES.map((s) => [s.id, s.label])) as Record<LeadStage, string>

export const LOST_REASONS: { id: LostReason; label: string }[] = [
  { id: 'price', label: 'Price' },
  { id: 'moq_too_high', label: 'MOQ too high' },
  { id: 'timeline', label: 'Timeline' },
  { id: 'went_elsewhere', label: 'Went elsewhere' },
  { id: 'no_response', label: 'No response' },
  { id: 'not_a_fit', label: 'Not a fit' },
]
export const LOST_LABEL = Object.fromEntries(LOST_REASONS.map((r) => [r.id, r.label])) as Record<LostReason, string>

export const SOURCES: { id: LeadSource; label: string }[] = [
  { id: 'website', label: 'Website' },
  { id: 'client_dashboard', label: 'Client dashboard' },
  { id: 'walk_in', label: 'Walk-in' },
  { id: 'referral', label: 'Referral' },
  { id: 'whatsapp', label: 'WhatsApp' },
  { id: 'instagram', label: 'Instagram' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'linkedin', label: 'LinkedIn' },
  { id: 'threads', label: 'Threads' },
  { id: 'ads', label: 'Ads (paid)' },
  { id: 'alibaba', label: 'Alibaba' },
  { id: 'manual', label: 'Manual' },
  { id: 'lead_engine', label: 'Lead engine' },
]
export const SOURCE_LABEL = Object.fromEntries(SOURCES.map((s) => [s.id, s.label])) as Record<LeadSource, string>

export const CURRENCIES: Currency[] = ['USD', 'AED', 'GBP']

export const DECORATIONS: { id: Decoration; label: string }[] = [
  { id: 'screen_print', label: 'Screen print' },
  { id: 'dtg', label: 'DTG' },
  { id: 'embroidery', label: 'Embroidery' },
  { id: 'none', label: 'Plain' },
]
export const DECORATION_LABEL = Object.fromEntries(DECORATIONS.map((d) => [d.id, d.label])) as Record<Decoration, string>

/** Tier names are INTERNAL (business rule 6). Never print on client output. */
export const TIERS: { id: Tier; label: string; min: number; max: number | null }[] = [
  { id: 'starter', label: 'Starter', min: 50, max: 99 },
  { id: 'business', label: 'Business', min: 100, max: 499 },
  { id: 'volume', label: 'Volume', min: 500, max: null },
]

export const BULK_MOQ_PER_DESIGN = 50

export const PRODUCTS = [
  'Heavyweight T-shirt',
  'Oversized T-shirt',
  'Polo shirt',
  'Hoodie',
  'Zip hoodie',
  'Sweatshirt',
  'Joggers',
  'Shorts',
  'Varsity jacket',
  'Tote bag',
] as const

/**
 * Tier price list in USD minor units per piece (staff only). Admin owns this
 * in settings; seeded here for the mock. Other currencies convert via fxToUsd.
 */
export const PRICE_LIST_USD: Record<string, Record<Tier, number>> = {
  'Heavyweight T-shirt': { starter: 950, business: 820, volume: 690 },
  'Oversized T-shirt': { starter: 1050, business: 900, volume: 760 },
  'Polo shirt': { starter: 1250, business: 1080, volume: 920 },
  Hoodie: { starter: 2200, business: 1900, volume: 1650 },
  'Zip hoodie': { starter: 2500, business: 2200, volume: 1900 },
  Sweatshirt: { starter: 1800, business: 1550, volume: 1350 },
  Joggers: { starter: 1700, business: 1500, volume: 1300 },
  Shorts: { starter: 1100, business: 950, volume: 820 },
  'Varsity jacket': { starter: 4200, business: 3800, volume: 3400 },
  'Tote bag': { starter: 600, business: 500, volume: 420 },
}

export const QUOTE_STATUS_LABEL: Record<QuoteStatus, string> = {
  draft: 'Draft',
  pending_approval: 'Needs approval',
  approved: 'Approved',
  sent: 'Sent',
  accepted: 'Accepted',
  expired: 'Expired',
  superseded: 'Superseded',
  rejected: 'Rejected',
}

export const SAMPLE_STATUSES: { id: SampleStatus; label: string }[] = [
  { id: 'requested', label: 'Requested' },
  { id: 'in_progress', label: 'In progress' },
  { id: 'shipped', label: 'Shipped' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
]
export const SAMPLE_STATUS_LABEL = Object.fromEntries(SAMPLE_STATUSES.map((s) => [s.id, s.label])) as Record<SampleStatus, string>

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  PROOF_PENDING: 'Proof pending',
  PROOF_APPROVED: 'Proof approved',
  ADVANCE_PENDING: 'Advance pending',
  IN_PRODUCTION: 'In production',
  QC: 'Quality check',
  BALANCE_PENDING: 'Balance pending',
  READY_TO_SHIP: 'Ready to ship',
  SHIPPED: 'Shipped',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
}

export const TASK_TYPES: { id: TaskType; label: string }[] = [
  { id: 'call', label: 'Call' },
  { id: 'send_quote', label: 'Send quote' },
  { id: 'chase_proof', label: 'Chase proof' },
  { id: 'chase_payment', label: 'Chase payment' },
  { id: 'follow_up', label: 'Follow up' },
  { id: 'other', label: 'Other' },
]
export const TASK_TYPE_LABEL = Object.fromEntries(TASK_TYPES.map((t) => [t.id, t.label])) as Record<TaskType, string>

export const COUNTRIES: { code: string; name: string; market: Market }[] = [
  { code: 'US', name: 'United States', market: 'US' },
  { code: 'AE', name: 'United Arab Emirates', market: 'UAE' },
  { code: 'GB', name: 'United Kingdom', market: 'UK' },
  { code: 'SA', name: 'Saudi Arabia', market: 'OTHER' },
  { code: 'CA', name: 'Canada', market: 'OTHER' },
  { code: 'AU', name: 'Australia', market: 'OTHER' },
  { code: 'DE', name: 'Germany', market: 'OTHER' },
  { code: 'PK', name: 'Pakistan', market: 'OTHER' },
]

export function countryName(code: string) {
  return COUNTRIES.find((c) => c.code === code)?.name ?? code
}
export function marketOf(code: string): Market {
  return COUNTRIES.find((c) => c.code === code)?.market ?? 'OTHER'
}
export function flagOf(code: string) {
  if (!/^[A-Z]{2}$/.test(code)) return '🏳️'
  return String.fromCodePoint(...[...code].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65))
}

/** Defaults. Every value tagged CONFIRM in the spec lives here. */
export const DEFAULT_SETTINGS: SalesSettings = {
  slaAmberHours: 2, // CONFIRM
  slaRedHours: 24, // CONFIRM (website promises a reply within 24h)
  quoteValidityDays: 14, // CONFIRM
  discountApprovalThreshold: 0.1, // CONFIRM
  commissionRate: 0.03, // CONFIRM (% of collected payments)
  reminderTime: '09:00', // CONFIRM
  reminderTimezone: 'Asia/Karachi',
  defaultTerms: {
    incoterm: 'DAP',
    advancePercent: 50,
    balanceRule: 'Balance due before dispatch',
    paymentMethods: 'Payoneer or bank transfer',
    freeProof: true,
    leadTime: 'Production 18-25 working days after proof approval and advance',
    freight: 'air',
    taxesNote: 'Import taxes and duties are paid by the buyer.',
  },
  fxToUsd: { USD: 1, AED: 0.2723, GBP: 1.27 },
}
