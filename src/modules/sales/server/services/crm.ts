import 'server-only'
import type { Contact, SalesUser } from '../../types'
import { HttpError } from '../auth'
import { getStore, nowIso, uid } from '../store'
import { assertAccess, logActivity, paymentStatus, str, usd, userName, visibleFilter } from './common'
import { relatedLabel } from './tasks'

export function listCompanies(user: SalesUser, f: { q?: string; country?: string; owner?: string } = {}) {
  const s = getStore()
  const vis = visibleFilter(user)
  const q = f.q?.toLowerCase()
  return s.companies
    .filter(vis)
    .filter((c) => !f.country || c.country === f.country)
    .filter((c) => !f.owner || c.ownerSalesId === f.owner)
    .filter((c) => !q || c.name.toLowerCase().includes(q))
    .map((c) => {
      const acts = s.activities.filter((a) => a.companyId === c.id)
      const orders = s.orders.filter((o) => o.companyId === c.id)
      const lifetimeUsdMinor = s.invoices
        .filter((i) => i.status === 'paid' && orders.some((o) => o.id === i.orderId))
        .reduce((sum, i) => sum + usd(i.amountMinor, i.currency), 0)
      const openDeals =
        s.leads.filter((l) => l.companyId === c.id && !l.mergedInto && !['won', 'lost'].includes(l.status)).length +
        s.quotes.filter((x) => x.companyId === c.id && ['draft', 'pending_approval', 'approved', 'sent'].includes(x.status)).length
      return {
        ...c,
        ownerName: userName(c.ownerSalesId),
        lastActivityAt: acts[0]?.createdAt ?? c.createdAt,
        openDeals,
        lifetimeUsdMinor,
        primaryContact: s.contacts.find((x) => x.companyId === c.id && x.isPrimary) ?? null,
      }
    })
    .sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt))
}

export function getCompany(user: SalesUser, id: string) {
  const s = getStore()
  const c = s.companies.find((x) => x.id === id)
  assertAccess(user, c, 'Company')
  const company = c!
  const orders = s.orders.filter((o) => o.companyId === company.id)
  return {
    company: { ...company, ownerName: userName(company.ownerSalesId) },
    contacts: s.contacts.filter((x) => x.companyId === company.id),
    leads: s.leads.filter((l) => l.companyId === company.id && !l.mergedInto),
    quotes: s.quotes.filter((q) => q.companyId === company.id && q.status !== 'superseded'),
    orders: orders.map((o) => ({ id: o.id, number: o.number, status: o.status, currency: o.currency, totalMinor: o.totalMinor, createdAt: o.createdAt })),
    invoices: orders.flatMap((o) => paymentStatus(o).invoices.map((i) => ({ ...i, orderNumber: o.number }))),
    files: [
      ...s.proofs.filter((p) => orders.some((o) => o.id === p.orderId)).map((p) => ({ name: `${p.fileName} (proof v${p.version})`, url: p.fileUrl, at: p.uploadedAt })),
      ...s.outbox.filter((m) => s.contacts.some((x) => x.companyId === company.id && x.email === m.to)).flatMap((m) => m.attachments.map((a) => ({ name: a.split('|')[0]!, url: a.split('|')[1]!, at: m.sentAt }))),
    ],
    activities: s.activities.filter((a) => a.companyId === company.id).map((a) => ({ ...a, actorName: a.actorId ? userName(a.actorId) : 'System', relatedInfo: relatedLabel(a.related) })),
  }
}

export function createCompany(user: SalesUser, body: Record<string, unknown>) {
  const name = str(body.name, 160)
  if (!name) throw new HttpError(400, 'Company name is required')
  const c = {
    id: uid('co'),
    name,
    country: str(body.country, 2).toUpperCase() || 'US',
    ownerSalesId: user.role === 'admin' || user.isSalesManager ? str(body.ownerSalesId, 40) || user.id : user.id,
    website: str(body.website, 200),
    address: str(body.address, 500),
    createdAt: nowIso(),
  }
  getStore().companies.unshift(c)
  logActivity(user, 'note', `Company created`, { kind: 'company', id: c.id }, c.id)
  return c
}

export function patchCompany(user: SalesUser, id: string, body: Record<string, unknown>) {
  const c = getStore().companies.find((x) => x.id === id)
  assertAccess(user, c, 'Company')
  for (const k of ['name', 'website', 'address', 'notes'] as const) if (k in body) c![k] = str(body[k], 500)
  if ('country' in body) c!.country = str(body.country, 2).toUpperCase()
  if ('ownerSalesId' in body) {
    if (!(user.role === 'admin' || user.isSalesManager)) throw new HttpError(403, 'Only a manager can change the owner')
    c!.ownerSalesId = str(body.ownerSalesId, 40)
  }
  return c!
}

export function listContacts(user: SalesUser, companyId: string) {
  const c = getStore().companies.find((x) => x.id === companyId)
  assertAccess(user, c, 'Company')
  return getStore().contacts.filter((x) => x.companyId === companyId)
}

export function createContact(user: SalesUser, companyId: string, body: Record<string, unknown>) {
  const s = getStore()
  const c = s.companies.find((x) => x.id === companyId)
  assertAccess(user, c, 'Company')
  const firstName = str(body.firstName, 80)
  if (!firstName) throw new HttpError(400, 'First name is required')
  const contact: Contact = {
    id: uid('ct'),
    companyId,
    firstName,
    lastName: str(body.lastName, 80),
    email: str(body.email, 200).toLowerCase(),
    phone: str(body.phone, 40),
    title: str(body.title, 80),
    isPrimary: !s.contacts.some((x) => x.companyId === companyId) || Boolean(body.isPrimary),
  }
  if (contact.isPrimary) for (const x of s.contacts) if (x.companyId === companyId) x.isPrimary = false
  s.contacts.push(contact)
  return contact
}
