// Pure lead-engine rules: no network, no store. Tested in rules.test.ts.
import {
  BUYER_CATEGORIES,
  COUNTRY_LABEL,
  COUNTRY_NAMES,
  COUNTRY_PHONE,
  COUNTRY_TLD,
  EXCLUDED_HOSTS,
  PRODUCT_INTERESTS,
  PRODUCT_WORDS,
  SIGNAL_WORDS,
} from './config.ts'
import type { BuyerCategory, EmailType, ProductInterest, ScoreBand, ScoreLine } from './types.ts'

// ---------- domains & urls ----------

const TWO_LEVEL = ['co.uk', 'org.uk', 'ac.uk', 'com.au', 'net.au', 'co.nz', 'com.br', 'co.za', 'com.tr', 'com.mx', 'co.jp', 'com.sg', 'com.pk', 'co.ae', 'com.sa', 'co.in']

/** "https://Shop.Brand.co.uk/x" -> "brand.co.uk". Used as the company's identity for de-duplication. */
export function normalizeDomain(input: string): string | null {
  let host: string
  try {
    host = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`).hostname.toLowerCase()
  } catch {
    return null
  }
  host = host.replace(/\.$/, '')
  if (!host.includes('.') || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return null
  const parts = host.split('.')
  const lastTwo = parts.slice(-2).join('.')
  const keep = TWO_LEVEL.includes(lastTwo) ? 3 : 2
  return parts.slice(-keep).join('.')
}

export function isExcludedUrl(raw: string, extra: string[] = []): string | null {
  let u: URL
  try {
    u = new URL(raw)
  } catch {
    return 'invalid url'
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return 'unsupported scheme'
  const host = u.hostname.toLowerCase().replace(/^www\./, '')
  for (const h of [...EXCLUDED_HOSTS, ...extra.map((x) => x.toLowerCase())]) {
    if (!h) continue
    if (h.endsWith('.') ? host.startsWith(h) || host.includes(`.${h}`) : host === h || host.endsWith(`.${h}`) || (h.includes('.') ? false : host.includes(h))) return `excluded host (${h})`
  }
  if (/\.(pdf|jpe?g|png|gif|webp|zip|docx?|xlsx?)$/i.test(u.pathname)) return 'file, not a page'
  if (/\/(jobs?|careers?|karriere|news|blog)\b/i.test(u.pathname) && u.pathname.split('/').length > 3) return 'article or job page'
  return null
}

// ---------- queries ----------

export interface QueryInput {
  country: string
  city?: string
  buyerCategory: BuyerCategory
  products: ProductInterest[]
  keyword?: string
  excludeCity?: string
}

/** A handful of targeted queries for ONE location. Never several countries in one query. */
export function buildQueries(q: QueryInput): string[] {
  const where = q.city ? `${q.city} ${COUNTRY_LABEL[q.country] ?? q.country}` : COUNTRY_LABEL[q.country] ?? q.country
  const cat = BUYER_CATEGORIES.find((c) => c.id === q.buyerCategory) ?? BUYER_CATEGORIES[0]!
  const prods = q.products.length ? q.products : (['t-shirts', 'hoodies'] as ProductInterest[])
  const words = (ids: ProductInterest[]) => ids.map((id) => PRODUCT_INTERESTS.find((p) => p.id === id)?.query ?? id).join(' ')
  const not = q.excludeCity ? ` -${q.excludeCity}` : ''
  const kw = q.keyword ? ` ${q.keyword}` : ''
  const out = new Set<string>()
  out.add(`${cat.terms[0]} ${where} official website${kw}${not}`)
  out.add(`${cat.terms[0]} ${where} ${words(prods.slice(0, 2))}${kw}${not}`)
  if (cat.terms[1]) out.add(`${cat.terms[1]} ${where}${kw}${not}`)
  for (const p of prods.slice(0, 3)) out.add(`${cat.terms[0]} ${where} ${words([p])} shop${kw}${not}`)
  if (q.buyerCategory === 'streetwear_brand' || q.buyerCategory === 'clothing_brand') out.add(`independent ${words(prods.slice(0, 2))} label ${where}${kw}${not}`)
  return [...out].map((s) => s.replace(/\s+/g, ' ').trim()).slice(0, 7)
}

// ---------- text helpers ----------

export function snippetAround(text: string, phrase: string, radius = 70) {
  const i = text.toLowerCase().indexOf(phrase.toLowerCase())
  if (i < 0) return ''
  const s = Math.max(0, i - radius)
  const e = Math.min(text.length, i + phrase.length + radius)
  return `${s > 0 ? '…' : ''}${text.slice(s, e).replace(/\s+/g, ' ').trim()}${e < text.length ? '…' : ''}`
}

/** Phrase matches as whole words (so "tee" doesn't match "committee"). */
export function hasPhrase(text: string, phrase: string) {
  const esc = phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|[^\\p{L}\\p{N}])${esc}(s|es)?([^\\p{L}\\p{N}]|$)`, 'iu').test(text)
}

export interface PageText {
  url: string
  kind: string
  text: string
}

export function findPhrases(pages: PageText[], phrases: string[], max = 3) {
  const hits: { url: string; phrase: string; snippet: string }[] = []
  for (const p of pages) {
    for (const ph of phrases) {
      if (hits.length >= max) return hits
      if (hasPhrase(p.text, ph) && !hits.some((h) => h.phrase === ph)) hits.push({ url: p.url, phrase: ph, snippet: snippetAround(p.text, ph) })
    }
  }
  return hits
}

export function detectProducts(pages: PageText[]) {
  const found: { product: ProductInterest; url: string; snippet: string }[] = []
  for (const [product, words] of Object.entries(PRODUCT_WORDS) as [ProductInterest, string[]][]) {
    const hit = findPhrases(pages, words, 1)[0]
    if (hit) found.push({ product, url: hit.url, snippet: hit.snippet })
  }
  return found
}

export function detectSignals(pages: PageText[]) {
  return {
    ownBrand: findPhrases(pages, SIGNAL_WORDS.ownBrand),
    wholesale: findPhrases(pages, SIGNAL_WORDS.wholesale),
    privateLabel: findPhrases(pages, SIGNAL_WORDS.privateLabel),
    manufacturer: findPhrases(pages, SIGNAL_WORDS.manufacturer),
  }
}

// ---------- contacts ----------

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,24}/gi
const JUNK_EMAIL = /(\.(png|jpe?g|gif|webp|svg|css|js)$)|(@(example|domain|email|sentry|wixpress|sentry-next)\.)|^(name|you|your|user|test)@/i

/** Emails written on the page or in mailto: links. Never guessed. */
export function extractEmails(text: string, mailtos: string[]) {
  const out = new Set<string>()
  for (const m of mailtos) {
    const e = decodeURIComponent(m.replace(/^mailto:/i, '').split('?')[0] ?? '').trim().toLowerCase()
    if (e && !JUNK_EMAIL.test(e) && /^[^\s@]+@[^\s@]+\.[a-z]{2,24}$/i.test(e)) out.add(e)
  }
  // "info [at] brand [dot] com" is how some sites publish it
  const deob = text.replace(/\s*[[(]\s*at\s*[\])]\s*/gi, '@').replace(/\s*[[(]\s*dot\s*[\])]\s*/gi, '.')
  for (const m of deob.match(EMAIL_RE) ?? []) {
    const e = m.toLowerCase().replace(/\.$/, '')
    if (!JUNK_EMAIL.test(e)) out.add(e)
  }
  return [...out]
}

export function emailType(email: string): EmailType {
  const local = email.split('@')[0] ?? ''
  if (/^(sales|orders?|shop|store)/.test(local)) return 'sales'
  if (/^(wholesale|b2b|trade|stockists?|retail)/.test(local)) return 'wholesale'
  if (/^(info|kontakt|contact)/.test(local)) return 'info'
  if (/^(hello|hi|hey|team|office|mail|enquir|inquir|support|service|care|help)/.test(local)) return 'general'
  if (/^[a-z]+(\.[a-z]+)?$/.test(local)) return 'other'
  return 'unknown'
}

export const isRoleAddress = (email: string) => emailType(email) !== 'other' && emailType(email) !== 'unknown'

/** Same registrable domain as the website (an off-domain Gmail is still public, but noted). */
export const sameDomain = (email: string, domain: string) => normalizeDomain(email.split('@')[1] ?? '') === domain

export function extractPhones(text: string, tels: string[]) {
  const out = new Set<string>()
  for (const t of tels) {
    const p = decodeURIComponent(t.replace(/^tel:/i, '')).replace(/[^\d+]/g, '')
    if (p.replace(/\D/g, '').length >= 8) out.add(p)
  }
  for (const m of text.match(/\+\d{1,3}[\s\d().-]{7,16}\d/g) ?? []) {
    const p = m.replace(/[^\d+]/g, '')
    if (p.length >= 9 && p.length <= 16) out.add(p)
  }
  return [...out].slice(0, 5)
}

// ---------- location ----------

export function detectCountry(pages: PageText[], domain: string, phones: string[], target: string) {
  const ev: { url: string; snippet: string; how: string }[] = []
  const names = COUNTRY_NAMES[target] ?? []
  const contactish = pages.filter((p) => ['contact', 'about', 'legal'].includes(p.kind))
  for (const p of contactish.length ? contactish : pages) {
    const name = names.find((n) => hasPhrase(` ${p.text.toLowerCase()} `, n.trim()))
    if (name) {
      ev.push({ url: p.url, snippet: snippetAround(p.text, name.trim()), how: 'address text' })
      break
    }
  }
  const prefix = COUNTRY_PHONE[target]
  if (prefix && prefix !== '+1' && phones.some((ph) => ph.startsWith(prefix))) ev.push({ url: pages[0]?.url ?? '', snippet: phones.find((ph) => ph.startsWith(prefix))!, how: 'phone prefix' })
  const tld = COUNTRY_TLD[target]
  if (tld && domain.endsWith(`.${tld}`)) ev.push({ url: `https://${domain}`, snippet: `.${tld} domain`, how: 'domain' })
  return { matches: ev.length > 0, evidence: ev }
}

export function cityMentioned(pages: PageText[], city?: string) {
  if (!city) return null
  for (const p of pages) if (hasPhrase(p.text, city)) return { url: p.url, snippet: snippetAround(p.text, city) }
  return null
}

// ---------- name ----------

export function companyName(siteName: string | undefined, title: string | undefined, domain: string) {
  const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
  if (siteName && clean(siteName).length >= 2 && clean(siteName).length <= 60) return clean(siteName)
  if (title) {
    const parts = title.split(/\s[|–—-]\s|\s·\s/).map(clean).filter(Boolean)
    const short = parts.filter((p) => p.length <= 40).sort((a, b) => a.length - b.length)
    const brandish = short.find((p) => p.toLowerCase().replace(/[^a-z0-9]/g, '').includes(domain.split('.')[0]!.replace(/[^a-z0-9]/g, '')))
    if (brandish) return brandish
    if (parts.length > 1 && short[0]) return short[0]
  }
  const base = domain.split('.')[0]!
  return base.charAt(0).toUpperCase() + base.slice(1)
}

// ---------- scoring ----------

export interface ScoreInput {
  productsFound: { product: ProductInterest; url: string; snippet: string }[]
  wantedProducts: ProductInterest[]
  signals: ReturnType<typeof detectSignals>
  hasIdentity: { ok: boolean; url: string; snippet: string }
  contact: { ok: boolean; url: string; snippet: string }
  market: { ok: boolean; url: string; snippet: string }
}

/** Transparent 0-100 score. Missing evidence = 0 points, never an assumption. */
export function scoreCompany(i: ScoreInput, threshold = 60) {
  const lines: ScoreLine[] = []
  const ev = (h: { url: string; snippet: string }[]) => h.filter((x, i) => h.findIndex((y) => y.snippet === x.snippet) === i).slice(0, 2).map((x) => ({ url: x.url, snippet: x.snippet }))
  const ownBrand = i.signals.ownBrand.length > 0 && i.productsFound.length > 0
  lines.push({ criterion: 'Operates its own clothing brand', max: 25, points: ownBrand ? 25 : 0, evidence: ownBrand ? ev(i.signals.ownBrand) : [] })
  const relevant = i.productsFound.filter((p) => ['t-shirts', 'polo-shirts', 'hoodies', 'sweatshirts'].includes(p.product))
  const wantedHit = relevant.some((p) => i.wantedProducts.includes(p.product))
  const relPts = relevant.length === 0 ? 0 : wantedHit || relevant.length >= 2 ? 20 : 12
  lines.push({ criterion: 'Sells relevant products (tees, polos, hoodies, sweatshirts)', max: 20, points: relPts, evidence: ev(relevant) })
  lines.push({ criterion: 'Wholesale / B2B / bulk signal', max: 15, points: i.signals.wholesale.length ? 15 : 0, evidence: ev(i.signals.wholesale) })
  lines.push({ criterion: 'Private-label / custom / merch signal', max: 15, points: i.signals.privateLabel.length ? 15 : 0, evidence: ev(i.signals.privateLabel) })
  lines.push({ criterion: 'Official website with clear identity', max: 10, points: i.hasIdentity.ok ? 10 : 0, evidence: i.hasIdentity.ok ? [{ url: i.hasIdentity.url, snippet: i.hasIdentity.snippet }] : [] })
  lines.push({ criterion: 'Public business contact', max: 10, points: i.contact.ok ? 10 : 0, evidence: i.contact.ok ? [{ url: i.contact.url, snippet: i.contact.snippet }] : [] })
  lines.push({ criterion: 'Target market match', max: 5, points: i.market.ok ? 5 : 0, evidence: i.market.ok ? [{ url: i.market.url, snippet: i.market.snippet }] : [] })
  let score = lines.reduce((a, l) => a + l.points, 0)
  // A manufacturer is a competitor, not a buyer: cap it below the threshold for review.
  const isManufacturer = i.signals.manufacturer.length >= 2
  if (isManufacturer) {
    lines.push({ criterion: 'Looks like a manufacturer (competitor), capped', max: 0, points: -Math.max(0, score - 35), evidence: ev(i.signals.manufacturer) })
    score = Math.min(score, 35)
  }
  const band: ScoreBand = score >= 80 ? 'high' : score >= 60 ? 'medium' : score >= 40 ? 'low' : 'unqualified'
  const got = lines.filter((l) => l.points > 0).map((l) => l.criterion.toLowerCase())
  const reason = isManufacturer
    ? 'Site describes itself as a manufacturer, so it is probably a competitor rather than a buyer.'
    : got.length
      ? `Evidence found for: ${got.join('; ')}.`
      : 'No supporting evidence found on the pages checked.'
  return { score, band, lines, reason, qualified: score >= threshold && !isManufacturer, isManufacturer }
}

export function businessTypeOf(signals: ReturnType<typeof detectSignals>, products: number) {
  if (signals.manufacturer.length >= 2) return 'manufacturer'
  if (signals.wholesale.length && !signals.ownBrand.length) return 'wholesaler'
  if (signals.privateLabel.length && !products) return 'promotional_supplier'
  if (products) return 'clothing_brand'
  return 'unknown'
}

// ---------- quantity selection (spec 10A) ----------

export interface QuantityOption {
  value: 10 | 50 | 100
  enabled: boolean
  label: string
  willReturn: number
}

/** Options derive from UNIQUE QUALIFIED companies only. 10 is "up to"; 50/100 need that many. */
export function quantityOptions(qualifiedCount: number): QuantityOption[] {
  const n = Math.max(0, Math.floor(qualifiedCount))
  return ([10, 50, 100] as const).map((v) => {
    const enabled = v === 10 ? n > 0 : n >= v
    const label = v === 10 && n > 0 && n < 10 ? `Up to 10 (${n} available)` : enabled ? String(v) : `${v} (not enough leads)`
    return { value: v, enabled, label, willReturn: enabled ? Math.min(v, n) : 0 }
  })
}

export function validateQuantity(requested: unknown, qualifiedCount: number): { ok: true; limit: 10 | 50 | 100; returned: number } | { ok: false; message: string } {
  if (requested !== 10 && requested !== 50 && requested !== 100) return { ok: false, message: 'Choose 10, 50 or 100' }
  if (qualifiedCount <= 0) return { ok: false, message: 'No qualified leads in this run' }
  const opt = quantityOptions(qualifiedCount).find((o) => o.value === requested)!
  if (!opt.enabled) return { ok: false, message: `Only ${qualifiedCount} qualified leads are available` }
  return { ok: true, limit: requested, returned: opt.willReturn }
}

/** Deterministic: score high to low, then most recently discovered, then domain. */
export function rankCompanies<T extends { score: number; firstDiscoveredAt: string; domain: string }>(items: T[]) {
  return [...items].sort((a, b) => b.score - a.score || b.firstDiscoveredAt.localeCompare(a.firstDiscoveredAt) || a.domain.localeCompare(b.domain))
}
