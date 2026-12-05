import { Suspense } from 'react'
import { COUNTRIES } from '../config'
import { formatDate, formatDateTime, formatMoney, timeAgo } from '../lib/format'
import { getCompany, listCompanies } from '../server/services/crm'
import { defaultCurrencyFor } from '../server/services/common'
import type { SalesUser } from '../types'
import { ContactButtons, EmptyRow, Flag, Money, OrderPill, PageHeader, Pill, QuotePill, Section, StagePill } from '../ui/bits'
import { SLink } from '../ui/context'
import { AddContactButton, NewCompanyButton, NewQuoteButton } from '../ui/crm-ui'
import { UrlSearch, UrlSelect } from '../ui/filters'
import { InlineNote } from '../ui/leads-ui'

type SP = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

export function CompaniesScreen({ user, sp }: { user: SalesUser; sp: SP }) {
  const rows = listCompanies(user, { q: one(sp.q), country: one(sp.country) })
  return (
    <div>
      <PageHeader title="Companies" description="Your accounts, contacts and lifetime value">
        <NewCompanyButton />
      </PageHeader>
      <div className="mb-4 flex flex-wrap gap-2">
        <Suspense>
          <UrlSearch placeholder="Search companies…" />
          <UrlSelect param="country" label="Country" options={[{ value: '', label: 'All countries' }, ...COUNTRIES.map((c) => ({ value: c.code, label: c.name }))]} />
        </Suspense>
      </div>
      <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10">
        {rows.length === 0 ? <EmptyRow>No companies yet. Convert a lead to create one.</EmptyRow> : (
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Company</th>
                <th className="px-3 py-2.5 font-medium">Country</th>
                <th className="px-3 py-2.5 font-medium">Owner</th>
                <th className="px-3 py-2.5 font-medium">Last activity</th>
                <th className="px-3 py-2.5 text-right font-medium">Open deals</th>
                <th className="px-3 py-2.5 text-right font-medium">Lifetime value</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((c) => (
                <tr key={c.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <SLink href={`/companies/${c.id}`} className="font-medium hover:underline">{c.name}</SLink>
                    {c.primaryContact && <span className="block text-xs text-muted-foreground">{c.primaryContact.firstName} {c.primaryContact.lastName}</span>}
                  </td>
                  <td className="px-3 py-3"><Flag code={c.country} /></td>
                  <td className="px-3 py-3 text-muted-foreground">{c.ownerName}</td>
                  <td className="px-3 py-3 text-muted-foreground">{timeAgo(c.lastActivityAt)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{c.openDeals}</td>
                  <td className="px-3 py-3 text-right font-medium tabular-nums">{formatMoney(c.lifetimeUsdMinor, 'USD')}</td>
                  <td className="px-4 py-3">{c.primaryContact && <ContactButtons phone={c.primaryContact.phone} email={c.primaryContact.email} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

export function CompanyDetailScreen({ user, id }: { user: SalesUser; id: string }) {
  const d = getCompany(user, id)
  const c = d.company
  return (
    <div className="space-y-6">
      <SLink href="/companies" className="text-sm text-muted-foreground hover:text-foreground">← Companies</SLink>
      <PageHeader title={c.name} description={<span className="inline-flex flex-wrap items-center gap-2"><Flag code={c.country} withName /> · Owner {c.ownerName}{c.website && <> · {c.website}</>}</span>}>
        <NewQuoteButton companyId={c.id} contacts={d.contacts} defaultCurrency={defaultCurrencyFor(c.country)} />
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-6">
          <Section title="Contacts" action={<AddContactButton companyId={c.id} />}>
            {d.contacts.length === 0 ? <EmptyRow>No contacts.</EmptyRow> : (
              <ul className="divide-y">
                {d.contacts.map((x) => (
                  <li key={x.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{x.firstName} {x.lastName} {x.isPrimary && <Pill tone="gold" dot={false} className="ml-1">Primary</Pill>}</p>
                      <p className="truncate text-xs text-muted-foreground">{[x.title, x.email, x.phone].filter(Boolean).join(' · ')}</p>
                    </div>
                    <ContactButtons phone={x.phone} email={x.email} />
                  </li>
                ))}
              </ul>
            )}
          </Section>
          {c.address && (
            <Section title="Shipping address"><p className="p-4 text-sm">{c.address}</p></Section>
          )}
          <Section title="Orders">
            {d.orders.length === 0 ? <EmptyRow>No orders yet.</EmptyRow> : (
              <ul className="divide-y">
                {d.orders.map((o) => (
                  <li key={o.id}><SLink href={`/orders/${o.id}`} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm hover:bg-muted/40"><span>{o.number} · <Money minor={o.totalMinor} currency={o.currency} /></span><OrderPill status={o.status} /></SLink></li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Quotes">
            {d.quotes.length === 0 ? <EmptyRow>No quotes.</EmptyRow> : (
              <ul className="divide-y">
                {d.quotes.map((q) => (
                  <li key={q.id}><SLink href={`/quotes/${q.id}`} className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-muted/40"><span>{q.number} v{q.version}</span><QuotePill status={q.status} /></SLink></li>
                ))}
              </ul>
            )}
          </Section>
          <Section title="Invoices" description="Read-only. Finance owns invoices and payments.">
            {d.invoices.length === 0 ? <EmptyRow>No invoices.</EmptyRow> : (
              <ul className="divide-y">
                {d.invoices.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm">
                    <span>{i.number} <span className="text-muted-foreground">· {i.kind} · {i.orderNumber}</span></span>
                    <span className="flex items-center gap-2"><Money minor={i.amountMinor} currency={i.currency} /><Pill tone={i.status === 'paid' ? 'success' : 'warning'}>{i.status}</Pill></span>
                  </li>
                ))}
              </ul>
            )}
          </Section>
          {d.leads.length > 0 && (
            <Section title="Leads">
              <ul className="divide-y">
                {d.leads.map((l) => (
                  <li key={l.id}><SLink href={`/leads/${l.id}`} className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-muted/40"><span>{l.number} · {l.name}</span><StagePill stage={l.status} /></SLink></li>
                ))}
              </ul>
            </Section>
          )}
          <Section title="Files">
            {d.files.length === 0 ? <EmptyRow>No files yet.</EmptyRow> : (
              <ul className="divide-y">
                {d.files.map((f, i) => (
                  <li key={i} className="flex items-center justify-between px-4 py-2.5 text-sm"><a href={f.url} target="_blank" rel="noreferrer" className="truncate hover:underline">{f.name}</a><span className="text-xs text-muted-foreground">{formatDate(f.at)}</span></li>
                ))}
              </ul>
            )}
          </Section>
        </div>
        <Section title="Notes and timeline">
          <InlineNote related={{ kind: 'company', id: c.id }} />
          {d.activities.length === 0 ? <EmptyRow>No activity.</EmptyRow> : (
            <ol className="p-4">
              {d.activities.map((a) => (
                <li key={a.id} className="relative border-l pb-4 pl-5 last:pb-0">
                  <span className="absolute -left-[5px] top-1 size-2.5 rounded-full border-2 border-background bg-gold" />
                  <p className="text-sm">{a.text}</p>
                  <p className="text-xs text-muted-foreground">
                    {a.actorName} · {formatDateTime(a.createdAt)}
                    {a.relatedInfo && a.related.kind !== 'company' && <> · <SLink href={a.relatedInfo.href} className="hover:underline">{a.relatedInfo.label}</SLink></>}
                  </p>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </div>
    </div>
  )
}
