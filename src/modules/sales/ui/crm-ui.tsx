'use client'

import { useRouter } from 'next/navigation'
import { FilePlus2, Plus, UserPlus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { COUNTRIES, CURRENCIES } from '../config'
import { NativeSelect } from './bits'
import { useApi, useHref } from './context'
import { F } from './lead-forms'

export function NewCompanyButton() {
  const { call, pending } = useApi()
  const router = useRouter()
  const href = useHref()
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ name: '', country: 'US', website: '', address: '' })
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus /> New company</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New company</DialogTitle></DialogHeader>
          <form id="co" className="grid gap-3" onSubmit={async (e) => {
            e.preventDefault()
            const c = await call<{ id: string }>('/companies', { body: f, success: 'Company created', refresh: false })
            if (c) router.push(href(`/companies/${c.id}`))
          }}>
            <F label="Name *"><Input required autoFocus value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></F>
            <F label="Country"><NativeSelect value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })}>{COUNTRIES.map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}</NativeSelect></F>
            <F label="Website"><Input value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} /></F>
            <F label="Shipping address"><Input value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></F>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" form="co" disabled={pending}>Create</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function AddContactButton({ companyId }: { companyId: string }) {
  const { call, pending } = useApi()
  const [open, setOpen] = useState(false)
  const [f, setF] = useState({ firstName: '', lastName: '', email: '', phone: '', title: '' })
  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)}><UserPlus /> Add</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add contact</DialogTitle></DialogHeader>
          <form id="ct" className="grid grid-cols-2 gap-3" onSubmit={async (e) => {
            e.preventDefault()
            if (await call(`/companies/${companyId}/contacts`, { body: f, success: 'Contact added' })) {
              setOpen(false)
              setF({ firstName: '', lastName: '', email: '', phone: '', title: '' })
            }
          }}>
            <F label="First name *"><Input required autoFocus value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} /></F>
            <F label="Last name"><Input value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} /></F>
            <F label="Email"><Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></F>
            <F label="Phone"><Input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></F>
            <F label="Title" className="col-span-2"><Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></F>
          </form>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" form="ct" disabled={pending}>Add</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export function NewQuoteButton({ companyId, contacts, defaultCurrency }: { companyId: string; contacts: { id: string; firstName: string; lastName: string }[]; defaultCurrency: string }) {
  const { call, pending } = useApi()
  const router = useRouter()
  const href = useHref()
  const [open, setOpen] = useState(false)
  const [contactId, setContactId] = useState(contacts[0]?.id ?? '')
  const [currency, setCurrency] = useState(defaultCurrency)
  return (
    <>
      <Button onClick={() => setOpen(true)} disabled={!contacts.length} title={contacts.length ? undefined : 'Add a contact first'}><FilePlus2 /> New quote</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>New quote</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <F label="Contact"><NativeSelect value={contactId} onChange={(e) => setContactId(e.target.value)}>{contacts.map((c) => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}</option>)}</NativeSelect></F>
            <F label="Currency"><NativeSelect value={currency} onChange={(e) => setCurrency(e.target.value)}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</NativeSelect></F>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button disabled={pending} onClick={async () => {
              const q = await call<{ id: string }>('/quotes', { body: { companyId, contactId, currency, lines: [] }, refresh: false })
              if (q) router.push(href(`/quotes/${q.id}`))
            }}>Create draft</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
