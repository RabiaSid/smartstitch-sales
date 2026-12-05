import 'server-only'
import { NextResponse, type NextRequest } from 'next/server'
import type { LeadStage, LostReason, SalesUser } from '../types'
import { HttpError, publicUser, requireAdmin, requireRole, SALES_ROLES } from './auth'
import { renderQuotePdf } from './pdf'
import { getStore, loadStore, persist, storageInfo, type StoredUser } from './store'
import { changeOwnPassword, createUser, listUsers, patchUser } from './services/users'
import { str } from './services/common'
import { createCompany, createContact, getCompany, listCompanies, listContacts, patchCompany } from './services/crm'
import {
  addActivity,
  getTargets,
  listTemplates,
  markNotificationsRead,
  myNotifications,
  renderTemplate,
  salesReport,
  saveTemplate,
  search,
  sendMorningDigests,
  setTarget,
  toCsv,
} from './services/insights'
import { convertLead, createLead, getLead, importWebsiteLeads, listLeads, mergeLeads, patchLead, pipeline, setStage } from './services/leads'
import { createSample, createShipment, getOrder, listOrders, listSamples, patchOrder, patchSample, uploadProof } from './services/orders'
import {
  approveDiscount,
  createDraftQuote,
  duplicateAsNewVersion,
  expireQuote,
  getQuote,
  listQuotes,
  markAccepted,
  patchQuote,
  sendQuote,
} from './services/quotes'
import { createTask, listTasks, patchTask } from './services/tasks'
import {
  addSuppressions,
  audienceOptions,
  createCampaign,
  deleteCampaign,
  duplicateCampaign,
  getCampaign,
  listCampaigns,
  listSuppressions,
  patchCampaign,
  previewCampaign,
  sendCampaign,
  sendTest,
} from './services/marketing'
import * as engine from '../engine/server/service'

type Ctx = { req: NextRequest; user: StoredUser; params: string[]; body: Record<string, unknown>; query: URLSearchParams }
type Handler = (c: Ctx) => unknown | Promise<unknown>
type Route = [method: string, pattern: string, handler: Handler]

const num = (v: string | null) => (v ? Number(v) : undefined)

/**
 * `/api/v1` routes from spec §5. Mounted by app/api/v1/[...path]/route.ts.
 * The admin dashboard can mount the same router under its own path.
 */
const routes: Route[] = [
  ['GET', 'me', ({ user }) => ({ user: publicUser(user), settings: getStore().settings, storage: user.role === 'admin' ? storageInfo() : undefined, users: getStore().users.filter((u) => u.active && SALES_ROLES.includes(u.role)).map((u) => ({ id: u.id, name: u.name, role: u.role, isSalesManager: u.isSalesManager })) })],
  ['PATCH', 'me', ({ user, body }) => {
    if ('name' in body) user.name = str(body.name, 120) || user.name
    if ('phone' in body) user.phone = str(body.phone, 40)
    if ('signature' in body) user.signature = str(body.signature, 1000)
    if (body.notificationPrefs && typeof body.notificationPrefs === 'object') {
      const p = body.notificationPrefs as Record<string, unknown>
      for (const k of ['email', 'inApp', 'morningDigest'] as const) if (k in p) user.notificationPrefs[k] = Boolean(p[k])
    }
    if (typeof body.newPassword === 'string') changeOwnPassword(user, String(body.currentPassword ?? ''), body.newPassword)
    return publicUser(user)
  }],
  // Team (admin)
  ['GET', 'users', ({ user }) => listUsers(user)],
  ['POST', 'users', ({ user, body }) => createUser(user, body)],
  ['PATCH', 'users/:id', ({ user, params, body }) => patchUser(user, params[0]!, body)],

  // Leads
  ['GET', 'leads', ({ user, query }) => listLeads(user, {
    status: query.get('status') ?? undefined, country: query.get('country') ?? undefined, source: query.get('source') ?? undefined,
    assignee: query.get('assignee') ?? undefined, minQty: num(query.get('minQty')), maxQty: num(query.get('maxQty')),
    maxAgeHours: num(query.get('maxAgeHours')), q: query.get('q') ?? undefined,
  })],
  ['POST', 'leads', ({ user, body }) => createLead(user, { ...(body as object), assignedTo: body.assignedTo === undefined ? user.id : (body.assignedTo as string | null) })],
  ['POST', 'leads/import', () => importWebsiteLeads()],
  ['GET', 'leads/:id', ({ user, params }) => getLead(user, params[0]!)],
  ['PATCH', 'leads/:id', ({ user, params, body }) => patchLead(user, params[0]!, body)],
  ['POST', 'leads/:id/convert', ({ user, params, body }) => convertLead(user, params[0]!, body)],
  ['POST', 'leads/:id/lost', ({ user, params, body }) => setStage(user, params[0]!, 'lost', { lostReason: body.reason as LostReason, lostNote: str(body.note) })],
  ['POST', 'leads/:id/merge', ({ user, params, body }) => mergeLeads(user, params[0]!, str(body.otherId, 40))],
  ['GET', 'pipeline', ({ user }) => pipeline(user)],
  ['PATCH', 'leads/:id/stage', ({ user, params, body }) => setStage(user, params[0]!, body.stage as LeadStage, { lostReason: body.lostReason as LostReason, lostNote: str(body.lostNote) })],

  // Companies & contacts
  ['GET', 'companies', ({ user, query }) => listCompanies(user, { q: query.get('q') ?? undefined, country: query.get('country') ?? undefined })],
  ['POST', 'companies', ({ user, body }) => createCompany(user, body)],
  ['GET', 'companies/:id', ({ user, params }) => getCompany(user, params[0]!)],
  ['PATCH', 'companies/:id', ({ user, params, body }) => patchCompany(user, params[0]!, body)],
  ['GET', 'companies/:id/contacts', ({ user, params }) => listContacts(user, params[0]!)],
  ['POST', 'companies/:id/contacts', ({ user, params, body }) => createContact(user, params[0]!, body)],

  // Quotes
  ['GET', 'quotes', ({ user, query }) => listQuotes(user, { status: query.get('status') ?? undefined, q: query.get('q') ?? undefined })],
  ['POST', 'quotes', ({ user, body }) => createDraftQuote(user, { companyId: str(body.companyId, 40), contactId: str(body.contactId, 40), leadId: str(body.leadId, 40) || undefined, currency: body.currency as never, lines: body.lines as never })],
  ['GET', 'quotes/:id', ({ user, params }) => getQuote(user, params[0]!)],
  ['PATCH', 'quotes/:id', ({ user, params, body }) => patchQuote(user, params[0]!, body)],
  ['POST', 'quotes/:id/send', ({ user, params, body }) => sendQuote(user, params[0]!, body as never)],
  ['POST', 'quotes/:id/approve-discount', ({ user, params }) => (requireAdmin(user), approveDiscount(user, params[0]!))],
  ['POST', 'quotes/:id/accept', ({ user, params, body }) => markAccepted(user, params[0]!, str(body.proof))],
  ['POST', 'quotes/:id/duplicate', ({ user, params }) => duplicateAsNewVersion(user, params[0]!)],
  ['POST', 'quotes/:id/expire', ({ user, params }) => expireQuote(user, params[0]!)],
  ['GET', 'quotes/:id/pdf', async ({ user, params }) => {
    const { quote } = getQuote(user, params[0]!)
    const bytes = await renderQuotePdf(quote)
    return new NextResponse(Buffer.from(bytes), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `inline; filename="${quote.number}-v${quote.version}.pdf"` } })
  }],

  // Samples
  ['GET', 'samples', ({ user, query }) => listSamples(user, { status: query.get('status') ?? undefined })],
  ['POST', 'samples', ({ user, body }) => createSample(user, body)],
  ['PATCH', 'samples/:id', ({ user, params, body }) => patchSample(user, params[0]!, body)],

  // Orders, proofs, shipments
  ['GET', 'orders', ({ user, query }) => listOrders(user, { status: query.get('status') ?? undefined, q: query.get('q') ?? undefined })],
  ['GET', 'orders/:id', ({ user, params }) => getOrder(user, params[0]!)],
  ['PATCH', 'orders/:id', ({ user, params, body }) => patchOrder(user, params[0]!, body)],
  ['POST', 'orders/:id/proofs', async ({ user, params, req }) => {
    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof File)) throw new HttpError(400, 'Attach a proof file')
    return uploadProof(user, params[0]!, { designId: String(form.get('designId') ?? ''), file: { name: file.name, type: file.type, data: Buffer.from(await file.arrayBuffer()) } })
  }],
  ['POST', 'orders/:id/shipment', ({ user, params, body }) => createShipment(user, params[0]!, body)],

  // Tasks
  ['GET', 'tasks', ({ user, query }) => listTasks(user, { scope: query.get('scope') === 'team' ? 'team' : 'mine', status: (query.get('status') as never) ?? 'open' })],
  ['POST', 'tasks', ({ user, body }) => createTask(user, body)],
  ['PATCH', 'tasks/:id', ({ user, params, body }) => patchTask(user, params[0]!, body)],

  // Templates
  ['GET', 'templates', () => listTemplates()],
  ['POST', 'templates', ({ user, body }) => saveTemplate(user, body)],
  ['POST', 'templates/:id/render', ({ user, params, body }) => renderTemplate(user, params[0]!, body as never)],

  // Targets & reports
  ['GET', 'targets/me', ({ user, query }) => getTargets(user, user.id, query.get('month') ?? undefined)],
  ['GET', 'targets/:userId', ({ user, params, query }) => getTargets(user, params[0]!, query.get('month') ?? undefined)],
  ['POST', 'targets', ({ user, body }) => setTarget(user, body)],
  ['GET', 'reports/sales', ({ user, query }) => {
    const to = query.get('to') ? new Date(`${query.get('to')}T23:59:59.999Z`).toISOString() : new Date().toISOString()
    const from = query.get('from') ? new Date(`${query.get('from')}T00:00:00.000Z`).toISOString() : new Date(Date.now() - 90 * 86_400_000).toISOString()
    const r = salesReport(user, from, to)
    const format = query.get('format')
    if (format === 'csv') {
      const groupBy = query.get('groupBy') === 'orders' ? 'orders' : 'leads'
      const rows = groupBy === 'orders' ? r.orderRows.map(({ usdMinor, ...o }) => ({ ...o, usd: (usdMinor / 100).toFixed(2) })) : r.leadRows
      return new NextResponse(toCsv(rows as Record<string, unknown>[]), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="sales-${groupBy}-${from.slice(0, 10)}-${to.slice(0, 10)}.csv"` } })
    }
    return r
  }],

  // Marketing: campaigns / bulk announcements
  ['GET', 'marketing/audience', ({ user }) => audienceOptions(user)],
  ['GET', 'marketing/campaigns', ({ user }) => listCampaigns(user)],
  ['POST', 'marketing/campaigns', ({ user, body }) => createCampaign(user, body)],
  ['GET', 'marketing/campaigns/:id', ({ user, params }) => getCampaign(user, params[0]!)],
  ['PATCH', 'marketing/campaigns/:id', ({ user, params, body }) => patchCampaign(user, params[0]!, body)],
  ['POST', 'marketing/campaigns/:id/preview', ({ user, params, body }) => previewCampaign(user, params[0]!, str(body.email, 200) || undefined)],
  ['POST', 'marketing/campaigns/:id/test', ({ user, params }) => sendTest(user, params[0]!)],
  ['POST', 'marketing/campaigns/:id/send', ({ user, params }) => sendCampaign(user, params[0]!)],
  ['POST', 'marketing/campaigns/:id/duplicate', ({ user, params }) => duplicateCampaign(user, params[0]!)],
  ['POST', 'marketing/campaigns/:id/delete', ({ user, params }) => deleteCampaign(user, params[0]!)],
  ['GET', 'marketing/suppressions', ({ user }) => listSuppressions(user)],
  ['POST', 'marketing/suppressions', ({ user, body }) => addSuppressions(user, str(body.emails, 20000))],

  // Activities, notifications, search, files
  ['POST', 'activities', ({ user, body }) => addActivity(user, body)],
  ['GET', 'notifications', ({ user }) => myNotifications(user)],
  ['POST', 'notifications/read', ({ user }) => (markNotificationsRead(user), { ok: true })],
  ['GET', 'search', ({ user, query }) => search(user, query.get('q') ?? '')],
  ['GET', 'outbox', ({ user }) => getStore().outbox.filter((m) => user.role === 'admin' || m.sentBy === user.id).slice(0, 50)],
  ['GET', 'files/:id', ({ params }) => {
    const f = getStore().files[params[0]!]
    if (!f) throw new HttpError(404, 'File not found')
    return new NextResponse(new Uint8Array(f.data), { headers: { 'Content-Type': f.type, 'Content-Disposition': `inline; filename="${f.name}"` } })
  }],
]

// Lead engine: admin only (spec: SMART_STITCH_LEAD_ENGINE_UPDATED.md)
const admin = (h: Handler): Handler => (c) => (requireAdmin(c.user), h(c))
const engineRoutes: Route[] = [
  ['GET', 'engine/summary', admin(() => (engine.resumeQueue(), engine.summary()))],
  ['GET', 'engine/health', admin(() => engine.searxHealth())],
  ['GET', 'engine/settings', admin(() => getStore().engineSettings)],
  ['PATCH', 'engine/settings', admin(({ body }) => engine.updateSettings(body))],
  ['GET', 'engine/runs', admin(() => getStore().engineRuns.map(({ searchResults: _r, log: _l, ...r }) => r))],
  ['POST', 'engine/runs', admin(({ user, body }) => engine.createRun(user, body))],
  ['GET', 'engine/runs/:id', admin(({ params }) => engine.runView(params[0]!))],
  ['POST', 'engine/runs/:id/cancel', admin(({ params }) => engine.cancelRun(params[0]!))],
  ['POST', 'engine/runs/:id/select-quantity', admin(({ params, body }) => engine.selectQuantity(params[0]!, body.requestedLimit))],
  ['POST', 'engine/runs/:id/expand-country', admin(({ user, params }) => engine.expandToCountry(user, params[0]!))],
  ['GET', 'engine/runs/:id/export.csv', admin(({ params, query }) => {
    const v = engine.runView(params[0]!)
    const rows = query.get('which') === 'selected' && v.selected.length ? v.selected : v.qualified
    return new NextResponse(engine.companiesCsv(rows), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="leads-${v.run.country}${v.run.city ? `-${v.run.city}` : ''}-${v.run.id}.csv"` } })
  })],
  ['GET', 'engine/companies', admin(({ query }) => engine.listCompanies({ search: query.get('q') ?? undefined, country: query.get('country') ?? undefined, band: query.get('band') ?? undefined, status: query.get('status') ?? undefined, runId: query.get('run') ?? undefined, hasEmail: query.get('hasEmail') === '1', page: num(query.get('page')), size: num(query.get('size')) }))],
  ['GET', 'engine/companies/export.csv', admin(({ query }) => {
    const all = engine.listCompanies({ search: query.get('q') ?? undefined, country: query.get('country') ?? undefined, band: query.get('band') ?? undefined, status: query.get('status') ?? undefined, size: 100000 })
    const rows = getStore().engineCompanies.filter((c) => all.rows.some((r) => r.id === c.id))
    return new NextResponse(engine.companiesCsv(rows), { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="lead-engine-companies.csv"' } })
  })],
  ['POST', 'engine/companies', admin(({ body }) => engine.addManualCompany(String(body.url ?? '')))],
  ['POST', 'engine/companies/add-to-leads', admin(({ user, body }) => engine.addToCrm(user, Array.isArray(body.ids) ? body.ids.map(String) : []))],
  ['GET', 'engine/companies/:id', admin(({ params }) => engine.getCompany(params[0]!))],
  ['PATCH', 'engine/companies/:id', admin(({ params, body }) => engine.patchCompany(params[0]!, body))],
  ['POST', 'engine/companies/:id/recheck', admin(({ params }) => engine.recheckCompany(params[0]!))],
  ['PATCH', 'engine/contacts/:id', admin(({ params, body }) => engine.patchContact(params[0]!, body))],
]
routes.push(...engineRoutes)

function match(pattern: string, segs: string[]) {
  const p = pattern.split('/')
  if (p.length !== segs.length) return null
  const params: string[] = []
  for (let i = 0; i < p.length; i++) {
    if (p[i]!.startsWith(':')) params.push(decodeURIComponent(segs[i]!))
    else if (p[i] !== segs[i]) return null
  }
  return params
}

export async function handleSalesApi(req: NextRequest, segs: string[]) {
  try {
    await loadStore()
    // Cron: morning digest. Protected by CRON_SECRET, not a user session.
    if (segs.join('/') === 'cron/reminders') {
      const secret = process.env.CRON_SECRET
      const got = req.headers.get('authorization')?.replace('Bearer ', '') ?? req.headers.get('x-cron-secret')
      if (!secret || got !== secret) throw new HttpError(401, 'Bad cron secret')
      const data = sendMorningDigests()
      await persist()
      return NextResponse.json({ success: true, data })
    }
    const user = requireRole(req, SALES_ROLES)
    let params: string[] | null = null
    const route = routes.find(([m, pat]) => m === req.method && (params = match(pat, segs)))
    if (!route) {
      const exists = routes.some(([, pat]) => match(pat, segs))
      throw new HttpError(exists ? 405 : 404, exists ? 'Method not allowed' : 'Not found')
    }
    let body: Record<string, unknown> = {}
    if (['POST', 'PATCH'].includes(req.method) && req.headers.get('content-type')?.includes('application/json')) {
      body = ((await req.json().catch(() => ({}))) ?? {}) as Record<string, unknown>
    }
    const data = await route[2]({ req, user, params: params!, body, query: req.nextUrl.searchParams })
    if (req.method !== 'GET') await persist()
    if (data instanceof NextResponse) return data
    return NextResponse.json({ success: true, data })
  } catch (err) {
    if (err instanceof HttpError) {
      return NextResponse.json({ success: false, message: err.message, code: err.code }, { status: err.status })
    }
    console.error('[sales api]', err)
    return NextResponse.json({ success: false, message: 'Server error' }, { status: 500 })
  }
}
