'use client'

import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { COUNTRIES, LOST_REASONS, PRODUCTS, SOURCES } from '../config'
import type { LostReason } from '../types'
import { NativeSelect } from './bits'
import { useApi, useHref, useSales } from './context'

export function F({ label, children, className, hint }: { label: string; children: ReactNode; className?: string; hint?: ReactNode }) {
  // A wrapping <label> ties the text to the field inside (click + screen readers).
  return (
    <div className={cn('grid min-w-0 gap-1.5', className)}>
      <label className="grid min-w-0 gap-1.5 [&>select]:w-full">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {children}
      </label>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}

export function NewLeadDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { call, pending } = useApi()
  const router = useRouter()
  const href = useHref()
  const { user, team } = useSales()
  const manager = user.role === 'admin' || user.isSalesManager
  const [form, setForm] = useState({ name: '', email: '', phone: '', companyName: '', country: 'US', product: PRODUCTS[0] as string, quantity: '100', source: 'whatsapp', message: '', assignedTo: user.id })
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }))

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>New lead</DialogTitle>
          <DialogDescription>Walk-in, referral, WhatsApp or Instagram DM. Website leads arrive on their own.</DialogDescription>
        </DialogHeader>
        <form
          id="new-lead"
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={async (e) => {
            e.preventDefault()
            const lead = await call<{ id: string }>('/leads', { body: { ...form, quantity: Number(form.quantity), assignedTo: form.assignedTo || null }, success: 'Lead added' })
            if (lead) {
              onOpenChange(false)
              router.push(href(`/leads/${lead.id}`))
            }
          }}
        >
          <F label="Name *"><Input required autoFocus value={form.name} onChange={set('name')} /></F>
          <F label="Company"><Input value={form.companyName} onChange={set('companyName')} /></F>
          <F label="Email"><Input type="email" value={form.email} onChange={set('email')} /></F>
          <F label="Phone / WhatsApp"><Input type="tel" value={form.phone} onChange={set('phone')} placeholder="+1 555 123 4567" /></F>
          <F label="Country">
            <NativeSelect value={form.country} onChange={set('country')}>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</NativeSelect>
          </F>
          <F label="Source">
            <NativeSelect value={form.source} onChange={set('source')}>{SOURCES.filter((s) => !['website', 'client_dashboard'].includes(s.id)).map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</NativeSelect>
          </F>
          <F label="Product">
            <NativeSelect value={form.product} onChange={set('product')}>{PRODUCTS.map((p) => <option key={p}>{p}</option>)}</NativeSelect>
          </F>
          <F label="Quantity"><Input type="number" min={0} value={form.quantity} onChange={set('quantity')} /></F>
          {manager && (
            <F label="Assign to" className="sm:col-span-2">
              <NativeSelect value={form.assignedTo} onChange={set('assignedTo')}>
                <option value="">Unassigned</option>
                {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </NativeSelect>
            </F>
          )}
          <F label="Message / notes" className="sm:col-span-2"><Textarea rows={3} value={form.message} onChange={set('message')} /></F>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" form="new-lead" disabled={pending}>Add lead</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function LostDialog({ leadId, open, onOpenChange, onDone }: { leadId: string; open: boolean; onOpenChange: (o: boolean) => void; onDone?: () => void }) {
  const { call, pending } = useApi()
  const [reason, setReason] = useState<LostReason | ''>('')
  const [note, setNote] = useState('')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark as lost</DialogTitle>
          <DialogDescription>A reason is required. It feeds the win/loss report.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          {LOST_REASONS.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setReason(r.id)}
              className={cn('rounded-lg border px-3 py-2.5 text-left text-sm transition-colors hover:bg-muted', reason === r.id && 'border-gold bg-gold-muted font-medium')}
            >
              {r.label}
            </button>
          ))}
        </div>
        <F label="Note (optional)"><Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></F>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            variant="destructive"
            disabled={!reason || pending}
            onClick={async () => {
              const ok = await call(`/leads/${leadId}/lost`, { body: { reason, note }, success: 'Marked as lost' })
              if (ok) {
                onOpenChange(false)
                onDone?.()
              }
            }}
          >
            Mark lost
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function ConvertDialog({ lead, companies, open, onOpenChange }: { lead: { id: string; companyName: string; country: string; companyId?: string }; companies: { id: string; name: string }[]; open: boolean; onOpenChange: (o: boolean) => void }) {
  const { call, pending } = useApi()
  const router = useRouter()
  const href = useHref()
  const [mode, setMode] = useState<'new' | 'existing'>(lead.companyId || companies.length ? 'existing' : 'new')
  const [companyId, setCompanyId] = useState(lead.companyId ?? companies[0]?.id ?? '')
  const [companyName, setCompanyName] = useState(lead.companyName)
  const [country, setCountry] = useState(lead.country)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Convert to company and quote</DialogTitle>
          <DialogDescription>Creates (or links) the company and contact, then opens a draft quote prefilled from this lead.</DialogDescription>
        </DialogHeader>
        {companies.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            {(['existing', 'new'] as const).map((m) => (
              <button key={m} type="button" onClick={() => setMode(m)} className={cn('rounded-lg border px-3 py-2 text-sm', mode === m && 'border-gold bg-gold-muted font-medium')}>
                {m === 'existing' ? 'Link existing company' : 'Create new company'}
              </button>
            ))}
          </div>
        )}
        {mode === 'existing' && companies.length > 0 ? (
          <F label="Company" hint="Matched by name. Pick the right one to avoid duplicates.">
            <NativeSelect value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </NativeSelect>
          </F>
        ) : (
          <div className="grid gap-3">
            <F label="Company name"><Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} /></F>
            <F label="Country">
              <NativeSelect value={country} onChange={(e) => setCountry(e.target.value)}>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</NativeSelect>
            </F>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={pending}
            onClick={async () => {
              const body = mode === 'existing' && companies.length ? { companyId } : { companyName, country }
              const r = await call<{ quote: { id: string } }>(`/leads/${lead.id}/convert`, { body, success: 'Converted. Draft quote ready.', refresh: false })
              if (r) router.push(href(`/quotes/${r.quote.id}`))
            }}
          >
            Convert
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function TaskDialog({ open, onOpenChange, related, defaultTitle = '' }: { open: boolean; onOpenChange: (o: boolean) => void; related?: { kind: string; id: string }; defaultTitle?: string }) {
  const { call, pending } = useApi()
  const tomorrow = new Date(Date.now() + 86_400_000)
  tomorrow.setHours(10, 0, 0, 0)
  const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
  const [title, setTitle] = useState(defaultTitle)
  const [type, setType] = useState('follow_up')
  const [due, setDue] = useState(local(tomorrow))
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New task</DialogTitle>
        </DialogHeader>
        <form
          id="task-form"
          className="grid gap-3"
          onSubmit={async (e) => {
            e.preventDefault()
            const ok = await call('/tasks', { body: { title, type, dueAt: new Date(due).toISOString(), related }, success: 'Task added' })
            if (ok) {
              onOpenChange(false)
              setTitle('')
            }
          }}
        >
          <F label="What"><Input required autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Call about sizes" /></F>
          <div className="grid grid-cols-2 gap-3">
            <F label="Type">
              <NativeSelect value={type} onChange={(e) => setType(e.target.value)}>
                <option value="call">Call</option>
                <option value="send_quote">Send quote</option>
                <option value="chase_proof">Chase proof</option>
                <option value="chase_payment">Chase payment</option>
                <option value="follow_up">Follow up</option>
                <option value="other">Other</option>
              </NativeSelect>
            </F>
            <F label="Due"><Input type="datetime-local" required value={due} onChange={(e) => setDue(e.target.value)} /></F>
          </div>
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" form="task-form" disabled={pending}>Add task</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
