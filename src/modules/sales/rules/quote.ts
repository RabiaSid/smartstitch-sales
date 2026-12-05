// Pure quote rules. No I/O, safe on client and server.
import { BULK_MOQ_PER_DESIGN, PRICE_LIST_USD, TIERS } from '../config.ts'
import type { Currency, Quote, QuoteLine, SalesSettings, Tier } from '../types.ts'

export function suggestTier(quantity: number): Tier | null {
  if (quantity < BULK_MOQ_PER_DESIGN) return null
  return TIERS.find((t) => quantity >= t.min && (t.max === null || quantity <= t.max))!.id
}

/** Tier list price for one piece, in the quote currency's minor units. */
export function listPriceMinor(
  product: string,
  quantity: number,
  currency: Currency,
  fxToUsd: Record<Currency, number>,
): number | null {
  const tier = suggestTier(quantity)
  const row = PRICE_LIST_USD[product]
  if (!tier || !row) return null
  return Math.round(row[tier] / fxToUsd[currency])
}

export function lineTotalMinor(line: Pick<QuoteLine, 'quantity' | 'unitPriceMinor'>) {
  return line.quantity * line.unitPriceMinor
}

export function quoteTotals(lines: QuoteLine[]) {
  let bulkMinor = 0
  let sampleMinor = 0
  let bulkPieces = 0
  for (const l of lines) {
    const t = lineTotalMinor(l)
    if (l.isSample) sampleMinor += t
    else {
      bulkMinor += t
      bulkPieces += l.quantity
    }
  }
  return { bulkMinor, sampleMinor, totalMinor: bulkMinor + sampleMinor, bulkPieces }
}

/** Discount of a bulk line vs its tier list price (0.12 = 12% below list). */
export function lineDiscount(line: QuoteLine, currency: Currency, fx: Record<Currency, number>): number {
  if (line.isSample) return 0
  const list = listPriceMinor(line.product, line.quantity, currency, fx)
  if (!list || line.unitPriceMinor >= list) return 0
  return (list - line.unitPriceMinor) / list
}

/** Largest bulk-line discount. One deep line is enough to need approval. */
export function quoteDiscount(quote: Pick<Quote, 'lines' | 'currency'>, fx: Record<Currency, number>) {
  return quote.lines.reduce((max, l) => Math.max(max, lineDiscount(l, quote.currency, fx)), 0)
}

export function needsDiscountApproval(
  quote: Pick<Quote, 'lines' | 'currency'>,
  settings: Pick<SalesSettings, 'discountApprovalThreshold' | 'fxToUsd'>,
) {
  // Round to basis points so 10.00% is not treated as "above" 10%.
  const d = Math.round(quoteDiscount(quote, settings.fxToUsd) * 10000) / 10000
  return d > settings.discountApprovalThreshold
}

export interface QuoteIssue {
  lineId?: string
  message: string
}

export function validateQuote(quote: Pick<Quote, 'lines' | 'contactId' | 'validUntil'>): QuoteIssue[] {
  const issues: QuoteIssue[] = []
  if (!quote.contactId) issues.push({ message: 'Pick a contact to send the quote to.' })
  if (quote.lines.length === 0) issues.push({ message: 'Add at least one line.' })
  for (const l of quote.lines) {
    if (!l.product) issues.push({ lineId: l.id, message: 'Product is required.' })
    if (!Number.isInteger(l.quantity) || l.quantity < 1) {
      issues.push({ lineId: l.id, message: 'Quantity must be at least 1.' })
    } else if (!l.isSample && l.quantity < BULK_MOQ_PER_DESIGN) {
      issues.push({
        lineId: l.id,
        message: `Bulk needs at least ${BULK_MOQ_PER_DESIGN} pieces per design (${l.designName || 'this design'} has ${l.quantity}). Raise the quantity or tag it as a sample.`,
      })
    }
    if (!(l.unitPriceMinor > 0)) issues.push({ lineId: l.id, message: 'Unit price must be above 0.' })
  }
  return issues
}

export type SendCheck = { ok: true } | { ok: false; reason: 'invalid' | 'needs_approval' | 'status'; message: string }

export function canSendQuote(quote: Quote, settings: SalesSettings): SendCheck {
  if (!['draft', 'approved', 'sent', 'pending_approval'].includes(quote.status)) {
    return { ok: false, reason: 'status', message: `A ${quote.status} quote cannot be sent.` }
  }
  const issues = validateQuote(quote)
  if (issues.length) return { ok: false, reason: 'invalid', message: issues[0]!.message }
  if (needsDiscountApproval(quote, settings)) {
    const pct = quoteDiscount(quote, settings.fxToUsd)
    const approved = quote.discountApproval?.approvedAt && quote.discountApproval.discountPct + 1e-9 >= pct
    if (!approved) {
      return {
        ok: false,
        reason: 'needs_approval',
        message: `Discount of ${(pct * 100).toFixed(1)}% is above the ${(settings.discountApprovalThreshold * 100).toFixed(0)}% limit. Admin approval is needed before sending.`,
      }
    }
  }
  return { ok: true }
}

export function addDays(iso: string, days: number) {
  const d = new Date(iso)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString()
}
