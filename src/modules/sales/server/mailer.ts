import 'server-only'
import crypto from 'node:crypto'
import { getStore, nowIso, uid } from './store'

/**
 * One place that sends email.
 * - SMTP_HOST set  -> real email through SMTP (Gmail Workspace, Zoho, Resend SMTP, SES...).
 * - otherwise      -> mock mode: the message is written to store.outbox (visible in the app).
 */
export interface MailInput {
  to: string
  subject: string
  text: string
  html?: string
  replyTo?: string
  headers?: Record<string, string>
  sentBy: string | null
  attachments?: string[]
}

let transport: { sendMail: (m: Record<string, unknown>) => Promise<unknown> } | null = null

async function smtp() {
  if (transport) return transport
  const nodemailer = await import('nodemailer')
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    // Port 465 is implicit TLS (e.g. Resend), so secure is on even if SMTP_SECURE isn't set.
    secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  })
  return transport
}

export const mailMode = () => (process.env.SMTP_HOST ? 'smtp' : 'mock') as 'smtp' | 'mock'

export async function sendMail(m: MailInput) {
  if (mailMode() === 'smtp') {
    const t = await smtp()
    await t.sendMail({
      from: process.env.MAIL_FROM || process.env.SMTP_FROM || 'SmartStitch <connect@smartstitch.online>',
      to: m.to,
      subject: m.subject,
      text: m.text,
      html: m.html,
      replyTo: m.replyTo,
      headers: m.headers,
    })
  }
  // Always keep a copy so the app can show what was sent.
  getStore().outbox.unshift({ id: uid('mail'), to: m.to, subject: m.subject, body: m.text, attachments: m.attachments ?? [], sentAt: nowIso(), sentBy: m.sentBy })
}

// ---------- Unsubscribe tokens (signed, no database lookup needed) ----------

function secret() {
  return process.env.JWT_SECRET || 'dev-only-secret-change-me'
}

export function unsubscribeToken(email: string) {
  const e = email.trim().toLowerCase()
  const sig = crypto.createHmac('sha256', secret()).update(e).digest('base64url').slice(0, 22)
  return `${Buffer.from(e).toString('base64url')}.${sig}`
}

export function verifyUnsubscribeToken(token: string): string | null {
  const [b64, sig] = token.split('.')
  if (!b64 || !sig) return null
  const email = Buffer.from(b64, 'base64url').toString('utf8')
  const expected = unsubscribeToken(email).split('.')[1]!
  if (sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null
  return email
}

export function unsubscribeUrl(email: string) {
  const base = process.env.APP_URL || 'https://sales.smartstitch.online'
  return `${base}/api/unsubscribe?t=${unsubscribeToken(email)}`
}
