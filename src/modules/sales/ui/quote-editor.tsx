'use client'

import { useRouter } from 'next/navigation'
import { AlertTriangle, CheckCircle2, Copy, Eye, FlaskConical, Plus, Save, Send, ShieldCheck, Timer, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { BULK_MOQ_PER_DESIGN, CURRENCIES, DECORATIONS, PRODUCTS, TIERS } from '../config'
import { formatMoney, toMinor } from '../lib/format'
import { canSendQuote, lineDiscount, listPriceMinor, needsDiscountApproval, quoteDiscount, quoteTotals, suggestTier, validateQuote } from '../rules/quote'
import type { Contact, Currency, Quote, QuoteLine, QuoteTerms } from '../types'
import { CurrencyChip, NativeSelect, Pill, QuotePill } from './bits'
import { useApi, useHref, useSales } from './context'
import { F } from './lead-forms'

const EDITABLE = ['draft', 'pending_approval', 'approved']
const newLine = (): QuoteLine => ({ id: `new_${Math.random().toString(36).slice(2, 8)}`, product: PRODUCTS[0], fabric: 'Cotton', gsm: 240, fit: 'Regular', decoration: 'screen_print', colour: '', designName: '', quantity: 50, unitPriceMinor: 0, isSample: false })

export function QuoteEditor({ quote, contacts, companyName }: { quote: Quote; contacts: Contact[]; companyName: string }) {
  const { settings, user, apiBase } = useSales()
  const { call, pending } = useApi()
  const router = useRouter()
  const href = useHref()
  const editable = EDITABLE.includes(quote.status)
  const [q, setQ] = useState<Quote>(quote)
  const [prices, setPrices] = useState<Record<string, string>>(() => Object.fromEntries(quote.lines.map((l) => [l.id, (l.unitPriceMinor / 100).toFixed(2)])))
  const [dirty, setDirty] = useState(false)
  const [dlg, setDlg] = useState<null | 'send' | 'accept' | 'sample'>(null)

  const fx = settings.fxToUsd
  const totals = useMemo(() => quoteTotals(q.lines), [q.lines])
  const issues = useMemo(() => validateQuote(q), [q])
  const discount = quoteDiscount(q, fx)
  const needsApproval = needsDiscountApproval(q, settings)
  const approvedPct = q.discountApproval?.approvedAt ? q.discountApproval.discountPct : null
  const approvalOk = !needsApproval || (approvedPct !== null && approvedPct + 1e-9 >= discount)
  const sendCheck = canSendQuote({ ...q, status: q.status }, settings)

  const update = (patch: Partial<Quote>) => {
    setQ((x) => ({ ...x, ...patch }))
    setDirty(true)
  }
  const updateLine = (id: string, patch: Partial<QuoteLine>) => update({ lines: q.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) })
  const setTerms = (patch: Partial<QuoteTerms>) => update({ terms: { ...q.terms, ...patch } })

  const save = async (opts: { quiet?: boolean } = {}) => {
    const saved = await call<Quote>(`/quotes/${q.id}`, {
      method: 'PATCH',
      body: { currency: q.currency, contactId: q.contactId, lines: q.lines, terms: q.terms, validUntil: q.validUntil, notes: q.notes },
      success: opts.quiet ? undefined : 'Draft saved',
      refresh: false,
    })
    if (saved) {
      setQ(saved)
      setPrices(Object.fromEntries(saved.lines.map((l) => [l.id, (l.unitPriceMinor / 100).toFixed(2)])))
      setDirty(false)
    }
    return saved
  }

  const applySuggested = (l: QuoteLine) => {
    const p = listPriceMinor(l.product, l.quantity, q.currency, fx)
    if (p) {
      updateLine(l.id, { unitPriceMinor: p })
      setPrices((x) => ({ ...x, [l.id]: (p / 100).toFixed(2) }))
    }
  }

  return (
    <div className="space-y-6">
      {/* Status / guardrail banners */}
      {needsApproval && !approvalOk && (
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-warning/40 bg-warning/10 p-4" role="alert">
          <ShieldCheck className="size-5 text-warning" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold">Admin approval needed before sending</p>
            <p className="text-muted-foreground">Deepest discount vs the tier price list is {(discount * 100).toFixed(1)}% (limit {(settings.discountApprovalThreshold * 100).toFixed(0)}%). {q.status === 'pending_approval' && !dirty ? 'Request sent to admin.' : 'Save to request approval.'}</p>
          </div>
          {user.role === 'admin' && q.status === 'pending_approval' && !dirty && (
            <Button onClick={async () => { const r = await call<Quote>(`/quotes/${q.id}/approve-discount`, { body: {}, success: 'Discount approved' }); if (r) setQ(r) }}>Approve discount</Button>
          )}
        </div>
      )}
      {approvedPct !== null && approvalOk && needsApproval && (
        <div className="flex items-center gap-2 rounded-xl border border-success/40 bg-success/10 p-3 text-sm"><CheckCircle2 className="size-4 text-success" />Discount of {(approvedPct * 100).toFixed(1)}% approved by admin.</div>
      )}

      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <div className="space-y-4">
          {/* Header fields */}
          <div className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-4">
            <F label="Client"><p className="flex h-8 items-center text-sm font-medium">{companyName}</p></F>
            <F label="Contact">
              <NativeSelect disabled={!editable} value={q.contactId} onChange={(e) => update({ contactId: e.target.value })}>
                <option value="">Select…</option>
                {contacts.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}{c.email ? ` (${c.email})` : ''}</option>)}
              </NativeSelect>
            </F>
            <F label="Currency">
              <NativeSelect disabled={!editable} value={q.currency} onChange={(e) => update({ currency: e.target.value as Currency })}>
                {CURRENCIES.map((c) => <option key={c}>{c}</option>)}
              </NativeSelect>
            </F>
            <F label="Valid until">
              <Input type="date" disabled={!editable} value={q.validUntil.slice(0, 10)} onChange={(e) => e.target.value && update({ validUntil: new Date(`${e.target.value}T23:59:00`).toISOString() })} />
            </F>
          </div>

          {/* Lines */}
          <div className="space-y-3">
            {q.lines.map((l, i) => {
              const tier = l.isSample ? null : suggestTier(l.quantity)
              const list = l.isSample ? null : listPriceMinor(l.product, l.quantity, q.currency, fx)
              const d = lineDiscount(l, q.currency, fx)
              const lineIssues = issues.filter((x) => x.lineId === l.id)
              const moq = !l.isSample && l.quantity < BULK_MOQ_PER_DESIGN
              return (
                <div key={l.id} className={cn('rounded-xl bg-card p-4 ring-1 ring-foreground/10', moq && 'ring-destructive/50')} data-line={i}>
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">#{i + 1}</span>
                      {l.isSample ? <Pill tone="info">Sample</Pill> : tier ? <Pill tone="gold" dot={false}>{TIERS.find((t) => t.id === tier)!.label} tier · staff only</Pill> : <Pill tone="danger">Below MOQ</Pill>}
                      {d > 0 && <span className={cn('text-xs', d > settings.discountApprovalThreshold ? 'font-medium text-warning' : 'text-muted-foreground')}>{(d * 100).toFixed(1)}% under list</span>}
                    </div>
                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-2 text-sm">
                        <Checkbox disabled={!editable} checked={l.isSample} onCheckedChange={(c) => updateLine(l.id, { isSample: Boolean(c) })} />
                        Sample line
                      </label>
                      {editable && (
                        <Button variant="ghost" size="icon-sm" aria-label={`Remove line ${i + 1}`} onClick={() => update({ lines: q.lines.filter((x) => x.id !== l.id) })}><Trash2 /></Button>
                      )}
                    </div>
                  </div>
                  <fieldset disabled={!editable} className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-6">
                    <F label="Product" className="col-span-2">
                      <NativeSelect value={l.product} onChange={(e) => updateLine(l.id, { product: e.target.value })}>{PRODUCTS.map((p) => <option key={p}>{p}</option>)}</NativeSelect>
                    </F>
                    <F label="Design name" className="col-span-2"><Input value={l.designName} onChange={(e) => updateLine(l.id, { designName: e.target.value })} placeholder="e.g. Front crest" /></F>
                    <F label="Fabric"><Input value={l.fabric} onChange={(e) => updateLine(l.id, { fabric: e.target.value })} /></F>
                    <F label="GSM"><Input type="number" min={0} value={l.gsm} onChange={(e) => updateLine(l.id, { gsm: Number(e.target.value) })} /></F>
                    <F label="Fit">
                      <NativeSelect value={l.fit} onChange={(e) => updateLine(l.id, { fit: e.target.value })}>{['Regular', 'Oversized', 'Slim', 'Boxy', 'Relaxed'].map((x) => <option key={x}>{x}</option>)}</NativeSelect>
                    </F>
                    <F label="Decoration">
                      <NativeSelect value={l.decoration} onChange={(e) => updateLine(l.id, { decoration: e.target.value as QuoteLine['decoration'] })}>{DECORATIONS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</NativeSelect>
                    </F>
                    <F label="Colour"><Input value={l.colour} onChange={(e) => updateLine(l.id, { colour: e.target.value })} /></F>
                    <F label="Qty per design">
                      <Input type="number" min={1} aria-invalid={moq || undefined} value={l.quantity} onChange={(e) => updateLine(l.id, { quantity: Math.max(0, Math.round(Number(e.target.value))) })} />
                    </F>
                    <F label={`Unit price (${q.currency})`} hint={list ? <button type="button" className="underline-offset-2 hover:underline" onClick={() => applySuggested(l)} disabled={!editable}>List {formatMoney(list, q.currency)} · use</button> : undefined}>
                      <Input
                        inputMode="decimal"
                        value={prices[l.id] ?? ''}
                        onChange={(e) => {
                          setPrices((x) => ({ ...x, [l.id]: e.target.value }))
                          updateLine(l.id, { unitPriceMinor: toMinor(e.target.value) })
                        }}
                      />
                    </F>
                    <F label="Line total"><p className="flex h-8 items-center text-sm font-semibold tabular-nums">{formatMoney(l.quantity * l.unitPriceMinor, q.currency)}</p></F>
                  </fieldset>
                  {lineIssues.map((x, k) => <p key={k} className="mt-2 flex items-center gap-1.5 text-sm text-destructive"><AlertTriangle className="size-3.5" />{x.message}</p>)}
                  {l.isSample && <p className="mt-2 text-xs text-muted-foreground">Samples can be 1 piece. The sample is adjusted in the first bulk invoice if bulk is confirmed.</p>}
                </div>
              )
            })}
            {editable && (
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" onClick={() => update({ lines: [...q.lines, newLine()] })}><Plus /> Add bulk line</Button>
                <Button variant="ghost" onClick={() => update({ lines: [...q.lines, { ...newLine(), quantity: 1, isSample: true }] })}><FlaskConical /> Add sample line</Button>
              </div>
            )}
          </div>

          {/* Terms */}
          <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <h3 className="mb-3 font-sans text-sm font-semibold">Terms</h3>
            <fieldset disabled={!editable} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <F label="Incoterm"><NativeSelect value={q.terms.incoterm} onChange={(e) => setTerms({ incoterm: e.target.value as 'DAP' | 'FOB' })}><option>DAP</option><option>FOB</option></NativeSelect></F>
              <F label="Freight"><NativeSelect value={q.terms.freight} onChange={(e) => setTerms({ freight: e.target.value as 'air' | 'sea' })}><option value="air">Air</option><option value="sea">Sea</option></NativeSelect></F>
              <F label="Advance"><p className="flex h-8 items-center text-sm">{q.terms.advancePercent}% (fixed)</p></F>
              <F label="Payment"><Input value={q.terms.paymentMethods} onChange={(e) => setTerms({ paymentMethods: e.target.value })} /></F>
              <F label="Balance" className="sm:col-span-2"><Input value={q.terms.balanceRule} onChange={(e) => setTerms({ balanceRule: e.target.value })} /></F>
              <F label="Lead time" className="sm:col-span-2"><Input value={q.terms.leadTime} onChange={(e) => setTerms({ leadTime: e.target.value })} /></F>
              <F label="Taxes and duties" className="sm:col-span-2 lg:col-span-4"><Input value={q.terms.taxesNote} onChange={(e) => setTerms({ taxesNote: e.target.value })} /></F>
              <F label="Notes on the quote" className="sm:col-span-2 lg:col-span-4"><Textarea rows={2} value={q.notes} onChange={(e) => update({ notes: e.target.value })} /></F>
            </fieldset>
            <p className="mt-3 text-xs text-muted-foreground">Free digital proof included. Import taxes are paid by the buyer.</p>
          </div>
        </div>

        {/* Summary rail */}
        <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start">
          <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <div className="flex items-center justify-between">
              <QuotePill status={q.status} />
              <CurrencyChip currency={q.currency} />
            </div>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between"><dt className="text-muted-foreground">Bulk ({totals.bulkPieces} pcs)</dt><dd className="tabular-nums">{formatMoney(totals.bulkMinor, q.currency)}</dd></div>
              {totals.sampleMinor > 0 && <div className="flex justify-between"><dt className="text-muted-foreground">Samples</dt><dd className="tabular-nums">{formatMoney(totals.sampleMinor, q.currency)}</dd></div>}
              <div className="flex justify-between border-t pt-2 text-base font-semibold"><dt>Total</dt><dd className="tabular-nums">{formatMoney(totals.totalMinor, q.currency)}</dd></div>
              <div className="flex justify-between text-xs text-muted-foreground"><dt>50% advance</dt><dd className="tabular-nums">{formatMoney(Math.round(totals.totalMinor / 2), q.currency)}</dd></div>
              <div className="flex justify-between text-xs text-muted-foreground"><dt>≈ USD</dt><dd className="tabular-nums">{formatMoney(Math.round(totals.totalMinor * fx[q.currency]), 'USD')}</dd></div>
            </dl>
            {issues.filter((x) => !x.lineId).map((x, i) => <p key={i} className="mt-3 text-xs text-destructive">{x.message}</p>)}
          </div>

          <div className="grid gap-2">
            {editable && (
              <>
                <Button variant="outline" disabled={pending || !dirty} onClick={() => save()}><Save /> Save draft</Button>
                <Button
                  disabled={pending || issues.length > 0 || !approvalOk}
                  title={issues[0]?.message ?? (!approvalOk ? 'Needs admin approval' : undefined)}
                  onClick={async () => {
                    if (dirty && !(await save({ quiet: true }))) return
                    setDlg('send')
                  }}
                >
                  <Send /> Send by email
                </Button>
                {(issues.length > 0 || !approvalOk) && <p className="text-xs text-muted-foreground">{issues[0]?.message ?? 'Sending is blocked until admin approves the discount.'}</p>}
              </>
            )}
            <Button
              variant="outline"
              onClick={async () => {
                if (editable && dirty && !(await save({ quiet: true }))) return
                window.open(`${apiBase}/quotes/${q.id}/pdf`, '_blank')
              }}
            >
              <Eye /> Preview PDF
            </Button>
            {q.status === 'sent' && <Button onClick={() => setDlg('accept')}><CheckCircle2 /> Mark accepted</Button>}
            {q.status !== 'accepted' && q.status !== 'superseded' && (
              <Button variant="outline" onClick={async () => { const c = await call<Quote>(`/quotes/${q.id}/duplicate`, { body: {}, success: 'New version created', refresh: false }); if (c) router.push(href(`/quotes/${c.id}`)) }}><Copy /> Duplicate as new version</Button>
            )}
            <Button variant="ghost" onClick={() => setDlg('sample')}><FlaskConical /> Request sample</Button>
            {['draft', 'sent', 'approved', 'pending_approval'].includes(q.status) && (
              <Button variant="ghost" className="text-destructive" onClick={async () => { const r = await call<Quote>(`/quotes/${q.id}/expire`, { body: {}, success: 'Quote expired' }); if (r) setQ(r) }}><Timer /> Expire</Button>
            )}
            {!sendCheck.ok && sendCheck.reason === 'status' && <p className="text-xs text-muted-foreground">{sendCheck.message}</p>}
          </div>
        </aside>
      </div>

      <SendDialog open={dlg === 'send'} onOpenChange={(o) => setDlg(o ? 'send' : null)} quote={q} contact={contacts.find((c) => c.id === q.contactId)} onSent={(r) => setQ(r)} />
      <AcceptDialog open={dlg === 'accept'} onOpenChange={(o) => setDlg(o ? 'accept' : null)} quoteId={q.id} />
      <SampleDialog open={dlg === 'sample'} onOpenChange={(o) => setDlg(o ? 'sample' : null)} quote={q} />
    </div>
  )
}

function SendDialog({ open, onOpenChange, quote, contact, onSent }: { open: boolean; onOpenChange: (o: boolean) => void; quote: Quote; contact?: Contact; onSent: (q: Quote) => void }) {
  const { call, pending } = useApi()
  const { user } = useSales()
  const t = quoteTotals(quote.lines)
  const [subject, setSubject] = useState(`Quote ${quote.number}${quote.version > 1 ? ` v${quote.version}` : ''} from SmartStitch`)
  const [message, setMessage] = useState(
    `Hi ${contact?.firstName ?? ''},\n\nPlease find attached our quote ${quote.number}${quote.version > 1 ? ` v${quote.version}` : ''} (${formatMoney(t.totalMinor, quote.currency)}). It is valid until ${new Date(quote.validUntil).toDateString()}.\n\nA free digital proof is included before production. 50% advance confirms the order; the balance is due before dispatch.\n\n${user.signature}`,
  )
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Send quote</DialogTitle>
          <DialogDescription>To {contact?.email ?? 'no email on contact'} with the PDF attached. A follow-up task is created for 3 days from now.</DialogDescription>
        </DialogHeader>
        <F label="Subject"><Input value={subject} onChange={(e) => setSubject(e.target.value)} /></F>
        <F label="Message"><Textarea rows={8} value={message} onChange={(e) => setMessage(e.target.value)} /></F>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={pending || !contact?.email} onClick={async () => { const r = await call<Quote>(`/quotes/${quote.id}/send`, { body: { subject, message }, success: 'Quote sent' }); if (r) { onSent(r); onOpenChange(false) } }}><Send /> Send</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function AcceptDialog({ open, onOpenChange, quoteId }: { open: boolean; onOpenChange: (o: boolean) => void; quoteId: string }) {
  const { call, pending } = useApi()
  const router = useRouter()
  const href = useHref()
  const [proof, setProof] = useState('')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Mark quote accepted</DialogTitle>
          <DialogDescription>Creates the order in PROOF_PENDING. Add how the client accepted (email, WhatsApp, signed PDF).</DialogDescription>
        </DialogHeader>
        <F label="Proof of acceptance *"><Textarea rows={3} value={proof} onChange={(e) => setProof(e.target.value)} placeholder="WhatsApp from Jordan, 25 Nov, 'go ahead with v2'" /></F>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={pending || !proof.trim()} onClick={async () => { const r = await call<{ order: { id: string } }>(`/quotes/${quoteId}/accept`, { body: { proof }, success: 'Accepted. Order created.', refresh: false }); if (r) router.push(href(`/orders/${r.order.id}`)) }}>Accept and create order</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function SampleDialog({ open, onOpenChange, quote, leadId }: { open: boolean; onOpenChange: (o: boolean) => void; quote?: Quote; leadId?: string }) {
  const { call, pending } = useApi()
  const router = useRouter()
  const href = useHref()
  const first = quote?.lines.find((l) => l.isSample) ?? quote?.lines[0]
  const [desc, setDesc] = useState(first ? `${first.product}${first.designName ? ` - ${first.designName}` : ''}${first.colour ? `, ${first.colour}` : ''}` : '')
  const [qty, setQty] = useState('1')
  const [cost, setCost] = useState(first?.isSample ? (first.unitPriceMinor / 100).toFixed(2) : '')
  const [currency, setCurrency] = useState<Currency>(quote?.currency ?? 'USD')
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Request sample</DialogTitle>
          <DialogDescription>Samples are paid. If bulk is confirmed later, finance adjusts the sample in the first bulk invoice.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-3 gap-3">
          <F label="Item" className="col-span-3"><Input value={desc} onChange={(e) => setDesc(e.target.value)} /></F>
          <F label="Pieces"><Input type="number" min={1} value={qty} onChange={(e) => setQty(e.target.value)} /></F>
          <F label="Sample cost"><Input inputMode="decimal" value={cost} onChange={(e) => setCost(e.target.value)} /></F>
          <F label="Currency"><NativeSelect value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</NativeSelect></F>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button disabled={pending || !desc.trim()} onClick={async () => {
            const r = await call('/samples', { body: { quoteId: quote?.id, leadId, items: [{ description: desc, quantity: Number(qty) }], costMinor: toMinor(cost), currency }, success: 'Sample requested', refresh: false })
            if (r) router.push(href('/samples'))
          }}>Request</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
