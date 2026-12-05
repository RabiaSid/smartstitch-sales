import { AlertTriangle, ArrowRight, CalendarClock, FileClock, FileImage, Inbox } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { formatDate, formatMoney, timeAgo } from '../lib/format'
import { getToday } from '../server/services/insights'
import { TASK_TYPE_LABEL } from '../config'
import type { SalesUser } from '../types'
import { AssignToMe, LeadContact, TaskCheck } from '../ui/actions'
import { EmptyRow, Flag, Money, OrderPill, PageHeader, ProgressRing, Section, SlaTimer, Stat } from '../ui/bits'
import { SLink } from '../ui/context'

function greeting() {
  const h = Number(new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Karachi' }))
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

export function TodayScreen({ user }: { user: SalesUser }) {
  const d = getToday(user)
  const t = d.target
  const revPct = t.target?.revenueUsdMinor ? t.revenueUsdMinor / t.target.revenueUsdMinor : 0
  const overdue = d.tasks.filter((x) => Date.parse(x.dueAt) < Date.now()).length

  return (
    <div className="space-y-6">
      <PageHeader title={`${greeting()}, ${user.name.split(' ')[0]}`} description={formatDate(new Date().toISOString(), { weekday: 'long', day: 'numeric', month: 'long' })} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Tasks due today" value={d.tasks.length} hint={overdue ? `${overdue} overdue` : 'None overdue'} />
        <Stat label="New leads waiting" value={d.newLeads.length} hint={`${d.newLeads.filter((l) => l.sla.level === 'red').length} past SLA`} />
        <Stat label="Proofs with client" value={d.proofsWaiting.length} />
        <Stat label="Quotes expiring" value={d.quotesExpiring.length} hint="Next 3 days" />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Section title={<span className="inline-flex items-center gap-2"><Inbox className="size-4 text-gold" />New leads</span>} description="Unassigned or not answered yet" action={<Button variant="ghost" size="sm" render={<SLink href="/leads?status=new" />}>All <ArrowRight /></Button>}>
            {d.newLeads.length === 0 ? <EmptyRow>Inbox zero. Nice.</EmptyRow> : (
              <ul className="divide-y">
                {d.newLeads.slice(0, 8).map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                    <SLink href={`/leads/${l.id}`} className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{l.name} <span className="font-normal text-muted-foreground">· {l.companyName}</span></p>
                      <p className="truncate text-xs text-muted-foreground"><Flag code={l.country} /> · {l.quantity} × {l.product} · {l.assigneeName}</p>
                    </SLink>
                    <SlaTimer createdAt={l.createdAt} firstResponseAt={l.firstResponseAt} />
                    <div className="flex items-center gap-1">
                      {l.assignedTo === null && <AssignToMe leadId={l.id} />}
                      <LeadContact leadId={l.id} phone={l.phone} email={l.email} whatsappText={`Hi ${l.name.split(' ')[0]}, this is ${user.name.split(' ')[0]} from SmartStitch. Thanks for your enquiry about ${l.quantity} ${l.product.toLowerCase()}s!`} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title={<span className="inline-flex items-center gap-2"><CalendarClock className="size-4 text-gold" />Tasks due</span>} action={<Button variant="ghost" size="sm" render={<SLink href="/tasks" />}>All tasks <ArrowRight /></Button>}>
            {d.tasks.length === 0 ? <EmptyRow>No tasks due today.</EmptyRow> : (
              <ul className="divide-y">
                {d.tasks.map((x) => {
                  const late = Date.parse(x.dueAt) < Date.now()
                  return (
                    <li key={x.id} className="flex items-center gap-3 px-4 py-3">
                      <TaskCheck id={x.id} done={x.done} label={x.title} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm">{x.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {TASK_TYPE_LABEL[x.type]}
                          {x.relatedInfo && <> · <SLink className="underline-offset-2 hover:underline" href={x.relatedInfo.href}>{x.relatedInfo.label}</SLink></>}
                          {x.autoKey && ' · auto'}
                        </p>
                      </div>
                      <span className={late ? 'text-xs font-medium text-destructive' : 'text-xs text-muted-foreground'}>{late ? `${timeAgo(x.dueAt).replace(' ago', '')} late` : timeAgo(x.dueAt)}</span>
                    </li>
                  )
                })}
              </ul>
            )}
          </Section>

          <Section title={<span className="inline-flex items-center gap-2"><AlertTriangle className="size-4 text-gold" />Orders needing action</span>} action={<Button variant="ghost" size="sm" render={<SLink href="/orders" />}>Orders <ArrowRight /></Button>}>
            {d.ordersNeedingAction.length === 0 ? <EmptyRow>Nothing blocked.</EmptyRow> : (
              <ul className="divide-y">
                {d.ordersNeedingAction.map((o) => (
                  <li key={o.id}>
                    <SLink href={`/orders/${o.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-muted/40">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{o.number} <span className="font-normal text-muted-foreground">· {o.companyName}</span></p>
                        <p className="text-xs text-muted-foreground">{o.reasons.join(' · ')}</p>
                      </div>
                      <OrderPill status={o.status} />
                    </SLink>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>

        <div className="space-y-6">
          <Section title="This month" action={<Button variant="ghost" size="sm" render={<SLink href="/targets" />}>Targets <ArrowRight /></Button>}>
            <div className="space-y-4 p-4">
              {t.target ? (
                <>
                  <ProgressRing value={revPct} label={`${formatMoney(t.revenueUsdMinor, 'USD', { compact: true })} of ${formatMoney(t.target.revenueUsdMinor, 'USD', { compact: true })}`} sub={`${t.confirmedOrders} of ${t.target.confirmedOrders} confirmed orders`} />
                  <p className="text-xs text-muted-foreground">Commission estimate: <span className="font-medium text-foreground">{formatMoney(t.commission.totalMinor, 'USD')}</span> ({formatMoney(t.commission.payableMinor, 'USD')} payable)</p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No target set for this month yet.</p>
              )}
            </div>
          </Section>

          <Section title={<span className="inline-flex items-center gap-2"><FileClock className="size-4 text-gold" />Quotes expiring soon</span>}>
            {d.quotesExpiring.length === 0 ? <EmptyRow>None in the next 3 days.</EmptyRow> : (
              <ul className="divide-y">
                {d.quotesExpiring.map((q) => (
                  <li key={q.id}>
                    <SLink href={`/quotes/${q.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{q.number} v{q.version}</p>
                        <p className="truncate text-xs text-muted-foreground">{q.companyName} · <Money minor={q.totals.totalMinor} currency={q.currency} /></p>
                      </div>
                      <span className="text-xs font-medium text-warning">{timeAgo(q.validUntil)}</span>
                    </SLink>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title={<span className="inline-flex items-center gap-2"><FileImage className="size-4 text-gold" />Proofs waiting on client</span>} action={<Button variant="ghost" size="sm" render={<SLink href="/proofs" />}>Queue <ArrowRight /></Button>}>
            {d.proofsWaiting.length === 0 ? <EmptyRow>No proofs waiting.</EmptyRow> : (
              <ul className="divide-y">
                {d.proofsWaiting.map((p) => (
                  <li key={p.proof.id}>
                    <SLink href={`/orders/${p.order.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-muted/40">
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium">{p.design.name} v{p.proof.version}</p>
                        <p className="truncate text-xs text-muted-foreground">{p.order.number} · {p.order.companyName}</p>
                      </div>
                      <span className="text-xs text-muted-foreground">sent {timeAgo(p.proof.uploadedAt)}</span>
                    </SLink>
                  </li>
                ))}
              </ul>
            )}
          </Section>
        </div>
      </div>
    </div>
  )
}
