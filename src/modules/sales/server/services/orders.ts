import 'server-only'
import { CURRENCIES, SAMPLE_STATUSES } from '../../config'
import { addDays } from '../../rules/quote'
import type { Currency, Order, SalesUser, Sample, SampleStatus } from '../../types'
import { HttpError } from '../auth'
import { getStore, nextNumber, nowIso, uid } from '../store'
import { assertAccess, int, logActivity, notify, paymentStatus, str, userName, visibleFilter } from './common'
import { advanceStage } from './leads'
import { ensureAutoTask } from './tasks'

// ---------- Orders (sales view: NO costs or margins) ----------

/** Only these fields leave the server for sales. */
function salesOrderView(o: Order) {
  const s = getStore()
  const company = s.companies.find((c) => c.id === o.companyId)
  const proofs = s.proofs.filter((p) => p.orderId === o.id)
  const pay = paymentStatus(o)
  return {
    id: o.id,
    number: o.number,
    quoteId: o.quoteId,
    companyId: o.companyId,
    companyName: company?.name ?? '',
    country: company?.country ?? '',
    contactId: o.contactId,
    ownerSalesId: o.ownerSalesId,
    ownerName: userName(o.ownerSalesId),
    status: o.status,
    currency: o.currency,
    totalMinor: o.totalMinor,
    designs: o.designs,
    requestedDeliveryDate: o.requestedDeliveryDate,
    shippingAddress: o.shippingAddress,
    notes: o.notes,
    productionStatus: o.productionStatus,
    sampleIds: o.sampleIds,
    createdAt: o.createdAt,
    payment: pay,
    proofSummary: {
      pending: proofs.filter((p) => p.status === 'pending').length,
      changes: proofs.filter((p) => p.status === 'changes_requested' && isLatest(p.id)).length,
      approvedDesigns: o.designs.filter((d) => latestProof(o.id, d.id)?.status === 'approved').length,
    },
    shipment: s.shipments.find((x) => x.orderId === o.id) ?? null,
  }
}
export type SalesOrderView = ReturnType<typeof salesOrderView>

function latestProof(orderId: string, designId: string) {
  return getStore()
    .proofs.filter((p) => p.orderId === orderId && p.designId === designId)
    .sort((a, b) => b.version - a.version)[0]
}
function isLatest(proofId: string) {
  const p = getStore().proofs.find((x) => x.id === proofId)!
  return latestProof(p.orderId, p.designId)?.id === p.id
}

export function listOrders(user: SalesUser, f: { status?: string; q?: string; companyId?: string } = {}) {
  const vis = visibleFilter(user)
  const q = f.q?.toLowerCase()
  return getStore()
    .orders.filter(vis)
    .filter((o) => !f.status || f.status === 'all' || o.status === f.status)
    .filter((o) => !f.companyId || o.companyId === f.companyId)
    .map(salesOrderView)
    .filter((o) => !q || [o.number, o.companyName].some((v) => v.toLowerCase().includes(q)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function getOrder(user: SalesUser, id: string) {
  const s = getStore()
  const o = s.orders.find((x) => x.id === id)
  assertAccess(user, o, 'Order')
  const order = o!
  return {
    order: salesOrderView(order),
    contact: s.contacts.find((c) => c.id === order.contactId) ?? null,
    proofs: s.proofs.filter((p) => p.orderId === order.id).sort((a, b) => b.version - a.version),
    samples: s.samples.filter((x) => order.sampleIds.includes(x.id)),
    activities: s.activities.filter((a) => a.related.kind === 'order' && a.related.id === order.id).map((a) => ({ ...a, actorName: a.actorId ? userName(a.actorId) : 'System' })),
  }
}

export function patchOrder(user: SalesUser, id: string, body: Record<string, unknown>) {
  const o = getStore().orders.find((x) => x.id === id)
  assertAccess(user, o, 'Order')
  const order = o!
  const allowed = ['requestedDeliveryDate', 'shippingAddress', 'notes']
  const blocked = Object.keys(body).filter((k) => !allowed.includes(k))
  if (blocked.length) throw new HttpError(403, `Sales cannot change: ${blocked.join(', ')}`)
  if ('requestedDeliveryDate' in body) {
    const d = str(body.requestedDeliveryDate, 10)
    order.requestedDeliveryDate = /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined
  }
  if ('shippingAddress' in body) order.shippingAddress = str(body.shippingAddress, 500)
  if ('notes' in body) order.notes = str(body.notes, 2000)
  logActivity(user, 'note', `Order details updated (${Object.keys(body).join(', ')})`, { kind: 'order', id: order.id }, order.companyId)
  return salesOrderView(order)
}

export function uploadProof(user: SalesUser, orderId: string, input: { designId: string; file: { name: string; type: string; data: Buffer } }) {
  const s = getStore()
  const o = s.orders.find((x) => x.id === orderId)
  assertAccess(user, o, 'Order')
  const order = o!
  const design = order.designs.find((d) => d.id === input.designId)
  if (!design) throw new HttpError(400, 'Pick a design for this proof')
  if (!/^(image\/(png|jpe?g|webp|svg\+xml)|application\/pdf)$/.test(input.file.type)) throw new HttpError(400, 'Proof must be an image or PDF')
  if (input.file.data.length > 10 * 1024 * 1024) throw new HttpError(400, 'Proof must be under 10 MB')
  if (['SHIPPED', 'DELIVERED', 'CANCELLED'].includes(order.status)) throw new HttpError(409, 'Order is closed')
  const fileId = uid('file')
  s.files[fileId] = input.file
  const version = (latestProof(order.id, design.id)?.version ?? 0) + 1
  const proof = { id: uid('prf'), orderId: order.id, designId: design.id, version, fileName: input.file.name, fileUrl: `/api/v1/files/${fileId}`, uploadedBy: user.id, uploadedAt: nowIso(), status: 'pending' as const }
  s.proofs.push(proof)
  if (order.status === 'PROOF_APPROVED') order.status = 'PROOF_PENDING'
  logActivity(user, 'proof', `Proof v${version} uploaded for ${design.name}; client notified to review`, { kind: 'order', id: order.id }, order.companyId)
  ensureAutoTask(`chase_proof:${proof.id}`, {
    title: `Chase proof: ${design.name} v${version} (${order.number})`,
    type: 'chase_proof',
    dueAt: addDays(proof.uploadedAt, 2),
    assignedTo: order.ownerSalesId,
    related: { kind: 'order', id: order.id },
  })
  return proof
}

export function createShipment(user: SalesUser, orderId: string, body: Record<string, unknown>) {
  const s = getStore()
  const o = s.orders.find((x) => x.id === orderId)
  assertAccess(user, o, 'Order')
  const order = o!
  if (!paymentStatus(order).balanceConfirmed) {
    throw new HttpError(409, 'Balance is not confirmed by finance yet. You cannot ship.', 'balance_not_confirmed')
  }
  if (s.shipments.some((x) => x.orderId === order.id)) throw new HttpError(409, 'Shipment already recorded')
  const carrier = str(body.carrier, 60)
  const trackingNumber = str(body.trackingNumber, 80)
  if (!carrier || !trackingNumber) throw new HttpError(400, 'Carrier and tracking number are required')
  const shipment = { id: uid('shp'), orderId: order.id, carrier, trackingNumber, mode: body.mode === 'sea' ? ('sea' as const) : ('air' as const), shippedAt: nowIso(), createdBy: user.id }
  s.shipments.push(shipment)
  order.status = 'SHIPPED'
  logActivity(user, 'shipment', `Shipped via ${carrier} (${trackingNumber})`, { kind: 'order', id: order.id }, order.companyId)
  return shipment
}

export function proofQueue(user: SalesUser) {
  const s = getStore()
  const vis = visibleFilter(user)
  const orders = s.orders.filter(vis).filter((o) => !['SHIPPED', 'DELIVERED', 'CANCELLED'].includes(o.status))
  return orders.map((o) => ({
    order: { id: o.id, number: o.number, status: o.status, companyName: s.companies.find((c) => c.id === o.companyId)?.name ?? '' },
    designs: o.designs.map((d) => {
      const versions = s.proofs.filter((p) => p.orderId === o.id && p.designId === d.id).sort((a, b) => b.version - a.version)
      return { design: d, latest: versions[0] ?? null, versions: versions.length }
    }),
  }))
}

// ---------- Samples ----------

export function sampleBilling(x: Sample) {
  return x.bulkOrderId ? ('adjust_on_bulk' as const) : ('invoice_separately' as const)
}

export function listSamples(user: SalesUser, f: { status?: string } = {}) {
  const s = getStore()
  const vis = visibleFilter(user)
  return s.samples
    .filter(vis)
    .filter((x) => !f.status || f.status === 'all' || x.status === f.status)
    .map((x) => {
      const company = s.companies.find((c) => c.id === x.companyId)
      const lead = s.leads.find((l) => l.id === x.leadId)
      return {
        ...x,
        companyName: company?.name ?? lead?.companyName ?? '',
        quoteNumber: s.quotes.find((q) => q.id === x.quoteId)?.number,
        bulkOrderNumber: s.orders.find((o) => o.id === x.bulkOrderId)?.number,
        billing: sampleBilling(x),
        ownerName: userName(x.ownerSalesId),
      }
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function createSample(user: SalesUser, body: Record<string, unknown>) {
  const s = getStore()
  const quoteId = str(body.quoteId, 40) || undefined
  const leadId = str(body.leadId, 40) || undefined
  const quote = quoteId ? s.quotes.find((q) => q.id === quoteId) : undefined
  const lead = leadId ? s.leads.find((l) => l.id === leadId) : undefined
  if (quoteId) assertAccess(user, quote, 'Quote')
  if (leadId) assertAccess(user, lead, 'Lead')
  if (!quote && !lead) throw new HttpError(400, 'Create a sample from a quote or a lead')
  const items = Array.isArray(body.items)
    ? (body.items as Record<string, unknown>[]).map((i) => ({ description: str(i.description, 200), quantity: Math.max(1, int(i.quantity, 1)) })).filter((i) => i.description)
    : []
  if (!items.length) throw new HttpError(400, 'Add at least one sample item')
  const currency = (CURRENCIES.includes(body.currency as Currency) ? body.currency : quote?.currency ?? 'USD') as Currency
  const x: Sample = {
    id: uid('smp'),
    number: nextNumber('sample'),
    quoteId: quote?.id,
    leadId: lead?.id ?? quote?.leadId,
    companyId: quote?.companyId ?? lead?.companyId,
    ownerSalesId: quote?.ownerSalesId ?? lead?.assignedTo ?? user.id,
    items,
    costMinor: Math.max(0, int(body.costMinor)),
    currency,
    status: 'requested',
    trackingNumber: '',
    feedback: '',
    createdAt: nowIso(),
  }
  s.samples.unshift(x)
  logActivity(user, 'sample', `Sample ${x.number} requested (${items.map((i) => `${i.quantity} x ${i.description}`).join(', ')})`, { kind: 'sample', id: x.id }, x.companyId)
  advanceStage(user, x.leadId, 'sample')
  return x
}

export function patchSample(user: SalesUser, id: string, body: Record<string, unknown>) {
  const s = getStore()
  const x = s.samples.find((y) => y.id === id)
  assertAccess(user, x, 'Sample')
  const smp = x!
  if ('status' in body) {
    if (!SAMPLE_STATUSES.some((st) => st.id === body.status)) throw new HttpError(400, 'Unknown status')
    const next = body.status as SampleStatus
    if (next !== smp.status) {
      smp.status = next
      logActivity(user, 'sample', `Sample ${smp.number} → ${next.replace('_', ' ')}`, { kind: 'sample', id: smp.id }, smp.companyId)
      if (next === 'shipped') {
        ensureAutoTask(`sample_follow_up:${smp.id}`, { title: `Get feedback on sample ${smp.number}`, type: 'follow_up', dueAt: addDays(nowIso(), 4), assignedTo: smp.ownerSalesId, related: { kind: 'sample', id: smp.id } })
      }
    }
  }
  if ('trackingNumber' in body) smp.trackingNumber = str(body.trackingNumber, 80)
  if ('feedback' in body) smp.feedback = str(body.feedback, 2000)
  if ('costMinor' in body) smp.costMinor = Math.max(0, int(body.costMinor))
  void notify
  return smp
}
