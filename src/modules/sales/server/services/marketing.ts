import 'server-only'
import { customVariableInfo, customVariables, escapeHtml, fillTemplate, htmlToText, isEmail, normEmail, parseEmailList } from '../../rules/misc'
import type { Campaign, CampaignAudience, CampaignRecipient, RecipientSource, SalesUser } from '../../types'
import { HttpError } from '../auth'
import { mailMode, sendMail, unsubscribeUrl } from '../mailer'
import { getStore, nowIso, uid } from '../store'
import { logActivity, seesWholeTeam, str, userName, visibleFilter } from './common'
import { visibleLeads } from './leads'

/** Hard cap per campaign. Bulk sends beyond this belong in a real ESP (Mailchimp, Brevo...). */
export const MAX_RECIPIENTS = 500

const suppressed = () => new Set(getStore().suppressions.map((x) => x.email))

// ---------- Audience ----------

export interface AudienceRow {
  id: string
  source: Exclude<RecipientSource, 'manual'>
  name: string
  email: string
  companyName: string
  country: string
  stage?: string
  unsubscribed: boolean
}

/** Everyone this user may email: contacts of their companies + their (and unassigned) leads. */
export function audienceOptions(user: SalesUser): AudienceRow[] {
  const s = getStore()
  const sup = suppressed()
  const vis = visibleFilter(user)
  const companies = new Map(s.companies.filter(vis).map((c) => [c.id, c]))
  const contacts: AudienceRow[] = s.contacts
    .filter((c) => companies.has(c.companyId) && isEmail(c.email))
    .map((c) => {
      const co = companies.get(c.companyId)!
      return { id: c.id, source: 'contact', name: `${c.firstName} ${c.lastName}`.trim(), email: normEmail(c.email), companyName: co.name, country: co.country, unsubscribed: sup.has(normEmail(c.email)) }
    })
  const leads: AudienceRow[] = visibleLeads(user)
    .filter((l) => isEmail(l.email))
    .map((l) => ({ id: l.id, source: 'lead', name: l.name, email: normEmail(l.email), companyName: l.companyName, country: l.country, stage: l.status, unsubscribed: sup.has(normEmail(l.email)) }))
  return [...contacts, ...leads]
}

function sanitizeAudience(user: SalesUser, raw: unknown): CampaignAudience {
  const a = (raw ?? {}) as Record<string, unknown>
  const opts = audienceOptions(user)
  const allowed = (src: 'contact' | 'lead') => new Set(opts.filter((o) => o.source === src).map((o) => o.id))
  const contactIds = Array.isArray(a.contactIds) ? (a.contactIds as unknown[]).map(String).filter((id) => allowed('contact').has(id)) : []
  const leadIds = Array.isArray(a.leadIds) ? (a.leadIds as unknown[]).map(String).filter((id) => allowed('lead').has(id)) : []
  let manual: CampaignAudience['manual'] = []
  if (typeof a.manualText === 'string') manual = parseEmailList(a.manualText).valid
  else if (Array.isArray(a.manual)) manual = parseEmailList((a.manual as { email: string; name?: string }[]).map((m) => (m.name ? `${m.name} <${m.email}>` : m.email)).join('\n')).valid
  return { contactIds: [...new Set(contactIds)], leadIds: [...new Set(leadIds)], manual }
}

interface Resolved {
  email: string
  name: string
  source: RecipientSource
  refId?: string
  companyId?: string
  vars: Record<string, string | undefined>
}

/** Expands the audience to unique addresses with per-recipient variables. */
function resolve(user: SalesUser, c: Campaign) {
  const s = getStore()
  const sup = suppressed()
  const seen = new Set<string>()
  const out: Resolved[] = []
  const skipped: CampaignRecipient[] = []
  const base = { 'sender.name': user.name, 'sender.phone': user.phone ?? '', 'sender.email': user.email, ...c.customVars }
  const push = (r: Resolved) => {
    if (seen.has(r.email)) return skipped.push({ email: r.email, name: r.name, source: r.source, refId: r.refId, status: 'skipped_duplicate' })
    seen.add(r.email)
    if (sup.has(r.email)) return skipped.push({ email: r.email, name: r.name, source: r.source, refId: r.refId, status: 'skipped_unsubscribed' })
    out.push(r)
  }
  for (const id of c.audience.contactIds) {
    const ct = s.contacts.find((x) => x.id === id)
    if (!ct) continue
    const co = s.companies.find((x) => x.id === ct.companyId)
    push({ email: normEmail(ct.email), name: `${ct.firstName} ${ct.lastName}`.trim(), source: 'contact', refId: ct.id, companyId: co?.id, vars: { ...base, 'contact.firstName': ct.firstName, 'contact.lastName': ct.lastName, 'contact.name': `${ct.firstName} ${ct.lastName}`.trim(), 'company.name': co?.name } })
  }
  for (const id of c.audience.leadIds) {
    const l = s.leads.find((x) => x.id === id)
    if (!l) continue
    const [first, ...rest] = l.name.split(/\s+/)
    push({ email: normEmail(l.email), name: l.name, source: 'lead', refId: l.id, companyId: l.companyId, vars: { ...base, 'contact.firstName': first, 'contact.lastName': rest.join(' '), 'contact.name': l.name, 'company.name': l.companyName } })
  }
  for (const m of c.audience.manual) {
    const [first, ...rest] = m.name.split(/\s+/)
    // Known address? Use what the CRM knows about them.
    const ct = s.contacts.find((x) => normEmail(x.email) === m.email)
    const co = ct ? s.companies.find((x) => x.id === ct.companyId) : undefined
    push({
      email: m.email,
      name: m.name || (ct ? `${ct.firstName} ${ct.lastName}`.trim() : ''),
      source: 'manual',
      companyId: co?.id,
      vars: { ...base, 'contact.firstName': ct?.firstName ?? (first || undefined), 'contact.lastName': ct?.lastName ?? rest.join(' '), 'contact.name': m.name || undefined, 'company.name': co?.name },
    })
  }
  return { recipients: out, skipped }
}

/** Missing per-recipient values fall back to friendly defaults instead of "[contact.firstName]". */
function render(user: SalesUser, c: Campaign, r: Pick<Resolved, 'email' | 'vars'>) {
  const vars = {
    ...r.vars,
    'contact.firstName': r.vars['contact.firstName'] || 'there',
    'contact.name': r.vars['contact.name'] || 'there',
    'company.name': r.vars['company.name'] || 'your brand',
    'sender.phone': r.vars['sender.phone'] || 'smartstitch.online',
    unsubscribe_url: unsubscribeUrl(r.email),
  }
  const subject = fillTemplate(c.subject, vars)
  if (c.format === 'html') {
    const body = fillTemplate(c.body, vars, { html: true })
    let html = body.text
    // Every bulk email must carry an unsubscribe link, even if the template forgot it.
    if (!c.body.includes('{{unsubscribe_url}}')) {
      const foot = `<p style="font-family:Arial,sans-serif;font-size:12px;color:#888;text-align:center;margin:24px 0;">Don't want these emails? <a href="${escapeHtml(vars.unsubscribe_url)}">Unsubscribe</a></p>`
      html = /<\/body>/i.test(html) ? html.replace(/<\/body>/i, `${foot}</body>`) : html + foot
    }
    return { subject: subject.text, html, text: htmlToText(html), missing: [...new Set([...subject.missing, ...body.missing])] }
  }
  const body = fillTemplate(c.body, vars)
  return { subject: subject.text, html: undefined, text: body.text + footer(user, r.email), missing: [...new Set([...subject.missing, ...body.missing])] }
}

function footer(user: SalesUser, email: string) {
  return `\n\n${user.signature}\n\n—\nYou are receiving this because you are in touch with SmartStitch. Don't want these emails? Unsubscribe: ${unsubscribeUrl(email)}`
}

// ---------- CRUD ----------

function canSee(user: SalesUser, c: Campaign) {
  return c.createdBy === user.id || seesWholeTeam(user)
}

function summary(c: Campaign) {
  const count = (st: CampaignRecipient['status']) => c.recipients.filter((r) => r.status === st).length
  return {
    id: c.id,
    name: c.name,
    subject: c.subject,
    status: c.status,
    createdBy: userName(c.createdBy),
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    sentAt: c.sentAt,
    audienceSize: c.audience.contactIds.length + c.audience.leadIds.length + c.audience.manual.length,
    stats: { sent: count('sent'), failed: count('failed'), skipped: c.recipients.filter((r) => r.status.startsWith('skipped')).length },
  }
}

export function listCampaigns(user: SalesUser) {
  return getStore()
    .campaigns.filter((c) => canSee(user, c))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map(summary)
}

function find(user: SalesUser, id: string) {
  const c = getStore().campaigns.find((x) => x.id === id)
  if (!c || !canSee(user, c)) throw new HttpError(404, 'Campaign not found')
  return c
}

export function getCampaign(user: SalesUser, id: string) {
  const c = find(user, id)
  const { recipients, skipped } = resolve(user, c)
  return {
    campaign: c,
    summary: summary(c),
    resolvedCount: recipients.length,
    skippedPreview: skipped,
    customVariables: customVariableInfo(c.subject, c.body),
    mailMode: mailMode(),
    maxRecipients: MAX_RECIPIENTS,
  }
}

function applyFields(user: SalesUser, c: Campaign, body: Record<string, unknown>) {
  if ('name' in body) c.name = str(body.name, 120) || c.name
  if ('subject' in body) c.subject = str(body.subject, 200)
  if ('body' in body) c.body = str(body.body, 100000)
  if (body.format === 'html' || body.format === 'text') c.format = body.format
  if ('templateId' in body) c.templateId = str(body.templateId, 40) || undefined
  if (body.customVars && typeof body.customVars === 'object') {
    c.customVars = Object.fromEntries(Object.entries(body.customVars as Record<string, unknown>).slice(0, 30).map(([k, v]) => [k.slice(0, 60), str(v, 2000)]))
  }
  if ('audience' in body) c.audience = sanitizeAudience(user, body.audience)
  c.updatedAt = nowIso()
}

export function createCampaign(user: SalesUser, body: Record<string, unknown>) {
  const s = getStore()
  const tpl = body.templateId ? s.templates.find((t) => t.id === body.templateId && t.channel === 'email') : undefined
  const now = nowIso()
  const c: Campaign = {
    id: uid('cmp'),
    name: str(body.name, 120) || tpl?.name || 'Untitled campaign',
    subject: tpl?.subject ?? '',
    format: tpl?.format === 'html' ? 'html' : 'text',
    body: tpl?.body ?? '',
    templateId: tpl?.id,
    customVars: {},
    audience: { contactIds: [], leadIds: [], manual: [] },
    status: 'draft',
    createdBy: user.id,
    createdAt: now,
    updatedAt: now,
    recipients: [],
  }
  applyFields(user, c, { ...body, templateId: tpl?.id })
  s.campaigns.unshift(c)
  return c
}

export function patchCampaign(user: SalesUser, id: string, body: Record<string, unknown>) {
  const c = find(user, id)
  if (c.status !== 'draft') throw new HttpError(409, 'This campaign was already sent. Duplicate it to send again.')
  applyFields(user, c, body)
  return getCampaign(user, id)
}

export function duplicateCampaign(user: SalesUser, id: string) {
  const src = find(user, id)
  const now = nowIso()
  const c: Campaign = { ...structuredClone(src), format: src.format ?? 'text', id: uid('cmp'), name: `${src.name} (copy)`, status: 'draft', createdBy: user.id, createdAt: now, updatedAt: now, sentAt: undefined, recipients: [] }
  getStore().campaigns.unshift(c)
  return c
}

export function deleteCampaign(user: SalesUser, id: string) {
  const c = find(user, id)
  if (c.status !== 'draft') throw new HttpError(409, 'Sent campaigns are kept as a record')
  const s = getStore()
  s.campaigns = s.campaigns.filter((x) => x.id !== c.id)
  return { ok: true }
}

// ---------- Preview / test / send ----------

export function previewCampaign(user: SalesUser, id: string, email?: string) {
  const c = find(user, id)
  const { recipients } = resolve(user, c)
  const r = (email && recipients.find((x) => x.email === email.toLowerCase())) || recipients[0]
  const sample = r ?? { email: 'example@example.com', name: '', source: 'manual' as const, vars: { 'sender.name': user.name, 'sender.phone': user.phone ?? '', 'sender.email': user.email, ...c.customVars } }
  const out = render(user, c, sample)
  return { recipient: r ? { email: r.email, name: r.name, source: r.source } : null, format: c.format, subject: out.subject, body: out.text, html: out.html, missing: out.missing }
}

function checkReady(c: Campaign) {
  if (!c.subject.trim()) throw new HttpError(422, 'Add a subject line')
  if (!c.body.trim()) throw new HttpError(422, 'Write the email body')
  const empty = customVariableInfo(c.subject, c.body).filter((v) => v.def === undefined && !c.customVars[v.key]?.trim())
  if (empty.length) throw new HttpError(422, `Fill in: ${empty.map((v) => `{{${v.key}}}`).join(', ')}`)
}

export async function sendTest(user: SalesUser, id: string) {
  const c = find(user, id)
  checkReady(c)
  const { recipients } = resolve(user, c)
  const sample = recipients[0] ?? { email: user.email, name: user.name, source: 'manual' as const, vars: { 'sender.name': user.name, 'sender.phone': user.phone ?? '', 'sender.email': user.email, ...c.customVars } }
  const out = render(user, c, { ...sample, email: user.email, vars: sample.vars })
  await sendMail({ to: user.email, subject: `[TEST] ${out.subject}`, text: out.text, html: out.html, sentBy: user.id })
  return { to: user.email, previewedAs: sample.email }
}

export async function sendCampaign(user: SalesUser, id: string) {
  const c = find(user, id)
  if (c.status !== 'draft') throw new HttpError(409, 'Already sent')
  checkReady(c)
  const { recipients, skipped } = resolve(user, c)
  if (!recipients.length) throw new HttpError(422, 'No recipients to send to')
  if (recipients.length > MAX_RECIPIENTS) throw new HttpError(422, `Max ${MAX_RECIPIENTS} recipients per campaign. Split the list.`)
  c.status = 'sending'
  c.recipients = [...skipped]
  for (const r of recipients) {
    const out = render(user, c, r)
    try {
      await sendMail({
        to: r.email,
        subject: out.subject,
        text: out.text,
        html: out.html,
        replyTo: user.email,
        headers: { 'List-Unsubscribe': `<${unsubscribeUrl(r.email)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
        sentBy: user.id,
      })
      c.recipients.push({ email: r.email, name: r.name, source: r.source, refId: r.refId, status: 'sent', sentAt: nowIso() })
      if (r.source === 'lead' && r.refId) logActivity(user, 'email', `Campaign "${c.name}" emailed`, { kind: 'lead', id: r.refId }, r.companyId)
      else if (r.companyId) logActivity(user, 'email', `Campaign "${c.name}" emailed to ${r.email}`, { kind: 'company', id: r.companyId }, r.companyId)
      // Gentle pacing on real SMTP so providers don't throttle the domain.
      if (mailMode() === 'smtp') await new Promise((res) => setTimeout(res, 250))
    } catch (e) {
      c.recipients.push({ email: r.email, name: r.name, source: r.source, refId: r.refId, status: 'failed', error: e instanceof Error ? e.message.slice(0, 200) : 'Send failed' })
    }
  }
  c.status = 'sent'
  c.sentAt = nowIso()
  c.updatedAt = c.sentAt
  return summary(c)
}

// ---------- Unsubscribes ----------

export function unsubscribe(email: string) {
  const s = getStore()
  const e = email.trim().toLowerCase()
  if (!s.suppressions.some((x) => x.email === e)) s.suppressions.push({ email: e, reason: 'unsubscribed', at: nowIso() })
}

export function listSuppressions(user: SalesUser) {
  if (!seesWholeTeam(user)) throw new HttpError(403, 'Managers and admin only')
  return getStore().suppressions
}

export function addSuppressions(user: SalesUser, text: string) {
  if (!seesWholeTeam(user)) throw new HttpError(403, 'Managers and admin only')
  const { valid } = parseEmailList(text)
  for (const v of valid) if (!getStore().suppressions.some((x) => x.email === v.email)) getStore().suppressions.push({ email: v.email, reason: 'manual', at: nowIso() })
  return { added: valid.length }
}
