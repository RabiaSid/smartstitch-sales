import 'server-only'
import * as cheerio from 'cheerio'
import { CRAWL_PAGE_HINTS } from '../config'
import { normalizeDomain, type PageText } from '../rules'
import type { EngineSettings } from '../types'
import { FetchBlocked, robotsAllows, safeFetch, sleep, type FetchOpts } from './net'

export interface CrawledPage extends PageText {
  title?: string
  siteName?: string
  description?: string
  mailtos: string[]
  tels: string[]
  socials: string[]
  hasForm: boolean
}

export interface CrawlResult {
  status: 'ok' | 'partial' | 'blocked_robots' | 'failed'
  error?: string
  finalOrigin: string
  pages: CrawledPage[]
}

const SOCIAL = /(^|\.)(instagram\.com|facebook\.com|tiktok\.com|pinterest\.com|linkedin\.com|youtube\.com|x\.com|twitter\.com)$/i

function parse(url: string, html: string, kind: string) {
  // A space before every tag keeps words from separate elements apart ("IG" + "New" != "IGNew").
  const $ = cheerio.load(html.replace(/</g, ' <'))
  const title = $('title').first().text().trim() || undefined
  const siteName = $('meta[property="og:site_name"]').attr('content')?.trim() || undefined
  const description = ($('meta[name="description"]').attr('content') || $('meta[property="og:description"]').attr('content'))?.trim() || undefined
  const mailtos: string[] = []
  const tels: string[] = []
  const socials: string[] = []
  const links: { href: string; text: string }[] = []
  $('a[href]').each((_, a) => {
    const href = ($(a).attr('href') ?? '').trim()
    if (/^mailto:/i.test(href)) mailtos.push(href)
    else if (/^tel:/i.test(href)) tels.push(href)
    else {
      try {
        const u = new URL(href, url)
        if (SOCIAL.test(u.hostname)) socials.push(`${u.origin}${u.pathname}`)
        links.push({ href: u.toString(), text: $(a).text().replace(/\s+/g, ' ').trim().toLowerCase() })
      } catch {
        /* ignore bad links */
      }
    }
  })
  const hasForm = $('form').toArray().some((f) => $(f).find('textarea, input[type="email"]').length > 0)
  $('script, style, noscript, svg, template, iframe').remove()
  const text = $('body').text().replace(/\s+/g, ' ').trim().slice(0, 60_000)
  return { page: { url, kind, text, title, siteName, description, mailtos, tels, socials, hasForm } as CrawledPage, links }
}

/** Picks the most useful same-site pages (contact, about, wholesale, legal...) from the homepage links. */
function choosePages(links: { href: string; text: string }[], origin: string, domain: string, max: number) {
  const picked: { url: string; kind: string }[] = []
  const seen = new Set<string>([new URL(origin).toString()])
  for (const hint of CRAWL_PAGE_HINTS) {
    for (const l of links) {
      if (picked.length >= max) return picked
      let u: URL
      try {
        u = new URL(l.href)
      } catch {
        continue
      }
      if (normalizeDomain(u.hostname) !== domain || !/^https?:$/.test(u.protocol)) continue
      u.hash = ''
      const key = u.toString()
      if (seen.has(key)) continue
      const path = decodeURIComponent(u.pathname).toLowerCase()
      if (hint.words.some((w) => l.text.includes(w) || path.includes(w.replace(/\s+/g, '-')) || path.includes(w.replace(/\s+/g, '')))) {
        seen.add(key)
        picked.push({ url: key, kind: hint.kind })
        break // one page per kind
      }
    }
  }
  return picked
}

/** Visits the homepage + a few useful pages of ONE company site, politely. */
export async function crawlSite(startUrl: string, s: EngineSettings, isCancelled: () => boolean = () => false): Promise<CrawlResult> {
  const opts: FetchOpts = { userAgent: s.userAgent, timeoutMs: s.requestTimeoutMs }
  const domain = normalizeDomain(startUrl)!
  let origin = new URL(startUrl).origin
  const pages: CrawledPage[] = []
  try {
    if (!(await robotsAllows(`${origin}/`, opts))) return { status: 'blocked_robots', finalOrigin: origin, pages, error: 'robots.txt disallows crawling' }
    const home = await safeFetch(`${origin}/`, opts)
    if (home.status >= 400 || !home.body) return { status: 'failed', finalOrigin: origin, pages, error: `homepage returned ${home.status}${home.body ? '' : ' (not HTML)'}` }
    origin = new URL(home.url).origin
    if (normalizeDomain(origin) !== domain) return { status: 'failed', finalOrigin: origin, pages, error: `redirected to another site (${new URL(home.url).hostname})` }
    const { page, links } = parse(home.url, home.body, 'home')
    pages.push(page)
    const targets = choosePages(links, origin, domain, Math.max(0, s.maxPagesPerDomain - 1))
    let failed = 0
    for (const t of targets) {
      if (isCancelled()) break
      await sleep(s.crawlDelayMs)
      try {
        if (!(await robotsAllows(t.url, opts))) continue
        const r = await safeFetch(t.url, opts)
        if (r.status < 400 && r.body && normalizeDomain(r.url) === domain) pages.push(parse(r.url, r.body, t.kind).page)
        else failed++
      } catch {
        failed++
      }
    }
    return { status: failed && pages.length < 2 ? 'partial' : 'ok', finalOrigin: origin, pages }
  } catch (e) {
    const msg = e instanceof FetchBlocked ? e.message : e instanceof Error ? (e.name === 'AbortError' ? 'timed out' : e.message) : 'failed'
    return { status: pages.length ? 'partial' : 'failed', finalOrigin: origin, pages, error: msg.slice(0, 200) }
  }
}
