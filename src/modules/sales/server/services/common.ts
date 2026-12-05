import 'server-only'
import { canAccess, seesWholeTeam, toUsdMinor } from '../../rules/misc'
import type { Activity, Currency, Notification, Order, RelatedRef, SalesUser } from '../../types'
import { HttpError } from '../auth'
import { getStore, nowIso, uid } from '../store'

export { seesWholeTeam }

export function logActivity(
  actor: SalesUser | null,
  kind: Activity['kind'],
  text: string,
  related: RelatedRef,
  companyId?: string,
) {
  const a: Activity = { id: uid('act'), kind, text, actorId: actor?.id ?? null, related, companyId, createdAt: nowIso() }
  getStore().activities.unshift(a)
  return a
}

export function notify(userIds: string[], kind: string, text: string, link: string, dedupeKey?: string) {
  const s = getStore()
  for (const userId of new Set(userIds)) {
    const key = dedupeKey ? `${dedupeKey}:${userId}` : undefined
    if (key && s.notifications.some((n) => n.dedupeKey === key)) continue
    const n: Notification = { id: uid('ntf'), userId, kind, text, link, createdAt: nowIso(), read: false, dedupeKey: key }
    s.notifications.unshift(n)
  }
}

export function managerAndAdminIds() {
  return getStore()
    .users.filter((u) => u.role === 'admin' || u.isSalesManager)
    .map((u) => u.id)
}

export function userName(id: string | null | undefined) {
  if (!id) return 'Unassigned'
  return getStore().users.find((u) => u.id === id)?.name ?? 'Unknown'
}

/** 404 (not 403) for out-of-scope records so IDs don't leak. */
export function assertAccess(
  user: SalesUser,
  rec: { assignedTo?: string | null; ownerSalesId?: string | null } | undefined,
  what: string,
  opts?: { allowUnassigned?: boolean },
) {
  if (!rec || !canAccess(user, rec, opts)) throw new HttpError(404, `${what} not found`)
}

export function visibleFilter(user: SalesUser) {
  const all = seesWholeTeam(user)
  return <T extends { assignedTo?: string | null; ownerSalesId?: string | null }>(r: T) =>
    all || r.assignedTo === user.id || r.ownerSalesId === user.id
}

export function usd(amountMinor: number, currency: Currency) {
  return toUsdMinor(amountMinor, currency, getStore().settings.fxToUsd)
}

export function paymentStatus(order: Order) {
  const inv = getStore().invoices.filter((i) => i.orderId === order.id)
  const adv = inv.find((i) => i.kind === 'advance')
  const bal = inv.find((i) => i.kind === 'balance')
  const state = (i?: (typeof inv)[number]) => (!i ? 'not_issued' : i.status === 'paid' ? 'confirmed' : 'pending')
  return {
    advance: state(adv),
    balance: state(bal),
    balanceConfirmed: bal?.status === 'paid',
    advanceIssuedAt: adv?.issuedAt,
    invoices: inv.map((i) => ({ id: i.id, number: i.number, kind: i.kind, status: i.status, amountMinor: i.amountMinor, currency: i.currency, issuedAt: i.issuedAt, paidAt: i.paidAt })),
  } as const
}

export function defaultCurrencyFor(country: string): Currency {
  if (country === 'AE') return 'AED'
  if (country === 'GB') return 'GBP'
  return 'USD'
}

export function str(v: unknown, max = 2000): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : ''
}
export function int(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v) : NaN
  return Number.isFinite(n) ? Math.round(n) : fallback
}
