import 'server-only'
import { COUNTRIES, LOST_REASONS, PRODUCTS, SOURCES, STAGE_LABEL } from '../../config'
import { duplicateReasons, normCompany, normEmail, normPhone, slaState } from '../../rules/misc'
import { listPriceMinor } from '../../rules/quote'
import type { Lead, LeadSource, LeadStage, LostReason, SalesUser, Utm, WebsiteLead } from '../../types'
import { HttpError } from '../auth'
import { getStore, nextNumber, nowIso, uid } from '../store'
import {
  assertAccess,
  defaultCurrencyFor,
  int,
  logActivity,
  managerAndAdminIds,
  notify,
  str,
  userName,
  visibleFilter,
} from './common'
import { createDraftQuote } from './quotes'

export interface LeadFilters {
  status?: string
  country?: string
  source?: string
  assignee?: string // user id | 'me' | 'unassigned'
  minQty?: number
  maxQty?: number
  maxAgeHours?: number
  from?: string
  to?: string
  q?: string
}

/** Leads a user may see: theirs + unassigned (to claim), or all for managers. */
export function visibleLeads(user: SalesUser) {
  const vis = visibleFilter(user)
  return getStore().leads.filter((l) => !l.mergedInto && (vis(l) || l.assignedTo === null))
}

export function listLeads(user: SalesUser, f: LeadFilters = {}) {
  const now = Date.now()
  const settings = getStore().settings
  const q = f.q?.toLowerCase()
  return visibleLeads(user)
    .filter((l) => {
      if (f.status && f.status !== 'all') {
        if (f.status === 'open' ? ['won', 'lost'].includes(l.status) : l.status !== f.status) return false
      }
      if (f.country && l.country !== f.country) return false
      if (f.source && l.source !== f.source) return false
      if (f.assignee === 'me' && l.assignedTo !== user.id) return false
      if (f.assignee === 'unassigned' && l.assignedTo !== null) return false
      if (f.assignee && !['me', 'unassigned'].includes(f.assignee) && l.assignedTo !== f.assignee) return false
      if (f.minQty && l.quantity < f.minQty) return false
      if (f.maxQty && l.quantity > f.maxQty) return false
      if (f.maxAgeHours && now - Date.parse(l.createdAt) > f.maxAgeHours * 3_600_000) return false
      if (f.from && l.createdAt < f.from) return false
      if (f.to && l.createdAt > f.to) return false
      if (q && ![l.name, l.companyName, l.email, l.number, l.product].some((v) => v.toLowerCase().includes(q))) return false
      return true
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((l) => ({ ...l, assigneeName: userName(l.assignedTo), sla: slaState(l, now, settings) }))
}

export function findDuplicates(lead: Lead) {
  const s = getStore()
  const leads = s.leads
    .filter((o) => o.id !== lead.id && !o.mergedInto)
    .map((o) => ({ lead: o, reasons: duplicateReasons(lead, o) }))
    .filter((d) => d.reasons.length)
  const companies = s.companies.filter(
    (c) => normCompany(c.name) && normCompany(c.name) === normCompany(lead.companyName) && c.id !== lead.companyId,
  )
  return {
    leads: leads.map((d) => ({ id: d.lead.id, number: d.lead.number, name: d.lead.name, companyName: d.lead.companyName, status: d.lead.status, reasons: d.reasons })),
    companies: companies.map((c) => ({ id: c.id, name: c.name })),
  }
}

export function getLead(user: SalesUser, id: string) {
  const s = getStore()
  const lead = s.leads.find((l) => l.id === id && !l.mergedInto)
  assertAccess(user, lead, 'Lead', { allowUnassigned: true })
  const l = lead!
  const related = (k: string, rid: string) => k === 'lead' && rid === l.id
  return {
    lead: { ...l, assigneeName: userName(l.assignedTo), sla: slaState(l, Date.now(), s.settings) },
    activities: s.activities
      .filter((a) => related(a.related.kind, a.related.id) || (l.companyId && a.companyId === l.companyId))
      .map((a) => ({ ...a, actorName: a.actorId ? userName(a.actorId) : 'System' })),
    tasks: s.tasks.filter((t) => t.related?.kind === 'lead' && t.related.id === l.id),
    quotes: s.quotes.filter((q) => q.leadId === l.id && q.status !== 'superseded'),
    samples: s.samples.filter((x) => x.leadId === l.id),
    duplicates: findDuplicates(l),
    website: l.websiteLeadId ? s.websiteLeads.find((w) => w.id === l.websiteLeadId) : undefined,
  }
}

function estimateUsd(product: string, quantity: number) {
  const fx = getStore().settings.fxToUsd
  const unit = listPriceMinor(product, Math.max(quantity, 50), 'USD', fx) ?? 1500
  return unit * quantity
}

export function createLead(
  actor: SalesUser | null,
  input: Partial<Pick<Lead, 'name' | 'email' | 'phone' | 'companyName' | 'country' | 'product' | 'quantity' | 'source' | 'message' | 'utm'>> & { assignedTo?: string | null; websiteLeadId?: string },
  opts: { allowNoContact?: boolean } = {},
) {
  const name = str(input.name, 120)
  const email = str(input.email, 200).toLowerCase()
  const phone = str(input.phone, 40)
  if (!name) throw new HttpError(400, 'Name is required')
  if (!email && !phone && !opts.allowNoContact) throw new HttpError(400, 'Email or phone is required')
  const source = (SOURCES.some((x) => x.id === input.source) ? input.source : 'manual') as LeadSource
  const country = COUNTRIES.some((c) => c.code === input.country) ? input.country! : str(input.country, 2).toUpperCase() || 'US'
  const product = str(input.product, 80) || PRODUCTS[0]
  const quantity = Math.max(0, int(input.quantity, 0))
  const now = nowIso()
  const lead: Lead = {
    id: uid('lead'),
    number: nextNumber('lead'),
    name,
    email,
    phone,
    companyName: str(input.companyName, 160) || name,
    country,
    product,
    quantity,
    source,
    message: str(input.message, 5000),
    status: 'new',
    assignedTo: input.assignedTo ?? null,
    createdAt: now,
    firstResponseAt: null,
    stageChangedAt: now,
    valueEstimateMinor: estimateUsd(product, quantity),
    websiteLeadId: input.websiteLeadId,
    ...(input.utm ? { utm: input.utm } : {}),
  }
  getStore().leads.unshift(lead)
  logActivity(actor, 'lead_created', actor ? `Lead added manually (${source})` : `Lead arrived from ${SOURCES.find((x) => x.id === source)?.label ?? source}`, { kind: 'lead', id: lead.id })
  if (lead.assignedTo && lead.assignedTo !== actor?.id) {
    notify([lead.assignedTo], 'lead', `New lead assigned: ${lead.name} (${lead.companyName})`, `/leads/${lead.id}`)
  }
  if (!lead.assignedTo) {
    // Manual assignment is the default (round-robin is phase 2): ping managers.
    notify(managerAndAdminIds(), 'lead', `New ${source} lead: ${lead.name}, ${lead.quantity} x ${lead.product}`, `/leads/${lead.id}`)
  }
  return lead
}

// ---------- inbound form rows (website, client dashboard, landing pages) ----------

const UTM_KEYS = ['source', 'medium', 'campaign', 'term', 'content', 'referrer', 'landingPage'] as const
function pickUtm(body: Record<string, unknown>): Utm | undefined {
  const raw = (body.utm && typeof body.utm === 'object' ? body.utm : {}) as Record<string, unknown>
  const utm: Utm = {}
  for (const k of UTM_KEYS) {
    const v = str(raw[k] ?? body[`utm_${k}`], 300)
    if (v) utm[k] = v
  }
  return Object.keys(utm).length ? utm : undefined
}

const PAID = /^(cpc|ppc|paid|paid[_-]?social|paidsocial|ads?|display|sponsored)$/i
const PLATFORM: [RegExp, LeadSource][] = [
  [/instagram|^ig$/i, 'instagram'],
  [/facebook|^fb$|^meta$/i, 'facebook'],
  [/linkedin|^li$/i, 'linkedin'],
  [/threads/i, 'threads'],
]
/** Paid campaign -> ads; otherwise the platform in utm_source; otherwise what the form said. */
export function sourceFor(utm: Utm | undefined, declared: unknown): LeadSource {
  if (utm?.medium && PAID.test(utm.medium)) return 'ads'
  for (const [re, src] of PLATFORM) if (utm?.source && re.test(utm.source)) return src
  const d = typeof declared === 'string' ? declared : ''
  const allowed: LeadSource[] = ['website', 'client_dashboard', 'instagram', 'facebook', 'linkedin', 'threads', 'ads']
  return allowed.includes(d as LeadSource) ? (d as LeadSource) : 'website'
}

function countryCode(v: unknown): { code: string; unknown?: string } {
  const t = str(v, 80)
  if (!t) return { code: '' }
  if (/^[a-z]{2}$/i.test(t)) return { code: t.toUpperCase() }
  const hit = COUNTRIES.find((c) => c.name.toLowerCase() === t.toLowerCase())
  return hit ? { code: hit.code } : { code: '', unknown: t }
}

/**
 * Any form row -> `sales_leads_inbox` -> imported into `sales_leads` at once.
 * Accepts the sales field names (name, company, country, product, quantity,
 * message) and the website form names (contactName, companyName,
 * deliveryCountry, productType, quantityRange, designRequirements).
 */
export function receiveWebsiteLead(body: Record<string, unknown>) {
  const s = getStore()
  const utm = pickUtm(body)
  const country = countryCode(body.country ?? body.deliveryCountry)
  const range = str(body.quantityRange, 60)
  const declared = str(body.form ?? body.source, 60)
  const source = sourceFor(utm, declared)
  const extra = [
    declared && declared !== source && `Form: ${declared}`,
    range && `Quantity: ${range}`,
    country.unknown && `Delivery country: ${country.unknown}`,
    body.hasVatNumber === true && 'Has VAT number: yes',
  ].filter(Boolean)
  const message = [str(body.message ?? body.designRequirements, 5000), ...extra].filter(Boolean).join('\n')
  const w: WebsiteLead = {
    id: uid('wl'),
    name: str(body.name ?? body.contactName, 120),
    email: str(body.email, 200).toLowerCase(),
    phone: str(body.phone, 40),
    company: str(body.company ?? body.companyName, 160),
    country: country.code,
    product: str(body.product ?? body.productType, 80),
    quantity: int(body.quantity, 0) || int(range.match(/\d[\d,]*/)?.[0]?.replace(/,/g, ''), 0),
    message: message.slice(0, 5000),
    source,
    ...(utm ? { utm } : {}),
    createdAt: nowIso(),
    importedLeadId: null,
  }
  if (!w.name || (!w.email && !w.phone)) throw new HttpError(400, 'Name and email or phone are required')
  s.websiteLeads.unshift(w)
  importWebsiteLeads()
  return w
}

/** Idempotent import job: every un-imported inbox row becomes a lead. */
export function importWebsiteLeads() {
  const s = getStore()
  let imported = 0
  for (const w of s.websiteLeads) {
    if (w.importedLeadId) continue
    const lead = createLead(null, {
      name: w.name, email: w.email, phone: w.phone, companyName: w.company, country: w.country,
      product: w.product, quantity: w.quantity, message: w.message, source: w.source, websiteLeadId: w.id, utm: w.utm,
    })
    w.importedLeadId = lead.id
    imported++
  }
  return { imported }
}

const STAGE_ORDER: LeadStage[] = ['new', 'contacted', 'qualified', 'quote_sent', 'sample', 'negotiation', 'won', 'lost']

function markResponded(lead: Lead) {
  if (!lead.firstResponseAt) lead.firstResponseAt = nowIso()
}

export function setStage(user: SalesUser, id: string, stage: LeadStage, opts: { lostReason?: LostReason; lostNote?: string } = {}) {
  const lead = getStore().leads.find((l) => l.id === id)
  assertAccess(user, lead, 'Lead')
  const l = lead!
  if (!STAGE_ORDER.includes(stage)) throw new HttpError(400, 'Unknown stage')
  if (stage === 'lost') {
    if (!opts.lostReason || !LOST_REASONS.some((r) => r.id === opts.lostReason)) throw new HttpError(400, 'A lost reason is required')
    l.lostReason = opts.lostReason
    l.lostNote = str(opts.lostNote, 500)
  } else {
    l.lostReason = undefined
    l.lostNote = undefined
  }
  if (l.status === stage) return l
  const from = l.status
  l.status = stage
  l.stageChangedAt = nowIso()
  if (stage !== 'new') markResponded(l)
  logActivity(user, 'stage_change', `Stage: ${STAGE_LABEL[from]} → ${STAGE_LABEL[stage]}${stage === 'lost' ? ` (${LOST_REASONS.find((r) => r.id === opts.lostReason)!.label})` : ''}`, { kind: 'lead', id: l.id }, l.companyId)
  return l
}

/** Moves a lead forward only (used by quote/sample events). */
export function advanceStage(user: SalesUser | null, leadId: string | undefined, stage: LeadStage) {
  if (!leadId) return
  const l = getStore().leads.find((x) => x.id === leadId)
  if (!l || l.status === 'lost' || l.status === 'won') return
  if (STAGE_ORDER.indexOf(stage) <= STAGE_ORDER.indexOf(l.status)) return
  const from = l.status
  l.status = stage
  l.stageChangedAt = nowIso()
  markResponded(l)
  logActivity(user, 'stage_change', `Stage: ${STAGE_LABEL[from]} → ${STAGE_LABEL[stage]}`, { kind: 'lead', id: l.id }, l.companyId)
}

export function patchLead(user: SalesUser, id: string, body: Record<string, unknown>) {
  const s = getStore()
  const lead = s.leads.find((l) => l.id === id && !l.mergedInto)
  // Claiming an unassigned lead is allowed; anything else needs ownership.
  const claiming = body.assignedTo === user.id && lead?.assignedTo === null
  assertAccess(user, lead, 'Lead', { allowUnassigned: claiming })
  const l = lead!
  if ('assignedTo' in body) {
    const to = body.assignedTo === null ? null : str(body.assignedTo, 40)
    if (to && !s.users.some((u) => u.id === to)) throw new HttpError(400, 'Unknown user')
    if (to !== user.id && to !== l.assignedTo && !(user.role === 'admin' || user.isSalesManager)) {
      throw new HttpError(403, 'Only a manager can assign leads to someone else')
    }
    if (to !== l.assignedTo) {
      l.assignedTo = to
      logActivity(user, 'assigned', `Assigned to ${userName(to)}`, { kind: 'lead', id: l.id }, l.companyId)
      if (to && to !== user.id) notify([to], 'lead', `New lead assigned: ${l.name} (${l.companyName})`, `/leads/${l.id}`)
    }
  }
  for (const k of ['name', 'email', 'phone', 'companyName', 'product', 'message'] as const) {
    if (k in body) l[k] = str(body[k], k === 'message' ? 5000 : 200)
  }
  if ('country' in body) l.country = str(body.country, 2).toUpperCase()
  if ('quantity' in body) {
    l.quantity = Math.max(0, int(body.quantity))
    l.valueEstimateMinor = estimateUsd(l.product, l.quantity)
  }
  if ('valueEstimateMinor' in body) l.valueEstimateMinor = Math.max(0, int(body.valueEstimateMinor))
  return l
}

export function mergeLeads(user: SalesUser, keepId: string, otherId: string) {
  const s = getStore()
  const keep = s.leads.find((l) => l.id === keepId && !l.mergedInto)
  const other = s.leads.find((l) => l.id === otherId && !l.mergedInto)
  assertAccess(user, keep, 'Lead')
  assertAccess(user, other, 'Lead', { allowUnassigned: true })
  if (keepId === otherId) throw new HttpError(400, 'Cannot merge a lead into itself')
  const k = keep!
  const o = other!
  // Fill gaps on the kept lead, append the other message, move history.
  for (const f of ['email', 'phone', 'companyName', 'product'] as const) if (!k[f] && o[f]) k[f] = o[f]
  if (o.message) k.message = `${k.message}\n\n--- Merged from ${o.number} ---\n${o.message}`.trim()
  k.quantity = Math.max(k.quantity, o.quantity)
  if (!k.firstResponseAt && o.firstResponseAt) k.firstResponseAt = o.firstResponseAt
  for (const a of s.activities) if (a.related.kind === 'lead' && a.related.id === o.id) a.related = { kind: 'lead', id: k.id }
  for (const t of s.tasks) if (t.related?.kind === 'lead' && t.related.id === o.id) t.related = { kind: 'lead', id: k.id }
  for (const q of s.quotes) if (q.leadId === o.id) q.leadId = k.id
  for (const x of s.samples) if (x.leadId === o.id) x.leadId = k.id
  o.mergedInto = k.id
  logActivity(user, 'merged', `Merged ${o.number} (${o.name}) into this lead`, { kind: 'lead', id: k.id }, k.companyId)
  return k
}

export interface ConvertInput {
  companyId?: string
  companyName?: string
  country?: string
  contactId?: string
}

/** Lead → company + contact + draft quote + activity (acceptance check #5). */
export function convertLead(user: SalesUser, id: string, input: ConvertInput = {}) {
  const s = getStore()
  const lead = s.leads.find((l) => l.id === id && !l.mergedInto)
  assertAccess(user, lead, 'Lead')
  const l = lead!
  if (l.status === 'lost') throw new HttpError(409, 'Reopen the lead before converting')

  let company = input.companyId ? s.companies.find((c) => c.id === input.companyId) : undefined
  if (input.companyId && !company) throw new HttpError(400, 'Company not found')
  if (!company && l.companyId) company = s.companies.find((c) => c.id === l.companyId)
  if (!company) {
    company = {
      id: uid('co'),
      name: str(input.companyName, 160) || l.companyName,
      country: str(input.country, 2).toUpperCase() || l.country,
      ownerSalesId: l.assignedTo ?? user.id,
      createdAt: nowIso(),
    }
    s.companies.unshift(company)
  }

  let contact = input.contactId ? s.contacts.find((c) => c.id === input.contactId && c.companyId === company!.id) : undefined
  if (!contact) {
    contact = s.contacts.find(
      (c) => c.companyId === company!.id && ((l.email && normEmail(c.email) === normEmail(l.email)) || (normPhone(l.phone) && normPhone(c.phone) === normPhone(l.phone))),
    )
  }
  if (!contact) {
    const [firstName, ...rest] = l.name.split(/\s+/)
    contact = {
      id: uid('ct'),
      companyId: company.id,
      firstName: firstName ?? l.name,
      lastName: rest.join(' '),
      email: l.email,
      phone: l.phone,
      isPrimary: !s.contacts.some((c) => c.companyId === company!.id),
    }
    s.contacts.push(contact)
  }

  if (!l.assignedTo) l.assignedTo = user.id
  l.companyId = company.id
  l.contactId = contact.id

  const currency = defaultCurrencyFor(company.country)
  const quote = createDraftQuote(user, {
    companyId: company.id,
    contactId: contact.id,
    leadId: l.id,
    currency,
    notes: l.message ? `From lead ${l.number}: ${l.message.slice(0, 500)}` : '',
    lines: [{ product: l.product, quantity: Math.max(l.quantity, 50), designName: 'Design A' }],
  })
  advanceStage(user, l.id, 'qualified')
  logActivity(user, 'converted', `Converted to ${company.name} / ${contact.firstName} ${contact.lastName}; draft quote ${quote.number} created`, { kind: 'lead', id: l.id }, company.id)
  return { lead: l, company, contact, quote }
}

export function pipeline(user: SalesUser) {
  const s = getStore()
  const vis = visibleFilter(user)
  const now = Date.now()
  return s.leads
    .filter((l) => !l.mergedInto && vis(l))
    .map((l) => {
      const q = s.quotes
        .filter((x) => x.leadId === l.id && !['superseded', 'expired', 'rejected'].includes(x.status))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
      const next = s.tasks
        .filter((t) => !t.done && t.related?.kind === 'lead' && t.related.id === l.id)
        .sort((a, b) => a.dueAt.localeCompare(b.dueAt))[0]
      return {
        id: l.id,
        number: l.number,
        name: l.name,
        companyName: l.companyName,
        country: l.country,
        quantity: l.quantity,
        status: l.status,
        assigneeName: userName(l.assignedTo),
        valueUsdMinor: q ? Math.round(q.lines.reduce((sum, x) => sum + x.quantity * x.unitPriceMinor, 0) * s.settings.fxToUsd[q.currency]) : l.valueEstimateMinor,
        daysInStage: Math.floor((now - Date.parse(l.stageChangedAt)) / 86_400_000),
        nextFollowUp: next?.dueAt ?? null,
        lostReason: l.lostReason,
      }
    })
}
