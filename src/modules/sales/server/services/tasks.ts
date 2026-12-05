import 'server-only'
import { TASK_TYPES } from '../../config'
import { addDays } from '../../rules/quote'
import type { RelatedRef, SalesUser, Task, TaskType } from '../../types'
import { HttpError } from '../auth'
import { getStore, nowIso, uid } from '../store'
import { notify, paymentStatus, str, userName } from './common'

/** Creates an auto task once per key (idempotent). */
export function ensureAutoTask(key: string, t: Omit<Task, 'id' | 'done' | 'createdAt' | 'autoKey'>) {
  const s = getStore()
  if (s.tasks.some((x) => x.autoKey === key)) return
  s.tasks.push({ ...t, id: uid('tsk'), done: false, createdAt: nowIso(), autoKey: key })
}

/**
 * Auto tasks that depend on time passing (spec 4.7):
 *  - "Check payment" when an advance invoice is 3 days old and still unpaid.
 *  - "Chase proof" 2 days after a proof is sent (created at upload time).
 * Plus "task due" notifications. Called on Today/tasks loads and by cron.
 */
export function sweepAutoTasks() {
  const s = getStore()
  const now = Date.now()
  for (const o of s.orders) {
    const adv = s.invoices.find((i) => i.orderId === o.id && i.kind === 'advance')
    if (adv && adv.status === 'issued' && now - Date.parse(adv.issuedAt) >= 3 * 86_400_000) {
      ensureAutoTask(`check_payment:${adv.id}`, {
        title: `Check advance payment for ${o.number}`,
        type: 'chase_payment',
        dueAt: addDays(adv.issuedAt, 3),
        assignedTo: o.ownerSalesId,
        related: { kind: 'order', id: o.id },
      })
    }
  }
  const endOfDay = new Date()
  endOfDay.setHours(23, 59, 59, 999)
  for (const t of s.tasks) {
    if (!t.done && Date.parse(t.dueAt) <= endOfDay.getTime()) {
      notify([t.assignedTo], 'task', `Task due: ${t.title}`, '/tasks', `task_due:${t.id}`)
    }
  }
  void paymentStatus
}

export function relatedLabel(r?: RelatedRef) {
  if (!r) return null
  const s = getStore()
  switch (r.kind) {
    case 'lead': {
      const l = s.leads.find((x) => x.id === r.id)
      return l ? { label: `${l.number} · ${l.companyName}`, href: `/leads/${l.id}` } : null
    }
    case 'company': {
      const c = s.companies.find((x) => x.id === r.id)
      return c ? { label: c.name, href: `/companies/${c.id}` } : null
    }
    case 'quote': {
      const q = s.quotes.find((x) => x.id === r.id)
      return q ? { label: `${q.number} v${q.version}`, href: `/quotes/${q.id}` } : null
    }
    case 'order': {
      const o = s.orders.find((x) => x.id === r.id)
      return o ? { label: o.number, href: `/orders/${o.id}` } : null
    }
    case 'sample': {
      const x = s.samples.find((y) => y.id === r.id)
      return x ? { label: x.number, href: `/samples` } : null
    }
  }
}

export function listTasks(user: SalesUser, f: { scope?: 'mine' | 'team'; status?: 'open' | 'done' | 'all'; relatedId?: string } = {}) {
  sweepAutoTasks()
  const s = getStore()
  const team = f.scope === 'team' && (user.role === 'admin' || user.isSalesManager)
  return s.tasks
    .filter((t) => (team ? true : t.assignedTo === user.id))
    .filter((t) => (f.status === 'done' ? t.done : f.status === 'all' ? true : !t.done))
    .filter((t) => !f.relatedId || t.related?.id === f.relatedId)
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt))
    .map((t) => ({ ...t, assigneeName: userName(t.assignedTo), relatedInfo: relatedLabel(t.related) }))
}

function canTouch(user: SalesUser, t: Task) {
  return t.assignedTo === user.id || user.role === 'admin' || user.isSalesManager
}

export function createTask(user: SalesUser, body: Record<string, unknown>) {
  const title = str(body.title, 200)
  if (!title) throw new HttpError(400, 'Title is required')
  const dueAt = str(body.dueAt, 40)
  if (!dueAt || Number.isNaN(Date.parse(dueAt))) throw new HttpError(400, 'Due date is required')
  const type = (TASK_TYPES.some((x) => x.id === body.type) ? body.type : 'other') as TaskType
  const assignedTo = str(body.assignedTo, 40) || user.id
  if (assignedTo !== user.id && !(user.role === 'admin' || user.isSalesManager)) throw new HttpError(403, 'Only managers can assign tasks to others')
  const rel = body.related as RelatedRef | undefined
  const t: Task = {
    id: uid('tsk'),
    title,
    type,
    dueAt: new Date(dueAt).toISOString(),
    done: false,
    assignedTo,
    related: rel && ['lead', 'company', 'quote', 'order', 'sample'].includes(rel.kind) ? { kind: rel.kind, id: str(rel.id, 40) } : undefined,
    notes: str(body.notes, 1000),
    createdAt: nowIso(),
  }
  getStore().tasks.push(t)
  return t
}

export function patchTask(user: SalesUser, id: string, body: Record<string, unknown>) {
  const t = getStore().tasks.find((x) => x.id === id)
  if (!t || !canTouch(user, t)) throw new HttpError(404, 'Task not found')
  if ('done' in body) {
    t.done = Boolean(body.done)
    t.doneAt = t.done ? nowIso() : undefined
  }
  if ('title' in body) t.title = str(body.title, 200) || t.title
  if ('dueAt' in body && !Number.isNaN(Date.parse(str(body.dueAt)))) t.dueAt = new Date(str(body.dueAt)).toISOString()
  if ('notes' in body) t.notes = str(body.notes, 1000)
  return t
}
