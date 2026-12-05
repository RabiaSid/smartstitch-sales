'use client'

import { Lock, Truck, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { SAMPLE_STATUSES } from '../config'
import type { SampleStatus } from '../types'
import { NativeSelect } from './bits'
import { useApi } from './context'
import { F } from './lead-forms'

export function SampleStatusSelect({ id, status }: { id: string; status: SampleStatus }) {
  const { call } = useApi()
  return (
    <NativeSelect aria-label="Sample status" defaultValue={status} onChange={(e) => call(`/samples/${id}`, { method: 'PATCH', body: { status: e.target.value }, success: 'Sample updated' })}>
      {SAMPLE_STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
    </NativeSelect>
  )
}

export function SampleEdit({ id, trackingNumber, feedback }: { id: string; trackingNumber: string; feedback: string }) {
  const { call, pending } = useApi()
  const [open, setOpen] = useState(false)
  const [t, setT] = useState(trackingNumber)
  const [f, setF] = useState(feedback)
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Edit</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Tracking and feedback</DialogTitle></DialogHeader>
          <F label="Tracking number"><Input value={t} onChange={(e) => setT(e.target.value)} placeholder="DHL 1234 5678" /></F>
          <F label="Client feedback"><Textarea rows={4} value={f} onChange={(e) => setF(e.target.value)} /></F>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={pending} onClick={async () => (await call(`/samples/${id}`, { method: 'PATCH', body: { trackingNumber: t, feedback: f }, success: 'Saved' })) && setOpen(false)}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function ProofUpload({ orderId, designId, designName, label = 'Upload proof' }: { orderId: string; designId: string; designName: string; label?: string }) {
  const { call, pending } = useApi()
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml,application/pdf"
        className="sr-only"
        aria-label={`Proof file for ${designName}`}
        onChange={async (e) => {
          const file = e.target.files?.[0]
          if (!file) return
          const form = new FormData()
          form.set('designId', designId)
          form.set('file', file)
          await call(`/orders/${orderId}/proofs`, { form, success: `Proof uploaded for ${designName}` })
          e.target.value = ''
        }}
      />
      <Button size="sm" variant="outline" disabled={pending} onClick={() => ref.current?.click()}><Upload /> {label}</Button>
    </>
  )
}

export function OrderFields({ id, requestedDeliveryDate, shippingAddress, notes }: { id: string; requestedDeliveryDate?: string; shippingAddress: string; notes: string }) {
  const { call, pending } = useApi()
  const [f, setF] = useState({ requestedDeliveryDate: requestedDeliveryDate ?? '', shippingAddress, notes })
  const dirty = f.requestedDeliveryDate !== (requestedDeliveryDate ?? '') || f.shippingAddress !== shippingAddress || f.notes !== notes
  return (
    <form className="grid gap-3 p-4" onSubmit={async (e) => { e.preventDefault(); await call(`/orders/${id}`, { method: 'PATCH', body: f, success: 'Order updated' }) }}>
      <F label="Requested delivery date"><Input type="date" value={f.requestedDeliveryDate} onChange={(e) => setF({ ...f, requestedDeliveryDate: e.target.value })} /></F>
      <F label="Shipping address"><Textarea rows={2} value={f.shippingAddress} onChange={(e) => setF({ ...f, shippingAddress: e.target.value })} /></F>
      <F label="Notes"><Textarea rows={2} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></F>
      <div className="flex justify-end"><Button type="submit" size="sm" disabled={pending || !dirty}>Save</Button></div>
    </form>
  )
}

export function ShipButton({ orderId, balanceConfirmed }: { orderId: string; balanceConfirmed: boolean }) {
  const { call, pending } = useApi()
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ carrier: 'DHL', trackingNumber: '', mode: 'air' })
  if (!balanceConfirmed) {
    return (
      <div className="space-y-1.5">
        <Button disabled className="w-full" data-testid="mark-shipped"><Lock /> Mark as shipped</Button>
        <p className="text-xs text-muted-foreground">Locked until finance confirms the balance payment.</p>
      </div>
    )
  }
  return (
    <>
      <Button className="w-full" onClick={() => setOpen(true)} data-testid="mark-shipped"><Truck /> Mark as shipped</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create shipment</DialogTitle>
            <DialogDescription>Balance is confirmed by finance. The client sees tracking in their dashboard.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <F label="Carrier"><Input value={f.carrier} onChange={(e) => setF({ ...f, carrier: e.target.value })} /></F>
            <F label="Mode"><NativeSelect value={f.mode} onChange={(e) => setF({ ...f, mode: e.target.value })}><option value="air">Air</option><option value="sea">Sea</option></NativeSelect></F>
            <F label="Tracking number" className="col-span-2"><Input required value={f.trackingNumber} onChange={(e) => setF({ ...f, trackingNumber: e.target.value })} /></F>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={pending || !f.trackingNumber.trim()} onClick={async () => (await call(`/orders/${orderId}/shipment`, { body: f, success: 'Marked as shipped' })) && setOpen(false)}>Ship</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
