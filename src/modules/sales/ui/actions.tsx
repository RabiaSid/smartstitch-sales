'use client'

import { Check, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { ContactButtons } from './bits'
import { useApi, useSales } from './context'

export function TaskCheck({ id, done, label }: { id: string; done: boolean; label: string }) {
  const { call } = useApi()
  const [v, setV] = useState(done)
  return (
    <Checkbox
      checked={v}
      aria-label={`Mark "${label}" ${v ? 'not done' : 'done'}`}
      className="max-md:size-5"
      onCheckedChange={async (c) => {
        setV(Boolean(c))
        const ok = await call(`/tasks/${id}`, { method: 'PATCH', body: { done: Boolean(c) }, success: c ? 'Task done' : undefined })
        if (!ok) setV(!c)
      }}
    />
  )
}

export function AssignToMe({ leadId, size = 'sm' }: { leadId: string; size?: 'sm' | 'default' }) {
  const { call, pending } = useApi()
  const { user } = useSales()
  return (
    <Button size={size} variant="outline" disabled={pending} className="max-md:h-10" onClick={() => call(`/leads/${leadId}`, { method: 'PATCH', body: { assignedTo: user.id }, success: 'Assigned to you' })}>
      <UserPlus />
      Assign to me
    </Button>
  )
}

/** Call / WhatsApp / email that also logs the touch (stops the SLA timer). */
export function LeadContact({ leadId, phone, email, whatsappText, size }: { leadId: string; phone?: string; email?: string; whatsappText?: string; size?: 'sm' | 'lg' }) {
  const { call } = useApi()
  return (
    <ContactButtons
      phone={phone}
      email={email}
      whatsappText={whatsappText}
      size={size}
      onTouch={(kind) => call('/activities', { body: { kind, related: { kind: 'lead', id: leadId }, text: kind === 'call' ? 'Called (click-to-call)' : kind === 'whatsapp' ? 'Opened WhatsApp chat' : 'Opened email' } })}
    />
  )
}

export function MarkRead({ className }: { className?: string }) {
  return <Check className={cn('size-4 text-success', className)} />
}
