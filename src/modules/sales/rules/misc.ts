// Pure rules: SLA timer, record scope, templates, duplicates, commission.
import type { Currency, Lead, SalesSettings, SalesUser } from '../types.ts'

// ---------- SLA ----------
export type SlaLevel = 'ok' | 'amber' | 'red' | 'answered'

export function slaState(
  lead: Pick<Lead, 'createdAt' | 'firstResponseAt'>,
  now: number,
  settings: Pick<SalesSettings, 'slaAmberHours' | 'slaRedHours'>,
): { level: SlaLevel; elapsedMs: number } {
  const start = new Date(lead.createdAt).getTime()
  if (lead.firstResponseAt) {
    return { level: 'answered', elapsedMs: new Date(lead.firstResponseAt).getTime() - start }
  }
  const elapsedMs = Math.max(0, now - start)
  const h = elapsedMs / 3_600_000
  const level: SlaLevel = h >= settings.slaRedHours ? 'red' : h >= settings.slaAmberHours ? 'amber' : 'ok'
  return { level, elapsedMs }
}

export function formatDuration(ms: number) {
  const m = Math.floor(ms / 60_000)
  if (m < 60) return `${m}m`
  const h = Math.floor(m / 60)
  if (h < 48) return `${h}h ${m % 60}m`
  return `${Math.floor(h / 24)}d ${h % 24}h`
}

// ---------- Scope ----------
export function seesWholeTeam(user: Pick<SalesUser, 'role' | 'isSalesManager'>) {
  return user.role === 'admin' || user.isSalesManager
}

/**
 * A plain sales user can read/write a record only when it is assigned to /
 * owned by them. Unassigned leads are readable so they can be claimed.
 */
export function canAccess(
  user: Pick<SalesUser, 'id' | 'role' | 'isSalesManager'>,
  rec: { assignedTo?: string | null; ownerSalesId?: string | null },
  opts: { allowUnassigned?: boolean } = {},
) {
  if (seesWholeTeam(user)) return true
  if (rec.assignedTo === user.id || rec.ownerSalesId === user.id) return true
  if (opts.allowUnassigned && 'assignedTo' in rec && rec.assignedTo == null) return true
  return false
}

// ---------- Templates ----------
export const TEMPLATE_VARIABLES = [
  'contact.firstName',
  'company.name',
  'quote.number',
  'quote.total',
  'order.number',
  'tracking',
] as const

export function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

/**
 * Replaces {{variables}}. With { html: true } values are HTML-escaped (a contact
 * named "<b>Sam" can't break the layout) and newlines in values become <br>.
 */
/** Matches {{key}} and {{key|default text}}. */
const VAR_RE = /\{\{\s*([\w.]+)\s*(?:\|([^}]*))?\}\}/g

export function fillTemplate(text: string, vars: Record<string, string | undefined>, opts: { html?: boolean } = {}) {
  const missing: string[] = []
  const out = text.replace(VAR_RE, (_, key: string, def: string | undefined) => {
    let v = vars[key]
    if (v === undefined || v === '') {
      if (def !== undefined) return def.trim() // defaults are written by the template author (trusted)
      missing.push(key)
      return `[${key}]`
    }
    return opts.html ? escapeHtml(v).replace(/\r?\n/g, '<br>') : v
  })
  return { text: out, missing: [...new Set(missing)] }
}

export function whatsappLink(phone: string, text: string) {
  const digits = phone.replace(/\D/g, '')
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

// ---------- Duplicates ----------
export function normEmail(e?: string) {
  return (e ?? '').trim().toLowerCase()
}
export function normPhone(p?: string) {
  const d = (p ?? '').replace(/\D/g, '')
  return d.length >= 7 ? d.slice(-9) : ''
}
export function normCompany(c?: string) {
  return (c ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\b(ltd|llc|inc|co|fze|fzco|limited|plc|the|company)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function duplicateReasons(
  a: Pick<Lead, 'email' | 'phone' | 'companyName'>,
  b: Pick<Lead, 'email' | 'phone' | 'companyName'>,
) {
  const r: ('email' | 'phone' | 'company')[] = []
  if (normEmail(a.email) && normEmail(a.email) === normEmail(b.email)) r.push('email')
  if (normPhone(a.phone) && normPhone(a.phone) === normPhone(b.phone)) r.push('phone')
  if (normCompany(a.companyName) && normCompany(a.companyName) === normCompany(b.companyName)) r.push('company')
  return r
}

// ---------- Money ----------
export function toUsdMinor(amountMinor: number, currency: Currency, fx: Record<Currency, number>) {
  return Math.round(amountMinor * fx[currency])
}

/**
 * CONFIRM rule: commission = rate x payments collected. It becomes payable
 * when the order's balance is confirmed by finance. Estimate only.
 */
export function commissionEstimate(
  collected: { usdMinor: number; balanceConfirmed: boolean }[],
  rate: number,
) {
  let payable = 0
  let pending = 0
  for (const c of collected) {
    const v = Math.round(c.usdMinor * rate)
    if (c.balanceConfirmed) payable += v
    else pending += v
  }
  return { payableMinor: payable, pendingMinor: pending, totalMinor: payable + pending }
}

// ---------- Campaign variables ----------
/** Filled per recipient at send time. */
export const RECIPIENT_VARIABLES = [
  'contact.firstName',
  'contact.lastName',
  'contact.name',
  'company.name',
  'sender.name',
  'sender.phone',
  'sender.email',
  'unsubscribe_url',
] as const

/** Plain-text version of an HTML email (sent alongside it for spam filters and text-only clients). */
export function htmlToText(html: string) {
  return html
    .replace(/<(head|style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<div[^>]*display:\s*none[^>]*>[\s\S]*?<\/div>/gi, '') // hidden preheader
    .replace(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_, href: string, label: string) => {
      const l = label.replace(/<[^>]+>/g, '').trim()
      return l && l !== href ? `${l} (${href})` : href
    })
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|h[1-6]|tr|li|table)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&zwnj;/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&middot;/g, '·')
    .split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

/** All {{variables}} used in a text, in order of first use. */
export function extractVariables(...texts: string[]) {
  return variableInfo(...texts).map((v) => v.key)
}

/** Variables with their default text (first default wins). */
export function variableInfo(...texts: string[]) {
  const out: { key: string; def?: string }[] = []
  for (const t of texts) {
    for (const m of t.matchAll(VAR_RE)) {
      const found = out.find((v) => v.key === m[1])
      if (!found) out.push({ key: m[1]!, def: m[2]?.trim() })
      else if (found.def === undefined && m[2] !== undefined) found.def = m[2].trim()
    }
  }
  return out
}

const isRecipientVar = (k: string) => (RECIPIENT_VARIABLES as readonly string[]).includes(k)

/** Campaign-wide variables = used variables that are not filled per recipient. */
export function customVariables(subject: string, body: string) {
  return extractVariables(subject, body).filter((v) => !isRecipientVar(v))
}

/** Campaign-wide variables with defaults (optional) and without (must be filled). */
export function customVariableInfo(subject: string, body: string) {
  return variableInfo(subject, body).filter((v) => !isRecipientVar(v.key))
}

const EMAIL_RE = /^[^\s@<>(),;:"]+@[^\s@<>(),;:"]+\.[a-z]{2,}$/i

export function isEmail(s: string) {
  return EMAIL_RE.test(s.trim())
}

/** Parses pasted addresses: one per line or comma/semicolon separated, "Name <a@b.com>" allowed. */
export function parseEmailList(text: string) {
  const valid: { email: string; name: string }[] = []
  const invalid: string[] = []
  const seen = new Set<string>()
  for (const raw of text.split(/[\n,;]+/)) {
    const part = raw.trim()
    if (!part) continue
    const m = part.match(/^(.*?)<([^>]+)>$/)
    const email = (m ? m[2]! : part).trim().toLowerCase()
    const name = (m ? m[1]! : '').trim().replace(/^"|"$/g, '')
    if (!isEmail(email)) {
      invalid.push(part)
      continue
    }
    if (seen.has(email)) continue
    seen.add(email)
    valid.push({ email, name })
  }
  return { valid, invalid }
}
