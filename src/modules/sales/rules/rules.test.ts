import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_SETTINGS } from '../config.ts'
import { canSendQuote, needsDiscountApproval, suggestTier, validateQuote, listPriceMinor } from './quote.ts'
import { canAccess, commissionEstimate, duplicateReasons, fillTemplate, slaState } from './misc.ts'
import type { Quote, QuoteLine } from '../types.ts'

const line = (over: Partial<QuoteLine> = {}): QuoteLine => ({
  id: 'l1',
  product: 'Hoodie',
  fabric: 'Fleece',
  gsm: 380,
  fit: 'Regular',
  decoration: 'embroidery',
  colour: 'Black',
  designName: 'Logo',
  quantity: 120,
  unitPriceMinor: 1900,
  isSample: false,
  ...over,
})
const quote = (lines: QuoteLine[], over: Partial<Quote> = {}): Quote => ({
  id: 'q', number: 'Q-1', version: 1, rootId: 'q', companyId: 'c', contactId: 'ct', ownerSalesId: 'u',
  currency: 'USD', lines, terms: DEFAULT_SETTINGS.defaultTerms, validUntil: '2030-01-01', status: 'draft',
  notes: '', createdAt: '', updatedAt: '', ...over,
})

test('tiers', () => {
  assert.equal(suggestTier(49), null)
  assert.equal(suggestTier(50), 'starter')
  assert.equal(suggestTier(99), 'starter')
  assert.equal(suggestTier(100), 'business')
  assert.equal(suggestTier(500), 'volume')
})

test('30 pieces per design (bulk) is blocked, sample line allowed', () => {
  const q = quote([line({ quantity: 30 }), line({ id: 's', quantity: 1, isSample: true })])
  const issues = validateQuote(q)
  assert.equal(issues.length, 1)
  assert.equal(issues[0]!.lineId, 'l1')
  const r = canSendQuote(q, DEFAULT_SETTINGS)
  assert.equal(r.ok, false)
  assert.equal(validateQuote(quote([line({ id: 's', quantity: 1, isSample: true })])).length, 0)
})

test('discount above threshold blocks send until approved', () => {
  // business tier hoodie list = 1900; 1600 is ~15.8% off
  const q = quote([line({ unitPriceMinor: 1600 })])
  assert.equal(needsDiscountApproval(q, DEFAULT_SETTINGS), true)
  const r = canSendQuote(q, DEFAULT_SETTINGS)
  assert.equal(r.ok, false)
  assert.equal(!r.ok && r.reason, 'needs_approval')
  const approved = { ...q, discountApproval: { requestedAt: 'x', requestedBy: 'u', approvedAt: 'y', approvedBy: 'a', discountPct: 0.16 } }
  assert.equal(canSendQuote(approved, DEFAULT_SETTINGS).ok, true)
  // exactly 10% does not need approval
  assert.equal(needsDiscountApproval(quote([line({ unitPriceMinor: 1710 })]), DEFAULT_SETTINGS), false)
})

test('price list converts currency', () => {
  assert.equal(listPriceMinor('Hoodie', 120, 'USD', DEFAULT_SETTINGS.fxToUsd), 1900)
  assert.equal(listPriceMinor('Hoodie', 120, 'AED', DEFAULT_SETTINGS.fxToUsd), Math.round(1900 / 0.2723))
})

test('SLA changes colour at 2h and 24h', () => {
  const created = '2026-01-01T00:00:00Z'
  const t = Date.parse(created)
  const lead = { createdAt: created, firstResponseAt: null }
  assert.equal(slaState(lead, t + 119 * 60_000, DEFAULT_SETTINGS).level, 'ok')
  assert.equal(slaState(lead, t + 120 * 60_000, DEFAULT_SETTINGS).level, 'amber')
  assert.equal(slaState(lead, t + 24 * 3_600_000, DEFAULT_SETTINGS).level, 'red')
  assert.equal(slaState({ createdAt: created, firstResponseAt: created }, t + 99e9, DEFAULT_SETTINGS).level, 'answered')
})

test('scope', () => {
  const rep = { id: 'a', role: 'sales' as const, isSalesManager: false }
  assert.equal(canAccess(rep, { assignedTo: 'b' }), false)
  assert.equal(canAccess(rep, { assignedTo: 'a' }), true)
  assert.equal(canAccess(rep, { assignedTo: null }, { allowUnassigned: true }), true)
  assert.equal(canAccess({ ...rep, isSalesManager: true }, { assignedTo: 'b' }), true)
  assert.equal(canAccess({ ...rep, role: 'admin' }, { ownerSalesId: 'b' }), true)
})

test('templates and duplicates', () => {
  const r = fillTemplate('Hi {{contact.firstName}}, quote {{quote.number}}', { 'contact.firstName': 'Sam' })
  assert.equal(r.text, 'Hi Sam, quote [quote.number]')
  assert.deepEqual(r.missing, ['quote.number'])
  assert.deepEqual(
    duplicateReasons(
      { email: 'A@x.com', phone: '+1 (555) 123-4567', companyName: 'Acme LLC' },
      { email: 'a@x.com', phone: '5551234567', companyName: 'acme' },
    ),
    ['email', 'phone', 'company'],
  )
})

test('commission', () => {
  const c = commissionEstimate([{ usdMinor: 100000, balanceConfirmed: true }, { usdMinor: 50000, balanceConfirmed: false }], 0.03)
  assert.deepEqual(c, { payableMinor: 3000, pendingMinor: 1500, totalMinor: 4500 })
})

import { customVariables, parseEmailList } from './misc.ts'
test('campaign helpers', () => {
  assert.deepEqual(customVariables('Hi {{contact.firstName}}', '{{announcement.title}} for {{company.name}} {{announcement.title}}'), ['announcement.title'])
  const r = parseEmailList('Sam <SAM@x.com>, bad@, a@b.co\nsam@x.com; "Jo Lee" <jo@lee.io>')
  assert.deepEqual(r.valid, [{ email: 'sam@x.com', name: 'Sam' }, { email: 'a@b.co', name: '' }, { email: 'jo@lee.io', name: 'Jo Lee' }])
  assert.deepEqual(r.invalid, ['bad@'])
})

import { fillTemplate as fill2, htmlToText } from './misc.ts'
test('html templates', () => {
  assert.equal(fill2('<p>Hi {{n}}</p>', { n: '<b>Sam & Co' }, { html: true }).text, '<p>Hi &lt;b&gt;Sam &amp; Co</p>')
  assert.equal(htmlToText('<style>x{}</style><h1>Hello</h1><p>Visit <a href="https://a.co">our site</a><br>now&nbsp;&amp; save</p>'), 'Hello\nVisit our site (https://a.co)\nnow & save')
})

import { customVariableInfo } from './misc.ts'
test('variable defaults', () => {
  assert.equal(fill2('<h1>{{t|NEW DROP}}</h1>{{n}}', { n: 'x' }, { html: true }).text, '<h1>NEW DROP</h1>x')
  assert.equal(fill2('{{t|NEW DROP}}', { t: 'Mine' }).text, 'Mine')
  assert.deepEqual(customVariableInfo('{{a|A}}', '{{contact.firstName}} {{b}} {{a}}'), [{ key: 'a', def: 'A' }, { key: 'b', def: undefined }])
})
