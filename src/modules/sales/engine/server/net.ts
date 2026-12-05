import 'server-only'
import dns from 'node:dns/promises'
import net from 'node:net'
import robotsParser from 'robots-parser'

/**
 * Fetching websites safely:
 * - http/https only, redirects followed by hand (max 4) and re-checked each hop
 * - blocks localhost, private, link-local and cloud-metadata addresses (SSRF)
 * - timeout + response size cap, HTML/JSON/text only
 * ENGINE_ALLOW_PRIVATE=true lifts the private-address block (local testing / self-hosted SearXNG).
 */

export class FetchBlocked extends Error {}

function isPrivateIp(ip: string) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number) as [number, number]
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224
  }
  const v = ip.toLowerCase()
  if (v === '::1' || v === '::') return true
  if (v.startsWith('fe80') || v.startsWith('fc') || v.startsWith('fd')) return true
  if (v.startsWith('::ffff:')) return isPrivateIp(v.slice(7))
  return false
}

async function assertPublicHost(hostname: string, allowPrivate: boolean) {
  if (allowPrivate) return
  const h = hostname.replace(/^\[|\]$/g, '')
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.internal') || h === 'metadata.google.internal') throw new FetchBlocked(`blocked host ${h}`)
  const addrs = net.isIP(h) ? [{ address: h }] : await dns.lookup(h, { all: true })
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new FetchBlocked(`blocked private address for ${h}`)
}

export interface FetchOpts {
  userAgent: string
  timeoutMs: number
  maxBytes?: number
  accept?: string
  /** For the admin-configured SearXNG URL only. */
  allowPrivate?: boolean
}

export interface FetchResult {
  url: string
  status: number
  contentType: string
  body: string
}

const allowPrivateEnv = () => process.env.ENGINE_ALLOW_PRIVATE === 'true'

export async function safeFetch(rawUrl: string, o: FetchOpts): Promise<FetchResult> {
  let url = new URL(rawUrl)
  const allowPrivate = o.allowPrivate || allowPrivateEnv()
  for (let hop = 0; hop <= 4; hop++) {
    if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new FetchBlocked('unsupported scheme')
    await assertPublicHost(url.hostname, allowPrivate)
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), o.timeoutMs)
    try {
      const res = await fetch(url, {
        redirect: 'manual',
        signal: ctrl.signal,
        headers: { 'User-Agent': o.userAgent, Accept: o.accept ?? 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.5', 'Accept-Language': 'en;q=0.9,*;q=0.5' },
      })
      if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
        url = new URL(res.headers.get('location')!, url)
        await res.body?.cancel()
        continue
      }
      const contentType = res.headers.get('content-type') ?? ''
      if (!/text\/html|application\/xhtml|application\/json|text\/plain/i.test(contentType)) {
        await res.body?.cancel()
        return { url: url.toString(), status: res.status, contentType, body: '' }
      }
      const max = o.maxBytes ?? 1_500_000
      const reader = res.body?.getReader()
      const chunks: Uint8Array[] = []
      let size = 0
      if (reader) {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) break
          size += value.byteLength
          if (size > max) {
            await reader.cancel()
            break
          }
          chunks.push(value)
        }
      }
      return { url: url.toString(), status: res.status, contentType, body: Buffer.concat(chunks).toString('utf8') }
    } finally {
      clearTimeout(timer)
    }
  }
  throw new FetchBlocked('too many redirects')
}

// ---------- robots.txt (cached per origin for the run) ----------

const robotsCache = new Map<string, { at: number; parser: ReturnType<typeof robotsParser> | 'deny' | 'allow' }>()

export async function robotsAllows(pageUrl: string, o: FetchOpts): Promise<boolean> {
  const origin = new URL(pageUrl).origin
  const cached = robotsCache.get(origin)
  let entry = cached && Date.now() - cached.at < 6 * 3600_000 ? cached.parser : undefined
  if (!entry) {
    try {
      const r = await safeFetch(`${origin}/robots.txt`, { ...o, accept: 'text/plain,*/*', maxBytes: 300_000 })
      // 4xx = no rules = allowed; 5xx = can't tell = stay away (common crawler practice)
      entry = r.status >= 500 ? 'deny' : r.status >= 400 || !r.body ? 'allow' : robotsParser(`${origin}/robots.txt`, r.body)
    } catch (e) {
      if (e instanceof FetchBlocked) throw e
      entry = 'allow'
    }
    robotsCache.set(origin, { at: Date.now(), parser: entry })
  }
  if (entry === 'allow') return true
  if (entry === 'deny') return false
  const agent = o.userAgent.split('/')[0]!
  return entry.isAllowed(pageUrl, agent) !== false
}

// ---------- MX lookup (presence only; NOT proof a mailbox exists) ----------

const mxCache = new Map<string, 'present' | 'absent' | 'unknown'>()
export async function mxStatus(domain: string): Promise<'present' | 'absent' | 'unknown'> {
  if (mxCache.has(domain)) return mxCache.get(domain)!
  let s: 'present' | 'absent' | 'unknown' = 'unknown'
  try {
    const recs = await Promise.race([dns.resolveMx(domain), new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000))])
    s = recs.length ? 'present' : 'absent'
  } catch (e) {
    const code = (e as NodeJS.ErrnoException).code
    s = code === 'ENOTFOUND' || code === 'ENODATA' ? 'absent' : 'unknown'
  }
  mxCache.set(domain, s)
  return s
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
