import { AlertTriangle, Mail, Phone } from 'lucide-react'
import { Suspense } from 'react'
import { SOURCE_LABEL } from '../config'
import { formatDate, formatDateTime, formatMoney, timeAgo } from '../lib/format'
import { fillTemplate } from '../rules/misc'
import { getStore } from '../server/store'
import { getLead, listLeads } from '../server/services/leads'
import { listCompanies } from '../server/services/crm'
import type { SalesUser } from '../types'
import { TaskCheck } from '../ui/actions'
import { EmptyRow, Flag, PageHeader, QuotePill, SamplePill, Section, SlaTimer, StagePill } from '../ui/bits'
import { SLink } from '../ui/context'
import { UseTemplate } from '../ui/misc-ui'
import { listTemplates } from '../server/services/insights'
import { AutoRefresh, EditLeadFields, InlineNote, LeadFilters, LeadHeaderActions, LeadRowActions, MergeButton } from '../ui/leads-ui'

type SP = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

function firstReplyTemplates() {
  const t = getStore().templates
  const wa = t.find((x) => x.key === 'first_reply' && x.channel === 'whatsapp')
  const em = t.find((x) => x.key === 'first_reply' && x.channel === 'email')
  return { whatsapp: wa?.body, emailSubject: em?.subject, emailBody: em?.body }
}

export function LeadsScreen({ user, sp }: { user: SalesUser; sp: SP }) {
  const [minQ, maxQ] = (one(sp.qty) ?? '').split('-')
  const leads = listLeads(user, {
    status: one(sp.status) ?? 'open',
    country: one(sp.country),
    source: one(sp.source),
    assignee: one(sp.assignee),
    minQty: minQ ? Number(minQ) : undefined,
    maxQty: maxQ ? Number(maxQ) : undefined,
    maxAgeHours: one(sp.age) ? Number(one(sp.age)) : undefined,
    q: one(sp.q),
  })
  const fr = firstReplyTemplates()
  return (
    <div>
      <AutoRefresh />
      <PageHeader title="Lead inbox" description={`${leads.length} lead${leads.length === 1 ? '' : 's'} · website leads appear here automatically`} />
      <Suspense>
        <LeadFilters />
      </Suspense>
      <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
        {leads.length === 0 ? (
          <EmptyRow>No leads match these filters.</EmptyRow>
        ) : (
          <>
            {/* Desktop table */}
            <table className="hidden w-full text-sm md:table">
              <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Lead</th>
                  <th className="px-3 py-2.5 font-medium">Need</th>
                  <th className="px-3 py-2.5 font-medium">Source</th>
                  <th className="px-3 py-2.5 font-medium">Status</th>
                  <th className="px-3 py-2.5 font-medium">SLA</th>
                  <th className="px-3 py-2.5 font-medium">Owner</th>
                  <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {leads.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/30" data-lead={l.number}>
                    <td className="px-4 py-3">
                      <SLink href={`/leads/${l.id}`} className="block">
                        <span className="font-medium hover:underline">{l.name}</span>
                        <span className="block text-xs text-muted-foreground">{l.companyName} · <Flag code={l.country} /></span>
                      </SLink>
                    </td>
                    <td className="px-3 py-3"><span className="tabular-nums">{l.quantity}</span> <span className="text-muted-foreground">× {l.product}</span></td>
                    <td className="px-3 py-3 text-muted-foreground">{SOURCE_LABEL[l.source]}<span className="block text-xs">{timeAgo(l.createdAt)}</span></td>
                    <td className="px-3 py-3"><StagePill stage={l.status} /></td>
                    <td className="px-3 py-3"><SlaTimer createdAt={l.createdAt} firstResponseAt={l.firstResponseAt} /></td>
                    <td className="px-3 py-3 text-muted-foreground">{l.assigneeName}</td>
                    <td className="px-4 py-3"><LeadRowActions lead={l} firstReply={fr} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {/* Mobile cards */}
            <ul className="divide-y md:hidden">
              {leads.map((l) => (
                <li key={l.id} className="space-y-2 p-4">
                  <SLink href={`/leads/${l.id}`} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium">{l.name}</p>
                      <p className="text-xs text-muted-foreground">{l.companyName} · <Flag code={l.country} /> · {l.quantity} × {l.product}</p>
                    </div>
                    <SlaTimer createdAt={l.createdAt} firstResponseAt={l.firstResponseAt} />
                  </SLink>
                  <div className="flex items-center justify-between gap-2">
                    <StagePill stage={l.status} />
                    <LeadRowActions lead={l} firstReply={fr} />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}

export function LeadDetailScreen({ user, id, sp }: { user: SalesUser; id: string; sp: SP }) {
  const d = getLead(user, id)
  const l = d.lead
  const companies = listCompanies(user).map((c) => ({ id: c.id, name: c.name }))
  // Put name-matched companies first so linking beats duplicating.
  const matched = companies.filter((c) => d.duplicates.companies.some((m) => m.id === c.id))
  const ordered = [...matched, ...companies.filter((c) => !matched.includes(c))]
  const wa = getStore().templates.find((x) => x.key === 'first_reply' && x.channel === 'whatsapp')
  const waText = wa ? fillTemplate(wa.body, { 'contact.firstName': l.name.split(' ')[0], 'company.name': l.companyName }).text : ''

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <SLink href="/leads" className="text-sm text-muted-foreground hover:text-foreground">← Leads</SLink>
          <span className="text-sm text-muted-foreground">{l.number}</span>
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-2xl tracking-tight md:text-3xl">{l.name}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {l.companyName} · <Flag code={l.country} withName /> · <StagePill stage={l.status} /> <SlaTimer createdAt={l.createdAt} firstResponseAt={l.firstResponseAt} />
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <LeadHeaderActions lead={l} companies={ordered} autoConvert={sp.convert === '1'} firstReplyWa={waText} />
          </div>
        </div>
      </div>

      {(d.duplicates.leads.length > 0 || d.duplicates.companies.length > 0) && (
        <div className="rounded-xl border border-warning/40 bg-warning/10 p-4" role="alert">
          <p className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="size-4 text-warning" />Possible duplicate</p>
          <ul className="mt-2 space-y-1.5 text-sm">
            {d.duplicates.leads.map((x) => (
              <li key={x.id} className="flex flex-wrap items-center gap-2">
                <SLink href={`/leads/${x.id}`} className="font-medium underline-offset-2 hover:underline">{x.number} · {x.name} ({x.companyName})</SLink>
                <span className="text-xs text-muted-foreground">same {x.reasons.join(', ')}</span>
                <StagePill stage={x.status} />
                <MergeButton keepId={l.id} otherId={x.id} otherLabel={x.number} />
              </li>
            ))}
            {d.duplicates.companies.map((c) => (
              <li key={c.id}>Company already exists: <SLink href={`/companies/${c.id}`} className="font-medium underline-offset-2 hover:underline">{c.name}</SLink> (link it when converting)</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-6">
          <Section title="Lead info">
            <dl className="grid grid-cols-[7rem_1fr] gap-x-3 gap-y-2.5 p-4 text-sm">
              <dt className="text-muted-foreground">Email</dt>
              <dd className="truncate">{l.email ? <a className="inline-flex items-center gap-1 hover:underline" href={`mailto:${l.email}`}><Mail className="size-3.5" />{l.email}</a> : '—'}</dd>
              <dt className="text-muted-foreground">Phone</dt>
              <dd>{l.phone ? <a className="inline-flex items-center gap-1 hover:underline" href={`tel:${l.phone.replace(/\s/g, '')}`}><Phone className="size-3.5" />{l.phone}</a> : '—'}</dd>
              <dt className="text-muted-foreground">Product</dt>
              <dd>{l.product}</dd>
              <dt className="text-muted-foreground">Quantity</dt>
              <dd className="tabular-nums">{l.quantity}{l.quantity > 0 && l.quantity < 50 && <span className="ml-2 text-xs text-warning">below bulk MOQ (50/design)</span>}</dd>
              <dt className="text-muted-foreground">Est. value</dt>
              <dd>{formatMoney(l.valueEstimateMinor, 'USD')}</dd>
              <dt className="text-muted-foreground">Source</dt>
              <dd>{SOURCE_LABEL[l.source] ?? l.source}</dd>
              {l.utm?.campaign || l.utm?.source ? (<><dt className="text-muted-foreground">Campaign</dt><dd className="break-words">{[l.utm.source, l.utm.medium, l.utm.campaign].filter(Boolean).join(' / ')}</dd></>) : null}
              <dt className="text-muted-foreground">Arrived</dt>
              <dd>{formatDateTime(l.createdAt)}</dd>
              <dt className="text-muted-foreground">Owner</dt>
              <dd>{l.assigneeName}</dd>
              {l.lostReason && (<><dt className="text-muted-foreground">Lost</dt><dd className="text-destructive">{l.lostReason.replaceAll('_', ' ')}{l.lostNote ? ` · ${l.lostNote}` : ''}</dd></>)}
              {l.companyId && (<><dt className="text-muted-foreground">Company</dt><dd><SLink href={`/companies/${l.companyId}`} className="underline-offset-2 hover:underline">Open company</SLink></dd></>)}
            </dl>
            <div className="border-t px-4 py-3"><EditLeadFields lead={l} /></div>
          </Section>

          {l.message && (
            <Section title={d.website ? 'Original message (website form)' : 'Message'}>
              <p className="whitespace-pre-wrap p-4 text-sm leading-relaxed">{l.message}</p>
            </Section>
          )}

          <Section title="Tasks">
            {d.tasks.length === 0 ? <EmptyRow>No tasks.</EmptyRow> : (
              <ul className="divide-y">
                {d.tasks.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-4 py-2.5">
                    <TaskCheck id={t.id} done={t.done} label={t.title} />
                    <span className={t.done ? 'flex-1 text-sm text-muted-foreground line-through' : 'flex-1 text-sm'}>{t.title}</span>
                    <span className="text-xs text-muted-foreground">{formatDate(t.dueAt, { day: 'numeric', month: 'short' })}</span>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          <Section title="Message templates">
            <UseTemplate templates={listTemplates().filter((t) => ['first_reply', 'quote_follow_up', 'sample_follow_up', 'custom'].includes(t.key) && t.format !== 'html')} ctx={{ leadId: l.id, quoteId: d.quotes[0]?.id, sampleId: d.samples[0]?.id }} phone={l.phone} email={l.email} />
          </Section>

          {(d.quotes.length > 0 || d.samples.length > 0) && (
            <Section title="Quotes and samples">
              <ul className="divide-y">
                {d.quotes.map((q) => (
                  <li key={q.id}><SLink href={`/quotes/${q.id}`} className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-muted/40"><span>{q.number} v{q.version}</span><QuotePill status={q.status} /></SLink></li>
                ))}
                {d.samples.map((x) => (
                  <li key={x.id}><SLink href="/samples" className="flex items-center justify-between px-4 py-2.5 text-sm hover:bg-muted/40"><span>Sample {x.number}</span><SamplePill status={x.status} /></SLink></li>
                ))}
              </ul>
            </Section>
          )}
        </div>

        <Section title="Activity">
          <InlineNote related={{ kind: 'lead', id: l.id }} />
          {d.activities.length === 0 ? <EmptyRow>No activity yet.</EmptyRow> : (
            <ol className="space-y-0 p-4">
              {d.activities.map((a) => (
                <li key={a.id} className="relative border-l pb-4 pl-5 last:pb-0">
                  <span className="absolute -left-[5px] top-1 size-2.5 rounded-full border-2 border-background bg-gold" />
                  <p className="text-sm">{a.text}</p>
                  <p className="text-xs text-muted-foreground">{a.actorName} · {a.kind.replace('_', ' ')} · {formatDateTime(a.createdAt)}</p>
                </li>
              ))}
            </ol>
          )}
        </Section>
      </div>
    </div>
  )
}
