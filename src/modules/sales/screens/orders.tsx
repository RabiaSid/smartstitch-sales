import { CheckCircle2, Clock, MessageSquareWarning } from 'lucide-react'
import { Suspense } from 'react'
import { ORDER_STATUS_LABEL } from '../config'
import { formatDate, formatDateTime, timeAgo } from '../lib/format'
import { getOrder, listOrders, proofQueue } from '../server/services/orders'
import type { OrderStatus, Proof, SalesUser } from '../types'
import { ContactButtons, EmptyRow, Flag, Money, OrderPill, PageHeader, PaymentPill, Pill, Section } from '../ui/bits'
import { SLink } from '../ui/context'
import { UrlSearch, UrlSelect } from '../ui/filters'
import { OrderFields, ProofUpload, ShipButton } from '../ui/ops-ui'
import { UseTemplate } from '../ui/misc-ui'
import { listTemplates } from '../server/services/insights'

type SP = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

function ProofStatus({ p }: { p: Proof }) {
  if (p.status === 'approved') return <Pill tone="success">Approved</Pill>
  if (p.status === 'changes_requested') return <Pill tone="danger">Changes requested</Pill>
  return <Pill tone="warning">With client</Pill>
}

export function OrdersScreen({ user, sp }: { user: SalesUser; sp: SP }) {
  const rows = listOrders(user, { status: one(sp.status), q: one(sp.q) })
  return (
    <div>
      <PageHeader title="Orders" description="Sales view: status, proofs, payments and shipping. Costs and margins are not shown here." />
      <div className="mb-4 flex flex-wrap gap-2">
        <Suspense>
          <UrlSearch placeholder="Search order or company…" />
          <UrlSelect param="status" label="Status" options={[{ value: '', label: 'All statuses' }, ...(Object.keys(ORDER_STATUS_LABEL) as OrderStatus[]).map((s) => ({ value: s, label: ORDER_STATUS_LABEL[s] }))]} />
        </Suspense>
      </div>
      <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10">
        {rows.length === 0 ? <EmptyRow>No orders yet. Orders appear when a client accepts a quote.</EmptyRow> : (
          <table className="w-full min-w-[820px] text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Order</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Proofs</th>
                <th className="px-3 py-2.5 font-medium">Payments</th>
                <th className="px-3 py-2.5 text-right font-medium">Value</th>
                <th className="px-4 py-2.5 font-medium">Shipping</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((o) => (
                <tr key={o.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3"><SLink href={`/orders/${o.id}`} className="font-medium hover:underline">{o.number}</SLink><span className="block text-xs text-muted-foreground">{o.companyName} · <Flag code={o.country} /></span></td>
                  <td className="px-3 py-3"><OrderPill status={o.status} /></td>
                  <td className="px-3 py-3 text-xs">{o.proofSummary.approvedDesigns}/{o.designs.length} approved{o.proofSummary.changes > 0 && <span className="block text-destructive">{o.proofSummary.changes} need changes</span>}</td>
                  <td className="px-3 py-3"><div className="flex flex-col items-start gap-1"><PaymentPill label="Advance" state={o.payment.advance} /><PaymentPill label="Balance" state={o.payment.balance} /></div></td>
                  <td className="px-3 py-3 text-right"><Money minor={o.totalMinor} currency={o.currency} /></td>
                  <td className="px-4 py-3 text-xs">{o.shipment ? <span>{o.shipment.carrier} · <span className="font-mono">{o.shipment.trackingNumber}</span></span> : o.requestedDeliveryDate ? `Wanted by ${formatDate(o.requestedDeliveryDate)}` : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

export function OrderDetailScreen({ user, id }: { user: SalesUser; id: string }) {
  const d = getOrder(user, id)
  const o = d.order
  return (
    <div className="space-y-6">
      <SLink href="/orders" className="text-sm text-muted-foreground hover:text-foreground">← Orders</SLink>
      <PageHeader title={o.number} description={<span className="inline-flex flex-wrap items-center gap-2"><SLink href={`/companies/${o.companyId}`} className="hover:underline">{o.companyName}</SLink> · <Flag code={o.country} /> · <SLink href={`/quotes/${o.quoteId}`} className="hover:underline">from quote</SLink> · created {formatDate(o.createdAt)}</span>}>
        <OrderPill status={o.status} />
        {d.contact && <ContactButtons phone={d.contact.phone} email={d.contact.email} size="lg" />}
      </PageHeader>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Section title="Digital proofs" description="Free proof per design, versioned. Client approves or requests changes in the client dashboard. Approval is needed before production.">
            <ul className="divide-y">
              {o.designs.map((des) => {
                const versions = d.proofs.filter((p) => p.designId === des.id)
                const latest = versions[0]
                return (
                  <li key={des.id} className="space-y-3 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-medium">{des.name}</p>
                        <p className="text-xs text-muted-foreground">{des.quantity} pcs · {versions.length ? `${versions.length} version${versions.length > 1 ? 's' : ''}` : 'no proof yet'}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {latest && <ProofStatus p={latest} />}
                        {!['SHIPPED', 'DELIVERED', 'CANCELLED'].includes(o.status) && latest?.status !== 'approved' && (
                          <ProofUpload orderId={o.id} designId={des.id} designName={des.name} label={latest ? `Upload v${latest.version + 1}` : 'Upload proof'} />
                        )}
                      </div>
                    </div>
                    {latest?.status === 'changes_requested' && latest.clientComment && (
                      <p className="flex items-start gap-2 rounded-lg bg-destructive/5 p-3 text-sm"><MessageSquareWarning className="mt-0.5 size-4 shrink-0 text-destructive" />“{latest.clientComment}”</p>
                    )}
                    {versions.length > 0 && (
                      <ol className="flex flex-wrap gap-2">
                        {versions.map((p) => (
                          <li key={p.id}>
                            <a href={p.fileUrl} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs hover:bg-muted">
                              <span className="font-medium">v{p.version}</span>
                              <span className="max-w-36 truncate text-muted-foreground">{p.fileName}</span>
                              {p.status === 'approved' ? <CheckCircle2 className="size-3.5 text-success" /> : p.status === 'pending' ? <Clock className="size-3.5 text-warning" /> : <MessageSquareWarning className="size-3.5 text-destructive" />}
                            </a>
                          </li>
                        ))}
                      </ol>
                    )}
                  </li>
                )
              })}
            </ul>
          </Section>

          <Section title="Activity">
            {d.activities.length === 0 ? <EmptyRow>No activity.</EmptyRow> : (
              <ol className="p-4">
                {d.activities.map((a) => (
                  <li key={a.id} className="relative border-l pb-4 pl-5 last:pb-0">
                    <span className="absolute -left-[5px] top-1 size-2.5 rounded-full border-2 border-background bg-gold" />
                    <p className="text-sm">{a.text}</p>
                    <p className="text-xs text-muted-foreground">{a.actorName} · {formatDateTime(a.createdAt)}</p>
                  </li>
                ))}
              </ol>
            )}
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="Payments" description="Only finance confirms payments">
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap gap-2"><PaymentPill label="Advance (50%)" state={o.payment.advance} /><PaymentPill label="Balance" state={o.payment.balance} /></div>
              <p className="text-sm">Order value <Money minor={o.totalMinor} currency={o.currency} className="font-semibold" /></p>
              {o.payment.invoices.length > 0 && (
                <ul className="divide-y rounded-lg border text-sm">
                  {o.payment.invoices.map((i) => (
                    <li key={i.id} className="flex items-center justify-between px-3 py-2">
                      <span>{i.number} <span className="text-xs text-muted-foreground">{i.kind}</span></span>
                      <span className="flex items-center gap-2"><Money minor={i.amountMinor} currency={i.currency} /><Pill tone={i.status === 'paid' ? 'success' : 'warning'} dot={false}>{i.status}</Pill></span>
                    </li>
                  ))}
                </ul>
              )}
              {d.samples.length > 0 && <p className="text-xs text-muted-foreground">Linked samples ({d.samples.map((x) => x.number).join(', ')}) are adjusted in the first bulk invoice.</p>}
            </div>
          </Section>

          <Section title="Production">
            <p className="p-4 text-sm">{o.productionStatus}</p>
          </Section>

          <Section title="Shipment">
            <div className="p-4">
              {o.shipment ? (
                <div className="space-y-1 text-sm">
                  <p className="font-medium">{o.shipment.carrier} ({o.shipment.mode})</p>
                  <p className="font-mono">{o.shipment.trackingNumber}</p>
                  <p className="text-xs text-muted-foreground">Shipped {timeAgo(o.shipment.shippedAt)}</p>
                </div>
              ) : (
                <ShipButton orderId={o.id} balanceConfirmed={o.payment.balanceConfirmed} />
              )}
            </div>
          </Section>

          <Section title="Message client" description="Fill a template with this order's details">
            <UseTemplate templates={listTemplates().filter((t) => ['proof_reminder', 'advance_reminder', 'shipping_update', 'custom'].includes(t.key) && t.format !== 'html')} ctx={{ orderId: o.id }} phone={d.contact?.phone} email={d.contact?.email} />
          </Section>

          <Section title="Delivery details">
            <OrderFields id={o.id} requestedDeliveryDate={o.requestedDeliveryDate} shippingAddress={o.shippingAddress} notes={o.notes} />
          </Section>
        </div>
      </div>
    </div>
  )
}

export function ProofsScreen({ user }: { user: SalesUser }) {
  const groups = proofQueue(user)
  const rows = groups.flatMap((g) => g.designs.map((d) => ({ ...d, order: g.order })))
  const sections = [
    { key: 'changes', title: 'Changes requested', items: rows.filter((r) => r.latest?.status === 'changes_requested') },
    { key: 'missing', title: 'Proof not uploaded', items: rows.filter((r) => !r.latest) },
    { key: 'pending', title: 'Waiting on client', items: rows.filter((r) => r.latest?.status === 'pending') },
    { key: 'approved', title: 'Approved', items: rows.filter((r) => r.latest?.status === 'approved') },
  ]
  return (
    <div className="space-y-6">
      <PageHeader title="Proof queue" description="Upload new proofs and see client decisions" />
      {sections.map((s) => (
        <Section key={s.key} title={`${s.title} (${s.items.length})`}>
          {s.items.length === 0 ? <EmptyRow>Nothing here.</EmptyRow> : (
            <ul className="divide-y">
              {s.items.map((r) => (
                <li key={r.design.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <SLink href={`/orders/${r.order.id}`} className="min-w-0 flex-1">
                    <p className="text-sm font-medium">{r.design.name} {r.latest && <span className="font-normal text-muted-foreground">v{r.latest.version}</span>}</p>
                    <p className="text-xs text-muted-foreground">{r.order.number} · {r.order.companyName}{r.latest && ` · ${timeAgo(r.latest.decidedAt ?? r.latest.uploadedAt)}`}</p>
                    {r.latest?.clientComment && <p className="mt-1 text-xs italic">“{r.latest.clientComment}”</p>}
                  </SLink>
                  {r.latest && <ProofStatus p={r.latest} />}
                  {r.latest?.status !== 'approved' && r.latest?.status !== 'pending' && (
                    <ProofUpload orderId={r.order.id} designId={r.design.id} designName={r.design.name} label={r.latest ? `Upload v${r.latest.version + 1}` : 'Upload proof'} />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Section>
      ))}
    </div>
  )
}
