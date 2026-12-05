'use client'

import { useRouter } from 'next/navigation'
import { Copy, Eye, FlaskConical, Megaphone, Plus, Save, Send, Trash2, UserX } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { COUNTRIES, STAGE_LABEL } from '../config'
import { customVariableInfo, fillTemplate, parseEmailList, RECIPIENT_VARIABLES } from '../rules/misc'
import type { Campaign, LeadStage, MessageTemplate } from '../types'
import { Flag, NativeSelect, Pill } from './bits'
import { useApi, useHref, useSales } from './context'
import { F } from './lead-forms'

export interface AudienceRow {
  id: string
  source: 'contact' | 'lead'
  name: string
  email: string
  companyName: string
  country: string
  stage?: string
  unsubscribed: boolean
}

/** Sandboxed render of an email's HTML (no scripts run). */
// Grey box for image slots not filled in yet ("[p1.image_url]"), so the preview
// doesn't request that text as a URL from our own server.
const EMPTY_IMG = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='3'%3E%3Crect width='4' height='3' fill='%23e7e2d8'/%3E%3C/svg%3E"
const previewSafe = (html: string) =>
  html
    .replace(/(src|background)="\[[\w.]+\]"/g, `$1="${EMPTY_IMG}"`)
    .replace(/url\('\[[\w.]+\]'\)/g, `url('${EMPTY_IMG}')`)

export function HtmlFrame({ html, className }: { html: string; className?: string }) {
  return <iframe title="Email preview" sandbox="" srcDoc={previewSafe(html)} className={cn('w-full rounded-lg border bg-white', className)} />
}

// ---------- New campaign ----------

export function NewCampaignButton({ templates }: { templates: MessageTemplate[] }) {
  const { call, pending } = useApi()
  const router = useRouter()
  const href = useHref()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [templateId, setTemplateId] = useState(templates.find((t) => t.key === 'announcement')?.id ?? '')
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus /> New campaign</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New campaign</DialogTitle>
            <DialogDescription>Start from a template or a blank email. You pick recipients on the next screen.</DialogDescription>
          </DialogHeader>
          <F label="Campaign name"><Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Winter drop announcement" /></F>
          <F label="Start from">
            <NativeSelect value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
              <option value="">Blank email</option>
              {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </NativeSelect>
          </F>
          <p className="text-xs text-muted-foreground">“HTML:” templates are designed emails with the SmartStitch header, button and footer.</p>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={pending} onClick={async () => {
              const c = await call<Campaign>('/marketing/campaigns', { body: { name, templateId }, refresh: false })
              if (c) router.push(href(`/marketing/${c.id}`))
            }}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

// ---------- Composer ----------

export function CampaignComposer({ campaign, templates, audience, mailMode, maxRecipients }: { campaign: Campaign; templates: MessageTemplate[]; audience: AudienceRow[]; mailMode: 'smtp' | 'mock'; maxRecipients: number }) {
  const { call, pending } = useApi()
  const router = useRouter()
  const href = useHref()
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const subjectRef = useRef<HTMLInputElement>(null)
  const lastFocus = useRef<'subject' | 'body'>('body')

  const [name, setName] = useState(campaign.name)
  const [subject, setSubject] = useState(campaign.subject)
  const [body, setBody] = useState(campaign.body)
  const [format, setFormat] = useState<'text' | 'html'>(campaign.format ?? 'text')
  const [view, setView] = useState<'code' | 'preview'>(campaign.format === 'html' ? 'preview' : 'code')
  const { user } = useSales()
  const [vars, setVars] = useState<Record<string, string>>(campaign.customVars)
  const [contactIds, setContactIds] = useState(new Set(campaign.audience.contactIds))
  const [leadIds, setLeadIds] = useState(new Set(campaign.audience.leadIds))
  const [manualText, setManualText] = useState(campaign.audience.manual.map((m) => (m.name ? `${m.name} <${m.email}>` : m.email)).join('\n'))
  const [tab, setTab] = useState<'contact' | 'lead' | 'manual'>('contact')
  const [q, setQ] = useState('')
  const [country, setCountry] = useState('')
  const [stage, setStage] = useState('')
  const [dirty, setDirty] = useState(false)
  const [preview, setPreview] = useState<null | { subject: string; body: string; html?: string; recipient: { email: string; name: string } | null; missing: string[] }>(null)
  const [confirm, setConfirm] = useState(false)

  const touch = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v)
    setDirty(true)
  }
  const custom = customVariableInfo(subject, body)
  const [showOptional, setShowOptional] = useState(false)
  const manual = useMemo(() => parseEmailList(manualText), [manualText])

  // Unique deliverable addresses (what the server will actually send to).
  const emails = useMemo(() => {
    const set = new Set<string>()
    for (const r of audience) if (!r.unsubscribed && ((r.source === 'contact' && contactIds.has(r.id)) || (r.source === 'lead' && leadIds.has(r.id)))) set.add(r.email)
    const unsub = new Set(audience.filter((r) => r.unsubscribed).map((r) => r.email))
    for (const m of manual.valid) if (!unsub.has(m.email)) set.add(m.email)
    return set
  }, [audience, contactIds, leadIds, manual.valid])

  const rows = audience.filter((r) => r.source === tab)
    .filter((r) => !country || r.country === country)
    .filter((r) => !stage || r.stage === stage)
    .filter((r) => !q || `${r.name} ${r.email} ${r.companyName}`.toLowerCase().includes(q.toLowerCase()))
  const sel = tab === 'contact' ? contactIds : leadIds
  const setSel = tab === 'contact' ? setContactIds : setLeadIds
  const selectable = rows.filter((r) => !r.unsubscribed)
  const allOn = selectable.length > 0 && selectable.every((r) => sel.has(r.id))

  const insert = (v: string) => {
    const token = `{{${v}}}`
    if (lastFocus.current === 'subject' && subjectRef.current) {
      const el = subjectRef.current
      const at = el.selectionStart ?? subject.length
      touch(setSubject)(subject.slice(0, at) + token + subject.slice(at))
    } else {
      if (format === 'html' && view === 'preview') setView('code')
      const el = bodyRef.current
      const at = el?.selectionStart ?? body.length
      touch(setBody)(body.slice(0, at) + token + body.slice(at))
    }
  }

  // Live preview uses the first ticked person (or a sample) so variables look real while editing.
  const sampleRow = audience.find((r) => (r.source === 'contact' ? contactIds : leadIds).has(r.id))
  const liveHtml = useMemo(() => {
    if (format !== 'html') return ''
    const first = sampleRow?.name.split(' ')[0] ?? manual.valid[0]?.name.split(' ')[0] ?? 'Jordan'
    return fillTemplate(body, { 'contact.firstName': first || 'there', 'contact.name': sampleRow?.name ?? 'Jordan Miles', 'contact.lastName': '', 'company.name': sampleRow?.companyName ?? 'Northline Athletics', 'sender.name': user.name, 'sender.phone': user.phone ?? 'smartstitch.online', 'sender.email': user.email, unsubscribe_url: '#', ...vars }, { html: true }).text
  }, [format, body, vars, sampleRow, manual.valid, user])

  const payload = () => ({ name, subject, body, format, customVars: vars, audience: { contactIds: [...contactIds], leadIds: [...leadIds], manualText } })
  const save = async (quiet = false) => {
    const r = await call(`/marketing/campaigns/${campaign.id}`, { method: 'PATCH', body: payload(), success: quiet ? undefined : 'Draft saved', refresh: false })
    if (r) setDirty(false)
    return Boolean(r)
  }
  const openPreview = async (email?: string) => {
    if (dirty && !(await save(true))) return
    const p = await call<typeof preview>(`/marketing/campaigns/${campaign.id}/preview`, { body: { email }, refresh: false })
    if (p) setPreview(p)
  }
  const missingVars = custom.filter((v) => v.def === undefined && !vars[v.key]?.trim())
  const blocker = !subject.trim() ? 'Add a subject' : !body.trim() ? 'Write the email' : missingVars.length ? `Fill ${missingVars.map((v) => `{{${v.key}}}`).join(', ')}` : emails.size === 0 ? 'Pick at least one recipient' : emails.size > maxRecipients ? `Max ${maxRecipients} recipients` : null

  return (
    <div className="space-y-6">
      {mailMode === 'mock' && (
        <p className="rounded-xl border border-info/30 bg-info/10 px-4 py-3 text-sm">Demo mode: emails go to the in-app outbox, not real inboxes. Set <code className="text-xs">SMTP_HOST</code> in <code className="text-xs">.env.local</code> to send for real.</p>
      )}
      <div className="grid gap-6 xl:grid-cols-[1.1fr_1fr]">
        {/* Compose */}
        <section className="space-y-4 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
          <div className="grid gap-3 sm:grid-cols-2">
            <F label="Campaign name (internal)"><Input value={name} onChange={(e) => touch(setName)(e.target.value)} /></F>
            <F label="Load a template">
              <NativeSelect value="" onChange={(e) => {
                const t = templates.find((x) => x.id === e.target.value)
                if (t && (!body.trim() || window.confirm('Replace the current subject and body with this template?'))) {
                  touch(setSubject)(t.subject)
                  setBody(t.body)
                  setFormat(t.format === 'html' ? 'html' : 'text')
                  setView(t.format === 'html' ? 'preview' : 'code')
                }
              }}>
                <option value="">Choose…</option>
                {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </NativeSelect>
            </F>
          </div>
          <F label="Subject"><Input ref={subjectRef} value={subject} onFocus={() => (lastFocus.current = 'subject')} onChange={(e) => touch(setSubject)(e.target.value)} placeholder="New from SmartStitch: {{announcement.title}}" /></F>
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-muted-foreground">Email body</span>
              <div className="flex gap-1">
                <div className="inline-flex gap-0.5 rounded-md bg-muted p-0.5 text-xs" role="tablist" aria-label="Email format">
                  {(['text', 'html'] as const).map((f) => (
                    <button key={f} role="tab" aria-selected={format === f} onClick={() => { touch(setFormat)(f); setView(f === 'html' ? 'preview' : 'code') }} className={cn('rounded px-2.5 py-1', format === f ? 'bg-background font-medium shadow-xs' : 'text-muted-foreground')}>{f === 'text' ? 'Plain text' : 'HTML'}</button>
                  ))}
                </div>
                {format === 'html' && (
                  <div className="inline-flex gap-0.5 rounded-md bg-muted p-0.5 text-xs" role="tablist" aria-label="HTML view">
                    {(['preview', 'code'] as const).map((v) => (
                      <button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)} className={cn('rounded px-2.5 py-1', view === v ? 'bg-background font-medium shadow-xs' : 'text-muted-foreground')}>{v === 'code' ? 'Code' : 'Preview'}</button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            {format === 'html' && view === 'preview' ? (
              <HtmlFrame html={liveHtml} className="h-[34rem]" />
            ) : (
              <Textarea aria-label="Email body" ref={bodyRef} rows={format === 'html' ? 22 : 12} value={body} onFocus={() => (lastFocus.current = 'body')} onChange={(e) => touch(setBody)(e.target.value)} className="font-mono text-[13px] leading-relaxed" spellCheck={format !== 'html'} />
            )}
            <p className="text-xs text-muted-foreground">
              {format === 'html'
                ? `Preview shows ${sampleRow ? sampleRow.name : 'a sample person'}. A plain-text copy is sent with it automatically. Keep {{unsubscribe_url}} in the footer.`
                : 'Your signature and an unsubscribe link are added automatically.'}
            </p>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">Insert a variable (filled for each person)</p>
            <div className="flex flex-wrap gap-1.5">
              {RECIPIENT_VARIABLES.map((v) => <Button key={v} size="xs" variant="outline" onClick={() => insert(v)}>{`{{${v}}}`}</Button>)}
              <Button size="xs" variant="ghost" onClick={() => {
                const v = window.prompt('Name for your own variable (e.g. offer.code)')?.trim().replace(/[^\w.]/g, '')
                if (v) insert(v)
              }}><Plus /> Custom</Button>
            </div>
          </div>
          {custom.length > 0 && (
            <div className="space-y-3 rounded-lg bg-muted/50 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">Same for everyone in this campaign</p>
                {custom.some((v) => v.def !== undefined) && (
                  <button className="text-xs font-medium underline-offset-2 hover:underline" onClick={() => setShowOptional((x) => !x)}>
                    {showOptional ? 'Hide optional text' : `Edit text (${custom.filter((v) => v.def !== undefined).length} optional)`}
                  </button>
                )}
              </div>
              {custom.filter((v) => v.def === undefined || showOptional || vars[v.key]).map((v) => {
                const label = `{{${v.key}}}${v.def === undefined ? ' *' : ''}`
                const val = vars[v.key] ?? ''
                const set = (x: string) => touch(setVars)({ ...vars, [v.key]: x })
                const long = /details|body|text|intro|quote/.test(v.key) || (v.def?.length ?? 0) > 80
                return (
                  <div key={v.key} className="flex items-start gap-3">
                    <F label={label} className="flex-1" hint={v.key.endsWith('image_url') ? 'Public https link to a photo (e.g. from smartstitch.online or Cloudinary). Wide images: 1200px.' : undefined}>
                      {long ? (
                        <Textarea rows={3} value={val} placeholder={v.def} onChange={(e) => set(e.target.value)} />
                      ) : (
                        <Input value={val} placeholder={v.def ?? (v.key.endsWith('url') ? 'https://…' : '')} aria-invalid={(v.def === undefined && !val.trim()) || undefined} onChange={(e) => set(e.target.value)} />
                      )}
                    </F>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {v.key.endsWith('image_url') && /^https?:\/\//.test(val) && <img src={val} alt="" className="mt-6 size-16 shrink-0 rounded-md object-cover ring-1 ring-foreground/10" />}
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Audience */}
        <section className="flex min-w-0 flex-col rounded-xl bg-card ring-1 ring-foreground/10">
          <header className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
            <h3 className="font-sans text-sm font-semibold">Recipients</h3>
            <div className="inline-flex gap-1 rounded-lg bg-muted p-1 text-sm" role="tablist">
              {([['contact', 'Contacts', contactIds.size], ['lead', 'Leads', leadIds.size], ['manual', 'Add emails', manual.valid.length]] as const).map(([k, l, n]) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cn('rounded-md px-3 py-1 max-md:py-2', tab === k ? 'bg-background font-medium shadow-xs' : 'text-muted-foreground')}>
                  {l}{n > 0 && <span className="ml-1.5 rounded-full bg-gold px-1.5 text-[0.65rem] font-semibold text-gold-foreground">{n}</span>}
                </button>
              ))}
            </div>
          </header>

          {tab === 'manual' ? (
            <div className="space-y-2 p-4">
              <F label="Paste or type emails" hint="One per line, or separated by commas. “Name <email>” fills {{contact.firstName}}.">
                <Textarea rows={10} value={manualText} onChange={(e) => touch(setManualText)(e.target.value)} placeholder={'Sam Lee <sam@brand.com>\nbuyer@shop.co.uk, hello@label.ae'} className="font-mono text-[13px]" />
              </F>
              <p className="text-xs text-muted-foreground">{manual.valid.length} valid{manual.invalid.length > 0 && <span className="text-destructive"> · {manual.invalid.length} not valid: {manual.invalid.slice(0, 5).join(', ')}{manual.invalid.length > 5 ? '…' : ''}</span>}</p>
              <p className="text-xs text-muted-foreground">Only add people who know SmartStitch or would expect to hear from you. Bought or scraped lists get domains blacklisted.</p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 border-b px-4 py-3">
                <Input className="w-full sm:w-48 max-md:h-10" placeholder="Search…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search recipients" />
                <NativeSelect aria-label="Country" value={country} onChange={(e) => setCountry(e.target.value)}>
                  <option value="">All countries</option>
                  {COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
                </NativeSelect>
                {tab === 'lead' && (
                  <NativeSelect aria-label="Stage" value={stage} onChange={(e) => setStage(e.target.value)}>
                    <option value="">All stages</option>
                    {Object.entries(STAGE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </NativeSelect>
                )}
              </div>
              <div className="max-h-[28rem] overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-card text-left text-xs uppercase tracking-wider text-muted-foreground">
                    <tr className="border-b">
                      <th className="w-10 px-4 py-2">
                        <Checkbox checked={allOn} aria-label="Select all shown" onCheckedChange={(c) => {
                          const next = new Set(sel)
                          for (const r of selectable) (c ? next.add(r.id) : next.delete(r.id))
                          touch(setSel)(next)
                        }} />
                      </th>
                      <th className="py-2 font-medium">Person</th>
                      <th className="py-2 pr-4 font-medium">Company</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {rows.length === 0 && <tr><td colSpan={3} className="px-4 py-8 text-center text-muted-foreground">No {tab === 'contact' ? 'contacts' : 'leads'} with an email match.</td></tr>}
                    {rows.map((r) => (
                      <tr key={r.id} className={cn(r.unsubscribed && 'opacity-50')}>
                        <td className="px-4 py-2.5">
                          <Checkbox disabled={r.unsubscribed} checked={sel.has(r.id)} aria-label={`Select ${r.name}`} onCheckedChange={(c) => {
                            const next = new Set(sel)
                            if (c) next.add(r.id)
                            else next.delete(r.id)
                            touch(setSel)(next)
                          }} />
                        </td>
                        <td className="py-2.5">
                          <p className="font-medium">{r.name}</p>
                          <p className="text-xs text-muted-foreground">{r.email}</p>
                        </td>
                        <td className="py-2.5 pr-4">
                          <p className="truncate">{r.companyName} <Flag code={r.country} /></p>
                          {r.unsubscribed ? <Pill tone="danger" dot={false}><UserX className="size-3" /> Unsubscribed</Pill> : r.stage && <span className="text-xs text-muted-foreground">{STAGE_LABEL[r.stage as LeadStage]}</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Action bar */}
      <div className="sticky bottom-3 z-20 flex flex-wrap items-center gap-2 rounded-xl bg-card/95 p-3 shadow-lg ring-1 ring-foreground/10 backdrop-blur">
        <p className="mr-auto text-sm"><span className="font-semibold tabular-nums">{emails.size}</span> unique recipient{emails.size === 1 ? '' : 's'}{blocker && <span className="ml-2 text-xs text-muted-foreground">· {blocker}</span>}</p>
        <Button variant="outline" disabled={pending || !dirty} onClick={() => save()}><Save /> Save</Button>
        <Button variant="outline" disabled={pending} onClick={() => openPreview()}><Eye /> Preview</Button>
        <Button variant="outline" disabled={pending || Boolean(blocker && blocker !== 'Pick at least one recipient')} onClick={async () => {
          if (dirty && !(await save(true))) return
          await call<{ to: string }>(`/marketing/campaigns/${campaign.id}/test`, { body: {}, success: 'Test email sent to you', refresh: false })
        }}><FlaskConical /> Send test to me</Button>
        <Button disabled={pending || Boolean(blocker)} onClick={async () => { if (dirty && !(await save(true))) return; setConfirm(true) }}><Send /> Send to {emails.size}</Button>
      </div>

      <Dialog open={Boolean(preview)} onOpenChange={(o) => !o && setPreview(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Preview</DialogTitle>
            <DialogDescription>{preview?.recipient ? `As ${preview.recipient.name || preview.recipient.email} receives it` : 'No recipients yet: showing the raw template'}</DialogDescription>
          </DialogHeader>
          {emails.size > 1 && (
            <NativeSelect value={preview?.recipient?.email ?? ''} onChange={(e) => openPreview(e.target.value)}>
              {[...emails].slice(0, 200).map((e) => <option key={e} value={e}>{e}</option>)}
            </NativeSelect>
          )}
          <div className="rounded-lg border">
            <p className="border-b px-4 py-2 text-sm"><span className="text-muted-foreground">Subject:</span> <span className="font-medium">{preview?.subject}</span></p>
            {preview?.html ? <HtmlFrame html={preview.html} className="h-[60vh] rounded-t-none border-0" /> : <pre className="max-h-[50vh] overflow-y-auto whitespace-pre-wrap px-4 py-3 font-sans text-sm leading-relaxed">{preview?.body}</pre>}
          </div>
          {preview && preview.missing.length > 0 && <p className="text-xs text-warning">Not filled: {preview.missing.join(', ')}</p>}
        </DialogContent>
      </Dialog>

      <Dialog open={confirm} onOpenChange={setConfirm}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send to {emails.size} people?</DialogTitle>
            <DialogDescription>
              Each person gets their own email (no one sees the others). Unsubscribed and duplicate addresses are skipped.
              {mailMode === 'mock' ? ' Demo mode: messages go to the in-app outbox.' : ' This sends real emails and cannot be undone.'}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirm(false)}>Cancel</Button>
            <Button disabled={pending} onClick={async () => {
              const r = await call<{ stats: { sent: number; failed: number } }>(`/marketing/campaigns/${campaign.id}/send`, { body: {}, refresh: false })
              if (r) {
                setConfirm(false)
                router.refresh()
              }
            }}><Send /> Send now</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex justify-end">
        <Button variant="ghost" className="text-destructive" onClick={async () => {
          if (!window.confirm('Delete this draft?')) return
          if (await call(`/marketing/campaigns/${campaign.id}/delete`, { body: {}, refresh: false })) router.push(href('/marketing'))
        }}><Trash2 /> Delete draft</Button>
      </div>
    </div>
  )
}

export function DuplicateCampaignButton({ id }: { id: string }) {
  const { call, pending } = useApi()
  const router = useRouter()
  const href = useHref()
  return (
    <Button variant="outline" disabled={pending} onClick={async () => {
      const c = await call<Campaign>(`/marketing/campaigns/${id}/duplicate`, { body: {}, refresh: false, success: 'Copied as a new draft' })
      if (c) router.push(href(`/marketing/${c.id}`))
    }}><Copy /> Duplicate</Button>
  )
}

export function SuppressionForm() {
  const { call, pending } = useApi()
  const [text, setText] = useState('')
  return (
    <form className="flex flex-col gap-2 p-4 sm:flex-row" onSubmit={async (e) => { e.preventDefault(); if (await call('/marketing/suppressions', { body: { emails: text }, success: 'Added to do-not-email list' })) setText('') }}>
      <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add emails that must never get campaigns" />
      <Button type="submit" variant="outline" disabled={pending || !text.trim()}>Add</Button>
    </form>
  )
}

export const MegaphoneIcon = Megaphone
