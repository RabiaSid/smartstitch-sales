'use client'

import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { CalendarPlus, FileOutput, GitMerge, MoreHorizontal, StickyNote, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { COUNTRIES, SOURCES, STAGES } from '../config'
import { fillTemplate } from '../rules/misc'
import type { LeadStage } from '../types'
import { AssignToMe, LeadContact } from './actions'
import { NativeSelect } from './bits'
import { useApi, useHref, useSales } from './context'
import { ConvertDialog, F, LostDialog, TaskDialog } from './lead-forms'

/** Re-fetches server data every few seconds (new website leads show up < 5s). */
export function AutoRefresh({ ms = 4000 }: { ms?: number }) {
  const router = useRouter()
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, ms)
    return () => clearInterval(t)
  }, [router, ms])
  return null
}

export function LeadFilters() {
  const sp = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const { team, user } = useSales()
  const manager = user.role === 'admin' || user.isSalesManager
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(sp.toString())
    if (v) p.set(k, v)
    else p.delete(k)
    router.replace(`${pathname}?${p.toString()}`)
  }
  const [q, setQ] = useState(sp.get('q') ?? '')
  useEffect(() => {
    const t = setTimeout(() => q !== (sp.get('q') ?? '') && set('q', q), 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])
  const qty = sp.get('qty') ?? ''
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <Input className="w-full sm:w-56 max-md:h-10" placeholder="Filter by name, company, email…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter leads" />
      <NativeSelect aria-label="Status" value={sp.get('status') ?? 'open'} onChange={(e) => set('status', e.target.value)}>
        <option value="open">Open</option>
        <option value="all">All statuses</option>
        {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </NativeSelect>
      <NativeSelect aria-label="Assignee" value={sp.get('assignee') ?? ''} onChange={(e) => set('assignee', e.target.value)}>
        <option value="">{manager ? 'Everyone' : 'Mine + unassigned'}</option>
        <option value="me">Assigned to me</option>
        <option value="unassigned">Unassigned</option>
        {manager && team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </NativeSelect>
      <NativeSelect aria-label="Country" value={sp.get('country') ?? ''} onChange={(e) => set('country', e.target.value)}>
        <option value="">All countries</option>
        {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
      </NativeSelect>
      <NativeSelect aria-label="Quantity" value={qty} onChange={(e) => set('qty', e.target.value)}>
        <option value="">Any quantity</option>
        <option value="0-49">Under 50</option>
        <option value="50-99">50-99</option>
        <option value="100-499">100-499</option>
        <option value="500-">500+</option>
      </NativeSelect>
      <NativeSelect aria-label="Source" value={sp.get('source') ?? ''} onChange={(e) => set('source', e.target.value)}>
        <option value="">All sources</option>
        {SOURCES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
      </NativeSelect>
      <NativeSelect aria-label="Age" value={sp.get('age') ?? ''} onChange={(e) => set('age', e.target.value)}>
        <option value="">Any age</option>
        <option value="24">Last 24h</option>
        <option value="168">Last 7 days</option>
        <option value="720">Last 30 days</option>
      </NativeSelect>
    </div>
  )
}

export interface LeadRowData {
  id: string
  name: string
  companyName: string
  phone: string
  email: string
  country: string
  status: LeadStage
  assignedTo: string | null
  companyId?: string
}

export function LeadRowActions({ lead, firstReply }: { lead: LeadRowData; firstReply: { whatsapp?: string; emailSubject?: string; emailBody?: string } }) {
  const { user } = useSales()
  const router = useRouter()
  const href = useHref()
  const [dlg, setDlg] = useState<null | 'note' | 'task' | 'lost'>(null)
  const vars = { 'contact.firstName': lead.name.split(' ')[0], 'company.name': lead.companyName }
  const wa = firstReply.whatsapp ? fillTemplate(firstReply.whatsapp, vars).text : ''
  const mine = lead.assignedTo === user.id || user.role === 'admin' || user.isSalesManager
  return (
    <div className="flex items-center justify-end gap-1">
      {lead.assignedTo === null && <AssignToMe leadId={lead.id} />}
      <LeadContact leadId={lead.id} phone={lead.phone} email={lead.email} whatsappText={wa} />
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" className="max-md:size-10" aria-label="More actions" />}>
          <MoreHorizontal />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          {firstReply.emailBody && lead.email && (
            <DropdownMenuItem render={<a href={`mailto:${lead.email}?subject=${encodeURIComponent(fillTemplate(firstReply.emailSubject ?? '', vars).text)}&body=${encodeURIComponent(fillTemplate(firstReply.emailBody, vars).text + `\n\n${user.signature}`)}`} />}>
              <StickyNote /> Email with template
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setDlg('note')}><StickyNote /> Add note</DropdownMenuItem>
          <DropdownMenuItem onClick={() => setDlg('task')}><CalendarPlus /> Create task</DropdownMenuItem>
          {mine && (
            <>
              <DropdownMenuItem onClick={() => router.push(href(`/leads/${lead.id}?convert=1`))}><FileOutput /> Convert</DropdownMenuItem>
              <DropdownMenuSeparator />
              {lead.status !== 'lost' && <DropdownMenuItem variant="destructive" onClick={() => setDlg('lost')}><XCircle /> Mark lost</DropdownMenuItem>}
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <NoteDialog open={dlg === 'note'} onOpenChange={(o) => setDlg(o ? 'note' : null)} related={{ kind: 'lead', id: lead.id }} />
      <TaskDialog open={dlg === 'task'} onOpenChange={(o) => setDlg(o ? 'task' : null)} related={{ kind: 'lead', id: lead.id }} defaultTitle={`Follow up ${lead.name}`} />
      <LostDialog open={dlg === 'lost'} onOpenChange={(o) => setDlg(o ? 'lost' : null)} leadId={lead.id} />
    </div>
  )
}

export function NoteDialog({ open, onOpenChange, related }: { open: boolean; onOpenChange: (o: boolean) => void; related: { kind: string; id: string } }) {
  const { call, pending } = useApi()
  const [text, setText] = useState('')
  const [kind, setKind] = useState<'note' | 'call'>('note')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader><DialogTitle>Log activity</DialogTitle></DialogHeader>
        <div className="flex gap-2">
          {(['note', 'call'] as const).map((k) => (
            <Button key={k} size="sm" variant={kind === k ? 'default' : 'outline'} onClick={() => setKind(k)}>{k === 'note' ? 'Note' : 'Call log'}</Button>
          ))}
        </div>
        <Textarea autoFocus rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'call' ? 'What was discussed?' : 'Write a note…'} />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button
            disabled={!text.trim() || pending}
            onClick={async () => {
              const ok = await call('/activities', { body: { kind, text, related }, success: 'Saved' })
              if (ok) {
                setText('')
                onOpenChange(false)
              }
            }}
          >
            Save
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function InlineNote({ related }: { related: { kind: string; id: string } }) {
  const { call, pending } = useApi()
  const [text, setText] = useState('')
  const [kind, setKind] = useState<'note' | 'call'>('note')
  return (
    <form
      className="space-y-2 border-b p-4"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!text.trim()) return
        const ok = await call('/activities', { body: { kind, text, related } })
        if (ok) setText('')
      }}
    >
      <Textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder={kind === 'call' ? 'Log a call…' : 'Add a note…'} aria-label="Activity text" />
      <div className="flex items-center justify-between">
        <div className="flex gap-1">
          {(['note', 'call'] as const).map((k) => (
            <Button key={k} type="button" size="xs" variant={kind === k ? 'secondary' : 'ghost'} onClick={() => setKind(k)}>{k === 'note' ? 'Note' : 'Call log'}</Button>
          ))}
        </div>
        <Button size="sm" type="submit" disabled={pending || !text.trim()}>Save</Button>
      </div>
    </form>
  )
}

export function LeadHeaderActions({ lead, companies, autoConvert, firstReplyWa }: { lead: LeadRowData & { country: string }; companies: { id: string; name: string }[]; autoConvert: boolean; firstReplyWa: string }) {
  const { user, team } = useSales()
  const { call } = useApi()
  const [convert, setConvert] = useState(autoConvert)
  const [lost, setLost] = useState(false)
  const [task, setTask] = useState(false)
  const manager = user.role === 'admin' || user.isSalesManager
  const mine = lead.assignedTo === user.id || manager
  return (
    <>
      <LeadContact leadId={lead.id} phone={lead.phone} email={lead.email} whatsappText={firstReplyWa} size="lg" />
      {lead.assignedTo === null && <AssignToMe leadId={lead.id} size="default" />}
      {manager && (
        <NativeSelect aria-label="Assignee" value={lead.assignedTo ?? ''} onChange={(e) => call(`/leads/${lead.id}`, { method: 'PATCH', body: { assignedTo: e.target.value || null }, success: 'Assignment updated' })}>
          <option value="">Unassigned</option>
          {team.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </NativeSelect>
      )}
      {mine && (
        <NativeSelect
          aria-label="Stage"
          value={lead.status}
          onChange={(e) => (e.target.value === 'lost' ? setLost(true) : call(`/leads/${lead.id}/stage`, { method: 'PATCH', body: { stage: e.target.value }, success: 'Stage updated' }))}
        >
          {STAGES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
        </NativeSelect>
      )}
      <Button variant="outline" onClick={() => setTask(true)} className="max-md:h-10"><CalendarPlus /> Task</Button>
      {mine && lead.status !== 'lost' && (
        <Button onClick={() => setConvert(true)} className="max-md:h-10"><FileOutput /> Convert to company and quote</Button>
      )}
      {mine && <ConvertDialog open={convert} onOpenChange={setConvert} lead={lead} companies={companies} />}
      <LostDialog open={lost} onOpenChange={setLost} leadId={lead.id} />
      <TaskDialog open={task} onOpenChange={setTask} related={{ kind: 'lead', id: lead.id }} defaultTitle={`Follow up ${lead.name}`} />
    </>
  )
}

export function MergeButton({ keepId, otherId, otherLabel }: { keepId: string; otherId: string; otherLabel: string }) {
  const { call, pending } = useApi()
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size="xs" variant="outline" onClick={() => setOpen(true)}><GitMerge /> Merge</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Merge {otherLabel} into this lead?</DialogTitle></DialogHeader>
          <p className="text-sm text-muted-foreground">Notes, tasks, quotes and samples move to this lead. The other lead is hidden from the inbox. Missing contact fields are filled in.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={pending} onClick={async () => (await call(`/leads/${keepId}/merge`, { body: { otherId }, success: 'Leads merged' })) && setOpen(false)}>Merge</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function EditLeadFields({ lead }: { lead: { id: string; quantity: number; product: string; valueEstimateMinor: number } }) {
  const { call, pending } = useApi()
  const [qty, setQty] = useState(String(lead.quantity))
  return (
    <form className="flex items-end gap-2" onSubmit={async (e) => { e.preventDefault(); await call(`/leads/${lead.id}`, { method: 'PATCH', body: { quantity: Number(qty) }, success: 'Updated' }) }}>
      <F label="Quantity" className="w-28"><Input type="number" min={0} value={qty} onChange={(e) => setQty(e.target.value)} /></F>
      <Button type="submit" size="sm" variant="outline" disabled={pending || Number(qty) === lead.quantity}>Save</Button>
    </form>
  )
}
