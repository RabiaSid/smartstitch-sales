// Lead engine data model (admin-only B2B lead discovery).
// Facts extracted from websites, rule-based scores and human review are kept
// apart, and every fact keeps the URL it came from.

export type BuyerCategory =
  | 'streetwear_brand'
  | 'clothing_brand'
  | 'fashion_retailer'
  | 'apparel_wholesaler'
  | 'private_label_brand'
  | 'promotional_supplier'

export type ProductInterest = 't-shirts' | 'polo-shirts' | 'hoodies' | 'sweatshirts' | 'oversized' | 'sportswear'

export type RunStatus = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled'

export interface SearchResultRow {
  query: string
  title: string
  url: string
  snippet: string
  engine?: string
  retrievedAt: string
}

export interface RunLog {
  at: string
  level: 'info' | 'warn' | 'error'
  msg: string
}

export interface SearchRun {
  id: string
  country: string // ISO-2, required
  city?: string
  locationScope: 'city' | 'country'
  buyerCategory: BuyerCategory
  products: ProductInterest[]
  keyword?: string
  language: string
  queries: string[]
  status: RunStatus
  progress: { queriesDone: number; queriesTotal: number; domainsTotal: number; domainsCrawled: number }
  candidateCount: number
  uniqueCompanyCount: number
  qualifiedCount: number
  requestedLimit?: 10 | 50 | 100
  returnedCount: number
  selectedCompanyIds: string[]
  companyIds: string[]
  parentRunId?: string
  expandedFromCity?: string
  expandedToCountryAt?: string
  excludeCity?: string
  searchResults: SearchResultRow[]
  log: RunLog[]
  error?: string
  createdBy: string
  createdAt: string
  startedAt?: string
  completedAt?: string
}

export interface Evidence {
  url: string
  field: string
  snippet?: string
  collectedAt: string
}

export interface ScoreLine {
  criterion: string
  points: number
  max: number
  evidence: { url: string; snippet: string }[]
}

export type CompanyStatus = 'new' | 'review' | 'qualified' | 'rejected' | 'contacted' | 'interested' | 'customer'
export type ScoreBand = 'high' | 'medium' | 'low' | 'unqualified'

export interface EngineCompany {
  id: string
  name: string
  domain: string
  websiteUrl: string
  country?: string
  city?: string
  description?: string
  businessType: string
  products: ProductInterest[]
  signals: { ownBrand?: boolean; wholesale?: boolean; privateLabel?: boolean; customApparel?: boolean; manufacturer?: boolean }
  score: number
  scoreBand: ScoreBand
  scoreBreakdown: ScoreLine[]
  qualificationReason?: string
  evidence: Evidence[]
  contactPageUrl?: string
  socialUrls: string[]
  phones: string[]
  source: 'searxng' | 'manual' | 'other'
  status: CompanyStatus
  crawl: { status: 'ok' | 'partial' | 'blocked_robots' | 'failed' | 'pending'; pagesFetched: number; error?: string }
  runIds: string[]
  leadId?: string
  reviewNote?: string
  firstDiscoveredAt: string
  lastCheckedAt?: string
}

export type EmailType = 'general' | 'sales' | 'wholesale' | 'info' | 'other' | 'unknown'

export interface EngineContact {
  id: string
  companyId: string
  name?: string
  role?: string
  email?: string
  emailType?: EmailType
  phone?: string
  sourceUrl: string
  discoveredAt: string
  syntaxValid?: boolean
  mxStatus: 'present' | 'absent' | 'unknown'
  verificationStatus: 'publicly_listed' | 'syntax_valid' | 'mx_present' | 'unverified'
  isRoleAddress: boolean
  reviewStatus: 'pending' | 'approved' | 'rejected'
  doNotContact?: boolean
}

export interface EngineSettings {
  searxngUrl: string
  maxPagesPerDomain: number
  crawlConcurrency: number
  crawlDelayMs: number
  requestTimeoutMs: number
  searchPages: number
  qualifyThreshold: number
  userAgent: string
  extraExcludedDomains: string[]
}
