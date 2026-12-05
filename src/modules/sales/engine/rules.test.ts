import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildQueries,
  companyName,
  detectCountry,
  detectProducts,
  detectSignals,
  emailType,
  extractEmails,
  extractPhones,
  hasPhrase,
  isExcludedUrl,
  normalizeDomain,
  quantityOptions,
  rankCompanies,
  scoreCompany,
  validateQuantity,
} from './rules.ts'

test('normalizeDomain dedupes subdomains and handles co.uk', () => {
  assert.equal(normalizeDomain('https://WWW.Brand.com/shop?x=1'), 'brand.com')
  assert.equal(normalizeDomain('https://shop.brand.com'), 'brand.com')
  assert.equal(normalizeDomain('brand.co.uk'), 'brand.co.uk')
  assert.equal(normalizeDomain('https://eu.brand.co.uk/p'), 'brand.co.uk')
  assert.equal(normalizeDomain('http://127.0.0.1/x'), null)
  assert.equal(normalizeDomain('not a url'), null)
})

test('excluded urls', () => {
  assert.match(isExcludedUrl('https://www.instagram.com/brand')!, /excluded/)
  assert.match(isExcludedUrl('https://www.amazon.de/dp/123')!, /excluded/)
  assert.match(isExcludedUrl('https://de.zalando.de/brand')!, /excluded/)
  assert.match(isExcludedUrl('ftp://brand.com')!, /scheme/)
  assert.match(isExcludedUrl('https://brand.com/lookbook.pdf')!, /file/)
  assert.equal(isExcludedUrl('https://brand.de/'), null)
  assert.equal(isExcludedUrl('https://xbox.com/'), null) // "x.com" must not match xbox.com
  assert.match(isExcludedUrl('https://blocked.example/', ['blocked.example'])!, /excluded/)
})

test('queries stay in one location and are city-first', () => {
  const q = buildQueries({ country: 'DE', city: 'Berlin', buyerCategory: 'streetwear_brand', products: ['t-shirts', 'hoodies'] })
  assert.ok(q.length >= 4 && q.length <= 7)
  assert.ok(q.every((x) => x.includes('Berlin Germany')))
  assert.ok(!q.some((x) => /Netherlands|France/.test(x)))
  const c = buildQueries({ country: 'DE', buyerCategory: 'streetwear_brand', products: ['hoodies'], excludeCity: 'Berlin' })
  assert.ok(c.every((x) => x.includes('Germany') && x.endsWith('-Berlin')))
})

test('emails are extracted, never guessed, junk dropped', () => {
  const e = extractEmails('Write to Hello@Brand.de or info [at] brand [dot] de. logo@2x.png you@example.com', ['mailto:wholesale@brand.de?subject=Hi'])
  assert.deepEqual(e.sort(), ['hello@brand.de', 'info@brand.de', 'wholesale@brand.de'])
  assert.equal(emailType('wholesale@brand.de'), 'wholesale')
  assert.equal(emailType('hello@brand.de'), 'general')
  assert.equal(emailType('anna.berg@brand.de'), 'other')
})

test('phones', () => {
  assert.deepEqual(extractPhones('Call +49 30 1234 5678 today', ['tel:+44%2020%201234%205678']), ['+442012345678', '+493012345678'])
})

test('whole-word phrases', () => {
  assert.equal(hasPhrase('Our committee met', 'tee'), false)
  assert.equal(hasPhrase('Heavy tee, 280gsm', 'tee'), true)
  assert.equal(hasPhrase('Unser Kapuzenpullover', 'kapuzenpullover'), true)
  assert.equal(hasPhrase('heavyweight t-shirts here', 't-shirt'), true)
})

const pages = [
  { url: 'https://brand.de/', kind: 'home', text: 'New collection of oversized hoodies and heavyweight t-shirts. Shop now. Designed in Berlin.' },
  { url: 'https://brand.de/pages/wholesale', kind: 'wholesale', text: 'Wholesale: become a retailer and open a trade account.' },
  { url: 'https://brand.de/impressum', kind: 'legal', text: 'Brand GmbH, Torstraße 1, 10119 Berlin, Germany. Tel +49 30 1234567' },
]

test('scoring is evidence-based and reproducible', () => {
  const products = detectProducts(pages)
  const signals = detectSignals(pages)
  const country = detectCountry(pages, 'brand.de', ['+49301234567'], 'DE')
  assert.ok(country.matches)
  const s = scoreCompany({
    productsFound: products,
    wantedProducts: ['hoodies'],
    signals,
    hasIdentity: { ok: true, url: pages[2]!.url, snippet: 'Brand GmbH' },
    contact: { ok: true, url: pages[2]!.url, snippet: '+49 30 1234567' },
    market: { ok: country.matches, url: country.evidence[0]!.url, snippet: country.evidence[0]!.snippet },
  })
  assert.equal(s.score, 85) // 25 + 20 + 15 + 0 + 10 + 10 + 5
  assert.equal(s.band, 'high')
  assert.equal(s.qualified, true)
  assert.ok(s.lines.every((l) => l.points === 0 || l.evidence.length > 0))
  const again = scoreCompany({ productsFound: products, wantedProducts: ['hoodies'], signals, hasIdentity: { ok: true, url: '', snippet: '' }, contact: { ok: true, url: '', snippet: '' }, market: { ok: true, url: '', snippet: '' } })
  assert.equal(again.score, s.score)
})

test('manufacturers are capped (competitors)', () => {
  const m = [{ url: 'https://x.com/', kind: 'home', text: 'We are a clothing manufacturer with our factory. OEM and ODM hoodies, t-shirts. Shop now, new collection.' }]
  const s = scoreCompany({ productsFound: detectProducts(m), wantedProducts: ['hoodies'], signals: detectSignals(m), hasIdentity: { ok: true, url: '', snippet: '' }, contact: { ok: true, url: '', snippet: '' }, market: { ok: true, url: '', snippet: '' } })
  assert.equal(s.isManufacturer, true)
  assert.equal(s.qualified, false)
  assert.ok(s.score <= 35)
})

test('company name', () => {
  assert.equal(companyName('Lazy Oaf', 'whatever', 'lazyoaf.com'), 'Lazy Oaf')
  assert.equal(companyName(undefined, 'Home | Torstrasse Supply – Berlin streetwear', 'torstrasse.de'), 'Torstrasse Supply')
  assert.equal(companyName(undefined, undefined, 'brand.de'), 'Brand')
})

test('quantity options follow spec 10A', () => {
  const st = (n: number) => quantityOptions(n).map((o) => o.enabled)
  assert.deepEqual(st(0), [false, false, false])
  assert.deepEqual(st(8), [true, false, false])
  assert.equal(quantityOptions(8)[0]!.willReturn, 8)
  assert.match(quantityOptions(8)[0]!.label, /Up to 10 \(8 available\)/)
  assert.deepEqual(st(10), [true, false, false])
  assert.deepEqual(st(49), [true, false, false])
  assert.deepEqual(st(62), [true, true, false])
  assert.deepEqual(st(100), [true, true, true])
  assert.deepEqual(validateQuantity(10, 8), { ok: true, limit: 10, returned: 8 })
  assert.equal(validateQuantity(50, 8).ok, false)
  assert.equal(validateQuantity(10, 0).ok, false)
  assert.equal(validateQuantity(25, 80).ok, false)
  assert.deepEqual(validateQuantity(50, 62), { ok: true, limit: 50, returned: 50 })
})

test('ranking is deterministic', () => {
  const a = { score: 70, firstDiscoveredAt: '2026-01-02', domain: 'b.de' }
  const b = { score: 70, firstDiscoveredAt: '2026-01-02', domain: 'a.de' }
  const c = { score: 90, firstDiscoveredAt: '2026-01-01', domain: 'c.de' }
  assert.deepEqual(rankCompanies([a, b, c]).map((x) => x.domain), ['c.de', 'a.de', 'b.de'])
})
