import { Suspense } from 'react'
import { QUOTE_STATUS_LABEL } from '../config'
import { formatDate, formatDateTime, timeAgo } from '../lib/format'
import { getQuote, listQuotes } from '../server/services/quotes'
import type { QuoteStatus, SalesUser } from '../types'
import { CurrencyChip, EmptyRow, Flag, Money, OrderPill, PageHeader, QuotePill, SamplePill, Section } from '../ui/bits'
import { SLink } from '../ui/context'
import { UrlSearch, UrlTabs } from '../ui/filters'
import { QuoteEditor } from '../ui/quote-editor'

type SP = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

export function QuotesScreen({ user, sp }: { user: SalesUser; sp: SP }) {
  const status = one(sp.status) ?? 'all'
  const all = listQuotes(user, { q: one(sp.q) })
  const rows = status === 'all' ? all : all.filter((q) => q.status === status)
  const tabs: (QuoteStatus | 'all')[] = ['all', 'draft', 'pending_approval', 'sent', 'accepted', 'expired']
  return (
    <div>
      <PageHeader title="Quotes" description="Create a quote from a lead (Convert) or from a company page" />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Suspense>
          <UrlTabs param="status" fallback="all" options={tabs.map((t) => ({ value: t, label: t === 'all' ? 'All' : QUOTE_STATUS_LABEL[t], count: t === 'all' ? all.length : all.filter((q) => q.status === t).length }))} />
          <UrlSearch placeholder="Search number or company…" />
        </Suspense>
      </div>
      <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10">
        {rows.length === 0 ? <EmptyRow>No quotes here.</EmptyRow> : (
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Quote</th>
                <th className="px-3 py-2.5 font-medium">Company</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 text-right font-medium">Total</th>
                <th className="px-3 py-2.5 font-medium">Valid until</th>
                <th className="px-4 py-2.5 font-medium">Owner</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((q) => (
                <tr key={q.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3"><SLink href={`/quotes/${q.id}`} className="font-medium hover:underline">{q.number}</SLink> <span className="text-xs text-muted-foreground">v{q.version}</span></td>
                  <td className="px-3 py-3">{q.companyName} <Flag code={q.country} /></td>
                  <td className="px-3 py-3"><QuotePill status={q.status} /></td>
                  <td className="px-3 py-3 text-right"><span className="inline-flex items-center gap-2"><CurrencyChip currency={q.currency} /><Money minor={q.totals.totalMinor} currency={q.currency} className="font-medium" /></span></td>
                  <td className="px-3 py-3 text-muted-foreground">{formatDate(q.validUntil)}{q.status === 'sent' && <span className="block text-xs">{timeAgo(q.validUntil)}</span>}</td>
                  <td className="px-4 py-3 text-muted-foreground">{q.ownerName}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

export function QuoteDetailScreen({ user, id }: { user: SalesUser; id: string }) {
  const d = getQuote(user, id)
  const q = d.quote
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <SLink href="/quotes" className="text-muted-foreground hover:text-foreground">← Quotes</SLink>
        {q.leadId && <SLink href={`/leads/${q.leadId}`} className="text-muted-foreground hover:text-foreground">Lead</SLink>}
        <SLink href={`/companies/${q.companyId}`} className="text-muted-foreground hover:text-foreground">{d.company.name}</SLink>
      </div>
      <PageHeader title={`${q.number} · v${q.version}`} description={`Created ${formatDateTime(q.createdAt)}${q.sentAt ? ` · sent ${formatDateTime(q.sentAt)}` : ''}${q.acceptanceProof ? ` · accepted: ${q.acceptanceProof}` : ''}`}>
        {d.versions.length > 1 && (
          <div className="flex flex-wrap items-center gap-1 text-xs">
            <span className="text-muted-foreground">Versions:</span>
            {d.versions.map((v) => (
              <SLink key={v.id} href={`/quotes/${v.id}`} className={v.id === q.id ? 'rounded-md bg-primary px-2 py-1 text-primary-foreground' : 'rounded-md border px-2 py-1 hover:bg-muted'}>v{v.version}</SLink>
            ))}
          </div>
        )}
      </PageHeader>

      <QuoteEditor key={q.id} quote={q} contacts={d.contacts} companyName={d.company.name} />

      {(d.order || d.samples.length > 0 || d.emails.length > 0) && (
        <div className="grid gap-6 lg:grid-cols-2">
          {(d.order || d.samples.length > 0) && (
            <Section title="Linked">
              <ul className="divide-y">
                {d.order && <li><SLink href={`/orders/${d.order.id}`} className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-muted/40"><span>Order {d.order.number}</span><OrderPill status={d.order.status} /></SLink></li>}
                {d.samples.map((x) => <li key={x.id}><SLink href="/samples" className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-muted/40"><span>Sample {x.number}</span><SamplePill status={x.status} /></SLink></li>)}
              </ul>
            </Section>
          )}
          {d.emails.length > 0 && (
            <Section title="Sent emails">
              <ul className="divide-y">
                {d.emails.map((m) => (
                  <li key={m.id} className="px-4 py-2.5 text-sm">
                    <p className="font-medium">{m.subject}</p>
                    <p className="text-xs text-muted-foreground">to {m.to} · {formatDateTime(m.sentAt)} · {m.attachments.map((a) => <a key={a} className="underline-offset-2 hover:underline" href={a.split('|')[1]} target="_blank" rel="noreferrer">{a.split('|')[0]}</a>)}</p>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      )}
    </div>
  )
}
