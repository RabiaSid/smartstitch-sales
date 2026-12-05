import { Suspense } from 'react'
import { TASK_TYPE_LABEL } from '../config'
import { formatDate, timeAgo } from '../lib/format'
import { listTasks } from '../server/services/tasks'
import { getStore } from '../server/store'
import type { SalesUser } from '../types'
import { TaskCheck } from '../ui/actions'
import { EmptyRow, PageHeader, Pill } from '../ui/bits'
import { SLink } from '../ui/context'
import { UrlTabs } from '../ui/filters'
import { NewTaskButton } from '../ui/misc-ui'
import { cn } from '@/lib/utils'

type SP = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

const dayKey = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' })

export function TasksScreen({ user, sp }: { user: SalesUser; sp: SP }) {
  const view = one(sp.view) ?? 'list'
  const status = (one(sp.status) ?? 'open') as 'open' | 'done' | 'all'
  const manager = user.role === 'admin' || user.isSalesManager
  const scope = manager && one(sp.scope) === 'team' ? 'team' : 'mine'
  const tasks = listTasks(user, { scope, status: view === 'calendar' ? 'all' : status })
  const todayKey = dayKey(new Date().toISOString())

  const groups = [
    { label: 'Overdue', items: tasks.filter((t) => !t.done && dayKey(t.dueAt) < todayKey) },
    { label: 'Today', items: tasks.filter((t) => dayKey(t.dueAt) === todayKey) },
    { label: 'Upcoming', items: tasks.filter((t) => dayKey(t.dueAt) > todayKey) },
    { label: 'Done earlier', items: tasks.filter((t) => t.done && dayKey(t.dueAt) < todayKey) },
  ].filter((g) => g.items.length)

  // Month calendar
  const ref = one(sp.month) ? new Date(`${one(sp.month)}-01T00:00:00`) : new Date()
  const first = new Date(ref.getFullYear(), ref.getMonth(), 1)
  const startPad = (first.getDay() + 6) % 7
  const days = new Date(ref.getFullYear(), ref.getMonth() + 1, 0).getDate()
  const cells = Array.from({ length: Math.ceil((startPad + days) / 7) * 7 }, (_, i) => {
    const d = i - startPad + 1
    if (d < 1 || d > days) return null
    const key = `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    return { d, key, items: tasks.filter((t) => dayKey(t.dueAt) === key) }
  })
  const monthParam = (delta: number) => {
    const m = new Date(ref.getFullYear(), ref.getMonth() + delta, 1)
    return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`
  }

  return (
    <div>
      <PageHeader title="Tasks and reminders" description={`Morning reminder email at ${getStore().settings.reminderTime} ${getStore().settings.reminderTimezone}. Auto tasks: quote follow-up (3 days), chase proof (2 days), check payment (advance invoice 3 days old).`}>
        <NewTaskButton />
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Suspense>
          <UrlTabs param="view" fallback="list" options={[{ value: 'list', label: 'List' }, { value: 'calendar', label: 'Calendar' }]} />
          {view === 'list' && <UrlTabs param="status" fallback="open" options={[{ value: 'open', label: 'Open' }, { value: 'done', label: 'Done' }, { value: 'all', label: 'All' }]} />}
          {manager && <UrlTabs param="scope" fallback="mine" options={[{ value: 'mine', label: 'Mine' }, { value: 'team', label: 'Team' }]} />}
        </Suspense>
      </div>

      {view === 'calendar' ? (
        <div className="rounded-xl bg-card ring-1 ring-foreground/10">
          <div className="flex items-center justify-between border-b px-4 py-3">
            <SLink href={`/tasks?view=calendar&month=${monthParam(-1)}${scope === 'team' ? '&scope=team' : ''}`} className="text-sm text-muted-foreground hover:text-foreground">← Prev</SLink>
            <h3 className="font-sans text-sm font-semibold">{first.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h3>
            <SLink href={`/tasks?view=calendar&month=${monthParam(1)}${scope === 'team' ? '&scope=team' : ''}`} className="text-sm text-muted-foreground hover:text-foreground">Next →</SLink>
          </div>
          <div className="grid grid-cols-7 border-b text-center text-xs text-muted-foreground">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <div key={d} className="py-2">{d}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((c, i) => (
              <div key={i} className={cn('min-h-20 border-b border-r p-1.5 text-xs md:min-h-28', !c && 'bg-muted/30', c?.key === todayKey && 'bg-gold-muted/60')}>
                {c && (
                  <>
                    <p className={cn('mb-1 font-medium', c.key === todayKey && 'text-gold')}>{c.d}</p>
                    <ul className="space-y-1">
                      {c.items.slice(0, 3).map((t) => (
                        <li key={t.id} className={cn('truncate rounded bg-muted px-1 py-0.5', t.done && 'line-through opacity-60', !t.done && c.key < todayKey && 'bg-destructive/10 text-destructive')} title={t.title}>{t.title}</li>
                      ))}
                      {c.items.length > 3 && <li className="text-muted-foreground">+{c.items.length - 3} more</li>}
                    </ul>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : groups.length === 0 ? (
        <div className="rounded-xl bg-card ring-1 ring-foreground/10"><EmptyRow>No tasks.</EmptyRow></div>
      ) : (
        <div className="space-y-6">
          {groups.map((g) => (
            <section key={g.label}>
              <h3 className={cn('mb-2 font-sans text-xs font-semibold uppercase tracking-wider', g.label === 'Overdue' ? 'text-destructive' : 'text-muted-foreground')}>{g.label} · {g.items.length}</h3>
              <ul className="divide-y rounded-xl bg-card ring-1 ring-foreground/10">
                {g.items.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-3">
                    <TaskCheck id={t.id} done={t.done} label={t.title} />
                    <div className="min-w-0 flex-1">
                      <p className={cn('text-sm', t.done && 'text-muted-foreground line-through')}>{t.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {TASK_TYPE_LABEL[t.type]}
                        {t.relatedInfo && <> · <SLink href={t.relatedInfo.href} className="hover:underline">{t.relatedInfo.label}</SLink></>}
                        {scope === 'team' && ` · ${t.assigneeName}`}
                      </p>
                    </div>
                    {t.autoKey && <Pill tone="neutral" dot={false}>auto</Pill>}
                    <span className="w-24 text-right text-xs text-muted-foreground">{g.label === 'Upcoming' ? formatDate(t.dueAt, { weekday: 'short', day: 'numeric', month: 'short' }) : timeAgo(t.dueAt)}</span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
