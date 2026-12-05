import { formatDateTime } from '../lib/format'
import { getStore } from '../server/store'
import { seesWholeTeam } from '../server/services/common'
import { audienceOptions, getCampaign, listCampaigns } from '../server/services/marketing'
import type { CampaignRecipient, SalesUser } from '../types'
import { EmptyRow, PageHeader, Pill, Section, Stat } from '../ui/bits'
import { SLink } from '../ui/context'
import { CampaignComposer, DuplicateCampaignButton, HtmlFrame, NewCampaignButton, SuppressionForm } from '../ui/marketing-ui'
import { fillTemplate } from '../rules/misc'

const rank = (t: { name: string; key: string }) => (t.name.startsWith('Editorial') ? 0 : t.key === 'announcement' ? 1 : 2)
const emailTemplates = () => getStore().templates.filter((t) => t.channel === 'email').sort((a, b) => rank(a) - rank(b))

export function MarketingScreen({ user }: { user: SalesUser }) {
  const rows = listCampaigns(user)
  const manager = seesWholeTeam(user)
  const sup = manager ? getStore().suppressions : []
  return (
    <div className="space-y-6">
      <PageHeader title="Campaigns" description="Announcements to your contacts, leads or any list of emails. Each person gets their own personalised email with an unsubscribe link.">
        <NewCampaignButton templates={emailTemplates()} />
      </PageHeader>
      <div className="overflow-x-auto rounded-xl bg-card ring-1 ring-foreground/10">
        {rows.length === 0 ? <EmptyRow>No campaigns yet. Start one with “New campaign”.</EmptyRow> : (
          <table className="w-full min-w-[720px] text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 font-medium">Campaign</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 text-right font-medium">Selected</th>
                <th className="px-3 py-2.5 text-right font-medium">Sent</th>
                <th className="px-3 py-2.5 text-right font-medium">Skipped / failed</th>
                <th className="px-4 py-2.5 font-medium">Updated</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map((c) => (
                <tr key={c.id} className="hover:bg-muted/30">
                  <td className="px-4 py-3"><SLink href={`/marketing/${c.id}`} className="font-medium hover:underline">{c.name}</SLink><span className="block truncate text-xs text-muted-foreground">{c.subject || 'No subject yet'}{manager && ` · ${c.createdBy}`}</span></td>
                  <td className="px-3 py-3"><Pill tone={c.status === 'sent' ? 'success' : c.status === 'sending' ? 'warning' : 'neutral'}>{c.status}</Pill></td>
                  <td className="px-3 py-3 text-right tabular-nums">{c.audienceSize}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{c.stats.sent}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-muted-foreground">{c.stats.skipped} / {c.stats.failed}</td>
                  <td className="px-4 py-3 text-muted-foreground">{formatDateTime(c.sentAt ?? c.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {manager && (
        <Section title={`Do-not-email list (${sup.length})`} description="Unsubscribes land here automatically. These addresses are always skipped.">
          <SuppressionForm />
          {sup.length > 0 && (
            <ul className="divide-y border-t">
              {sup.map((x) => <li key={x.email} className="flex justify-between px-4 py-2 text-sm"><span>{x.email}</span><span className="text-xs text-muted-foreground">{x.reason} · {formatDateTime(x.at)}</span></li>)}
            </ul>
          )}
        </Section>
      )}
    </div>
  )
}

const STATUS: Record<CampaignRecipient['status'], { label: string; tone: 'success' | 'danger' | 'neutral' | 'warning' }> = {
  sent: { label: 'Sent', tone: 'success' },
  failed: { label: 'Failed', tone: 'danger' },
  skipped_unsubscribed: { label: 'Unsubscribed', tone: 'warning' },
  skipped_duplicate: { label: 'Duplicate', tone: 'neutral' },
  skipped_invalid: { label: 'Invalid', tone: 'neutral' },
}

export function CampaignScreen({ user, id }: { user: SalesUser; id: string }) {
  const d = getCampaign(user, id)
  const c = d.campaign
  return (
    <div className="space-y-6">
      <SLink href="/marketing" className="text-sm text-muted-foreground hover:text-foreground">← Campaigns</SLink>
      <PageHeader title={c.name} description={c.status === 'sent' ? `Sent ${formatDateTime(c.sentAt)}` : 'Draft'}>
        {c.status === 'sent' && <DuplicateCampaignButton id={c.id} />}
      </PageHeader>
      {c.status === 'draft' ? (
        <CampaignComposer key={c.id} campaign={c} templates={emailTemplates()} audience={audienceOptions(user)} mailMode={d.mailMode} maxRecipients={d.maxRecipients} />
      ) : (
        <>
          <div className="grid grid-cols-3 gap-3">
            <Stat label="Sent" value={d.summary.stats.sent} />
            <Stat label="Skipped" value={d.summary.stats.skipped} hint="Duplicates and unsubscribes" />
            <Stat label="Failed" value={d.summary.stats.failed} />
          </div>
          <Section title="Email">
            <p className="border-b px-4 py-2 text-sm"><span className="text-muted-foreground">Subject:</span> {c.subject}</p>
            {c.format === 'html' ? (
              <div className="p-3"><HtmlFrame html={fillTemplate(c.body, { ...c.customVars, 'sender.name': user.name, 'sender.phone': user.phone ?? '', 'sender.email': user.email, unsubscribe_url: '#', 'contact.firstName': 'there', 'company.name': 'your brand' }, { html: true }).text} className="h-[36rem]" /></div>
            ) : (
              <pre className="whitespace-pre-wrap px-4 py-3 font-sans text-sm leading-relaxed text-muted-foreground">{c.body}</pre>
            )}
          </Section>
          <Section title={`Recipients (${c.recipients.length})`}>
            <ul className="divide-y">
              {c.recipients.map((r) => (
                <li key={r.email + r.status} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm">
                  <span>{r.name ? `${r.name} · ` : ''}<span className="text-muted-foreground">{r.email}</span> <span className="text-xs text-muted-foreground">({r.source})</span></span>
                  <span className="flex items-center gap-2">{r.error && <span className="text-xs text-destructive">{r.error}</span>}<Pill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Pill></span>
                </li>
              ))}
            </ul>
          </Section>
        </>
      )}
    </div>
  )
}
