'use client'

import { Ban, Check, Download, ExternalLink, Globe, Loader2, MapPin, Plus, RefreshCw, Search, Send, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { BUYER_CATEGORIES, COUNTRY_LABEL, PRODUCT_INTERESTS } from '../engine/config'
import type { quantityOptions as QO } from '../engine/rules'
import type { EngineCompany, EngineContact, EngineSettings, ProductInterest, SearchRun } from '../engine/types'
import { EmptyRow, NativeSelect, Pill, Section, Stat } from './bits'
import { SLink, useApi, useHref, useSales } from './context'
import { F } from './lead-forms'

type Co = EngineCompany & { emails?: string[]; hasEmail?: boolean }
type QuantityOption = ReturnType<typeof QO>[number]

const BAND_TONE = { high: 'success', medium: 'info', low: 'warning', unqualified: 'neutral' } as const
const RUN_TONE = { queued: 'neutral', running: 'warning', completed: 'success', failed: 'danger', cancelled: 'neutral' } as const
const COUNTRIES = Object.entries(COUNTRY_LABEL).sort((a, b) => a[1].localeCompare(b[1]))
const catLabel = (id: string) => BUYER_CATEGORIES.find((c) => c.id === id)?.label ?? id
const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '')

/** GET with polling; keeps showing the last data while refreshing. */
function useGet<T>(path: string | null, everyMs?: number | ((d: T | undefined) => number | undefined)) {
  const { apiBase } = useSales()
  const [data, setData] = useState<T>()
  const [error, setError] = useState<string>()
  const load = useCallback(async () => {
    if (!path) return
    try {
      const r = await fetch(`${apiBase}${path}`, { cache: 'no-store' })
      const j = (await r.json()) as { success: boolean; data: T; message?: string }
      if (!r.ok || !j.success) throw new Error(j.message ?? `Error ${r.status}`)
      setData(j.data)
      setError(undefined)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load')
    }
  }, [apiBase, path])
  useEffect(() => {
    void load()
  }, [load])
  const interval = typeof everyMs === 'function' ? everyMs(data) : everyMs
  useEffect(() => {
    if (!interval) return
    const t = setInterval(() => void load(), interval)
    return () => clearInterval(t)
  }, [interval, load])
  return { data, error, reload: load }
}

function ScorePill({ c }: { c: Pick<Co, 'score' | 'scoreBand'> }) {
  return <Pill tone={BAND_TONE[c.scoreBand]}>{c.score} · {c.scoreBand}</Pill>
}

// ---------- home ----------

interface Summary {
  companies: number
  qualified: number
  high: number
  contacts: number
  inLeads: number
  byCountry: { country: string; n: number }[]
  recentRuns: Pick<SearchRun, 'id' | 'country' | 'city' | 'buyerCategory' | 'status' | 'qualifiedCount' | 'uniqueCompanyCount' | 'createdAt'>[]
  running: string | null
}

export function EngineHome() {
  const { data: sum } = useGet<Summary>('/engine/summary', (d) => (d?.running ? 4000 : 15000))
  const { data: health, reload: recheck } = useGet<{ ok: boolean; message: string }>('/engine/health')
  return (
    <div className="space-y-6">
      {health && !health.ok && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
          <p className="font-medium">Search engine not reachable</p>
          <p className="mt-1">{health.message}</p>
          <p className="mt-1">Start SearXNG with <code className="rounded bg-black/5 px-1">docker compose up -d searxng</code> (see LEAD_ENGINE.md), then <button className="underline" onClick={() => void recheck()}>check again</button>.</p>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Stat label="Companies found" value={sum?.companies ?? '–'} />
        <Stat label="Qualified" value={sum?.qualified ?? '–'} hint={`score ≥ threshold`} />
        <Stat label="High fit" value={sum?.high ?? '–'} hint="80+" />
        <Stat label="Public emails" value={sum?.contacts ?? '–'} />
        <Stat label="Sent to Leads" value={sum?.inLeads ?? '–'} />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Section title="Find leads" description="Search one country at a time. Add a city to start narrow; you can widen to the whole country afterwards.">
          <NewRunForm disabled={health ? !health.ok : false} />
        </Section>
        <Section title="Recent searches" action={<SLink href="/lead-engine/companies" className="text-sm text-primary hover:underline">All companies</SLink>}>
          {!sum?.recentRuns.length ? <EmptyRow>No searches yet.</EmptyRow> : (
            <ul className="divide-y">
              {sum.recentRuns.map((r) => (
                <li key={r.id}>
                  <SLink href={`/lead-engine/${r.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/30">
                    <MapPin className="size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{r.city ? `${r.city}, ` : ''}{COUNTRY_LABEL[r.country]}</span>
                      <span className="block truncate text-xs text-muted-foreground">{catLabel(r.buyerCategory)} · {fmt(r.createdAt)}</span>
                    </span>
                    <span className="text-right text-xs tabular-nums text-muted-foreground">{r.qualifiedCount} qualified<br />{r.uniqueCompanyCount} found</span>
                    <Pill tone={RUN_TONE[r.status]}>{r.status}</Pill>
                  </SLink>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
      <Section title="Add one website by hand" description="Paste a brand's website to check and score it the same way.">
        <ManualAdd />
      </Section>
    </div>
  )
}

function NewRunForm({ disabled }: { disabled: boolean }) {
  const { call, pending } = useApi()
  const href = useHref()
  const [country, setCountry] = useState('DE')
  const [city, setCity] = useState('')
  const [cat, setCat] = useState('streetwear_brand')
  const [products, setProducts] = useState<ProductInterest[]>(['t-shirts', 'hoodies'])
  const [keyword, setKeyword] = useState('')
  const toggle = (p: ProductInterest) => setProducts((x) => (x.includes(p) ? x.filter((y) => y !== p) : [...x, p]))
  const submit = async () => {
    const run = await call<SearchRun>('/engine/runs', { body: { country, city, buyerCategory: cat, products, keyword }, refresh: false, success: 'Search started' })
    if (run) window.location.assign(href(`/lead-engine/${run.id}`))
  }
  return (
    <div className="space-y-4 p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <F label="Country (required)">
          <NativeSelect value={country} onChange={(e) => setCountry(e.target.value)}>
            {COUNTRIES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
          </NativeSelect>
        </F>
        <F label="City (optional)">
          <Input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Berlin" />
        </F>
        <F label="Buyer type">
          <NativeSelect value={cat} onChange={(e) => setCat(e.target.value)}>
            {BUYER_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </NativeSelect>
        </F>
        <F label="Extra keyword (optional)">
          <Input value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="e.g. organic, skate" />
        </F>
      </div>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Products they sell</legend>
        <div className="flex flex-wrap gap-2">
          {PRODUCT_INTERESTS.map((p) => (
            <button key={p.id} type="button" onClick={() => toggle(p.id)} aria-pressed={products.includes(p.id)} className={cn('rounded-full border px-3 py-1 text-sm transition-colors', products.includes(p.id) ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted')}>
              {p.label}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs text-muted-foreground">Takes a few minutes. Sites that block crawlers are skipped.</p>
        <Button onClick={submit} disabled={pending || disabled}><Search /> Start search</Button>
      </div>
    </div>
  )
}

function ManualAdd() {
  const { call, pending } = useApi()
  const href = useHref()
  const [url, setUrl] = useState('')
  const go = async () => {
    const c = await call<EngineCompany>('/engine/companies', { body: { url }, refresh: false, success: 'Checked' })
    if (c) window.location.assign(href(`/lead-engine/${c.id}`))
  }
  return (
    <div className="flex gap-2 p-4">
      <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="brand.com" onKeyDown={(e) => e.key === 'Enter' && url && void go()} />
      <Button onClick={go} disabled={pending || !url}>{pending ? <Loader2 className="animate-spin" /> : <Plus />} Check site</Button>
    </div>
  )
}

// ---------- run ----------

interface RunView {
  run: SearchRun
  quantityOptions: QuantityOption[] | null
  qualified: Co[]
  others: Co[]
  selected: Co[]
  childRuns: { id: string; status: string; qualifiedCount: number }[]
  running: boolean
}

export function RunDetail({ id }: { id: string }) {
  const { data, error, reload } = useGet<RunView>(`/engine/runs/${id}`, (d) => (d && ['queued', 'running'].includes(d.run.status) ? 3000 : undefined))
  const { call, pending } = useApi()
  const href = useHref()
  const { apiBase } = useSales()
  const [qty, setQty] = useState<number>()
  const [msg, setMsg] = useState<string>()
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [showOthers, setShowOthers] = useState(false)

  if (error && !data) return <EmptyRow>{error}</EmptyRow>
  if (!data) return <EmptyRow>Loading…</EmptyRow>
  const { run } = data
  const active = run.status === 'queued' || run.status === 'running'
  const p = run.progress
  const pct = p.queriesTotal + p.domainsTotal ? Math.round(((p.queriesDone + p.domainsCrawled) / (p.queriesTotal + Math.max(p.domainsTotal, 1))) * 100) : 0
  const list = data.selected.length ? data.selected : data.qualified

  const choose = async () => {
    const r = await call<{ message: string }>(`/engine/runs/${id}/select-quantity`, { body: { requestedLimit: qty }, refresh: false })
    if (r) {
      setMsg(r.message)
      void reload()
    }
  }
  const expand = async () => {
    const r = await call<SearchRun>(`/engine/runs/${id}/expand-country`, { body: {}, refresh: false, success: `Searching the rest of ${COUNTRY_LABEL[run.country]}` })
    if (r) window.location.assign(href(`/lead-engine/${r.id}`))
  }
  const toLeads = async (ids: string[]) => {
    const r = await call<{ added: number; skipped: number }>('/engine/companies/add-to-leads', { body: { ids }, refresh: false })
    if (r) {
      setMsg(`${r.added} added to Leads${r.skipped ? `, ${r.skipped} skipped (already there)` : ''}.`)
      setPicked(new Set())
      void reload()
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Pill tone={RUN_TONE[run.status]}>{run.status}</Pill>
        <span className="text-muted-foreground">{catLabel(run.buyerCategory)} · {run.products.join(', ') || 'any product'}{run.keyword ? ` · “${run.keyword}”` : ''} · started {fmt(run.createdAt)}</span>
        {run.parentRunId && <SLink href={`/lead-engine/${run.parentRunId}`} className="text-primary hover:underline">← {run.expandedFromCity} search</SLink>}
        <span className="flex-1" />
        {active && <Button variant="outline" size="sm" disabled={pending} onClick={() => void call(`/engine/runs/${id}/cancel`, { body: {}, refresh: false }).then(reload)}><X /> Cancel</Button>}
      </div>

      {active && (
        <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <div className="mb-2 flex justify-between text-sm"><span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" /> {run.status === 'queued' ? 'Waiting for another search to finish…' : p.domainsTotal ? `Checking websites ${p.domainsCrawled}/${p.domainsTotal}` : `Searching ${p.queriesDone}/${p.queriesTotal}`}</span><span className="tabular-nums">{run.qualifiedCount} qualified so far</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full bg-primary transition-all" style={{ width: `${Math.min(100, pct)}%` }} /></div>
        </div>
      )}
      {run.status === 'failed' && <div className="rounded-xl bg-red-50 p-4 text-sm text-red-900 dark:bg-red-950/40 dark:text-red-200">{run.error}</div>}

      <div className="grid gap-3 sm:grid-cols-4">
        <Stat label="Search results" value={run.candidateCount} />
        <Stat label="Unique companies" value={run.uniqueCompanyCount} />
        <Stat label="Qualified" value={run.qualifiedCount} />
        <Stat label="Selected" value={run.returnedCount || '–'} />
      </div>

      {data.quantityOptions && (
        <Section title="How many leads do you want?" description="Only unique, qualified companies count. Options you can't fill are disabled.">
          <div className="space-y-3 p-4">
            {run.qualifiedCount === 0 ? (
              <p className="text-sm">No qualified leads found{run.city ? ` in ${run.city}` : ''}.</p>
            ) : (
              <div role="radiogroup" aria-label="Number of leads" className="flex flex-wrap gap-2">
                {data.quantityOptions.map((o) => (
                  <label key={o.value} className={cn('flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-sm', !o.enabled && 'cursor-not-allowed opacity-45', qty === o.value && 'border-primary bg-primary/5')}>
                    <input type="radio" name="qty" value={o.value} disabled={!o.enabled} checked={qty === o.value} onChange={() => setQty(o.value)} />
                    {o.label}
                  </label>
                ))}
                <Button onClick={choose} disabled={!qty || pending}>Show leads</Button>
              </div>
            )}
            {run.qualifiedCount < 10 && run.city && !data.childRuns.length && (
              <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted/50 p-3 text-sm">
                <span>Only {run.qualifiedCount} qualified lead{run.qualifiedCount === 1 ? '' : 's'} in {run.city}. Search the rest of {COUNTRY_LABEL[run.country]}?</span>
                <Button size="sm" variant="outline" onClick={expand} disabled={pending}><Globe /> Search all of {COUNTRY_LABEL[run.country]}</Button>
              </div>
            )}
            {data.childRuns.map((c) => <p key={c.id} className="text-sm">Country-wide search: <SLink className="text-primary hover:underline" href={`/lead-engine/${c.id}`}>{c.status}, {c.qualifiedCount} qualified</SLink></p>)}
            {msg && <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">{msg}</p>}
          </div>
        </Section>
      )}

      {list.length > 0 && (
        <Section
          title={data.selected.length ? `Your ${data.selected.length} leads` : `Qualified companies (${data.qualified.length})`}
          description="Emails shown were found published on the company's own site. Nothing is guessed; check before you write."
          action={
            <div className="flex gap-2">
              <Button size="sm" variant="outline" render={<a href={`${apiBase}/engine/runs/${id}/export.csv${data.selected.length ? '?which=selected' : ''}`} />}><Download /> CSV</Button>
              <Button size="sm" disabled={!picked.size || pending} onClick={() => void toLeads([...picked])}><Send /> Add {picked.size || ''} to Leads</Button>
            </div>
          }
        >
          <CompanyTable rows={list} picked={picked} setPicked={setPicked} />
        </Section>
      )}

      {data.others.length > 0 && !active && (
        <Section title={`Not qualified (${data.others.length})`} action={<Button size="sm" variant="ghost" onClick={() => setShowOthers((x) => !x)}>{showOthers ? 'Hide' : 'Show'}</Button>}>
          {showOthers && <CompanyTable rows={data.others} />}
        </Section>
      )}

      <details className="rounded-xl bg-card ring-1 ring-foreground/10">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Queries and log</summary>
        <div className="space-y-3 border-t p-4 text-xs">
          <ul className="list-disc pl-5">{run.queries.map((q) => <li key={q}>{q}</li>)}</ul>
          <ol className="max-h-80 space-y-0.5 overflow-auto font-mono">
            {[...run.log].reverse().map((l, i) => <li key={i} className={cn(l.level === 'warn' && 'text-amber-700', l.level === 'error' && 'text-red-700')}>{new Date(l.at).toLocaleTimeString()} {l.msg}</li>)}
          </ol>
        </div>
      </details>
    </div>
  )
}

function CompanyTable({ rows, picked, setPicked }: { rows: Co[]; picked?: Set<string>; setPicked?: (s: Set<string>) => void }) {
  const allIds = rows.filter((r) => !r.leadId).map((r) => r.id)
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[820px] text-sm">
        <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
          <tr>
            {picked && <th className="w-10 px-4 py-2.5"><Checkbox aria-label="Select all" checked={allIds.length > 0 && allIds.every((i) => picked.has(i))} onCheckedChange={(v) => setPicked!(new Set(v ? allIds : []))} /></th>}
            <th className="px-4 py-2.5 font-medium">Company</th>
            <th className="px-3 py-2.5 font-medium">Score</th>
            <th className="px-3 py-2.5 font-medium">Location</th>
            <th className="px-3 py-2.5 font-medium">Public contact</th>
            <th className="px-3 py-2.5 font-medium">Why</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((c) => (
            <tr key={c.id} className="align-top hover:bg-muted/30">
              {picked && <td className="px-4 py-3">{c.leadId ? <Check className="size-4 text-emerald-600" aria-label="In leads" /> : <Checkbox aria-label={`Select ${c.name}`} checked={picked.has(c.id)} onCheckedChange={(v) => { const n = new Set(picked); if (v) n.add(c.id); else n.delete(c.id); setPicked!(n) }} />}</td>}
              <td className="px-4 py-3">
                <SLink href={`/lead-engine/${c.id}`} className="font-medium hover:underline">{c.name}</SLink>
                <a href={c.websiteUrl} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1 text-xs text-muted-foreground hover:underline">{c.domain}<ExternalLink className="size-3" /></a>
              </td>
              <td className="px-3 py-3"><ScorePill c={c} /></td>
              <td className="px-3 py-3 text-xs">{c.city ? `${c.city}, ` : ''}{c.country ? COUNTRY_LABEL[c.country] ?? c.country : <span className="text-muted-foreground">unknown</span>}</td>
              <td className="max-w-[220px] px-3 py-3 text-xs">
                {c.emails?.length ? c.emails.slice(0, 2).map((e) => <span key={e} className="block truncate">{e}</span>) : c.contactPageUrl ? <a className="text-primary hover:underline" href={c.contactPageUrl} target="_blank" rel="noreferrer noopener">Contact page</a> : <span className="text-muted-foreground">none found</span>}
              </td>
              <td className="max-w-[300px] px-3 py-3 text-xs text-muted-foreground">{c.crawl.status === 'blocked_robots' || c.crawl.status === 'failed' ? c.qualificationReason : c.qualificationReason?.replace('Evidence found for: ', '')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// ---------- companies ----------

export function CompaniesList() {
  const { apiBase } = useSales()
  const [q, setQ] = useState('')
  const [band, setBand] = useState('')
  const [status, setStatus] = useState('')
  const [country, setCountry] = useState('')
  const [hasEmail, setHasEmail] = useState(false)
  const [page, setPage] = useState(0)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const qs = useMemo(() => new URLSearchParams({ q, band, status, country, hasEmail: hasEmail ? '1' : '', page: String(page) }).toString(), [q, band, status, country, hasEmail, page])
  const { data, reload } = useGet<{ total: number; page: number; size: number; rows: Co[] }>(`/engine/companies?${qs}`)
  const { call, pending } = useApi()
  const toLeads = async () => {
    const r = await call<{ added: number; skipped: number }>('/engine/companies/add-to-leads', { body: { ids: [...picked] }, refresh: false, success: 'Done' })
    if (r) {
      setPicked(new Set())
      void reload()
    }
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input className="w-56" placeholder="Search name or domain" value={q} onChange={(e) => { setQ(e.target.value); setPage(0) }} />
        <NativeSelect className="w-40" value={country} onChange={(e) => { setCountry(e.target.value); setPage(0) }} aria-label="Country"><option value="">All countries</option>{COUNTRIES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</NativeSelect>
        <NativeSelect className="w-36" value={band} onChange={(e) => { setBand(e.target.value); setPage(0) }} aria-label="Score band"><option value="">Any score</option><option value="high">High (80+)</option><option value="medium">Medium (60–79)</option><option value="low">Low (40–59)</option><option value="unqualified">Under 40</option></NativeSelect>
        <NativeSelect className="w-36" value={status} onChange={(e) => { setStatus(e.target.value); setPage(0) }} aria-label="Status"><option value="">Any status</option>{['review', 'qualified', 'rejected', 'contacted', 'interested', 'customer'].map((s) => <option key={s}>{s}</option>)}</NativeSelect>
        <label className="flex items-center gap-2 text-sm"><Checkbox checked={hasEmail} onCheckedChange={(v) => { setHasEmail(Boolean(v)); setPage(0) }} /> Has public email</label>
        <span className="flex-1" />
        <Button size="sm" variant="outline" render={<a href={`${apiBase}/engine/companies/export.csv?${qs}`} />}><Download /> CSV</Button>
        <Button size="sm" disabled={!picked.size || pending} onClick={toLeads}><Send /> Add {picked.size || ''} to Leads</Button>
      </div>
      <div className="rounded-xl bg-card ring-1 ring-foreground/10">
        {!data ? <EmptyRow>Loading…</EmptyRow> : data.rows.length === 0 ? <EmptyRow>No companies yet. Run a search from Lead engine.</EmptyRow> : <CompanyTable rows={data.rows.map((r) => ({ ...r, emails: r.hasEmail ? ['public email found'] : [] }))} picked={picked} setPicked={setPicked} />}
      </div>
      {data && data.total > data.size && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <span className="text-muted-foreground">{data.page * data.size + 1}–{Math.min(data.total, (data.page + 1) * data.size)} of {data.total}</span>
          <Button size="sm" variant="outline" disabled={page === 0} onClick={() => setPage((x) => x - 1)}>Previous</Button>
          <Button size="sm" variant="outline" disabled={(page + 1) * data.size >= data.total} onClick={() => setPage((x) => x + 1)}>Next</Button>
        </div>
      )}
    </div>
  )
}

// ---------- company ----------

export function CompanyDetail({ id }: { id: string }) {
  const { data, reload } = useGet<{ company: Co; contacts: EngineContact[]; runs: { id: string; country: string; city?: string; createdAt: string }[] }>(`/engine/companies/${id}`)
  const { call, pending } = useApi()
  const href = useHref()
  const [note, setNote] = useState<string>()
  if (!data) return <EmptyRow>Loading…</EmptyRow>
  const { company: c, contacts } = data
  const patch = async (body: Record<string, unknown>, success?: string) => {
    await call(`/engine/companies/${id}`, { method: 'PATCH', body, refresh: false, success })
    void reload()
  }
  const contactAct = async (cid: string, body: Record<string, unknown>) => {
    await call(`/engine/contacts/${cid}`, { method: 'PATCH', body, refresh: false })
    void reload()
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <ScorePill c={c} />
        <Pill tone={c.status === 'rejected' ? 'danger' : c.status === 'qualified' ? 'success' : 'neutral'}>{c.status}</Pill>
        <a href={c.websiteUrl} target="_blank" rel="noreferrer noopener" className="flex items-center gap-1 text-sm text-primary hover:underline">{c.domain}<ExternalLink className="size-3.5" /></a>
        <span className="text-sm text-muted-foreground">{c.country ? COUNTRY_LABEL[c.country] : 'country unknown'}{c.city ? ` · ${c.city}` : ''} · checked {fmt(c.lastCheckedAt)}</span>
        <span className="flex-1" />
        <Button size="sm" variant="outline" disabled={pending} onClick={() => void call(`/engine/companies/${id}/recheck`, { body: {}, refresh: false, success: 'Re-checked' }).then(reload)}><RefreshCw /> Re-check</Button>
        {c.status !== 'rejected' ? <Button size="sm" variant="outline" disabled={pending} onClick={() => void patch({ status: 'rejected' }, 'Rejected')}><Ban /> Reject</Button> : <Button size="sm" variant="outline" onClick={() => void patch({ status: 'review' })}>Restore</Button>}
        {c.leadId ? <Button size="sm" render={<a href={href(`/leads/${c.leadId}`)} />}>Open lead</Button> : <Button size="sm" disabled={pending || c.status === 'rejected'} onClick={() => void call('/engine/companies/add-to-leads', { body: { ids: [id] }, refresh: false, success: 'Added to Leads' }).then(reload)}><Send /> Add to Leads</Button>}
      </div>
      {c.description && <p className="max-w-3xl text-sm text-muted-foreground">{c.description}</p>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Section title={`Score ${c.score}/100`} description={c.qualificationReason}>
          <ul className="divide-y">
            {c.scoreBreakdown.length === 0 && <EmptyRow>{c.crawl.error ?? 'Not scored yet.'}</EmptyRow>}
            {c.scoreBreakdown.map((l) => (
              <li key={l.criterion} className="px-4 py-3 text-sm">
                <div className="flex justify-between gap-3"><span className={cn(l.points <= 0 && 'text-muted-foreground')}>{l.criterion}</span><span className="tabular-nums font-medium">{l.points}{l.max ? `/${l.max}` : ''}</span></div>
                {l.evidence.map((e, i) => <p key={i} className="mt-1 text-xs text-muted-foreground">“{e.snippet}” <a href={e.url} target="_blank" rel="noreferrer noopener" className="text-primary hover:underline">source</a></p>)}
              </li>
            ))}
          </ul>
        </Section>
        <div className="space-y-6">
          <Section title="Public contacts" description="Found on the company's own pages. MX only shows the domain receives mail; it does not prove the mailbox exists.">
            {contacts.length === 0 ? <EmptyRow>None found.{c.contactPageUrl && <> Use the <a className="text-primary hover:underline" href={c.contactPageUrl} target="_blank" rel="noreferrer noopener">contact page</a>.</>}</EmptyRow> : (
              <ul className="divide-y">
                {contacts.map((ct) => (
                  <li key={ct.id} className={cn('flex items-start gap-2 px-4 py-3 text-sm', ct.reviewStatus === 'rejected' && 'opacity-50')}>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{ct.email ?? ct.phone}</span>
                      <span className="block text-xs text-muted-foreground">{ct.email ? `${ct.emailType} · MX ${ct.mxStatus} · ` : 'phone · '}publicly listed · <a className="hover:underline" href={ct.sourceUrl} target="_blank" rel="noreferrer noopener">source</a>{ct.role ? ` · ${ct.role}` : ''}{ct.doNotContact ? ' · do not contact' : ''}</span>
                    </span>
                    {ct.reviewStatus === 'approved' ? <Pill tone="success">approved</Pill> : ct.reviewStatus === 'rejected' ? <Pill>rejected</Pill> : null}
                    <Button size="icon-sm" variant="ghost" aria-label="Approve" onClick={() => void contactAct(ct.id, { reviewStatus: 'approved' })}><Check /></Button>
                    <Button size="icon-sm" variant="ghost" aria-label="Reject" onClick={() => void contactAct(ct.id, { reviewStatus: 'rejected' })}><X /></Button>
                    {ct.email && !ct.doNotContact && <Button size="icon-sm" variant="ghost" aria-label="Do not contact" title="Do not contact" onClick={() => void contactAct(ct.id, { doNotContact: true })}><Ban /></Button>}
                  </li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Review note">
            <div className="space-y-2 p-4">
              <Textarea rows={3} value={note ?? c.reviewNote ?? ''} onChange={(e) => setNote(e.target.value)} placeholder="Why it fits, who to ask for…" />
              <Button size="sm" variant="outline" disabled={note === undefined || pending} onClick={() => void patch({ reviewNote: note }, 'Saved')}>Save note</Button>
            </div>
          </Section>
          <Section title="Pages checked">
            <ul className="space-y-1 p-4 text-xs">
              {c.evidence.filter((e) => e.field === 'website' || e.field.startsWith('page:')).map((e) => <li key={e.url}><a className="text-primary hover:underline" href={e.url} target="_blank" rel="noreferrer noopener">{e.url}</a> <span className="text-muted-foreground">{e.field.replace('page:', '')}</span></li>)}
              {c.socialUrls.map((u) => <li key={u}><a className="text-primary hover:underline" href={u} target="_blank" rel="noreferrer noopener">{u}</a> <span className="text-muted-foreground">social</span></li>)}
            </ul>
          </Section>
        </div>
      </div>
    </div>
  )
}

// ---------- settings ----------

export function EngineSettingsForm() {
  const { data } = useGet<EngineSettings>('/engine/settings')
  const { data: health, reload } = useGet<{ ok: boolean; message: string; ms: number }>('/engine/health')
  const { call, pending } = useApi()
  const [v, setV] = useState<Partial<EngineSettings & { excluded: string }>>({})
  if (!data) return <EmptyRow>Loading…</EmptyRow>
  const val = <K extends keyof EngineSettings>(k: K) => (v[k] ?? data[k]) as EngineSettings[K]
  const set = (k: string, x: string | number) => setV((o) => ({ ...o, [k]: x }))
  const save = async () => {
    const { excluded, ...rest } = v
    await call('/engine/settings', { method: 'PATCH', body: { ...rest, ...(excluded !== undefined ? { extraExcludedDomains: excluded } : {}) }, refresh: false, success: 'Saved' })
    setV({})
    void reload()
  }
  const n = (k: keyof EngineSettings, label: string, hint?: string) => (
    <F label={label}>
      <Input type="number" value={String(val(k))} onChange={(e) => set(k, Number(e.target.value))} />
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </F>
  )
  return (
    <div className="space-y-6">
      <Section title="Search engine (SearXNG)">
        <div className="space-y-3 p-4">
          <F label="SearXNG URL"><Input value={val('searxngUrl')} onChange={(e) => set('searxngUrl', e.target.value)} /></F>
          {health && <p className={cn('text-sm', health.ok ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400')}>{health.ok ? '● ' : '✕ '}{health.message} <button className="ml-1 underline" onClick={() => void reload()}>Test again</button></p>}
        </div>
      </Section>
      <Section title="Crawling" description="Polite defaults. Lower numbers are kinder to small brand sites.">
        <div className="grid gap-3 p-4 sm:grid-cols-3">
          {n('maxPagesPerDomain', 'Pages per site', '1–8')}
          {n('crawlConcurrency', 'Sites at once', '1–4')}
          {n('crawlDelayMs', 'Delay between pages (ms)', '≥ 500')}
          {n('requestTimeoutMs', 'Timeout (ms)')}
          {n('searchPages', 'Result pages per query', '1–3')}
          {n('qualifyThreshold', 'Qualified from score', 'default 60')}
          <div className="sm:col-span-3"><F label="Crawler user agent"><Input value={val('userAgent')} onChange={(e) => set('userAgent', e.target.value)} /></F></div>
          <div className="sm:col-span-3"><F label="Never visit these domains (one per line)"><Textarea rows={3} value={v.excluded ?? data.extraExcludedDomains.join('\n')} onChange={(e) => set('excluded', e.target.value)} /></F></div>
        </div>
      </Section>
      <Button onClick={save} disabled={pending || Object.keys(v).length === 0}>Save settings</Button>
    </div>
  )
}
