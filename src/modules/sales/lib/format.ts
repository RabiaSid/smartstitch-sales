import type { Currency } from '../types'

const SYMBOL: Record<Currency, string> = { USD: '$', AED: 'AED ', GBP: '£' }

export function formatMoney(minor: number, currency: Currency, opts: { compact?: boolean } = {}) {
  const v = minor / 100
  if (opts.compact && Math.abs(v) >= 1000) {
    return `${SYMBOL[currency]}${(v / 1000).toFixed(v >= 10000 ? 0 : 1)}k`
  }
  return `${SYMBOL[currency]}${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

/** Parses "12.50" → 1250 minor units. */
export function toMinor(input: string | number) {
  const n = typeof input === 'number' ? input : Number(String(input).replace(/[^0-9.]/g, ''))
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}

export function formatDate(iso: string | undefined | null, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-GB', { timeZone: 'Asia/Karachi', ...opts })
}

export function formatDateTime(iso: string | undefined | null) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-GB', { timeZone: 'Asia/Karachi', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function timeAgo(iso: string, now = Date.now()) {
  const diff = now - Date.parse(iso)
  const future = diff < 0
  const m = Math.round(Math.abs(diff) / 60_000)
  let s: string
  if (m < 1) s = 'just now'
  else if (m < 60) s = `${m}m`
  else if (m < 60 * 24) s = `${Math.round(m / 60)}h`
  else s = `${Math.round(m / 1440)}d`
  if (s === 'just now') return s
  return future ? `in ${s}` : `${s} ago`
}
