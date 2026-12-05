// Branded HTML email templates (SmartStitch navy + gold).
// Email-safe: tables, inline styles, 600px, web-safe fonts, bulletproof button,
// mobile stacking via one media query. {{variables}} are filled per recipient.
//
// Per-person (automatic): {{contact.firstName}} {{contact.name}} {{company.name}}
//                         {{sender.name}} {{sender.phone}} {{unsubscribe_url}}
// Everything else (e.g. {{offer.code}}) is a campaign field you fill once.

const NAVY = '#0A1F44'
const GOLD = '#D4AF37'
const INK = '#33415C'
const PAPER = '#F4F1EA'

interface Block {
  preheader: string
  hero?: string
  body: string
}

/** Shared shell: header, content, signature, footer with unsubscribe. */
export function layout({ preheader, hero = '', body }: Block) {
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<title>SmartStitch</title>
<style>
  body { margin:0; padding:0; background:${PAPER}; }
  a { color:${NAVY}; }
  @media (max-width:620px) {
    .container { width:100% !important; }
    .px { padding-left:24px !important; padding-right:24px !important; }
    .stack { display:block !important; width:100% !important; padding:0 0 16px 0 !important; }
    .h1 { font-size:26px !important; line-height:32px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${PAPER};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${PAPER};">
<tr><td align="center" style="padding:24px 12px;">
  <table role="presentation" class="container" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background:#FFFFFF;border-radius:14px;overflow:hidden;">
    <!-- Header -->
    <tr><td class="px" style="background:${NAVY};padding:28px 40px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
        <td style="font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:bold;color:#FFFFFF;letter-spacing:0.3px;">SmartStitch</td>
        <td align="right" style="font-family:Arial,Helvetica,sans-serif;font-size:10px;font-weight:bold;letter-spacing:2.5px;color:${GOLD};text-transform:uppercase;">Premium apparel<br>manufacturing</td>
      </tr></table>
    </td></tr>
    <tr><td style="height:4px;line-height:4px;font-size:0;background:${GOLD};">&nbsp;</td></tr>
${hero}
    <!-- Body -->
    <tr><td class="px" style="padding:36px 40px 8px 40px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:24px;color:${INK};">
${body}
    </td></tr>
    <!-- Signature -->
    <tr><td class="px" style="padding:8px 40px 32px 40px;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;color:${INK};">
      <p style="margin:0;">Best regards,</p>
      <p style="margin:0;font-weight:bold;color:${NAVY};">{{sender.name}}</p>
      <p style="margin:0;color:#6B7280;">SmartStitch &middot; {{sender.phone}}</p>
    </td></tr>
    <!-- Footer -->
    <tr><td class="px" style="background:${NAVY};padding:22px 40px;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;color:#AEB7C8;">
      <p style="margin:0 0 6px 0;"><a href="https://smartstitch.online" style="color:${GOLD};text-decoration:none;font-weight:bold;">smartstitch.online</a> &middot; Karachi, Pakistan</p>
      <p style="margin:0;">You are receiving this because you are in touch with SmartStitch. <a href="{{unsubscribe_url}}" style="color:#AEB7C8;text-decoration:underline;">Unsubscribe</a></p>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`
}

const h1 = (t: string) => `      <h1 class="h1" style="margin:0 0 16px 0;font-family:Georgia,'Times New Roman',serif;font-size:30px;line-height:38px;color:${NAVY};font-weight:bold;">${t}</h1>`
const p = (t: string) => `      <p style="margin:0 0 16px 0;">${t}</p>`

/** Bulletproof button (works in Outlook without images). */
const button = (url: string, label: string) => `      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px 0;"><tr>
        <td align="center" bgcolor="${GOLD}" style="border-radius:8px;">
          <a href="${url}" target="_blank" style="display:inline-block;padding:14px 28px;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;color:${NAVY};text-decoration:none;border-radius:8px;">${label}</a>
        </td>
      </tr></table>`

const perks = `      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px 0;border-top:1px solid #ECE7DA;border-bottom:1px solid #ECE7DA;"><tr>
        <td class="stack" width="33%" valign="top" style="padding:16px 8px 16px 0;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:${INK};"><strong style="color:${NAVY};font-size:15px;">50 pcs</strong><br>MOQ per design</td>
        <td class="stack" width="33%" valign="top" style="padding:16px 8px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:${INK};"><strong style="color:${NAVY};font-size:15px;">Free proof</strong><br>Digital mockup before production</td>
        <td class="stack" width="33%" valign="top" style="padding:16px 0 16px 8px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;color:${INK};"><strong style="color:${NAVY};font-size:15px;">Samples</strong><br>Adjusted on your first bulk order</td>
      </tr></table>`

const heroImage = (src: string, alt: string) => `    <tr><td style="padding:0;"><img src="${src}" width="600" alt="${alt}" style="display:block;width:100%;max-width:600px;height:auto;border:0;background:${NAVY};color:${GOLD};font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:28px;text-align:center;"></td></tr>`

export const HTML_TEMPLATES: { id: string; name: string; subject: string; body: string }[] = [
  {
    id: 'tp_h1',
    name: 'HTML: New collection launch',
    subject: '{{announcement.title}} is here, {{contact.firstName}}',
    body: layout({
      preheader: '{{announcement.title}}: made to order for {{company.name}}',
      hero: heroImage('{{hero.image_url}}', '{{announcement.title}}'),
      body: [
        `      <p style="margin:0 0 6px 0;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:${GOLD};">New collection</p>`,
        h1('{{announcement.title}}'),
        p('Hi {{contact.firstName}},'),
        p('{{announcement.details}}'),
        perks,
        button('{{cta.url}}', '{{cta.label}}'),
        p('Reply to this email with your quantities and I will send prices for {{company.name}} the same day.'),
      ].join('\n'),
    }),
  },
  {
    id: 'tp_h2',
    name: 'HTML: Production slots open',
    subject: 'Production slots open for {{slots.month}}',
    body: layout({
      preheader: 'Only {{slots.left}} slots left. Book by {{slots.deadline}}.',
      body: [
        h1('Production slots for {{slots.month}}'),
        p('Hi {{contact.firstName}},'),
        p('We have opened production for <strong>{{slots.month}}</strong>. Book before <strong>{{slots.deadline}}</strong> so your order ships on time for your next drop.'),
        `      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 24px 0;"><tr>
        <td style="background:${PAPER};border-left:4px solid ${GOLD};border-radius:6px;padding:18px 20px;font-family:Arial,Helvetica,sans-serif;">
          <p style="margin:0;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;color:#6B7280;">Slots left</p>
          <p style="margin:2px 0 0 0;font-family:Georgia,'Times New Roman',serif;font-size:34px;line-height:40px;font-weight:bold;color:${NAVY};">{{slots.left}}</p>
        </td>
      </tr></table>`,
        perks,
        button('{{cta.url}}', 'Reserve a slot for {{company.name}}'),
      ].join('\n'),
    }),
  },
  {
    id: 'tp_h3',
    name: 'HTML: Special offer',
    subject: '{{offer.title}} for {{company.name}}',
    body: layout({
      preheader: '{{offer.title}}. Use code {{offer.code}} before {{offer.expires}}.',
      body: [
        h1('{{offer.title}}'),
        p('Hi {{contact.firstName}},'),
        p('{{offer.details}}'),
        `      <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:8px auto 8px auto;"><tr>
        <td align="center" style="border:2px dashed ${GOLD};border-radius:10px;padding:16px 32px;font-family:Arial,Helvetica,sans-serif;">
          <p style="margin:0;font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#6B7280;">Your code</p>
          <p style="margin:4px 0 0 0;font-family:'Courier New',Courier,monospace;font-size:26px;font-weight:bold;letter-spacing:3px;color:${NAVY};">{{offer.code}}</p>
        </td>
      </tr></table>`,
        `      <p style="margin:0 0 24px 0;text-align:center;font-size:13px;color:#6B7280;">Valid until {{offer.expires}}. Mention the code when you reply or order.</p>`,
        `      <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0"><tr><td>\n${button('{{cta.url}}', 'Get my quote')}\n      </td></tr></table>`,
      ].join('\n'),
    }),
  },
  {
    id: 'tp_h4',
    name: 'HTML: Simple update',
    subject: '{{announcement.title}}',
    body: layout({
      preheader: '{{announcement.title}}',
      body: [
        h1('{{announcement.title}}'),
        p('Hi {{contact.firstName}},'),
        p('{{announcement.details}}'),
        button('{{cta.url}}', '{{cta.label}}'),
      ].join('\n'),
    }),
  },
]
