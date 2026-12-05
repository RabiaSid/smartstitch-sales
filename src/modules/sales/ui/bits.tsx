'use client'

import { Mail, MessageCircle, Phone } from 'lucide-react'
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { flagOf, ORDER_STATUS_LABEL, QUOTE_STATUS_LABEL, SAMPLE_STATUS_LABEL, STAGE_LABEL, countryName } from '../config'
import { formatMoney } from '../lib/format'
import { formatDuration, slaState, whatsappLink } from '../rules/misc'
import type { Currency, LeadStage, OrderStatus, QuoteStatus, SampleStatus } from '../types'
import { useSales } from './context'

type Tone = 'neutral' | 'info' | 'success' | 'warning' | 'danger' | 'gold'
const TONE: Record<Tone, string> = {
  neutral: 'bg-muted text-muted-foreground',
  info: 'bg-info/10 text-info',
  success: 'bg-success/12 text-success',
  warning: 'bg-warning/15 text-[color-mix(in_oklch,var(--warning),black_35%)] dark:text-warning',
  danger: 'bg-destructive/10 text-destructive',
  gold: 'bg-gold-muted text-[color-mix(in_oklch,var(--gold),black_45%)] dark:text-gold',
}
const DOT: Record<Tone, string> = { neutral: 'bg-muted-foreground', info: 'bg-info', success: 'bg-success', warning: 'bg-warning', danger: 'bg-destructive', gold: 'bg-gold' }

export function Pill({ tone = 'neutral', children, className, dot = true }: { tone?: Tone; children: ReactNode; className?: string; dot?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium', TONE[tone], className)}>
      {dot && <span className={cn('size-1.5 rounded-full', DOT[tone])} aria-hidden="true" />}
      {children}
    </span>
  )
}

const STAGE_TONE: Record<LeadStage, Tone> = { new: 'info', contacted: 'neutral', qualified: 'gold', quote_sent: 'gold', sample: 'gold', negotiation: 'warning', won: 'success', lost: 'danger' }
export const StagePill = ({ stage }: { stage: LeadStage }) => <Pill tone={STAGE_TONE[stage]}>{STAGE_LABEL[stage]}</Pill>

const QUOTE_TONE: Record<QuoteStatus, Tone> = { draft: 'neutral', pending_approval: 'warning', approved: 'info', sent: 'gold', accepted: 'success', expired: 'danger', superseded: 'neutral', rejected: 'danger' }
export const QuotePill = ({ status }: { status: QuoteStatus }) => <Pill tone={QUOTE_TONE[status]}>{QUOTE_STATUS_LABEL[status]}</Pill>

const ORDER_TONE: Partial<Record<OrderStatus, Tone>> = { PROOF_PENDING: 'warning', PROOF_APPROVED: 'info', ADVANCE_PENDING: 'warning', IN_PRODUCTION: 'gold', QC: 'gold', BALANCE_PENDING: 'warning', READY_TO_SHIP: 'info', SHIPPED: 'success', DELIVERED: 'success', CANCELLED: 'danger' }
export const OrderPill = ({ status }: { status: OrderStatus }) => <Pill tone={ORDER_TONE[status] ?? 'neutral'}>{ORDER_STATUS_LABEL[status]}</Pill>

const SAMPLE_TONE: Record<SampleStatus, Tone> = { requested: 'neutral', in_progress: 'gold', shipped: 'info', delivered: 'info', approved: 'success', rejected: 'danger' }
export const SamplePill = ({ status }: { status: SampleStatus }) => <Pill tone={SAMPLE_TONE[status]}>{SAMPLE_STATUS_LABEL[status]}</Pill>

export function PaymentPill({ label, state }: { label: string; state: 'not_issued' | 'pending' | 'confirmed' }) {
  return <Pill tone={state === 'confirmed' ? 'success' : state === 'pending' ? 'warning' : 'neutral'}>{label}: {state === 'not_issued' ? 'not issued' : state}</Pill>
}

export function Flag({ code, withName = false }: { code: string; withName?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5" title={countryName(code)}>
      <span aria-hidden="true">{flagOf(code)}</span>
      {withName ? <span>{countryName(code)}</span> : <span className="text-xs text-muted-foreground">{code}</span>}
    </span>
  )
}

export function CurrencyChip({ currency }: { currency: Currency }) {
  return <span className="rounded-md border px-1.5 py-0.5 font-mono text-[0.68rem] font-semibold tracking-wide text-muted-foreground">{currency}</span>
}

export function Money({ minor, currency, className, compact }: { minor: number; currency: Currency; className?: string; compact?: boolean }) {
  return <span className={cn('tabular-nums', className)}>{formatMoney(minor, currency, { compact })}</span>
}

/** Live SLA timer: amber after slaAmberHours, red after slaRedHours. */
export function SlaTimer({ createdAt, firstResponseAt }: { createdAt: string; firstResponseAt: string | null }) {
  const { settings } = useSales()
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])
  if (now === null) return <span className="inline-block h-5 w-14 rounded-full bg-muted" />
  const s = slaState({ createdAt, firstResponseAt }, now, settings)
  if (s.level === 'answered') return <Pill tone="neutral" dot={false}>Replied in {formatDuration(s.elapsedMs)}</Pill>
  return (
    <Pill tone={s.level === 'red' ? 'danger' : s.level === 'amber' ? 'warning' : 'success'} className="tabular-nums" >
      <span data-sla={s.level}>{formatDuration(s.elapsedMs)}</span>
    </Pill>
  )
}

/** Call / WhatsApp / email buttons. Large on mobile. onTouch logs the activity. */
export function ContactButtons({ phone, email, whatsappText, onTouch, size = 'sm' }: { phone?: string; email?: string; whatsappText?: string; onTouch?: (kind: 'call' | 'whatsapp' | 'email') => void; size?: 'sm' | 'lg' }) {
  const s = size === 'lg' ? 'icon-lg' : 'icon-sm'
  const cls = size === 'lg' ? '' : 'max-md:size-10'
  return (
    <div className="flex items-center gap-1">
      {phone && (
        <Button variant="outline" size={s} className={cls} aria-label="Call" render={<a href={`tel:${phone.replace(/\s/g, '')}`} onClick={() => onTouch?.('call')} />}>
          <Phone />
        </Button>
      )}
      {phone && (
        <Button variant="outline" size={s} className={cn(cls, 'text-success')} aria-label="WhatsApp" render={<a href={whatsappLink(phone, whatsappText ?? '')} target="_blank" rel="noreferrer" onClick={() => onTouch?.('whatsapp')} />}>
          <MessageCircle />
        </Button>
      )}
      {email && (
        <Button variant="outline" size={s} className={cls} aria-label="Email" render={<a href={`mailto:${email}`} onClick={() => onTouch?.('email')} />}>
          <Mail />
        </Button>
      )}
    </div>
  )
}

export function NativeSelect({ className, children, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={cn(
        'h-8 rounded-lg border border-input bg-transparent px-2.5 pr-7 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30 max-md:h-10',
        'appearance-none bg-[url("data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A//www.w3.org/2000/svg%22%20width%3D%2212%22%20height%3D%2212%22%20viewBox%3D%220%200%2024%2024%22%20fill%3D%22none%22%20stroke%3D%22%23888%22%20stroke-width%3D%222%22%3E%3Cpath%20d%3D%22m6%209%206%206%206-6%22/%3E%3C/svg%3E")] bg-[length:12px] bg-[right_0.5rem_center] bg-no-repeat',
        className,
      )}
      {...props}
    >
      {children}
    </select>
  )
}

export function ProgressRing({ value, label, sub, size = 112 }: { value: number; label: string; sub?: string; size?: number }) {
  const r = size / 2 - 9
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <div className="flex items-center gap-4">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}: ${Math.round(value * 100)}%`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--muted)" strokeWidth="9" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--gold)" strokeWidth="9" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
        <text x="50%" y="50%" dominantBaseline="central" textAnchor="middle" className="fill-foreground font-serif text-xl font-semibold">{Math.round(value * 100)}%</text>
      </svg>
      <div>
        <p className="text-sm font-medium">{label}</p>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
      </div>
    </div>
  )
}

export function Section({ title, action, children, className, description }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string; description?: ReactNode }) {
  return (
    <section className={cn('rounded-xl bg-card ring-1 ring-foreground/10', className)}>
      <header className="flex items-center justify-between gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          <h3 className="font-sans text-sm font-semibold tracking-normal">{title}</h3>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        {action}
      </header>
      <div>{children}</div>
    </section>
  )
}

export function EmptyRow({ children }: { children: ReactNode }) {
  return <p className="px-4 py-8 text-center text-sm text-muted-foreground">{children}</p>
}

export function PageHeader({ title, description, children }: { title: string; description?: ReactNode; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1">
        <h2 className="text-2xl tracking-tight text-balance md:text-3xl">{title}</h2>
        {description && <p className="text-sm text-muted-foreground text-pretty">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  )
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">{label}</p>
      <p className="mt-2 font-serif text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
    </div>
  )
}
