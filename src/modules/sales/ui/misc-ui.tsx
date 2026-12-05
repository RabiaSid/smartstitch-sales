'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Copy, Download, MessageCircle, Plus } from 'lucide-react'
import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from '@/components/ui/chart'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { fillTemplate, TEMPLATE_VARIABLES, whatsappLink } from '../rules/misc'
import type { MessageTemplate, NotificationPrefs } from '../types'
import { NativeSelect } from './bits'
import { useApi, useSales } from './context'
import { F, TaskDialog } from './lead-forms'
import { HtmlFrame } from './marketing-ui'

export function NewTaskButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus /> New task</Button>
      <TaskDialog open={open} onOpenChange={setOpen} />
    </>
  )
}

const SAMPLE_VARS: Record<string, string> = {
  'contact.name': 'Jordan Miles',
  'sender.name': 'Ayesha Khan',
  'sender.phone': '+92 300 1112233',
  'sender.email': 'ayesha@smartstitch.online',
  unsubscribe_url: '#',
  'announcement.title': 'Winter 2027 heavyweight hoodies',
  'announcement.details': '480 GSM brushed fleece in 6 colours. Ready to ship in 3 weeks from proof approval.',
  'hero.image_url': 'https://placehold.co/1200x600/0A1F44/D4AF37/png?text=New+collection',
  'cta.url': 'https://smartstitch.online',
  'cta.label': 'See the collection',
  'slots.month': 'January 2027',
  'slots.left': '6',
  'slots.deadline': '15 December',
  'offer.title': '10% off your first bulk order',
  'offer.details': 'For new brands ordering 100+ pieces per design this month.',
  'offer.code': 'STITCH10',
  'offer.expires': '31 December',
  'contact.firstName': 'Jordan',
  'company.name': 'Northline Athletics',
  'quote.number': 'Q-2026-0001 v2',
  'quote.total': '$5,600.00',
  'order.number': 'SS-2026-0003',
  tracking: 'DHL 4829 1100 22',
}

export function TemplateCard({ t, canEdit }: { t: MessageTemplate; canEdit: boolean }) {
  const [open, setOpen] = useState(false)
  const html = t.channel === 'email' && t.format === 'html'
  const preview = fillTemplate(t.body, SAMPLE_VARS, { html }).text
  return (
    <article className="flex flex-col rounded-xl bg-card ring-1 ring-foreground/10">
      <header className="flex items-start justify-between gap-2 border-b px-4 py-3">
        <div>
          <h3 className="font-sans text-sm font-semibold">{t.name}</h3>
          <p className="text-xs text-muted-foreground">{t.channel === 'email' ? (html ? 'HTML email' : 'Email') : 'WhatsApp'}{t.subject && ` · ${t.subject}`}</p>
        </div>
        {canEdit && <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Edit</Button>}
      </header>
      {html ? <div className="flex-1 p-3"><HtmlFrame html={preview} className="h-80" /></div> : <pre className="flex-1 whitespace-pre-wrap p-4 font-sans text-sm leading-relaxed text-muted-foreground">{preview}</pre>}
      <footer className="flex gap-2 border-t px-4 py-2.5">
        <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(t.body); toast.success('Template copied') }}><Copy /> Copy</Button>
        {t.channel === 'whatsapp' && <span className="self-center text-xs text-muted-foreground">Use from a lead/order to open WhatsApp with filled text</span>}
      </footer>
      {canEdit && <TemplateDialog open={open} onOpenChange={setOpen} t={t} />}
    </article>
  )
}

export function TemplateDialog({ open, onOpenChange, t }: { open: boolean; onOpenChange: (o: boolean) => void; t?: MessageTemplate }) {
  const { call, pending } = useApi()
  const [f, setF] = useState({ id: t?.id ?? '', name: t?.name ?? '', channel: t?.channel ?? 'email', format: t?.format ?? 'text', subject: t?.subject ?? '', body: t?.body ?? '' })
  const isHtml = f.channel === 'email' && f.format === 'html'
  const insert = (v: string) => setF((x) => ({ ...x, body: `${x.body}{{${v}}}` }))
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={isHtml ? 'max-h-[94svh] overflow-y-auto sm:max-w-5xl' : 'sm:max-w-xl'}>
        <DialogHeader><DialogTitle>{t ? 'Edit template' : 'New template'}</DialogTitle></DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          {f.channel === 'email' && <F label="Format" className="sm:col-span-2"><NativeSelect value={f.format} onChange={(e) => setF({ ...f, format: e.target.value as 'text' | 'html' })}><option value="text">Plain text</option><option value="html">HTML (designed email)</option></NativeSelect></F>}
          <F label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></F>
          <F label="Channel"><NativeSelect value={f.channel} onChange={(e) => setF({ ...f, channel: e.target.value as 'email' | 'whatsapp' })}><option value="email">Email</option><option value="whatsapp">WhatsApp</option></NativeSelect></F>
          {f.channel === 'email' && <F label="Subject" className="sm:col-span-2"><Input value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></F>}
          {isHtml ? (
            <div className="grid gap-3 sm:col-span-2 lg:grid-cols-2">
              <F label="HTML"><Textarea rows={22} spellCheck={false} className="font-mono text-xs" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></F>
              <F label="Preview (sample data)"><HtmlFrame html={fillTemplate(f.body, SAMPLE_VARS, { html: true }).text} className="h-[30rem]" /></F>
            </div>
          ) : (
            <F label="Body" className="sm:col-span-2"><Textarea rows={8} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></F>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {TEMPLATE_VARIABLES.map((v) => <Button key={v} size="xs" variant="outline" onClick={() => insert(v)}>{`{{${v}}}`}</Button>)}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={pending} onClick={async () => (await call('/templates', { body: f, success: 'Template saved' })) && onOpenChange(false)}>Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function NewTemplateButton() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus /> New template</Button>
      {open && <TemplateDialog open onOpenChange={setOpen} />}
    </>
  )
}

/** Fill a template against a real record and open WhatsApp / email. */
export function UseTemplate({ templates, ctx, phone, email }: { templates: MessageTemplate[]; ctx: { leadId?: string; quoteId?: string; orderId?: string; sampleId?: string }; phone?: string; email?: string }) {
  const { call } = useApi()
  const [id, setId] = useState(templates[0]?.id ?? '')
  const [out, setOut] = useState<{ subject: string; body: string; missing: string[]; channel: string } | null>(null)
  return (
    <div className="space-y-2 p-4">
      <div className="flex gap-2">
        <NativeSelect className="flex-1" value={id} onChange={(e) => { setId(e.target.value); setOut(null) }}>
          {templates.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.channel})</option>)}
        </NativeSelect>
        <Button size="sm" variant="outline" onClick={async () => {
          const r = await call<{ subject: string; body: string; missing: string[]; template: MessageTemplate }>(`/templates/${id}/render`, { body: ctx, refresh: false })
          if (r) setOut({ ...r, channel: r.template.channel })
        }}>Fill</Button>
      </div>
      {out && (
        <div className="space-y-2">
          {out.missing.length > 0 && <p className="text-xs text-warning">Missing: {out.missing.join(', ')}</p>}
          <pre className="max-h-48 overflow-y-auto whitespace-pre-wrap rounded-lg bg-muted p-3 font-sans text-xs">{out.body}</pre>
          <div className="flex gap-2">
            {out.channel === 'whatsapp' && phone && <Button size="sm" render={<a href={whatsappLink(phone, out.body)} target="_blank" rel="noreferrer" />}><MessageCircle /> Open WhatsApp</Button>}
            {out.channel === 'email' && email && <Button size="sm" render={<a href={`mailto:${email}?subject=${encodeURIComponent(out.subject)}&body=${encodeURIComponent(out.body)}`} />}>Open email</Button>}
            <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(out.body); toast.success('Copied') }}><Copy /> Copy</Button>
          </div>
        </div>
      )}
    </div>
  )
}

export function TargetForm({ users, month, current }: { users: { id: string; name: string }[]; month: string; current: Record<string, { revenueUsdMinor: number; confirmedOrders: number }> }) {
  const { call, pending } = useApi()
  const [userId, setUserId] = useState(users[0]?.id ?? '')
  const cur = current[userId]
  const [rev, setRev] = useState(cur ? String(cur.revenueUsdMinor / 100) : '')
  const [orders, setOrders] = useState(cur ? String(cur.confirmedOrders) : '')
  return (
    <form className="grid gap-3 p-4 sm:grid-cols-4 sm:items-end" onSubmit={async (e) => { e.preventDefault(); await call('/targets', { body: { userId, month, revenueUsdMinor: Math.round(Number(rev) * 100), confirmedOrders: Number(orders) }, success: 'Target saved' }) }}>
      <F label="Sales person">
        <NativeSelect value={userId} onChange={(e) => { setUserId(e.target.value); const c = current[e.target.value]; setRev(c ? String(c.revenueUsdMinor / 100) : ''); setOrders(c ? String(c.confirmedOrders) : '') }}>
          {users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
        </NativeSelect>
      </F>
      <F label="Revenue target (USD)"><Input inputMode="decimal" value={rev} onChange={(e) => setRev(e.target.value)} /></F>
      <F label="Confirmed orders"><Input type="number" min={0} value={orders} onChange={(e) => setOrders(e.target.value)} /></F>
      <Button type="submit" disabled={pending}>Save target for {month}</Button>
    </form>
  )
}

export function DateRange({ from, to }: { from: string; to: string }) {
  const router = useRouter()
  const pathname = usePathname()
  const sp = useSearchParams()
  const set = (patch: Record<string, string>) => {
    const p = new URLSearchParams(sp.toString())
    for (const [k, v] of Object.entries(patch)) p.set(k, v)
    router.replace(`${pathname}?${p}`)
  }
  const preset = (days: number) => {
    const t = new Date()
    const f = new Date(Date.now() - days * 86_400_000)
    set({ from: f.toISOString().slice(0, 10), to: t.toISOString().slice(0, 10) })
  }
  return (
    <div className="flex flex-wrap items-end gap-2">
      <F label="From"><Input type="date" value={from} onChange={(e) => e.target.value && set({ from: e.target.value })} /></F>
      <F label="To"><Input type="date" value={to} onChange={(e) => e.target.value && set({ to: e.target.value })} /></F>
      <div className="flex gap-1">
        {[[7, '7d'], [30, '30d'], [90, '90d'], [365, '1y']].map(([d, l]) => <Button key={l} size="sm" variant="ghost" onClick={() => preset(d as number)}>{l}</Button>)}
      </div>
    </div>
  )
}

export function CsvButtons({ apiQuery }: { apiQuery: string }) {
  const { apiBase } = useSales()
  return (
    <div className="flex gap-2">
      <Button variant="outline" render={<a href={`${apiBase}/reports/sales?${apiQuery}&format=csv&groupBy=leads`} />}><Download /> Leads CSV</Button>
      <Button variant="outline" render={<a href={`${apiBase}/reports/sales?${apiQuery}&format=csv&groupBy=orders`} />}><Download /> Orders CSV</Button>
    </div>
  )
}

export function RevenueChart({ data }: { data: { key: string; usd: number }[] }) {
  const config = { usd: { label: 'Revenue (USD)', color: 'var(--chart-1)' } } satisfies ChartConfig
  if (!data.length) return <p className="px-4 py-8 text-center text-sm text-muted-foreground">No orders in this range.</p>
  return (
    <ChartContainer config={config} className="h-56 w-full p-2">
      <BarChart data={data} margin={{ left: 4, right: 12, top: 12 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="var(--border)" />
        <XAxis dataKey="key" tickLine={false} axisLine={false} tickMargin={8} className="text-xs" />
        <YAxis tickLine={false} axisLine={false} width={52} className="text-xs" tickFormatter={(v: number) => `$${v >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
        <ChartTooltip cursor={false} content={<ChartTooltipContent />} />
        <Bar dataKey="usd" fill="var(--color-usd)" radius={6} />
      </BarChart>
    </ChartContainer>
  )
}

export function SettingsForm({ name, phone, signature, prefs }: { name: string; phone: string; signature: string; prefs: NotificationPrefs }) {
  const { call, pending } = useApi()
  const [f, setF] = useState({ name, phone, signature })
  const [p, setP] = useState(prefs)
  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <form className="space-y-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10" onSubmit={async (e) => { e.preventDefault(); await call('/me', { method: 'PATCH', body: f, success: 'Profile saved' }) }}>
        <h3 className="font-sans text-sm font-semibold">Profile and signature</h3>
        <F label="Name"><Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></F>
        <F label="Phone"><Input value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></F>
        <F label="Email signature" hint="Added to quote emails and email templates"><Textarea rows={4} value={f.signature} onChange={(e) => setF({ ...f, signature: e.target.value })} /></F>
        <div className="flex justify-end"><Button type="submit" disabled={pending}>Save</Button></div>
      </form>
      <div className="space-y-1 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <h3 className="mb-2 font-sans text-sm font-semibold">Notifications</h3>
        {([
          ['inApp', 'In-app notifications', 'New leads, SLA breaches, proof decisions, payments, quote accepted/expired, tasks due'],
          ['email', 'Email notifications', 'Same events by email'],
          ['morningDigest', 'Morning reminder email', 'Tasks due and new leads, 9:00 Asia/Karachi'],
        ] as const).map(([k, label, hint]) => (
          <label key={k} className="flex items-center justify-between gap-4 rounded-lg px-1 py-3">
            <span><span className="block text-sm font-medium">{label}</span><span className="block text-xs text-muted-foreground">{hint}</span></span>
            <Switch checked={p[k]} onCheckedChange={async (v) => { const next = { ...p, [k]: Boolean(v) }; setP(next); await call('/me', { method: 'PATCH', body: { notificationPrefs: next }, success: 'Saved' }) }} />
          </label>
        ))}
      </div>
    </div>
  )
}

export function PasswordForm() {
  const { call, pending } = useApi()
  const [cur, setCur] = useState('')
  const [next, setNext] = useState('')
  return (
    <form className="grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={async (e) => {
      e.preventDefault()
      if (await call('/me', { method: 'PATCH', body: { currentPassword: cur, newPassword: next }, success: 'Password changed', refresh: false })) { setCur(''); setNext('') }
    }}>
      <F label="Current password"><Input type="password" autoComplete="current-password" value={cur} onChange={(e) => setCur(e.target.value)} /></F>
      <F label="New password (8+ characters)"><Input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} /></F>
      <Button type="submit" variant="outline" disabled={pending || !cur || next.length < 8}>Change password</Button>
    </form>
  )
}

interface TeamRow { id: string; name: string; email: string; role: string; isSalesManager: boolean; active: boolean }

export function TeamManager({ users, meId }: { users: TeamRow[]; meId: string }) {
  const { call, pending } = useApi()
  const [open, setOpen] = useState(false)
  const [reset, setReset] = useState<TeamRow | null>(null)
  const [pw, setPw] = useState('')
  const [f, setF] = useState({ name: '', email: '', role: 'sales', isSalesManager: false, password: '' })
  return (
    <div>
      {users.length === 0 ? <p className="px-4 py-6 text-sm text-muted-foreground">No users yet.</p> : (
        <ul className="divide-y">
          {users.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{u.name} {!u.active && <span className="text-xs text-destructive">(inactive)</span>}</p>
                <p className="text-xs text-muted-foreground">{u.email}</p>
              </div>
              <NativeSelect aria-label={`Role of ${u.name}`} value={u.role === 'sales' && u.isSalesManager ? 'manager' : u.role} onChange={(e) => {
                const v = e.target.value
                call(`/users/${u.id}`, { method: 'PATCH', body: v === 'manager' ? { role: 'sales', isSalesManager: true } : { role: v, isSalesManager: false }, success: 'Role updated' })
              }}>
                <option value="sales">Sales</option>
                <option value="manager">Sales manager</option>
                <option value="admin">Admin</option>
              </NativeSelect>
              <Button size="sm" variant="ghost" onClick={() => { setReset(u); setPw('') }}>Reset password</Button>
              {u.id !== meId && (
                <Button size="sm" variant="ghost" className={u.active ? 'text-destructive' : ''} onClick={() => call(`/users/${u.id}`, { method: 'PATCH', body: { active: !u.active }, success: u.active ? 'Deactivated' : 'Reactivated' })}>
                  {u.active ? 'Deactivate' : 'Reactivate'}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="border-t p-4"><Button onClick={() => setOpen(true)}><Plus /> Add person</Button></div>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add a team member</DialogTitle></DialogHeader>
          <form id="add-user" className="grid gap-3 sm:grid-cols-2" onSubmit={async (e) => {
            e.preventDefault()
            const r = await call<{ linkedExisting?: boolean }>('/users', { body: { ...f, role: f.role === 'manager' ? 'sales' : f.role, isSalesManager: f.role === 'manager' } })
            if (r) toast.success(r.linkedExisting ? 'They already have a SmartStitch login. Sales access added; they sign in with their existing password.' : 'Added. Share the password with them.')
            if (r) { setOpen(false); setF({ name: '', email: '', role: 'sales', isSalesManager: false, password: '' }) }
          }}>
            <F label="Name"><Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></F>
            <F label="Email"><Input type="email" required value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></F>
            <F label="Role"><NativeSelect value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })}><option value="sales">Sales</option><option value="manager">Sales manager</option><option value="admin">Admin</option></NativeSelect></F>
            <F label="Temporary password (8+)"><Input type="text" autoComplete="new-password" required minLength={8} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></F>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" form="add-user" disabled={pending}>Add</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={Boolean(reset)} onOpenChange={(o) => !o && setReset(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>New password for {reset?.name}</DialogTitle></DialogHeader>
          <F label="New password (8+)"><Input type="text" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></F>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReset(null)}>Cancel</Button>
            <Button disabled={pending || pw.length < 8} onClick={async () => { if (reset && (await call(`/users/${reset.id}`, { method: 'PATCH', body: { password: pw }, success: 'Password reset' }))) setReset(null) }}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
