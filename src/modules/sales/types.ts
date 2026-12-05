// Sales module data types.
// NOTE: 00-shared-contract.md was not attached when this was built, so field
// names follow 02-sales-dashboard.md + the socials app conventions. Align
// these with the shared contract before wiring MongoDB.
//
// Money: every amount is an integer in MINOR units (cents / fils / pence)
// plus an ISO currency code. Never store floats for money.

export type Currency = 'USD' | 'AED' | 'GBP'
export type Role = 'sales' | 'admin' | 'finance' | 'production' | 'client'
export type Market = 'US' | 'UAE' | 'UK' | 'OTHER'

export interface SalesUser {
  id: string
  name: string
  email: string
  role: Role
  /** CONFIRM: "sales manager" flag; sees the whole team. */
  isSalesManager: boolean
  initials: string
  timezone: string
  phone?: string
  signature: string
  notificationPrefs: NotificationPrefs
}

export interface NotificationPrefs {
  email: boolean
  inApp: boolean
  morningDigest: boolean
}

export type LeadStage =
  | 'new'
  | 'contacted'
  | 'qualified'
  | 'quote_sent'
  | 'sample'
  | 'negotiation'
  | 'won'
  | 'lost'

export type LeadSource =
  | 'lead_engine'
  | 'website'
  | 'client_dashboard'
  | 'walk_in'
  | 'referral'
  | 'whatsapp'
  | 'instagram'
  | 'alibaba'
  | 'manual'
  | 'facebook'
  | 'linkedin'
  | 'threads'
  | 'ads'

/** Campaign tags captured from the landing URL (utm_* query params). */
export interface Utm {
  source?: string
  medium?: string
  campaign?: string
  term?: string
  content?: string
  referrer?: string
  landingPage?: string
}

export type LostReason =
  | 'price'
  | 'moq_too_high'
  | 'timeline'
  | 'went_elsewhere'
  | 'no_response'
  | 'not_a_fit'

export interface Lead {
  id: string
  number: string
  name: string
  email: string
  phone: string
  companyName: string
  country: string // ISO-2
  product: string
  quantity: number
  source: LeadSource
  message: string
  status: LeadStage
  assignedTo: string | null
  createdAt: string
  firstResponseAt: string | null
  stageChangedAt: string
  valueEstimateMinor: number // USD minor units
  lostReason?: LostReason
  lostNote?: string
  companyId?: string
  contactId?: string
  mergedInto?: string
  websiteLeadId?: string
  utm?: Utm
}

/** Raw form submission (`sales_leads_inbox`), imported into `sales_leads` within seconds. */
export interface WebsiteLead {
  id: string
  name: string
  email: string
  phone: string
  company: string
  country: string
  product: string
  quantity: number
  message: string
  source: LeadSource
  utm?: Utm
  createdAt: string
  importedLeadId: string | null
}

export interface Company {
  id: string
  name: string
  country: string
  ownerSalesId: string
  website?: string
  address?: string
  createdAt: string
  notes?: string
}

export interface Contact {
  id: string
  companyId: string
  firstName: string
  lastName: string
  email: string
  phone: string
  title?: string
  isPrimary: boolean
}

export type Decoration = 'screen_print' | 'dtg' | 'embroidery' | 'none'
export type Tier = 'starter' | 'business' | 'volume'

export interface QuoteLine {
  id: string
  product: string
  fabric: string
  gsm: number
  fit: string
  decoration: Decoration
  colour: string
  designName: string
  quantity: number
  unitPriceMinor: number
  isSample: boolean
}

export interface QuoteTerms {
  incoterm: 'DAP' | 'FOB'
  advancePercent: number
  balanceRule: string
  paymentMethods: string
  freeProof: boolean
  leadTime: string
  freight: 'air' | 'sea'
  taxesNote: string
}

export type QuoteStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'sent'
  | 'accepted'
  | 'expired'
  | 'superseded'
  | 'rejected'

export interface Quote {
  id: string
  number: string
  version: number
  rootId: string
  companyId: string
  contactId: string
  leadId?: string
  ownerSalesId: string
  currency: Currency
  lines: QuoteLine[]
  terms: QuoteTerms
  validUntil: string
  status: QuoteStatus
  notes: string
  createdAt: string
  updatedAt: string
  sentAt?: string
  acceptedAt?: string
  acceptanceProof?: string
  discountApproval?: {
    requestedAt: string
    requestedBy: string
    approvedAt?: string
    approvedBy?: string
    discountPct: number
  }
}

export type SampleStatus =
  | 'requested'
  | 'in_progress'
  | 'shipped'
  | 'delivered'
  | 'approved'
  | 'rejected'

export interface Sample {
  id: string
  number: string
  quoteId?: string
  leadId?: string
  companyId?: string
  ownerSalesId: string
  items: { description: string; quantity: number }[]
  costMinor: number
  currency: Currency
  status: SampleStatus
  trackingNumber: string
  feedback: string
  bulkOrderId?: string
  createdAt: string
}

/** CONFIRM against the shared order lifecycle. */
export type OrderStatus =
  | 'PROOF_PENDING'
  | 'PROOF_APPROVED'
  | 'ADVANCE_PENDING'
  | 'IN_PRODUCTION'
  | 'QC'
  | 'BALANCE_PENDING'
  | 'READY_TO_SHIP'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED'

export interface OrderDesign {
  id: string
  name: string
  quantity: number
}

export interface Order {
  id: string
  number: string
  quoteId: string
  companyId: string
  contactId: string
  ownerSalesId: string
  status: OrderStatus
  currency: Currency
  totalMinor: number
  designs: OrderDesign[]
  requestedDeliveryDate?: string
  shippingAddress: string
  notes: string
  productionStatus: string
  sampleIds: string[]
  createdAt: string
}

export type ProofStatus = 'pending' | 'approved' | 'changes_requested'

export interface Proof {
  id: string
  orderId: string
  designId: string
  version: number
  fileName: string
  fileUrl: string
  uploadedBy: string
  uploadedAt: string
  status: ProofStatus
  clientComment?: string
  decidedAt?: string
}

export interface Shipment {
  id: string
  orderId: string
  carrier: string
  trackingNumber: string
  mode: 'air' | 'sea'
  shippedAt: string
  createdBy: string
}

/** Finance-owned. Sales reads status only. */
export interface Invoice {
  id: string
  orderId?: string
  sampleId?: string
  kind: 'advance' | 'balance' | 'sample'
  number: string
  amountMinor: number
  currency: Currency
  status: 'issued' | 'paid'
  issuedAt: string
  paidAt?: string
}

export type RelatedKind = 'lead' | 'company' | 'quote' | 'order' | 'sample'
export interface RelatedRef {
  kind: RelatedKind
  id: string
}

export type TaskType = 'call' | 'send_quote' | 'chase_proof' | 'chase_payment' | 'follow_up' | 'other'

export interface Task {
  id: string
  title: string
  type: TaskType
  dueAt: string
  done: boolean
  doneAt?: string
  assignedTo: string
  related?: RelatedRef
  autoKey?: string
  notes?: string
  createdAt: string
}

export type ActivityKind =
  | 'note'
  | 'call'
  | 'email'
  | 'whatsapp'
  | 'stage_change'
  | 'lead_created'
  | 'assigned'
  | 'converted'
  | 'merged'
  | 'quote_created'
  | 'quote_sent'
  | 'quote_accepted'
  | 'sample'
  | 'proof'
  | 'order'
  | 'shipment'

export interface Activity {
  id: string
  kind: ActivityKind
  text: string
  actorId: string | null
  related: RelatedRef
  companyId?: string
  createdAt: string
}

export type TemplateKey =
  | 'first_reply'
  | 'quote_follow_up'
  | 'sample_follow_up'
  | 'proof_reminder'
  | 'advance_reminder'
  | 'shipping_update'
  | 'announcement'
  | 'custom'

export interface MessageTemplate {
  id: string
  key: TemplateKey
  name: string
  channel: 'email' | 'whatsapp'
  /** Email only: 'html' bodies are full HTML documents with {{variables}}. */
  format?: 'text' | 'html'
  subject: string
  body: string
  updatedAt: string
}

export interface Target {
  id: string
  userId: string
  month: string // YYYY-MM
  revenueUsdMinor: number
  confirmedOrders: number
}

export interface Notification {
  id: string
  userId: string
  kind: string
  text: string
  link: string
  createdAt: string
  read: boolean
  dedupeKey?: string
}

export interface OutboxEmail {
  id: string
  to: string
  subject: string
  body: string
  attachments: string[]
  sentAt: string
  sentBy: string | null
}

export interface SalesSettings {
  /** CONFIRM */
  slaAmberHours: number
  /** CONFIRM */
  slaRedHours: number
  /** CONFIRM */
  quoteValidityDays: number
  /** CONFIRM: 0.10 = 10% */
  discountApprovalThreshold: number
  /** CONFIRM: % of collected payments */
  commissionRate: number
  /** CONFIRM */
  reminderTime: string
  reminderTimezone: string
  defaultTerms: QuoteTerms
  /** Value of 1 unit of currency in USD. Admin/finance maintain this. */
  fxToUsd: Record<Currency, number>
}

// ---------- Marketing (campaigns / bulk announcements) ----------

export type CampaignStatus = 'draft' | 'sending' | 'sent'

export type RecipientSource = 'contact' | 'lead' | 'manual'

export interface CampaignAudience {
  contactIds: string[]
  leadIds: string[]
  /** Raw addresses typed or pasted by the user ("Name <a@b.com>" or "a@b.com"). */
  manual: { email: string; name: string }[]
}

export interface CampaignRecipient {
  email: string
  name: string
  source: RecipientSource
  refId?: string
  status: 'sent' | 'failed' | 'skipped_unsubscribed' | 'skipped_duplicate' | 'skipped_invalid'
  error?: string
  sentAt?: string
}

export interface Campaign {
  id: string
  name: string
  subject: string
  format: 'text' | 'html'
  /** Body with {{variables}}; rendered per recipient at send time. */
  body: string
  templateId?: string
  /** Values for campaign-wide variables found in subject/body, e.g. announcement.title. */
  customVars: Record<string, string>
  audience: CampaignAudience
  status: CampaignStatus
  createdBy: string
  createdAt: string
  updatedAt: string
  sentAt?: string
  recipients: CampaignRecipient[]
}

export interface Suppression {
  email: string
  reason: 'unsubscribed' | 'bounced' | 'manual'
  at: string
}
