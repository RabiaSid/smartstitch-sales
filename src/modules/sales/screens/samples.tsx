import { Suspense } from 'react'
import { SAMPLE_STATUSES } from '../config'
import { formatDate } from '../lib/format'
import { listSamples } from '../server/services/orders'
import type { SalesUser } from '../types'
import { EmptyRow, Money, PageHeader, Pill, SamplePill } from '../ui/bits'
import { SLink } from '../ui/context'
import { UrlTabs } from '../ui/filters'
import { SampleEdit, SampleStatusSelect } from '../ui/ops-ui'

type SP = Record<string, string | string[] | undefined>

export function SamplesScreen({ user, sp }: { user: SalesUser; sp: SP }) {
  const status = (Array.isArray(sp.status) ? sp.status[0] : sp.status) ?? 'all'
  const all = listSamples(user)
  const rows = status === 'all' ? all : all.filter((x) => x.status === status)
  return (
    <div>
      <PageHeader title="Samples" description="Request samples from a quote or lead. Paid samples adjust in the first bulk invoice when bulk is confirmed." />
      <div className="mb-4">
        <Suspense>
          <UrlTabs param="status" fallback="all" options={[{ value: 'all', label: 'All', count: all.length }, ...SAMPLE_STATUSES.map((s) => ({ value: s.id, label: s.label, count: all.filter((x) => x.status === s.id).length }))]} />
        </Suspense>
      </div>
      <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10">
        {rows.length === 0 ? <EmptyRow>No samples.</EmptyRow> : (
          <table className="w-full min-w-[860px] text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Sample</th>
                <th className="px-3 py-2.5 font-medium">Items</th>
                <th className="px-3 py-2.5 text-right font-medium">Cost</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Tracking</th>
                <th className="px-3 py-2.5 font-medium">Billing</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((x) => (
                <tr key={x.id} className="align-top hover:bg-muted/30">
                  <td className="px-4 py-3">
                    <p className="font-medium">{x.number}</p>
                    <p className="text-xs text-muted-foreground">{x.companyName} · {formatDate(x.createdAt, { day: 'numeric', month: 'short' })}</p>
                    <p className="text-xs">
                      {x.quoteId && <SLink href={`/quotes/${x.quoteId}`} className="text-muted-foreground hover:underline">{x.quoteNumber}</SLink>}
                      {x.leadId && <> {x.quoteId && '· '}<SLink href={`/leads/${x.leadId}`} className="text-muted-foreground hover:underline">lead</SLink></>}
                    </p>
                  </td>
                  <td className="px-3 py-3">{x.items.map((i, k) => <p key={k}>{i.quantity} × {i.description}</p>)}{x.feedback && <p className="mt-1 text-xs italic text-muted-foreground">“{x.feedback}”</p>}</td>
                  <td className="px-3 py-3 text-right"><Money minor={x.costMinor} currency={x.currency} /></td>
                  <td className="px-3 py-3"><div className="flex flex-col items-start gap-1.5"><SamplePill status={x.status} /><SampleStatusSelect id={x.id} status={x.status} /></div></td>
                  <td className="px-3 py-3 font-mono text-xs">{x.trackingNumber || '—'}</td>
                  <td className="px-3 py-3">
                    {x.billing === 'adjust_on_bulk' ? (
                      <Pill tone="success">Adjusts on bulk{x.bulkOrderNumber ? ` · ${x.bulkOrderNumber}` : ''}</Pill>
                    ) : (
                      <Pill tone="warning">Invoice separately</Pill>
                    )}
                  </td>
                  <td className="px-4 py-3"><SampleEdit id={x.id} trackingNumber={x.trackingNumber} feedback={x.feedback} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">“Invoice separately” turns into “Adjusts on bulk” automatically when a quote from the same lead or quote is accepted.</p>
    </div>
  )
}
