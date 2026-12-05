import { NextResponse, type NextRequest } from 'next/server'
import { verifyUnsubscribeToken } from '@sales/server/mailer'
import { unsubscribe } from '@sales/server/services/marketing'
import { loadStore, persist } from '@sales/server/store'

// Public one-click unsubscribe from campaign emails (link in every email footer
// + List-Unsubscribe header). Signed token, so no login is needed.
function page(title: string, text: string, status = 200) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title></head>
<body style="font-family:system-ui,sans-serif;background:#0a1f44;color:#fff;display:grid;place-items:center;min-height:100vh;margin:0">
<div style="max-width:420px;padding:32px;text-align:center"><p style="color:#d4af37;letter-spacing:.2em;font-size:12px">SMARTSTITCH</p><h1 style="font-size:24px">${title}</h1><p style="opacity:.8">${text}</p></div></body></html>`
  return new NextResponse(html, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
}

async function handle(req: NextRequest) {
  await loadStore()
  const email = verifyUnsubscribeToken(req.nextUrl.searchParams.get('t') ?? '')
  if (!email) return page('Link not valid', 'This unsubscribe link is broken or expired. Reply to the email and we will remove you.', 400)
  unsubscribe(email)
  await persist()
  return page('You are unsubscribed', `${email} will not receive SmartStitch announcements again.`)
}

export const GET = handle
export const POST = handle // one-click unsubscribe (RFC 8058)
