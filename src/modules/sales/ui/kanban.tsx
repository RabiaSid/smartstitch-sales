'use client'

import { CalendarClock, GripVertical } from 'lucide-react'
import { useEffect, useState } from 'react'
import { cn } from '@/lib/utils'
import { LOST_LABEL, STAGES } from '../config'
import { formatDate, formatMoney } from '../lib/format'
import type { LeadStage, LostReason } from '../types'
import { Flag, NativeSelect } from './bits'
import { SLink, useApi } from './context'
import { LostDialog } from './lead-forms'

export interface Card {
  id: string
  number: string
  name: string
  companyName: string
  country: string
  quantity: number
  status: LeadStage
  assigneeName: string
  valueUsdMinor: number
  daysInStage: number
  nextFollowUp: string | null
  lostReason?: LostReason
}

function qtyRange(q: number) {
  if (q < 50) return '< 50'
  if (q < 100) return '50-99'
  if (q < 500) return '100-499'
  return '500+'
}

export function Kanban({ initial }: { initial: Card[] }) {
  const [cards, setCards] = useState(initial)
  const [drag, setDrag] = useState<string | null>(null)
  const [over, setOver] = useState<LeadStage | null>(null)
  const [lostFor, setLostFor] = useState<string | null>(null)
  const { call } = useApi()
  useEffect(() => setCards(initial), [initial])

  const move = async (id: string, stage: LeadStage) => {
    const card = cards.find((c) => c.id === id)
    if (!card || card.status === stage) return
    if (stage === 'lost') {
      setLostFor(id)
      return
    }
    const prev = cards
    setCards((cs) => cs.map((c) => (c.id === id ? { ...c, status: stage, daysInStage: 0 } : c)))
    const ok = await call(`/leads/${id}/stage`, { method: 'PATCH', body: { stage } })
    if (!ok) setCards(prev)
  }

  return (
    <>
      <div className="-mx-3 flex snap-x gap-3 overflow-x-auto px-3 pb-4 md:-mx-6 md:px-6">
        {STAGES.map((st) => {
          const col = cards.filter((c) => c.status === st.id)
          const total = col.reduce((s, c) => s + c.valueUsdMinor, 0)
          return (
            <section
              key={st.id}
              aria-label={st.label}
              onDragOver={(e) => {
                e.preventDefault()
                setOver(st.id)
              }}
              onDragLeave={() => setOver((o) => (o === st.id ? null : o))}
              onDrop={(e) => {
                e.preventDefault()
                setOver(null)
                const id = e.dataTransfer.getData('text/plain') || drag
                if (id) move(id, st.id)
              }}
              className={cn('flex w-72 shrink-0 snap-start flex-col rounded-xl bg-muted/50 ring-1 ring-foreground/5 transition-colors', over === st.id && 'bg-gold-muted ring-gold/50')}
            >
              <header className="flex items-center justify-between px-3 pb-2 pt-3">
                <h3 className="font-sans text-sm font-semibold">{st.label} <span className="font-normal text-muted-foreground">{col.length}</span></h3>
                <span className="text-xs tabular-nums text-muted-foreground">{formatMoney(total, 'USD', { compact: true })}</span>
              </header>
              <div className="flex min-h-24 flex-1 flex-col gap-2 px-2 pb-2">
                {col.map((c) => (
                  <article
                    key={c.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('text/plain', c.id)
                      setDrag(c.id)
                    }}
                    onDragEnd={() => setDrag(null)}
                    className={cn('group rounded-lg bg-card p-3 shadow-xs ring-1 ring-foreground/10 transition', drag === c.id && 'opacity-50')}
                  >
                    <div className="flex items-start gap-1.5">
                      <GripVertical className="mt-0.5 hidden size-4 shrink-0 cursor-grab text-muted-foreground/50 md:block" />
                      <SLink href={`/leads/${c.id}`} className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium hover:underline">{c.companyName}</p>
                        <p className="truncate text-xs text-muted-foreground">{c.name}</p>
                      </SLink>
                      <Flag code={c.country} />
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="rounded bg-muted px-1.5 py-0.5 tabular-nums">{qtyRange(c.quantity)} pcs</span>
                      <span className="font-medium tabular-nums">{formatMoney(c.valueUsdMinor, 'USD', { compact: true })}</span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[0.7rem] text-muted-foreground">
                      <span>{c.daysInStage}d in stage · {c.assigneeName.split(' ')[0]}</span>
                      {c.nextFollowUp && (
                        <span className={cn('inline-flex items-center gap-1', Date.parse(c.nextFollowUp) < Date.now() && 'text-destructive')}>
                          <CalendarClock className="size-3" />
                          {formatDate(c.nextFollowUp, { day: 'numeric', month: 'short' })}
                        </span>
                      )}
                    </div>
                    {c.status === 'lost' && c.lostReason && <p className="mt-1.5 text-[0.7rem] text-destructive">{LOST_LABEL[c.lostReason]}</p>}
                    {/* Touch devices: no drag & drop, so offer a stage picker. */}
                    <NativeSelect aria-label="Move to stage" value={c.status} onChange={(e) => move(c.id, e.target.value as LeadStage)} className="mt-2 h-9 w-full text-xs md:hidden">
                      {STAGES.map((s) => <option key={s.id} value={s.id}>Move to: {s.label}</option>)}
                    </NativeSelect>
                  </article>
                ))}
              </div>
            </section>
          )
        })}
      </div>
      {lostFor && <LostDialog leadId={lostFor} open onOpenChange={(o) => !o && setLostFor(null)} onDone={() => setLostFor(null)} />}
    </>
  )
}
