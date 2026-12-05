import { Suspense } from 'react'
import { formatMoney } from '../lib/format'
import { formatDuration } from '../rules/misc'
import { getStore, storageInfo } from '../server/store'
import { getTargets, listTemplates, salesReport } from '../server/services/insights'
import { seesWholeTeam } from '../server/services/common'
import type { SalesUser } from '../types'
import { EmptyRow, PageHeader, ProgressRing, Section, Stat } from '../ui/bits'
import { SLink } from '../ui/context'
import { CsvButtons, DateRange, NewTemplateButton, PasswordForm, RevenueChart, SettingsForm, TargetForm, TeamManager, TemplateCard } from '../ui/misc-ui'
import { cn } from '@/lib/utils'

type SP = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
const pct = (v: number | null) => (v === null ? '—' : `${Math.round(v * 100)}%`)

function Bars({ rows, format = (v) => String(v) }: { rows: { label: string; value: number; href?: string }[]; format?: (v: number) => string }) {
  const max = Math.max(1, ...rows.map((r) => r.value))
  if (!rows.length) return <EmptyRow>No data in this range.</EmptyRow>
  return (
    <ul className="space-y-2.5 p-4">
      {rows.map((r) => (
        <li key={r.label} className="grid grid-cols-[8rem_1fr_4.5rem] items-center gap-3 text-sm">
          {r.href ? <SLink href={r.href} className="truncate hover:underline">{r.label}</SLink> : <span className="truncate">{r.label}</span>}
          <span className="h-2.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-gold" style={{ width: `${(r.value / max) * 100}%` }} /></span>
          <span className="text-right tabular-nums">{format(r.value)}</span>
        </li>
      ))}
    </ul>
  )
}

export function TemplatesScreen({ user }: { user: SalesUser }) {
  const templates = listTemplates()
  const admin = user.role === 'admin'
  return (
    <div>
      <PageHeader title="Message templates" description={<>Variables: <code className="text-xs">{'{{contact.firstName}} {{company.name}} {{quote.number}} {{quote.total}} {{order.number}} {{tracking}}'}</code>. {admin ? 'You can edit these.' : 'Admin edits templates.'} WhatsApp uses click-to-chat links (no API in MVP).</>}>
        {admin && <NewTemplateButton />}
      </PageHeader>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {templates.map((t) => <TemplateCard key={`${t.id}:${t.updatedAt}`} t={t} canEdit={admin} />)}
      </div>
    </div>
  )
}

export function TargetsScreen({ user, sp }: { user: SalesUser; sp: SP }) {
  const month = one(sp.month) ?? new Date().toISOString().slice(0, 7)
  const team = seesWholeTeam(user)
  const reps = getStore().users.filter((u) => u.role === 'sales' && u.active)
  if (user.role === 'admin' && reps.length === 0) {
    return (
      <div>
        <PageHeader title="Targets" description="Add sales people in Settings → Team, then set their monthly targets here." />
      </div>
    )
  }
  const viewId = team && one(sp.user) ? one(sp.user)! : user.role === 'admin' ? reps[0]!.id : user.id
  const t = getTargets(user, viewId, month)
  const revPct = t.target?.revenueUsdMinor ? t.revenueUsdMinor / t.target.revenueUsdMinor : 0
  const ordPct = t.target?.confirmedOrders ? t.confirmedOrders / t.target.confirmedOrders : 0
  const teamRows = team ? reps.map((r) => getTargets(user, r.id, month)) : []
  const current = Object.fromEntries(getStore().targets.filter((x) => x.month === month).map((x) => [x.userId, x]))
  return (
    <div className="space-y-6">
      <PageHeader title={team ? `Targets · ${t.userName}` : 'My targets'} description={`Month ${month}. Orders count as confirmed when finance confirms the advance. Commission is an estimate; finance owns payouts.`}>
        <div className="flex gap-1">
          {[-1, 0].map((d) => {
            const dt = new Date()
            dt.setMonth(dt.getMonth() + d, 1)
            const m = dt.toISOString().slice(0, 7)
            return <SLink key={m} href={`/targets?month=${m}${team ? `&user=${viewId}` : ''}`} className={cn('rounded-md px-3 py-1.5 text-sm', m === month ? 'bg-primary text-primary-foreground' : 'border hover:bg-muted')}>{dt.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</SLink>
          })}
        </div>
      </PageHeader>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10"><ProgressRing value={revPct} label="Revenue" sub={`${formatMoney(t.revenueUsdMinor, 'USD')} of ${t.target ? formatMoney(t.target.revenueUsdMinor, 'USD') : 'no target'}`} /></div>
        <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10"><ProgressRing value={ordPct} label="Confirmed orders" sub={`${t.confirmedOrders} of ${t.target?.confirmedOrders ?? '—'}`} /></div>
        <Stat label="Commission estimate" value={formatMoney(t.commission.totalMinor, 'USD')} hint={`${(t.commissionRate * 100).toFixed(1)}% of collected · ${formatMoney(t.commission.payableMinor, 'USD')} payable (balance confirmed) · ${formatMoney(t.commission.pendingMinor, 'USD')} pending`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Confirmed orders this month">
          {t.confirmedList.length === 0 ? <EmptyRow>None yet.</EmptyRow> : (
            <ul className="divide-y">{t.confirmedList.map((o) => <li key={o.id}><SLink href={`/orders/${o.id}`} className="flex justify-between px-4 py-2.5 text-sm hover:bg-muted/40"><span>{o.number}</span><span className="tabular-nums">{formatMoney(o.usdMinor, 'USD')}</span></SLink></li>)}</ul>
          )}
        </Section>
        <Section title="Payments collected (commission base)">
          {t.collected.length === 0 ? <EmptyRow>No payments collected this month.</EmptyRow> : (
            <ul className="divide-y">{t.collected.map((c) => <li key={c.invoice} className="flex justify-between px-4 py-2.5 text-sm"><span>{c.orderNumber} · {c.kind} <span className="text-xs text-muted-foreground">{c.balanceConfirmed ? 'payable' : 'pending balance'}</span></span><span className="tabular-nums">{formatMoney(c.usdMinor, 'USD')}</span></li>)}</ul>
          )}
        </Section>
      </div>

      {team && (
        <Section title="Team">
          <table className="w-full text-sm">
            <thead className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="px-4 py-2 font-medium">Sales person</th><th className="px-3 py-2 text-right font-medium">Revenue</th><th className="px-3 py-2 text-right font-medium">Target</th><th className="px-3 py-2 text-right font-medium">Orders</th><th className="px-4 py-2 text-right font-medium">Commission est.</th></tr></thead>
            <tbody className="divide-y">
              {teamRows.map((r) => (
                <tr key={r.userId}>
                  <td className="px-4 py-2.5"><SLink href={`/targets?month=${month}&user=${r.userId}`} className="hover:underline">{r.userName}</SLink></td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatMoney(r.revenueUsdMinor, 'USD')}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{r.target ? formatMoney(r.target.revenueUsdMinor, 'USD') : '—'}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{r.confirmedOrders}/{r.target?.confirmedOrders ?? '—'}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{formatMoney(r.commission.totalMinor, 'USD')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}
      {user.role === 'admin' && (
        <Section title="Set monthly targets" description="Admin only">
          <TargetForm users={reps.map((r) => ({ id: r.id, name: r.name }))} month={month} current={current} />
        </Section>
      )}
    </div>
  )
}

export function ReportsScreen({ user, sp }: { user: SalesUser; sp: SP }) {
  const to = one(sp.to) ?? new Date().toISOString().slice(0, 10)
  const from = one(sp.from) ?? new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10)
  const r = salesReport(user, new Date(`${from}T00:00:00.000Z`).toISOString(), new Date(`${to}T23:59:59.999Z`).toISOString())
  const money = (v: number) => formatMoney(v, 'USD', { compact: true })
  return (
    <div className="space-y-6">
      <PageHeader title="Reports" description={seesWholeTeam(user) ? 'Whole team' : 'Your accounts'}>
        <Suspense><DateRange from={from} to={to} /></Suspense>
        <CsvButtons apiQuery={`from=${from}&to=${to}`} />
      </PageHeader>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat label="Leads" value={r.totals.leads} />
        <Stat label="Lead → quote" value={pct(r.conversion.leadToQuote)} hint={`${r.conversion.withQuote} leads quoted`} />
        <Stat label="Quote → order" value={pct(r.conversion.quoteToOrder)} hint={`${r.conversion.withOrder} became orders`} />
        <Stat label="Avg first response" value={r.avgResponseMs === null ? '—' : formatDuration(r.avgResponseMs)} />
        <Stat label="Quote win rate" value={pct(r.quoteWinRate)} hint={`${r.quoteCounts.accepted} of ${r.quoteCounts.decided} decided`} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Funnel by stage" description={`${r.funnel.reduce((a, f) => a + f.count, 0)} leads created in range, by current stage`}>
          <Bars rows={r.funnel.map((f) => ({ label: f.label, value: f.count, href: `/leads?status=${f.stage}` }))} />
        </Section>
        <Section title="Revenue by market" description={`${r.totals.orders} orders · ${formatMoney(r.totals.revenueUsdMinor, 'USD')}`}>
          <RevenueChart data={r.revenueByMarket.map((m) => ({ key: m.key, usd: Math.round(m.usdMinor / 100) }))} />
        </Section>
        <Section title="Revenue by product">
          <Bars rows={r.revenueByProduct.map((p) => ({ label: p.key, value: p.usdMinor }))} format={money} />
        </Section>
        <Section title="Lost reasons">
          <Bars rows={r.lostReasons.map((l) => ({ label: l.label, value: l.count }))} />
        </Section>
        <Section title="Source performance">
          {r.sources.length === 0 ? <EmptyRow>No leads in range.</EmptyRow> : (
            <table className="w-full text-sm">
              <thead className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="px-4 py-2 font-medium">Source</th><th className="px-3 py-2 text-right font-medium">Leads</th><th className="px-3 py-2 text-right font-medium">Won</th><th className="px-4 py-2 text-right font-medium">Win %</th></tr></thead>
              <tbody className="divide-y">
                {r.sources.map((s) => <tr key={s.source}><td className="px-4 py-2.5"><SLink href={`/leads?status=all&source=${s.source}`} className="hover:underline">{s.label}</SLink></td><td className="px-3 py-2.5 text-right tabular-nums">{s.leads}</td><td className="px-3 py-2.5 text-right tabular-nums">{s.won}</td><td className="px-4 py-2.5 text-right tabular-nums">{pct(s.leads ? s.won / s.leads : 0)}</td></tr>)}
              </tbody>
              <tfoot className="border-t font-medium"><tr><td className="px-4 py-2.5">Total</td><td className="px-3 py-2.5 text-right tabular-nums">{r.sources.reduce((a, s) => a + s.leads, 0)}</td><td className="px-3 py-2.5 text-right tabular-nums">{r.sources.reduce((a, s) => a + s.won, 0)}</td><td /></tr></tfoot>
            </table>
          )}
        </Section>
        {r.activityByUser && (
          <Section title="Activity per sales person" description="Manager only">
            <table className="w-full text-sm">
              <thead className="border-b text-left text-xs uppercase tracking-wider text-muted-foreground"><tr><th className="px-4 py-2 font-medium">Person</th><th className="px-3 py-2 text-right font-medium">Calls</th><th className="px-3 py-2 text-right font-medium">Messages</th><th className="px-3 py-2 text-right font-medium">Quotes sent</th><th className="px-4 py-2 text-right font-medium">All</th></tr></thead>
              <tbody className="divide-y">
                {r.activityByUser.map((a) => <tr key={a.userId}><td className="px-4 py-2.5">{a.name}</td><td className="px-3 py-2.5 text-right tabular-nums">{a.calls}</td><td className="px-3 py-2.5 text-right tabular-nums">{a.messages}</td><td className="px-3 py-2.5 text-right tabular-nums">{a.quotesSent}</td><td className="px-4 py-2.5 text-right tabular-nums">{a.total}</td></tr>)}
              </tbody>
            </table>
          </Section>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Every total is computed from the same rows the CSV exports, so totals match the lists.</p>
    </div>
  )
}

export function SettingsScreen({ user }: { user: SalesUser }) {
  const admin = user.role === 'admin'
  const storage = storageInfo()
  return (
    <div className="space-y-6">
      <PageHeader title="Settings" description={`${user.email} · ${admin ? 'Admin' : user.isSalesManager ? 'Sales manager' : 'Sales'}`} />
      <SettingsForm name={user.name} phone={user.phone ?? ''} signature={user.signature} prefs={user.notificationPrefs} />
      <Section title="Password"><PasswordForm /></Section>
      {admin && (
        <>
          <Section title="Team" description="Add sales people and admins. They sign in with the email and password you set.">
            <TeamManager users={getStore().users.map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, isSalesManager: u.isSalesManager, active: u.active }))} meId={user.id} />
          </Section>
          <Section title="Data storage">
            <p className="p-4 text-sm text-muted-foreground">{storage.mode === 'mongo' ? `MongoDB database "${storage.db}"` : `Saved to ${storage.path}. Back this file (and the files folder next to it) up, or set MONGODB_URI to use MongoDB.`}</p>
          </Section>
        </>
      )}
    </div>
  )
}
