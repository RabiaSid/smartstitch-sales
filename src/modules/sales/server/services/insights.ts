import 'server-only'
import { LOST_REASONS, SOURCES, STAGES, marketOf } from '../../config'
import { commissionEstimate, fillTemplate, slaState } from '../../rules/misc'
import { quoteTotals } from '../../rules/quote'
import type { ActivityKind, MessageTemplate, RelatedRef, SalesUser, TemplateKey } from '../../types'
import { HttpError } from '../auth'
import { getStore, nowIso, uid } from '../store'
import { assertAccess, logActivity, managerAndAdminIds, notify, paymentStatus, seesWholeTeam, str, usd, userName, visibleFilter } from './common'
import { listLeads } from './leads'
import { listOrders, proofQueue } from './orders'
import { listQuotes, sweepQuoteExpiry, templateVars } from './quotes'
import { listTasks, sweepAutoTasks } from './tasks'

// ---------- SLA breach sweep ----------
export function sweepSla() {
  const s = getStore()
  const now = Date.now()
  for (const l of s.leads) {
    if (l.mergedInto || l.firstResponseAt || l.status !== 'new') continue
    if (slaState(l, now, s.settings).level === 'red') {
      const to = l.assignedTo ? [l.assignedTo] : managerAndAdminIds()
      notify(to, 'sla', `SLA breach: ${l.name} (${l.companyName}) has no reply after ${s.settings.slaRedHours}h`, `/leads/${l.id}`, `sla:${l.id}`)
    }
  }
}

// ---------- Today ----------
export function getToday(user: SalesUser) {
  sweepSla()
  sweepAutoTasks()
  sweepQuoteExpiry()
  const endOfDay = new Date()
  endOfDay.setHours(23, 59, 59, 999)
  const in3d = new Date(Date.now() + 3 * 86_400_000).toISOString()
  const tasks = listTasks(user).filter((t) => Date.parse(t.dueAt) <= endOfDay.getTime())
  const newLeads = listLeads(user, { status: 'new' }).filter((l) => !l.firstResponseAt && (l.assignedTo === null || l.assignedTo === user.id || seesWholeTeam(user)))
  const quotesExpiring = listQuotes(user, { status: 'sent' }).filter((q) => q.validUntil <= in3d)
  const proofsWaiting = proofQueue(user).flatMap((g) => g.designs.filter((d) => d.latest?.status === 'pending').map((d) => ({ order: g.order, design: d.design, proof: d.latest! })))
  const ordersNeedingAction = listOrders(user)
    .map((o) => {
      const reasons: string[] = []
      if (o.proofSummary.changes) reasons.push('Client requested proof changes')
      if (o.status === 'PROOF_PENDING' && o.designs.some((d) => !getStore().proofs.some((p) => p.orderId === o.id && p.designId === d.id))) reasons.push('Proof not uploaded')
      if (o.payment.balanceConfirmed && !o.shipment) reasons.push('Balance confirmed: ready to ship')
      if (o.payment.advance === 'pending') reasons.push('Advance payment pending')
      return { ...o, reasons }
    })
    .filter((o) => o.reasons.length)
  return { tasks, newLeads, quotesExpiring, proofsWaiting, ordersNeedingAction, target: getTargets(user, user.id) }
}

// ---------- Targets & commission ----------
export function getTargets(viewer: SalesUser, userId: string, month = new Date().toISOString().slice(0, 7)) {
  const s = getStore()
  if (userId !== viewer.id && !seesWholeTeam(viewer)) throw new HttpError(404, 'Not found')
  const target = s.targets.find((t) => t.userId === userId && t.month === month) ?? null
  const inMonth = (iso?: string) => !!iso && iso.slice(0, 7) === month
  const orders = s.orders.filter((o) => o.ownerSalesId === userId && o.status !== 'CANCELLED')
  // An order counts as "confirmed" in the month its advance was confirmed by finance.
  const confirmed = orders.filter((o) => inMonth(s.invoices.find((i) => i.orderId === o.id && i.kind === 'advance' && i.status === 'paid')?.paidAt))
  const revenueUsdMinor = confirmed.reduce((sum, o) => sum + usd(o.totalMinor, o.currency), 0)
  const collected = orders.flatMap((o) => {
    const bal = paymentStatus(o).balanceConfirmed
    return s.invoices
      .filter((i) => i.orderId === o.id && i.status === 'paid' && inMonth(i.paidAt))
      .map((i) => ({ orderNumber: o.number, invoice: i.number, kind: i.kind, usdMinor: usd(i.amountMinor, i.currency), balanceConfirmed: bal, paidAt: i.paidAt! }))
  })
  const commission = commissionEstimate(collected, s.settings.commissionRate)
  return {
    month,
    userId,
    userName: userName(userId),
    target,
    revenueUsdMinor,
    confirmedOrders: confirmed.length,
    confirmedList: confirmed.map((o) => ({ id: o.id, number: o.number, usdMinor: usd(o.totalMinor, o.currency) })),
    collected,
    commission,
    commissionRate: s.settings.commissionRate,
  }
}

export function setTarget(user: SalesUser, body: Record<string, unknown>) {
  if (user.role !== 'admin') throw new HttpError(403, 'Only admin sets targets')
  const s = getStore()
  const userId = str(body.userId, 40)
  const month = str(body.month, 7)
  if (!s.users.some((u) => u.id === userId) || !/^\d{4}-\d{2}$/.test(month)) throw new HttpError(400, 'User and month (YYYY-MM) are required')
  let t = s.targets.find((x) => x.userId === userId && x.month === month)
  if (!t) {
    t = { id: uid('tg'), userId, month, revenueUsdMinor: 0, confirmedOrders: 0 }
    s.targets.push(t)
  }
  t.revenueUsdMinor = Math.max(0, Math.round(Number(body.revenueUsdMinor) || 0))
  t.confirmedOrders = Math.max(0, Math.round(Number(body.confirmedOrders) || 0))
  return t
}

// ---------- Reports ----------
export function salesReport(user: SalesUser, fromIso: string, toIso: string) {
  const s = getStore()
  const vis = visibleFilter(user)
  const leads = s.leads.filter((l) => !l.mergedInto && vis(l) && l.createdAt >= fromIso && l.createdAt <= toIso)
  const quotes = s.quotes.filter((q) => vis(q) && q.status !== 'superseded' && q.createdAt >= fromIso && q.createdAt <= toIso)
  const orders = s.orders.filter((o) => vis(o) && o.status !== 'CANCELLED' && o.createdAt >= fromIso && o.createdAt <= toIso)

  const funnel = STAGES.map((st) => ({ stage: st.id, label: st.label, count: leads.filter((l) => l.status === st.id).length }))
  const withQuote = leads.filter((l) => s.quotes.some((q) => q.leadId === l.id)).length
  const withOrder = leads.filter((l) => s.quotes.some((q) => q.leadId === l.id && s.orders.some((o) => o.quoteId === q.id))).length
  const responded = leads.filter((l) => l.firstResponseAt)
  const avgResponseMs = responded.length ? responded.reduce((sum, l) => sum + (Date.parse(l.firstResponseAt!) - Date.parse(l.createdAt)), 0) / responded.length : null
  const decided = quotes.filter((q) => ['accepted', 'expired', 'rejected'].includes(q.status))
  const accepted = quotes.filter((q) => q.status === 'accepted')

  const orderRows = orders.map((o) => {
    const company = s.companies.find((c) => c.id === o.companyId)
    const quote = s.quotes.find((q) => q.id === o.quoteId)
    return {
      number: o.number,
      company: company?.name ?? '',
      market: marketOf(company?.country ?? ''),
      product: quote?.lines.find((l) => !l.isSample)?.product ?? '—',
      owner: userName(o.ownerSalesId),
      usdMinor: usd(o.totalMinor, o.currency),
      createdAt: o.createdAt,
    }
  })
  const sumBy = <K extends string>(rows: typeof orderRows, key: (r: (typeof orderRows)[number]) => K) => {
    const m = new Map<K, number>()
    for (const r of rows) m.set(key(r), (m.get(key(r)) ?? 0) + r.usdMinor)
    return [...m].map(([k, v]) => ({ key: k, usdMinor: v })).sort((a, b) => b.usdMinor - a.usdMinor)
  }

  const activityByUser = seesWholeTeam(user)
    ? s.users
        .filter((u) => u.role === 'sales')
        .map((u) => {
          const acts = s.activities.filter((a) => a.actorId === u.id && a.createdAt >= fromIso && a.createdAt <= toIso)
          const count = (k: ActivityKind[]) => acts.filter((a) => k.includes(a.kind)).length
          return { userId: u.id, name: u.name, total: acts.length, calls: count(['call']), messages: count(['email', 'whatsapp']), notes: count(['note']), quotesSent: count(['quote_sent']) }
        })
    : null

  const leadRows = leads.map((l) => ({
    number: l.number,
    name: l.name,
    company: l.companyName,
    country: l.country,
    market: marketOf(l.country),
    source: l.source,
    stage: l.status,
    lostReason: l.lostReason ?? '',
    owner: userName(l.assignedTo),
    quantity: l.quantity,
    createdAt: l.createdAt,
    firstResponseMinutes: l.firstResponseAt ? Math.round((Date.parse(l.firstResponseAt) - Date.parse(l.createdAt)) / 60000) : '',
  }))

  return {
    from: fromIso,
    to: toIso,
    totals: { leads: leads.length, quotes: quotes.length, orders: orders.length, revenueUsdMinor: orderRows.reduce((a, r) => a + r.usdMinor, 0) },
    funnel,
    conversion: {
      leadToQuote: leads.length ? withQuote / leads.length : 0,
      quoteToOrder: withQuote ? withOrder / withQuote : 0,
      leadToOrder: leads.length ? withOrder / leads.length : 0,
      withQuote,
      withOrder,
    },
    avgResponseMs,
    quoteWinRate: decided.length ? accepted.length / decided.length : null,
    quoteCounts: { decided: decided.length, accepted: accepted.length },
    revenueByMarket: sumBy(orderRows, (r) => r.market),
    revenueByProduct: sumBy(orderRows, (r) => r.product),
    lostReasons: LOST_REASONS.map((r) => ({ reason: r.id, label: r.label, count: leads.filter((l) => l.lostReason === r.id).length })).filter((r) => r.count),
    sources: SOURCES.map((src) => ({ source: src.id, label: src.label, leads: leads.filter((l) => l.source === src.id).length, won: leads.filter((l) => l.source === src.id && l.status === 'won').length })).filter((x) => x.leads),
    activityByUser,
    leadRows,
    orderRows,
  }
}

export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return ''
  const cols = Object.keys(rows[0]!)
  const esc = (v: unknown) => {
    const t = String(v ?? '')
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n')
}

// ---------- Templates ----------
export function listTemplates() {
  return getStore().templates
}

export function saveTemplate(user: SalesUser, body: Record<string, unknown>) {
  if (user.role !== 'admin') throw new HttpError(403, 'Only admin edits templates')
  const s = getStore()
  const id = str(body.id, 40)
  const existing = id ? s.templates.find((t) => t.id === id) : undefined
  const name = str(body.name, 120)
  const bodyText = str(body.body, body.format === 'html' ? 100000 : 5000)
  if (!name || !bodyText) throw new HttpError(400, 'Name and body are required')
  const t: MessageTemplate = existing ?? { id: uid('tpl'), key: 'custom', name, channel: 'email', subject: '', body: '', updatedAt: nowIso() }
  t.name = name
  t.channel = body.channel === 'whatsapp' ? 'whatsapp' : 'email'
  t.format = t.channel === 'email' && body.format === 'html' ? 'html' : 'text'
  t.subject = t.channel === 'email' ? str(body.subject, 200) : ''
  t.body = t.format === 'html' ? str(body.body, 100000) : bodyText
  if (!existing && typeof body.key === 'string') t.key = body.key as TemplateKey
  t.updatedAt = nowIso()
  if (!existing) s.templates.push(t)
  return t
}

/** Fills a template for a lead/company/quote/order context. */
export function renderTemplate(user: SalesUser, templateId: string, ctx: { leadId?: string; quoteId?: string; orderId?: string; sampleId?: string }) {
  const s = getStore()
  const t = s.templates.find((x) => x.id === templateId)
  if (!t) throw new HttpError(404, 'Template not found')
  const lead = ctx.leadId ? s.leads.find((l) => l.id === ctx.leadId) : undefined
  const quote = ctx.quoteId ? s.quotes.find((q) => q.id === ctx.quoteId) : undefined
  const order = ctx.orderId ? s.orders.find((o) => o.id === ctx.orderId) : undefined
  const sample = ctx.sampleId ? s.samples.find((x) => x.id === ctx.sampleId) : undefined
  if (lead) assertAccess(user, lead, 'Lead', { allowUnassigned: true })
  if (quote) assertAccess(user, quote, 'Quote')
  if (order) assertAccess(user, order, 'Order')
  const contactId = order?.contactId ?? quote?.contactId ?? lead?.contactId
  const companyId = order?.companyId ?? quote?.companyId ?? lead?.companyId ?? sample?.companyId
  const vars = templateVars({ contactId, companyId, quote, order, tracking: s.shipments.find((x) => x.orderId === order?.id)?.trackingNumber ?? sample?.trackingNumber })
  // Leads without a company yet still have a first name and company text.
  if (lead && !vars['contact.firstName']) vars['contact.firstName'] = lead.name.split(' ')[0]
  if (lead && !vars['company.name']) vars['company.name'] = lead.companyName
  const subject = fillTemplate(t.subject, vars)
  const body = fillTemplate(t.body + (t.channel === 'email' ? `\n\n${user.signature}` : ''), vars)
  return { template: t, subject: subject.text, body: body.text, missing: [...new Set([...subject.missing, ...body.missing])] }
}

// ---------- Activities ----------
export function addActivity(user: SalesUser, body: Record<string, unknown>) {
  const s = getStore()
  const kind = (['note', 'call', 'email', 'whatsapp'] as const).find((k) => k === body.kind)
  if (!kind) throw new HttpError(400, 'kind must be note, call, email or whatsapp')
  const related = body.related as RelatedRef | undefined
  if (!related || !related.id) throw new HttpError(400, 'related is required')
  const text = str(body.text, 2000) || { note: 'Note', call: 'Called', email: 'Emailed', whatsapp: 'Sent WhatsApp message' }[kind]
  let companyId: string | undefined
  if (related.kind === 'lead') {
    const l = s.leads.find((x) => x.id === related.id)
    assertAccess(user, l, 'Lead', { allowUnassigned: true })
    companyId = l!.companyId
    // Any outbound touch counts as the first response (stops the SLA timer).
    if (kind !== 'note') {
      if (!l!.firstResponseAt) l!.firstResponseAt = nowIso()
      if (!l!.assignedTo) l!.assignedTo = user.id
      if (l!.status === 'new') {
        l!.status = 'contacted'
        l!.stageChangedAt = nowIso()
      }
    }
  } else if (related.kind === 'company') {
    const c = s.companies.find((x) => x.id === related.id)
    assertAccess(user, c, 'Company')
    companyId = c!.id
  } else if (related.kind === 'quote' || related.kind === 'order' || related.kind === 'sample') {
    const list = related.kind === 'quote' ? s.quotes : related.kind === 'order' ? s.orders : s.samples
    const r = (list as { id: string; ownerSalesId: string; companyId?: string }[]).find((x) => x.id === related.id)
    assertAccess(user, r, 'Record')
    companyId = r!.companyId
  }
  return logActivity(user, kind, text, { kind: related.kind, id: related.id }, companyId)
}

// ---------- Notifications & search ----------
export function myNotifications(user: SalesUser) {
  return getStore().notifications.filter((n) => n.userId === user.id).slice(0, 30)
}
export function markNotificationsRead(user: SalesUser) {
  for (const n of getStore().notifications) if (n.userId === user.id) n.read = true
}

export function search(user: SalesUser, q: string) {
  const term = q.trim().toLowerCase()
  if (term.length < 2) return []
  const s = getStore()
  const out: { kind: string; label: string; sub: string; href: string }[] = []
  for (const l of listLeads(user, { q: term }).slice(0, 5)) out.push({ kind: 'Lead', label: `${l.name} · ${l.companyName}`, sub: l.number, href: `/leads/${l.id}` })
  const vis = visibleFilter(user)
  for (const c of s.companies.filter(vis).filter((c) => c.name.toLowerCase().includes(term)).slice(0, 5)) out.push({ kind: 'Company', label: c.name, sub: c.country, href: `/companies/${c.id}` })
  for (const x of s.quotes.filter(vis).filter((x) => x.number.toLowerCase().includes(term) && x.status !== 'superseded').slice(0, 5)) out.push({ kind: 'Quote', label: `${x.number} v${x.version}`, sub: x.status, href: `/quotes/${x.id}` })
  for (const o of s.orders.filter(vis).filter((o) => o.number.toLowerCase().includes(term)).slice(0, 5)) out.push({ kind: 'Order', label: o.number, sub: o.status, href: `/orders/${o.id}` })
  return out
}

/** Morning digest (cron at reminderTime, Asia/Karachi). Writes to the outbox in mock mode. */
export function sendMorningDigests() {
  const s = getStore()
  let sent = 0
  for (const u of s.users.filter((x) => x.notificationPrefs.morningDigest && (x.role === 'sales' || x.role === 'admin'))) {
    const today = getToday(u)
    if (!today.tasks.length && !today.newLeads.length) continue
    const lines = [
      `Good morning ${u.name.split(' ')[0]},`,
      '',
      `Tasks due today: ${today.tasks.length}`,
      ...today.tasks.slice(0, 10).map((t) => `  - ${t.title}`),
      `New leads waiting: ${today.newLeads.length}`,
      `Quotes expiring soon: ${today.quotesExpiring.length}`,
      `Proofs waiting on client: ${today.proofsWaiting.length}`,
    ]
    s.outbox.unshift({ id: uid('mail'), to: u.email, subject: 'Your SmartStitch sales day', body: lines.join('\n'), attachments: [], sentAt: nowIso(), sentBy: null })
    sent++
  }
  return { sent }
}

export function quoteTotalsFor(id: string) {
  const q = getStore().quotes.find((x) => x.id === id)
  return q ? quoteTotals(q.lines) : null
}
