import 'server-only'
import { BUYER_CATEGORIES, COUNTRY_LABEL, PRODUCT_INTERESTS } from '../config'
import {
  buildQueries,
  businessTypeOf,
  cityMentioned,
  companyName,
  detectCountry,
  detectProducts,
  detectSignals,
  emailType,
  extractEmails,
  extractPhones,
  isExcludedUrl,
  isRoleAddress,
  normalizeDomain,
  quantityOptions,
  rankCompanies,
  sameDomain,
  scoreCompany,
  validateQuantity,
} from '../rules'
import type { BuyerCategory, EngineCompany, EngineContact, EngineSettings, ProductInterest, SearchResultRow, SearchRun } from '../types'
import { HttpError } from '../../server/auth'
import { createLead } from '../../server/services/leads'
import { getStore, nowIso, persist, uid, type StoredUser } from '../../server/store'
import { crawlSite, type CrawledPage } from './crawl'
import { mxStatus, safeFetch, sleep } from './net'

const s = () => getStore()
const settings = () => s().engineSettings
const MAX_DOMAINS_PER_RUN = 150

// ---------- SearXNG ----------

export async function searxHealth(url = settings().searxngUrl) {
  const t0 = Date.now()
  try {
    const r = await safeFetch(`${url.replace(/\/$/, '')}/search?q=clothing&format=json`, { userAgent: settings().userAgent, timeoutMs: 8000, accept: 'application/json', allowPrivate: true, maxBytes: 3_000_000 })
    if (r.status === 403) return { ok: false, message: 'SearXNG refused JSON. Add "json" to search.formats in settings.yml.', ms: Date.now() - t0 }
    if (r.status >= 400) return { ok: false, message: `SearXNG answered ${r.status}`, ms: Date.now() - t0 }
    const json = JSON.parse(r.body || '{}') as { results?: unknown[]; unresponsive_engines?: [string, string][] }
    const down = (json.unresponsive_engines ?? []).map((e) => `${e[0]} (${e[1]})`)
    return { ok: true, message: `Reachable. ${json.results?.length ?? 0} results for a test query.${down.length ? ` Unresponsive engines: ${down.join(', ')}` : ''}`, ms: Date.now() - t0 }
  } catch (e) {
    return { ok: false, message: `Cannot reach SearXNG at ${url}: ${e instanceof Error ? e.message : 'error'}`, ms: Date.now() - t0 }
  }
}

async function searx(query: string, page: number, language: string) {
  const base = settings().searxngUrl.replace(/\/$/, '')
  const qs = new URLSearchParams({ q: query, format: 'json', pageno: String(page), language, safesearch: '1' })
  const r = await safeFetch(`${base}/search?${qs}`, { userAgent: settings().userAgent, timeoutMs: settings().requestTimeoutMs, accept: 'application/json', allowPrivate: true, maxBytes: 3_000_000 })
  if (r.status === 429) throw new Error('SearXNG rate limit (429)')
  if (r.status >= 400) throw new Error(`SearXNG answered ${r.status}`)
  const json = JSON.parse(r.body || '{}') as { results?: { url: string; title?: string; content?: string; engine?: string }[] }
  return json.results ?? []
}

// ---------- runs ----------

function log(run: SearchRun, level: 'info' | 'warn' | 'error', msg: string) {
  run.log.push({ at: nowIso(), level, msg })
  if (run.log.length > 400) run.log.splice(0, run.log.length - 400)
}

declare global {
  // eslint-disable-next-line no-var
  var __engineQueue: { running: string | null; cancel: Set<string> } | undefined
}
const queue = () => (globalThis.__engineQueue ??= { running: null, cancel: new Set() })

export interface RunInput {
  country: string
  city?: string
  buyerCategory: BuyerCategory
  products: ProductInterest[]
  keyword?: string
}

export function createRun(user: StoredUser, body: Record<string, unknown>, extra: Partial<SearchRun> = {}) {
  const country = String(body.country ?? '').toUpperCase()
  if (!COUNTRY_LABEL[country]) throw new HttpError(400, 'Choose a country')
  const city = String(body.city ?? '').trim().slice(0, 80) || undefined
  const buyerCategory = (BUYER_CATEGORIES.some((c) => c.id === body.buyerCategory) ? body.buyerCategory : 'streetwear_brand') as BuyerCategory
  const products = (Array.isArray(body.products) ? body.products : []).filter((p): p is ProductInterest => PRODUCT_INTERESTS.some((x) => x.id === p))
  const keyword = String(body.keyword ?? '').trim().slice(0, 60) || undefined
  const language = String(body.language ?? '').slice(0, 5) || 'all'
  const queries = buildQueries({ country, city, buyerCategory, products, keyword, excludeCity: extra.excludeCity })
  const run: SearchRun = {
    id: uid('run'),
    country,
    city,
    locationScope: city ? 'city' : 'country',
    buyerCategory,
    products,
    keyword,
    language,
    queries,
    status: 'queued',
    progress: { queriesDone: 0, queriesTotal: queries.length * settings().searchPages, domainsTotal: 0, domainsCrawled: 0 },
    candidateCount: 0,
    uniqueCompanyCount: 0,
    qualifiedCount: 0,
    returnedCount: 0,
    selectedCompanyIds: [],
    companyIds: [],
    searchResults: [],
    log: [],
    createdBy: user.id,
    createdAt: nowIso(),
    ...extra,
  }
  log(run, 'info', `Queued: ${queries.length} queries for ${city ? `${city}, ` : ''}${COUNTRY_LABEL[country]}`)
  s().engineRuns.unshift(run)
  void pump()
  return run
}

/** One run at a time; runs left "running" by a restart are re-queued. */
async function pump() {
  const q = queue()
  if (q.running) return
  for (const r of s().engineRuns) if (r.status === 'running' && q.running !== r.id) r.status = 'queued'
  const next = [...s().engineRuns].reverse().find((r) => r.status === 'queued')
  if (!next) return
  q.running = next.id
  try {
    await execute(next)
  } catch (e) {
    next.status = 'failed'
    next.error = e instanceof Error ? e.message.slice(0, 300) : 'Run failed'
    log(next, 'error', next.error)
  } finally {
    q.running = null
    q.cancel.delete(next.id)
    await persist()
    void pump()
  }
}

/** Resume queued work after a restart (called from the API on first use). */
export function resumeQueue() {
  void pump()
}

async function execute(run: SearchRun) {
  const cfg = settings()
  const cancelled = () => queue().cancel.has(run.id)
  run.status = 'running'
  run.startedAt = nowIso()
  run.error = undefined
  const health = await searxHealth()
  if (!health.ok) throw new Error(health.message)
  log(run, 'info', health.message)

  // 1. search
  const domains = new Map<string, string>() // domain -> first URL
  let candidates = 0
  for (const query of run.queries) {
    for (let page = 1; page <= cfg.searchPages; page++) {
      if (cancelled()) return finishCancelled(run)
      try {
        const results = await searx(query, page, run.language)
        for (const r of results) {
          const row: SearchResultRow = { query, title: (r.title ?? '').slice(0, 200), url: r.url, snippet: (r.content ?? '').slice(0, 300), engine: r.engine, retrievedAt: nowIso() }
          if (run.searchResults.length < 600) run.searchResults.push(row)
          if (isExcludedUrl(r.url, cfg.extraExcludedDomains)) continue
          const d = normalizeDomain(r.url)
          if (!d) continue
          candidates++
          if (!domains.has(d)) domains.set(d, new URL(r.url).origin)
        }
        if (!results.length && page === 1) log(run, 'warn', `No results for "${query}"`)
      } catch (e) {
        log(run, 'warn', `Search failed for "${query}" p${page}: ${e instanceof Error ? e.message : 'error'}`)
      }
      run.progress.queriesDone++
      await sleep(1200) // be gentle with SearXNG and its upstream engines
    }
  }
  run.candidateCount = candidates
  const list = [...domains.entries()].slice(0, MAX_DOMAINS_PER_RUN)
  run.progress.domainsTotal = list.length
  log(run, 'info', `${candidates} usable results, ${domains.size} unique company sites${domains.size > list.length ? ` (checking the first ${list.length})` : ''}`)

  // 2. crawl + analyse, a few sites in parallel, each site visited politely
  let i = 0
  const worker = async () => {
    while (i < list.length) {
      if (cancelled()) return
      const [domain, url] = list[i++]!
      try {
        const c = await analyzeCompany(domain, url, run, cancelled)
        if (!run.companyIds.includes(c.id)) run.companyIds.push(c.id)
      } catch (e) {
        log(run, 'warn', `${domain}: ${e instanceof Error ? e.message : 'failed'}`)
      }
      run.progress.domainsCrawled++
      recount(run)
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(4, cfg.crawlConcurrency)) }, worker))
  if (cancelled()) return finishCancelled(run)
  recount(run)
  run.status = 'completed'
  run.completedAt = nowIso()
  log(run, 'info', `Done: ${run.uniqueCompanyCount} unique companies, ${run.qualifiedCount} qualified`)
}

function finishCancelled(run: SearchRun) {
  run.status = 'cancelled'
  run.completedAt = nowIso()
  log(run, 'warn', 'Cancelled')
}

function isQualified(c: EngineCompany) {
  return c.score >= settings().qualifyThreshold && c.status !== 'rejected' && !c.signals.manufacturer
}

function recount(run: SearchRun) {
  const cs = s().engineCompanies.filter((c) => run.companyIds.includes(c.id))
  run.uniqueCompanyCount = cs.length
  run.qualifiedCount = cs.filter(isQualified).length
}

// ---------- one company ----------

export async function analyzeCompany(domain: string, url: string, run: SearchRun | null, cancelled?: () => boolean) {
  const cfg = settings()
  const crawl = await crawlSite(url, cfg, cancelled)
  const pages = crawl.pages
  const now = nowIso()
  let c = s().engineCompanies.find((x) => x.domain === domain)
  if (!c) {
    c = {
      id: uid('eco'),
      name: domain,
      domain,
      websiteUrl: crawl.finalOrigin,
      businessType: 'unknown',
      products: [],
      signals: {},
      score: 0,
      scoreBand: 'unqualified',
      scoreBreakdown: [],
      evidence: [],
      socialUrls: [],
      phones: [],
      source: run ? 'searxng' : 'manual',
      status: 'review',
      crawl: { status: 'pending', pagesFetched: 0 },
      runIds: [],
      firstDiscoveredAt: now,
    }
    s().engineCompanies.push(c)
  }
  if (run && !c.runIds.includes(run.id)) c.runIds.push(run.id)
  c.lastCheckedAt = now
  const hadScore = c.scoreBreakdown.length > 0
  c.crawl = { status: crawl.status, pagesFetched: pages.length, error: crawl.error }
  if ((crawl.status === 'blocked_robots' || crawl.status === 'failed') && hadScore) {
    // Keep the earlier evidence-based score; a temporary failure is not new evidence.
    if (run) log(run, 'warn', `${domain}: re-check failed (${crawl.error ?? crawl.status}), kept previous score`)
    return c
  }
  if (crawl.status === 'blocked_robots' || crawl.status === 'failed') {
    c.score = 0
    c.scoreBand = 'unqualified'
    c.qualificationReason = crawl.status === 'blocked_robots' ? 'Not checked: the site asks crawlers not to visit (robots.txt).' : `Not checked: ${crawl.error ?? 'site could not be read'}.`
    c.scoreBreakdown = []
    if (run) log(run, 'info', `${domain}: ${c.qualificationReason}`)
    return c
  }
  applyFacts(c, pages, run)
  await saveContacts(c, pages)
  const target = run?.country ?? c.country ?? ''
  const country = target ? detectCountry(pages, domain, c.phones, target) : { matches: false, evidence: [] }
  if (country.matches) c.country = target
  const cityHit = cityMentioned(pages, run?.city)
  if (cityHit) c.city = run?.city
  const contacts = s().engineContacts.filter((x) => x.companyId === c!.id && x.reviewStatus !== 'rejected')
  const legal = pages.find((p) => p.kind === 'legal' || p.kind === 'about')
  const products = detectProducts(pages)
  const signals = detectSignals(pages)
  const result = scoreCompany(
    {
      productsFound: products,
      wantedProducts: run?.products ?? [],
      signals,
      hasIdentity: { ok: Boolean(legal || pages[0]?.title), url: (legal ?? pages[0])!.url, snippet: (legal ? legal.text.slice(0, 120) : pages[0]?.title ?? '').trim() },
      contact: contacts.length || c.contactPageUrl ? { ok: true, url: contacts[0]?.sourceUrl ?? c.contactPageUrl!, snippet: contacts[0]?.email ?? contacts[0]?.phone ?? 'contact form' } : { ok: false, url: '', snippet: '' },
      market: country.matches ? { ok: true, url: country.evidence[0]!.url, snippet: `${country.evidence[0]!.how}: ${country.evidence[0]!.snippet}` } : { ok: false, url: '', snippet: '' },
    },
    cfg.qualifyThreshold,
  )
  c.products = products.map((p) => p.product)
  c.signals = { ownBrand: signals.ownBrand.length > 0, wholesale: signals.wholesale.length > 0, privateLabel: signals.privateLabel.length > 0, customApparel: signals.privateLabel.length > 0, manufacturer: result.isManufacturer }
  c.businessType = businessTypeOf(signals, products.length)
  c.score = result.score
  c.scoreBand = result.band
  c.scoreBreakdown = result.lines
  c.qualificationReason = result.reason
  if (run) log(run, 'info', `${domain}: score ${c.score}${result.qualified ? ' (qualified)' : ''}`)
  return c
}

function applyFacts(c: EngineCompany, pages: CrawledPage[], run: SearchRun | null) {
  const home = pages[0]!
  c.name = companyName(home.siteName, home.title, c.domain)
  c.description = (home.description ?? '').slice(0, 400) || undefined
  const contactPage = pages.find((p) => p.kind === 'contact')
  c.contactPageUrl = contactPage?.url ?? pages.find((p) => p.hasForm)?.url
  c.socialUrls = [...new Set(home.socials)].slice(0, 6)
  c.phones = extractPhones(pages.filter((p) => ['contact', 'legal', 'about', 'home'].includes(p.kind)).map((p) => p.text).join(' '), pages.flatMap((p) => p.tels))
  const at = nowIso()
  c.evidence = [
    { url: home.url, field: 'website', snippet: home.title, collectedAt: at },
    ...(c.description ? [{ url: home.url, field: 'description', snippet: c.description.slice(0, 160), collectedAt: at }] : []),
    ...pages.slice(1).map((p) => ({ url: p.url, field: `page:${p.kind}`, snippet: p.title, collectedAt: at })),
  ]
  void run
}

async function saveContacts(c: EngineCompany, pages: CrawledPage[]) {
  const store = s()
  const at = nowIso()
  for (const p of pages) {
    // Only pages that publish contact details on purpose.
    if (!['contact', 'about', 'legal', 'wholesale', 'home'].includes(p.kind)) continue
    for (const email of extractEmails(p.text, p.mailtos)) {
      if (store.engineContacts.some((x) => x.companyId === c.id && x.email === email)) continue
      const domain = email.split('@')[1]!
      const mx = await mxStatus(domain)
      const ct: EngineContact = {
        id: uid('ect'),
        companyId: c.id,
        email,
        emailType: emailType(email),
        sourceUrl: p.url,
        discoveredAt: at,
        syntaxValid: true,
        mxStatus: mx,
        // Public listing is the strongest claim we make. MX present != mailbox exists.
        verificationStatus: 'publicly_listed',
        isRoleAddress: isRoleAddress(email),
        reviewStatus: 'pending',
      }
      if (!sameDomain(email, c.domain)) ct.role = 'Listed on site (different email domain)'
      store.engineContacts.push(ct)
    }
  }
  for (const phone of c.phones) {
    if (store.engineContacts.some((x) => x.companyId === c.id && x.phone === phone)) continue
    store.engineContacts.push({ id: uid('ect'), companyId: c.id, phone, sourceUrl: c.contactPageUrl ?? c.websiteUrl, discoveredAt: at, mxStatus: 'unknown', verificationStatus: 'publicly_listed', isRoleAddress: true, reviewStatus: 'pending' })
  }
}

// ---------- run actions ----------

export function getRun(id: string) {
  const run = s().engineRuns.find((r) => r.id === id)
  if (!run) throw new HttpError(404, 'Run not found')
  return run
}

export function runView(id: string) {
  const run = getRun(id)
  recount(run)
  const companies = rankCompanies(s().engineCompanies.filter((c) => run.companyIds.includes(c.id)))
  const withContacts = (c: EngineCompany) => ({ ...c, emails: s().engineContacts.filter((x) => x.companyId === c.id && x.email && x.reviewStatus !== 'rejected').map((x) => x.email!) })
  return {
    run: { ...run, searchResults: run.searchResults.slice(0, 200) },
    // Only meaningful once qualification has finished.
    quantityOptions: run.status === 'completed' ? quantityOptions(run.qualifiedCount) : null,
    qualified: companies.filter(isQualified).map(withContacts),
    others: companies.filter((c) => !isQualified(c)).map(withContacts),
    selected: run.selectedCompanyIds.map((cid) => s().engineCompanies.find((c) => c.id === cid)).filter(Boolean).map((c) => withContacts(c!)),
    childRuns: s().engineRuns.filter((r) => r.parentRunId === run.id).map((r) => ({ id: r.id, status: r.status, qualifiedCount: r.qualifiedCount })),
    running: queue().running === run.id,
  }
}

export function cancelRun(id: string) {
  const run = getRun(id)
  if (run.status === 'queued') {
    finishCancelled(run)
  } else if (run.status === 'running') {
    queue().cancel.add(id)
    log(run, 'warn', 'Cancel requested')
  } else throw new HttpError(409, 'Run already finished')
  return run
}

export function selectQuantity(id: string, requested: unknown) {
  const run = getRun(id)
  if (run.status !== 'completed') throw new HttpError(409, 'Wait for the run to finish')
  recount(run)
  const v = validateQuantity(requested, run.qualifiedCount)
  if (!v.ok) throw new HttpError(422, v.message)
  const ranked = rankCompanies(s().engineCompanies.filter((c) => run.companyIds.includes(c.id) && isQualified(c)))
  run.requestedLimit = v.limit
  run.selectedCompanyIds = ranked.slice(0, v.limit).map((c) => c.id)
  run.returnedCount = run.selectedCompanyIds.length
  const message = run.returnedCount < v.limit ? `${run.qualifiedCount} qualified leads are available. You'll get all ${run.returnedCount}.` : `${run.returnedCount} leads selected.`
  log(run, 'info', `Selected ${run.returnedCount} (limit ${v.limit})`)
  return { requestedLimit: v.limit, availableQualifiedCount: run.qualifiedCount, returnedCount: run.returnedCount, message }
}

export function expandToCountry(user: StoredUser, id: string) {
  const run = getRun(id)
  if (!run.city) throw new HttpError(409, 'This run already covers the whole country')
  if (run.status !== 'completed') throw new HttpError(409, 'Wait for the run to finish')
  if (s().engineRuns.some((r) => r.parentRunId === run.id)) throw new HttpError(409, 'Already expanded')
  run.expandedToCountryAt = nowIso()
  log(run, 'info', `Expanded to the rest of ${COUNTRY_LABEL[run.country]}`)
  return createRun(user, { country: run.country, buyerCategory: run.buyerCategory, products: run.products, keyword: run.keyword, language: run.language }, { parentRunId: run.id, expandedFromCity: run.city, excludeCity: run.city })
}

// ---------- companies ----------

export function listCompanies(q: { search?: string; country?: string; band?: string; status?: string; runId?: string; hasEmail?: boolean; page?: number; size?: number }) {
  const st = s()
  const emailCo = new Set(st.engineContacts.filter((x) => x.email && x.reviewStatus !== 'rejected').map((x) => x.companyId))
  let rows = st.engineCompanies.filter((c) => {
    if (q.search && !`${c.name} ${c.domain}`.toLowerCase().includes(q.search.toLowerCase())) return false
    if (q.country && c.country !== q.country) return false
    if (q.band && c.scoreBand !== q.band) return false
    if (q.status && c.status !== q.status) return false
    if (q.runId && !c.runIds.includes(q.runId)) return false
    if (q.hasEmail && !emailCo.has(c.id)) return false
    return true
  })
  rows = rankCompanies(rows)
  const size = Math.min(100, Math.max(10, q.size ?? 50))
  const page = Math.max(0, q.page ?? 0)
  return { total: rows.length, page, size, rows: rows.slice(page * size, page * size + size).map((c) => ({ ...c, hasEmail: emailCo.has(c.id) })) }
}

export function getCompany(id: string) {
  const c = s().engineCompanies.find((x) => x.id === id)
  if (!c) throw new HttpError(404, 'Company not found')
  return { company: c, contacts: s().engineContacts.filter((x) => x.companyId === c.id), runs: s().engineRuns.filter((r) => c.runIds.includes(r.id)).map((r) => ({ id: r.id, country: r.country, city: r.city, createdAt: r.createdAt })) }
}

const STATUSES = ['new', 'review', 'qualified', 'rejected', 'contacted', 'interested', 'customer'] as const
export function patchCompany(id: string, body: Record<string, unknown>) {
  const { company: c } = getCompany(id)
  if (typeof body.status === 'string' && (STATUSES as readonly string[]).includes(body.status)) c.status = body.status as EngineCompany['status']
  if (typeof body.reviewNote === 'string') c.reviewNote = body.reviewNote.slice(0, 1000)
  if (typeof body.name === 'string' && body.name.trim()) c.name = body.name.trim().slice(0, 120)
  if (typeof body.country === 'string') c.country = COUNTRY_LABEL[body.country.toUpperCase()] ? body.country.toUpperCase() : undefined
  return c
}

export function patchContact(id: string, body: Record<string, unknown>) {
  const ct = s().engineContacts.find((x) => x.id === id)
  if (!ct) throw new HttpError(404, 'Contact not found')
  if (body.reviewStatus === 'approved' || body.reviewStatus === 'rejected' || body.reviewStatus === 'pending') ct.reviewStatus = body.reviewStatus
  if ('doNotContact' in body) ct.doNotContact = Boolean(body.doNotContact)
  if (ct.doNotContact && ct.email && !s().suppressions.some((x) => x.email === ct.email)) s().suppressions.push({ email: ct.email, reason: 'manual', at: nowIso() })
  return ct
}

export async function recheckCompany(id: string) {
  const { company } = getCompany(id)
  const run = company.runIds.length ? s().engineRuns.find((r) => r.id === company.runIds.at(-1)) ?? null : null
  return analyzeCompany(company.domain, company.websiteUrl, run)
}

export async function addManualCompany(url: string) {
  const u = String(url || '').trim()
  const full = /^https?:\/\//i.test(u) ? u : `https://${u}`
  const domain = normalizeDomain(full)
  if (!domain || isExcludedUrl(full)) throw new HttpError(400, 'Enter a company website (not a marketplace or social profile)')
  const c = await analyzeCompany(domain, new URL(full).origin, null)
  c.source = c.source === 'searxng' ? c.source : 'manual'
  return c
}

/** Sends reviewed companies to the sales lead inbox. Skips ones already sent. */
export function addToCrm(user: StoredUser, ids: string[]) {
  const st = s()
  const out: { id: string; leadId?: string; skipped?: string }[] = []
  for (const id of ids.slice(0, 200)) {
    const c = st.engineCompanies.find((x) => x.id === id)
    if (!c) continue
    if (c.leadId && st.leads.some((l) => l.id === c.leadId)) {
      out.push({ id, skipped: 'already in leads' })
      continue
    }
    const contacts = st.engineContacts.filter((x) => x.companyId === c.id && x.reviewStatus !== 'rejected' && !x.doNotContact)
    const email = (contacts.find((x) => x.email && x.reviewStatus === 'approved') ?? contacts.find((x) => x.email))?.email ?? ''
    const phone = contacts.find((x) => x.phone)?.phone ?? ''
    if (email && st.leads.some((l) => l.email === email && !l.mergedInto)) {
      out.push({ id, skipped: 'a lead with this email exists' })
      continue
    }
    const evidence = c.scoreBreakdown.filter((l) => l.points > 0).map((l) => `- ${l.criterion} (${l.points}/${l.max})${l.evidence[0] ? `: ${l.evidence[0].url}` : ''}`).join('\n')
    const message = [
      `From the lead engine. Website: ${c.websiteUrl}`,
      c.contactPageUrl ? `Contact page: ${c.contactPageUrl}` : '',
      `Score ${c.score}/100 (${c.scoreBand}). ${c.qualificationReason ?? ''}`,
      evidence,
      c.reviewNote ? `Note: ${c.reviewNote}` : '',
    ].filter(Boolean).join('\n')
    const lead = createLead(user, {
      name: c.name,
      email,
      phone,
      companyName: c.name,
      country: c.country ?? 'US',
      product: c.products.includes('hoodies') ? 'Hoodie' : c.products.includes('polo-shirts') ? 'Polo shirt' : 'Heavyweight T-shirt',
      quantity: 0,
      source: 'lead_engine',
      message,
      assignedTo: null,
    }, { allowNoContact: true })
    c.leadId = lead.id
    if (c.status === 'review' || c.status === 'new') c.status = 'qualified'
    out.push({ id, leadId: lead.id })
  }
  return { added: out.filter((x) => x.leadId).length, skipped: out.filter((x) => x.skipped).length, results: out }
}

export function summary() {
  const st = s()
  const cs = st.engineCompanies
  const byCountry = new Map<string, number>()
  for (const c of cs) if (isQualified(c)) byCountry.set(c.country ?? 'unknown', (byCountry.get(c.country ?? 'unknown') ?? 0) + 1)
  return {
    companies: cs.length,
    qualified: cs.filter(isQualified).length,
    high: cs.filter((c) => c.scoreBand === 'high' && isQualified(c)).length,
    contacts: st.engineContacts.filter((x) => x.email && x.reviewStatus !== 'rejected').length,
    inLeads: cs.filter((c) => c.leadId).length,
    byCountry: [...byCountry].map(([country, n]) => ({ country, n })).sort((a, b) => b.n - a.n),
    recentRuns: st.engineRuns.slice(0, 8).map((r) => ({ id: r.id, country: r.country, city: r.city, buyerCategory: r.buyerCategory, status: r.status, qualifiedCount: r.qualifiedCount, uniqueCompanyCount: r.uniqueCompanyCount, createdAt: r.createdAt })),
    running: queue().running,
  }
}

export function companiesCsv(rows: EngineCompany[]) {
  const st = s()
  const esc = (v: unknown) => {
    const t = String(v ?? '')
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t
  }
  const header = ['name', 'website', 'domain', 'country', 'city', 'business_type', 'products', 'score', 'band', 'status', 'public_emails', 'phones', 'contact_page', 'evidence_urls', 'reason']
  const lines = rows.map((c) => {
    const emails = st.engineContacts.filter((x) => x.companyId === c.id && x.email && x.reviewStatus !== 'rejected').map((x) => x.email)
    const ev = [...new Set(c.scoreBreakdown.flatMap((l) => l.evidence.map((e) => e.url)))]
    return [c.name, c.websiteUrl, c.domain, c.country ?? 'unknown', c.city ?? '', c.businessType, c.products.join(' '), c.score, c.scoreBand, c.status, emails.join(' '), c.phones.join(' '), c.contactPageUrl ?? '', ev.join(' '), c.qualificationReason ?? ''].map(esc).join(',')
  })
  return [header.join(','), ...lines].join('\n')
}

export function updateSettings(body: Record<string, unknown>): EngineSettings {
  const cfg = settings()
  const num = (k: keyof EngineSettings, min: number, max: number) => {
    if (k in body) {
      const n = Number(body[k])
      if (Number.isFinite(n)) (cfg as unknown as Record<string, number>)[k] = Math.min(max, Math.max(min, Math.round(n)))
    }
  }
  if (typeof body.searxngUrl === 'string') {
    try {
      const u = new URL(body.searxngUrl)
      if (!/^https?:$/.test(u.protocol)) throw new Error()
      cfg.searxngUrl = u.toString().replace(/\/$/, '')
    } catch {
      throw new HttpError(400, 'SearXNG URL must be http(s)://host[:port]')
    }
  }
  num('maxPagesPerDomain', 1, 8)
  num('crawlConcurrency', 1, 4)
  num('crawlDelayMs', 500, 10000)
  num('requestTimeoutMs', 3000, 30000)
  num('searchPages', 1, 3)
  num('qualifyThreshold', 30, 95)
  if (typeof body.userAgent === 'string' && body.userAgent.trim()) cfg.userAgent = body.userAgent.trim().slice(0, 200)
  if (typeof body.extraExcludedDomains === 'string') cfg.extraExcludedDomains = body.extraExcludedDomains.split(/[\s,]+/).map((x) => x.trim().toLowerCase()).filter(Boolean).slice(0, 200)
  return cfg
}
