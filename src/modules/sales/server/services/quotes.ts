import 'server-only'
import { CURRENCIES, DECORATIONS, QUOTE_STATUS_LABEL } from '../../config'
import { fillTemplate } from '../../rules/misc'
import {
  addDays,
  canSendQuote,
  listPriceMinor,
  needsDiscountApproval,
  quoteDiscount,
  quoteTotals,
  suggestTier,
  validateQuote,
} from '../../rules/quote'
import { formatMoney } from '../../lib/format'
import type { Currency, Decoration, Order, Quote, QuoteLine, QuoteTerms, SalesUser } from '../../types'
import { HttpError } from '../auth'
import { renderQuotePdf } from '../pdf'
import { getStore, nextNumber, nowIso, uid } from '../store'
import { assertAccess, int, logActivity, managerAndAdminIds, notify, str, userName, visibleFilter } from './common'
import { advanceStage } from './leads'
import { ensureAutoTask } from './tasks'

const EDITABLE: Quote['status'][] = ['draft', 'pending_approval', 'approved']

function sanitizeLine(raw: Record<string, unknown>, currency: Currency): QuoteLine {
  const s = getStore()
  const product = str(raw.product, 80)
  const quantity = Math.max(0, int(raw.quantity, 0))
  const isSample = Boolean(raw.isSample)
  const suggested = listPriceMinor(product, quantity, currency, s.settings.fxToUsd)
  const price = raw.unitPriceMinor === undefined || raw.unitPriceMinor === null || raw.unitPriceMinor === ''
    ? (suggested ?? 0)
    : Math.max(0, int(raw.unitPriceMinor))
  return {
    id: str(raw.id, 40) || uid('ln'),
    product,
    fabric: str(raw.fabric, 80) || 'Cotton',
    gsm: Math.max(0, int(raw.gsm, 240)),
    fit: str(raw.fit, 40) || 'Regular',
    decoration: (DECORATIONS.some((d) => d.id === raw.decoration) ? raw.decoration : 'screen_print') as Decoration,
    colour: str(raw.colour, 60),
    designName: str(raw.designName, 80),
    quantity,
    unitPriceMinor: price,
    isSample,
  }
}

function sanitizeTerms(raw: unknown): QuoteTerms {
  const d = getStore().settings.defaultTerms
  const r = (raw ?? {}) as Record<string, unknown>
  return {
    incoterm: r.incoterm === 'FOB' ? 'FOB' : r.incoterm === 'DAP' ? 'DAP' : d.incoterm,
    advancePercent: d.advancePercent, // 50% advance is a fixed business rule
    balanceRule: str(r.balanceRule, 200) || d.balanceRule,
    paymentMethods: str(r.paymentMethods, 200) || d.paymentMethods,
    freeProof: true,
    leadTime: str(r.leadTime, 200) || d.leadTime,
    freight: r.freight === 'sea' ? 'sea' : r.freight === 'air' ? 'air' : d.freight,
    taxesNote: str(r.taxesNote, 300) || d.taxesNote,
  }
}

/** Re-evaluates approval need after any edit. */
function applyApprovalState(user: SalesUser, q: Quote) {
  const s = getStore().settings
  if (!EDITABLE.includes(q.status)) return
  if (needsDiscountApproval(q, s)) {
    const pct = quoteDiscount(q, s.fxToUsd)
    const ok = q.discountApproval?.approvedAt && q.discountApproval.discountPct + 1e-9 >= pct
    if (ok) {
      q.status = 'approved'
      return
    }
    const alreadyAsked = q.status === 'pending_approval' && q.discountApproval && !q.discountApproval.approvedAt && Math.abs(q.discountApproval.discountPct - pct) < 1e-4
    q.status = 'pending_approval'
    if (!alreadyAsked) {
      q.discountApproval = { requestedAt: nowIso(), requestedBy: user.id, discountPct: Math.round(pct * 1000) / 1000 }
      notify(
        managerAndAdminIds().filter((id) => id !== user.id),
        'discount',
        `${user.name} requests approval: ${(pct * 100).toFixed(1)}% discount on ${q.number} v${q.version}`,
        `/quotes/${q.id}`,
      )
    }
  } else {
    q.status = 'draft'
    q.discountApproval = undefined
  }
}

export function createDraftQuote(
  user: SalesUser,
  input: { companyId: string; contactId: string; leadId?: string; currency?: Currency; notes?: string; lines?: Record<string, unknown>[] },
) {
  const s = getStore()
  const company = s.companies.find((c) => c.id === input.companyId)
  assertAccess(user, company, 'Company')
  const currency: Currency = CURRENCIES.includes(input.currency as Currency) ? input.currency! : 'USD'
  const now = nowIso()
  const id = uid('qt')
  const q: Quote = {
    id,
    number: nextNumber('quote'),
    version: 1,
    rootId: id,
    companyId: company!.id,
    contactId: input.contactId,
    leadId: input.leadId,
    ownerSalesId: company!.ownerSalesId === user.id || user.role === 'admin' || user.isSalesManager ? company!.ownerSalesId : user.id,
    currency,
    lines: (input.lines ?? []).map((l) => sanitizeLine(l, currency)),
    terms: sanitizeTerms(undefined),
    validUntil: addDays(now, s.settings.quoteValidityDays),
    status: 'draft',
    notes: str(input.notes, 2000),
    createdAt: now,
    updatedAt: now,
  }
  applyApprovalState(user, q)
  s.quotes.unshift(q)
  logActivity(user, 'quote_created', `Draft quote ${q.number} created`, { kind: 'quote', id: q.id }, q.companyId)
  return q
}

export function listQuotes(user: SalesUser, f: { status?: string; q?: string; companyId?: string } = {}) {
  sweepQuoteExpiry()
  const s = getStore()
  const vis = visibleFilter(user)
  const q = f.q?.toLowerCase()
  return s.quotes
    .filter(vis)
    .filter((x) => (f.status && f.status !== 'all' ? x.status === f.status : x.status !== 'superseded'))
    .filter((x) => !f.companyId || x.companyId === f.companyId)
    .map((x) => {
      const company = s.companies.find((c) => c.id === x.companyId)
      return { ...x, companyName: company?.name ?? '', country: company?.country ?? '', ownerName: userName(x.ownerSalesId), totals: quoteTotals(x.lines) }
    })
    .filter((x) => !q || [x.number, x.companyName].some((v) => v.toLowerCase().includes(q)))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export function getQuote(user: SalesUser, id: string) {
  const s = getStore()
  const q = s.quotes.find((x) => x.id === id)
  assertAccess(user, q, 'Quote')
  const quote = q!
  const company = s.companies.find((c) => c.id === quote.companyId)!
  const fx = s.settings.fxToUsd
  return {
    quote,
    company,
    contacts: s.contacts.filter((c) => c.companyId === quote.companyId),
    versions: s.quotes.filter((x) => x.rootId === quote.rootId).sort((a, b) => b.version - a.version).map((x) => ({ id: x.id, version: x.version, status: x.status, updatedAt: x.updatedAt })),
    totals: quoteTotals(quote.lines),
    // Staff-only pricing context (tier names + list prices never reach the PDF).
    pricing: quote.lines.map((l) => ({ lineId: l.id, tier: l.isSample ? null : suggestTier(l.quantity), listPriceMinor: l.isSample ? null : listPriceMinor(l.product, l.quantity, quote.currency, fx) })),
    discountPct: quoteDiscount(quote, fx),
    threshold: s.settings.discountApprovalThreshold,
    issues: validateQuote(quote),
    sendCheck: canSendQuote(quote, s.settings),
    order: s.orders.find((o) => o.quoteId === quote.id) ?? null,
    samples: s.samples.filter((x) => x.quoteId === quote.id),
    emails: s.outbox.filter((e) => e.attachments.some((a) => a.includes(quote.number))),
  }
}

export function patchQuote(user: SalesUser, id: string, body: Record<string, unknown>) {
  const s = getStore()
  const q = s.quotes.find((x) => x.id === id)
  assertAccess(user, q, 'Quote')
  const quote = q!
  if (!EDITABLE.includes(quote.status)) throw new HttpError(409, `${QUOTE_STATUS_LABEL[quote.status]} quotes are locked. Duplicate as a new version to change it.`)
  if ('currency' in body && CURRENCIES.includes(body.currency as Currency)) quote.currency = body.currency as Currency
  if ('contactId' in body) {
    const cid = str(body.contactId, 40)
    if (cid && !s.contacts.some((c) => c.id === cid && c.companyId === quote.companyId)) throw new HttpError(400, 'Contact does not belong to this company')
    quote.contactId = cid
  }
  if (Array.isArray(body.lines)) quote.lines = (body.lines as Record<string, unknown>[]).slice(0, 50).map((l) => sanitizeLine(l, quote.currency))
  if ('terms' in body) quote.terms = sanitizeTerms(body.terms)
  if ('validUntil' in body) {
    const v = str(body.validUntil, 40)
    if (v && !Number.isNaN(Date.parse(v))) quote.validUntil = new Date(v).toISOString()
  }
  if ('notes' in body) quote.notes = str(body.notes, 2000)
  quote.updatedAt = nowIso()
  applyApprovalState(user, quote)
  return quote
}

export function approveDiscount(user: SalesUser, id: string) {
  if (user.role !== 'admin') throw new HttpError(403, 'Only admin can approve discounts')
  const s = getStore()
  const q = s.quotes.find((x) => x.id === id)
  if (!q) throw new HttpError(404, 'Quote not found')
  if (q.status !== 'pending_approval') throw new HttpError(409, 'This quote is not waiting for approval')
  const pct = quoteDiscount(q, s.settings.fxToUsd)
  q.discountApproval = { requestedAt: q.discountApproval?.requestedAt ?? nowIso(), requestedBy: q.discountApproval?.requestedBy ?? q.ownerSalesId, approvedAt: nowIso(), approvedBy: user.id, discountPct: pct }
  q.status = 'approved'
  q.updatedAt = nowIso()
  logActivity(user, 'note', `Discount of ${(pct * 100).toFixed(1)}% approved by ${user.name}`, { kind: 'quote', id: q.id }, q.companyId)
  notify([q.ownerSalesId], 'discount', `Discount approved on ${q.number}. You can send it now.`, `/quotes/${q.id}`)
  return q
}

export function templateVars(opts: { contactId?: string; companyId?: string; quote?: Quote; order?: Order; tracking?: string }) {
  const s = getStore()
  const contact = s.contacts.find((c) => c.id === opts.contactId)
  const company = s.companies.find((c) => c.id === opts.companyId)
  return {
    'contact.firstName': contact?.firstName,
    'company.name': company?.name,
    'quote.number': opts.quote ? `${opts.quote.number}${opts.quote.version > 1 ? ` v${opts.quote.version}` : ''}` : undefined,
    'quote.total': opts.quote ? formatMoney(quoteTotals(opts.quote.lines).totalMinor, opts.quote.currency) : undefined,
    'order.number': opts.order?.number,
    tracking: opts.tracking,
  }
}

export async function sendQuote(user: SalesUser, id: string, body: { subject?: string; message?: string } = {}) {
  const s = getStore()
  const q = s.quotes.find((x) => x.id === id)
  assertAccess(user, q, 'Quote')
  const quote = q!
  const check = canSendQuote(quote, s.settings)
  if (!check.ok) throw new HttpError(check.reason === 'needs_approval' ? 403 : 422, check.message, check.reason)
  const contact = s.contacts.find((c) => c.id === quote.contactId)
  if (!contact?.email) throw new HttpError(422, 'The contact has no email address')
  const pdf = await renderQuotePdf(quote)
  const fileId = uid('file')
  const fileName = `${quote.number}-v${quote.version}.pdf`
  s.files[fileId] = { name: fileName, type: 'application/pdf', data: Buffer.from(pdf) }
  const vars = templateVars({ contactId: contact.id, companyId: quote.companyId, quote })
  const subject = str(body.subject, 200) || `Quote ${vars['quote.number']} from SmartStitch`
  const message =
    str(body.message, 5000) ||
    `Hi ${contact.firstName},\n\nPlease find attached our quote ${vars['quote.number']} for ${vars['company.name']} (${vars['quote.total']}). It is valid until ${new Date(quote.validUntil).toDateString()}.\n\nA free digital proof is included before production.\n\n${user.signature}`
  s.outbox.unshift({ id: uid('mail'), to: contact.email, subject, body: fillTemplate(message, vars).text, attachments: [`${fileName}|/api/v1/files/${fileId}`], sentAt: nowIso(), sentBy: user.id })
  quote.status = 'sent'
  quote.sentAt = nowIso()
  quote.updatedAt = quote.sentAt
  logActivity(user, 'quote_sent', `Quote ${quote.number} v${quote.version} emailed to ${contact.email}`, { kind: 'quote', id: quote.id }, quote.companyId)
  advanceStage(user, quote.leadId, 'quote_sent')
  ensureAutoTask(`quote_follow_up:${quote.id}`, {
    title: `Follow up quote ${quote.number} (${s.companies.find((c) => c.id === quote.companyId)?.name})`,
    type: 'follow_up',
    dueAt: addDays(quote.sentAt, 3),
    assignedTo: quote.ownerSalesId,
    related: { kind: 'quote', id: quote.id },
  })
  return quote
}

export function markAccepted(user: SalesUser, id: string, proof: string) {
  const s = getStore()
  const q = s.quotes.find((x) => x.id === id)
  assertAccess(user, q, 'Quote')
  const quote = q!
  if (quote.status !== 'sent') throw new HttpError(409, 'Only a sent quote can be accepted')
  const p = str(proof, 500)
  if (!p) throw new HttpError(400, 'Add proof of acceptance (e.g. "email from client on 12 Nov")')
  quote.status = 'accepted'
  quote.acceptedAt = nowIso()
  quote.acceptanceProof = p
  quote.updatedAt = quote.acceptedAt
  const order = createOrderFromQuote(user, quote)
  logActivity(user, 'quote_accepted', `Quote ${quote.number} marked accepted (${p})`, { kind: 'quote', id: quote.id }, quote.companyId)
  advanceStage(user, quote.leadId, 'won')
  notify([quote.ownerSalesId].filter((x) => x !== user.id), 'quote', `Quote ${quote.number} accepted. Order ${order.number} created.`, `/orders/${order.id}`)
  return { quote, order }
}

function createOrderFromQuote(user: SalesUser | null, quote: Quote): Order {
  const s = getStore()
  const bulk = quote.lines.filter((l) => !l.isSample)
  const byDesign = new Map<string, number>()
  for (const l of bulk) byDesign.set(l.designName || l.product, (byDesign.get(l.designName || l.product) ?? 0) + l.quantity)
  const company = s.companies.find((c) => c.id === quote.companyId)
  const order: Order = {
    id: uid('ord'),
    number: nextNumber('order'),
    quoteId: quote.id,
    companyId: quote.companyId,
    contactId: quote.contactId,
    ownerSalesId: quote.ownerSalesId,
    status: 'PROOF_PENDING',
    currency: quote.currency,
    totalMinor: quoteTotals(bulk).totalMinor,
    designs: [...byDesign].map(([name, quantity]) => ({ id: uid('dsg'), name, quantity })),
    shippingAddress: company?.address ?? '',
    notes: '',
    productionStatus: 'Not started',
    sampleIds: [],
    createdAt: nowIso(),
  }
  // Samples linked to this quote/lead now "adjust on bulk" (finance credits them).
  for (const smp of s.samples) {
    if ((smp.quoteId === quote.id || (quote.leadId && smp.leadId === quote.leadId)) && !smp.bulkOrderId) {
      smp.bulkOrderId = order.id
      order.sampleIds.push(smp.id)
    }
  }
  s.orders.unshift(order)
  logActivity(user, 'order', `Order ${order.number} created (PROOF_PENDING)`, { kind: 'order', id: order.id }, order.companyId)
  return order
}

export function duplicateAsNewVersion(user: SalesUser, id: string) {
  const s = getStore()
  const q = s.quotes.find((x) => x.id === id)
  assertAccess(user, q, 'Quote')
  const src = q!
  if (src.status === 'accepted') throw new HttpError(409, 'Accepted quotes cannot get a new version')
  const latest = Math.max(...s.quotes.filter((x) => x.rootId === src.rootId).map((x) => x.version))
  const now = nowIso()
  const copy: Quote = {
    ...structuredClone(src),
    id: uid('qt'),
    version: latest + 1,
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    validUntil: addDays(now, s.settings.quoteValidityDays),
    sentAt: undefined,
    acceptedAt: undefined,
    acceptanceProof: undefined,
    discountApproval: undefined,
  }
  for (const x of s.quotes) if (x.rootId === src.rootId && ['draft', 'sent', 'pending_approval', 'approved'].includes(x.status)) x.status = 'superseded'
  applyApprovalState(user, copy)
  s.quotes.unshift(copy)
  logActivity(user, 'quote_created', `${copy.number} v${copy.version} created from v${src.version}`, { kind: 'quote', id: copy.id }, copy.companyId)
  return copy
}

export function expireQuote(user: SalesUser, id: string) {
  const q = getStore().quotes.find((x) => x.id === id)
  assertAccess(user, q, 'Quote')
  if (['accepted', 'superseded'].includes(q!.status)) throw new HttpError(409, 'This quote cannot be expired')
  q!.status = 'expired'
  q!.updatedAt = nowIso()
  logActivity(user, 'note', `Quote ${q!.number} v${q!.version} expired`, { kind: 'quote', id: q!.id }, q!.companyId)
  return q!
}

/** Sent quotes past validity auto-expire and notify the owner once. */
export function sweepQuoteExpiry() {
  const s = getStore()
  const now = nowIso()
  for (const q of s.quotes) {
    if (q.status === 'sent' && q.validUntil < now) {
      q.status = 'expired'
      q.updatedAt = now
      notify([q.ownerSalesId], 'quote', `Quote ${q.number} v${q.version} expired`, `/quotes/${q.id}`, `quote_expired:${q.id}`)
    }
  }
}
