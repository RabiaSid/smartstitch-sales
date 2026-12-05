// SmartStitch "editorial" email kit: image-led fashion layouts built from
// email-safe blocks (tables, inline styles, 600px, stacks on mobile).
//
// Variables:
//   {{key}}               must be filled in the campaign (used for images)
//   {{key|Default text}}  optional: the default is used unless you type something
// Per person, automatic: {{contact.firstName}} {{company.name}} {{sender.name}}
//   {{sender.phone}} {{sender.email}} {{unsubscribe_url}}

const C = {
  ink: '#0A1F44', // SmartStitch navy, used as "black"
  gold: '#D4AF37',
  sand: '#E9E4D8', // top bar
  page: '#F3F1EC',
  text: '#2B3445',
  mute: '#6B7280',
  line: '#D9D4C7',
}
const SANS = "'Helvetica Neue',Helvetica,Arial,sans-serif"
const HEAVY = "'Arial Black','Helvetica Neue',Helvetica,Arial,sans-serif"
const SERIF = "Georgia,'Times New Roman',serif"

// ---------- blocks ----------

const row = (inner: string, style = '') => `<tr><td class="px" style="padding:0 40px;${style}">${inner}</td></tr>`
const spacer = (h: number) => `<tr><td style="height:${h}px;line-height:${h}px;font-size:0;">&nbsp;</td></tr>`

export const topBar = (key: string, def: string) =>
  `<tr><td align="center" style="background:${C.sand};padding:9px 16px;font-family:${SANS};font-size:10px;font-weight:bold;letter-spacing:1.6px;text-transform:uppercase;color:${C.ink};">{{${key}|${def}}}</td></tr>`

export const logo = () =>
  `<tr><td align="center" style="padding:26px 40px 22px 40px;"><a href="{{brand.url|https://smartstitch.online}}" style="text-decoration:none;font-family:${HEAVY};font-size:24px;font-weight:900;letter-spacing:-0.3px;color:${C.ink};">SmartStitch<span style="color:${C.gold};">.</span></a></td></tr>`

/** Ruled label under the logo, e.g. "FIT FRIDAY". */
export const ruledLabel = (key: string, def: string) =>
  row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="border-top:2px solid ${C.ink};border-bottom:2px solid ${C.ink};padding:7px 0;font-family:${SANS};font-size:10px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:${C.ink};">{{${key}|${def}}}</td></tr></table>`, 'padding-bottom:16px;')

/**
 * Photo with the headline set on top of it (bottom-left). Uses a CSS background
 * so the text stays live; if images are blocked the navy fallback keeps it readable.
 */
export const heroOverlay = (p: string, kickerDef: string, headlineDef: string) =>
  row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
  <td class="hero" height="440" valign="bottom" background="{{${p}.image_url}}" bgcolor="${C.ink}" style="height:440px;background:${C.ink} url('{{${p}.image_url}}') center / cover no-repeat;padding:0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
      <td style="padding:16px 24px 0 24px;" valign="top" height="40"><span style="font-family:${SANS};font-size:10px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:#FFFFFF;">{{${p}.kicker|${kickerDef}}}</span></td>
    </tr><tr>
      <td valign="bottom" style="padding:220px 24px 26px 24px;background:linear-gradient(180deg,rgba(10,31,68,0) 0%,rgba(10,31,68,0.55) 100%);"><h1 class="hero-h" style="margin:0;font-family:${HEAVY};font-size:40px;line-height:42px;font-weight:900;text-transform:uppercase;letter-spacing:-0.5px;color:#FFFFFF;">{{${p}.headline|${headlineDef}}}</h1></td>
    </tr></table>
  </td></tr></table>`)

/** Plain full-width photo. */
export const image = (key: string, alt = '') =>
  row(`<img src="{{${key}}}" width="520" alt="${alt}" style="display:block;width:100%;max-width:520px;height:auto;border:0;background:${C.ink};color:${C.gold};font-family:${SANS};font-size:14px;text-align:center;">`)

/** Centred serif paragraph, like a magazine standfirst. */
export const lede = (key: string, def: string) =>
  row(`<p style="margin:0;font-family:${SERIF};font-size:16px;line-height:25px;text-align:center;color:${C.text};">{{${key}|${def}}}</p>`, 'padding-top:22px;padding-bottom:18px;')

export const greeting = () => row(`<p style="margin:0;font-family:${SERIF};font-size:16px;line-height:25px;text-align:center;color:${C.text};">Hi {{contact.firstName}},</p>`, 'padding-top:24px;')

/** Square navy button (bulletproof, no images). */
export const button = (key: string, def: string, urlKey = 'cta.url', align: 'center' | 'left' = 'center') =>
  `<table role="presentation" ${align === 'center' ? 'align="center"' : ''} cellpadding="0" cellspacing="0" border="0" style="margin:0 ${align === 'center' ? 'auto' : '0'};"><tr><td bgcolor="${C.ink}" style="background:${C.ink};"><a href="{{${urlKey}|https://smartstitch.online}}" target="_blank" style="display:inline-block;padding:13px 26px;font-family:${SANS};font-size:11px;font-weight:bold;letter-spacing:1.6px;text-transform:uppercase;color:#FFFFFF;text-decoration:none;">{{${key}|${def}}}</a></td></tr></table>`

export const buttonRow = (key: string, def: string, urlKey = 'cta.url') => row(button(key, def, urlKey), 'padding-bottom:8px;')

export const divider = () => row(`<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;"><tr><td width="64" style="width:64px;border-top:2px solid ${C.ink};font-size:0;line-height:0;">&nbsp;</td></tr></table>`, 'padding-top:26px;padding-bottom:30px;')

export const sectionTitle = (key: string, def: string, subKey?: string, subDef?: string) =>
  row(`<h2 style="margin:0;font-family:${SANS};font-size:19px;line-height:23px;font-weight:900;text-transform:uppercase;text-align:center;color:${C.ink};">{{${key}|${def}}}</h2>${subKey ? `<p style="margin:8px auto 0 auto;max-width:400px;font-family:${SANS};font-size:10px;line-height:15px;letter-spacing:0.6px;text-transform:uppercase;text-align:center;color:${C.mute};">{{${subKey}|${subDef}}}</p>` : ''}`, 'padding-bottom:20px;')

/** One product cell: photo, name, one line. */
const cell = (p: string, nameDef: string, descDef: string, pad: string) =>
  `<td class="stack" width="50%" valign="top" style="width:50%;padding:${pad};">
    <a href="{{${p}.url|https://smartstitch.online}}" style="text-decoration:none;"><img src="{{${p}.image_url}}" width="250" alt="{{${p}.name|${nameDef}}}" style="display:block;width:100%;max-width:250px;height:auto;border:0;background:${C.sand};color:${C.ink};font-family:${SANS};font-size:12px;"></a>
    <p style="margin:12px 0 4px 0;font-family:${SANS};font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:${C.ink};">{{${p}.name|${nameDef}}}</p>
    <p style="margin:0;font-family:${SANS};font-size:13px;line-height:19px;color:${C.mute};">{{${p}.desc|${descDef}}}</p>
  </td>`

export interface Product {
  p: string
  name: string
  desc: string
}

/** Two products per row; stacks to one column on phones. */
export const grid = (items: Product[]) => {
  const rows: string[] = []
  for (let i = 0; i < items.length; i += 2) {
    const a = items[i]!
    const b = items[i + 1]
    rows.push(`<tr>${cell(a.p, a.name, a.desc, '0 10px 26px 0')}${b ? cell(b.p, b.name, b.desc, '0 0 26px 10px') : '<td class="stack" width="50%"></td>'}</tr>`)
  }
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows.join('')}</table>`)
}

/** Big product feature: photo, name, copy, button. */
export const feature = (p: string, nameDef: string, descDef: string, ctaDef: string) =>
  [
    image(`${p}.image_url`, `{{${p}.name|${nameDef}}}`),
    row(`<h3 style="margin:0;font-family:${SANS};font-size:17px;font-weight:900;text-transform:uppercase;text-align:center;color:${C.ink};">{{${p}.name|${nameDef}}}</h3><p style="margin:8px auto 18px auto;max-width:420px;font-family:${SERIF};font-size:15px;line-height:23px;text-align:center;color:${C.text};">{{${p}.desc|${descDef}}}</p>${button(`${p}.cta`, ctaDef, `${p}.url`)}`, 'padding-top:20px;padding-bottom:34px;'),
  ].join('\n')

/** Colour block with text on one side, photo on the other ("buy more, save more"). */
export const split = (p: string, headDef: string, textDef: string, ctaDef: string, imageSide: 'left' | 'right' = 'right') => {
  const text = `<td class="stack split-text" width="50%" valign="middle" bgcolor="${C.ink}" style="width:50%;background:${C.ink};padding:28px 24px;">
      <p style="margin:0 0 10px 0;font-family:${HEAVY};font-size:22px;line-height:24px;font-weight:900;text-transform:uppercase;color:#FFFFFF;">{{${p}.headline|${headDef}}}</p>
      <p style="margin:0 0 18px 0;font-family:${SERIF};font-size:14px;line-height:20px;color:#D8DDE8;">{{${p}.text|${textDef}}}</p>
      <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border:1px solid ${C.gold};"><a href="{{${p}.url|https://smartstitch.online}}" style="display:inline-block;padding:10px 18px;font-family:${SANS};font-size:10px;font-weight:bold;letter-spacing:1.5px;text-transform:uppercase;color:${C.gold};text-decoration:none;">{{${p}.cta|${ctaDef}}}</a></td></tr></table>
    </td>`
  const img = `<td class="stack" width="50%" valign="middle" style="width:50%;padding:0;"><img src="{{${p}.image_url}}" width="260" alt="" style="display:block;width:100%;max-width:260px;height:auto;border:0;background:${C.sand};"></td>`
  return row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>${imageSide === 'left' ? img + text : text + img}</tr></table>`, 'padding-bottom:8px;')
}

/** Photo left, text right; good for fabric/GSM comparisons. */
export const sideBySide = (p: string, nameDef: string, descDef: string) =>
  row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-bottom:1px solid ${C.line};"><tr>
    <td class="stack" width="42%" valign="top" style="width:42%;padding:0 18px 22px 0;"><img src="{{${p}.image_url}}" width="210" alt="{{${p}.name|${nameDef}}}" style="display:block;width:100%;max-width:210px;height:auto;border:0;background:${C.sand};"></td>
    <td class="stack" width="58%" valign="middle" style="width:58%;padding:0 0 22px 0;">
      <p style="margin:0 0 4px 0;font-family:${SANS};font-size:10px;font-weight:bold;letter-spacing:1.6px;text-transform:uppercase;color:${C.gold};">{{${p}.tag|${'Fabric'}}}</p>
      <p style="margin:0 0 8px 0;font-family:${SANS};font-size:16px;font-weight:900;text-transform:uppercase;color:${C.ink};">{{${p}.name|${nameDef}}}</p>
      <p style="margin:0;font-family:${SERIF};font-size:14px;line-height:21px;color:${C.text};">{{${p}.desc|${descDef}}}</p>
    </td></tr></table>`, 'padding-bottom:22px;')

/** Numbered process steps (2 per row on desktop). */
export const steps = (items: [string, string][]) =>
  row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${items
    .reduce<string[]>((acc, [title, text], i) => {
      const td = `<td class="stack" width="50%" valign="top" style="width:50%;padding:0 ${i % 2 ? 0 : 12}px 22px ${i % 2 ? 12 : 0}px;">
        <p style="margin:0;font-family:${HEAVY};font-size:28px;line-height:30px;font-weight:900;color:${C.gold};">0${i + 1}</p>
        <p style="margin:6px 0 4px 0;font-family:${SANS};font-size:12px;font-weight:bold;letter-spacing:1px;text-transform:uppercase;color:${C.ink};">{{step${i + 1}.title|${title}}}</p>
        <p style="margin:0;font-family:${SANS};font-size:13px;line-height:19px;color:${C.mute};">{{step${i + 1}.text|${text}}}</p></td>`
      if (i % 2 === 0) acc.push(`<tr>${td}`)
      else acc[acc.length - 1] += `${td}</tr>`
      return acc
    }, [])
    .map((r) => (r.endsWith('</tr>') ? r : `${r}<td></td></tr>`))
    .join('')}</table>`)

export const perks = () =>
  row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-top:1px solid ${C.line};border-bottom:1px solid ${C.line};"><tr>
    ${[['MOQ', '50 pcs per design'], ['Proof', 'Free digital mockup'], ['Samples', 'Credited on bulk']]
      .map(([a, b]) => `<td class="stack" width="33%" align="center" style="width:33%;padding:16px 6px;"><p style="margin:0;font-family:${SANS};font-size:10px;font-weight:bold;letter-spacing:1.6px;text-transform:uppercase;color:${C.gold};">${a}</p><p style="margin:3px 0 0 0;font-family:${SANS};font-size:13px;font-weight:bold;color:${C.ink};">${b}</p></td>`)
      .join('')}
  </tr></table>`, 'padding-top:6px;padding-bottom:30px;')

export const quote = (textDef: string, whoDef: string) =>
  row(`<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="${C.page}" style="background:${C.page};padding:28px 30px;">
    <p style="margin:0;font-family:${SERIF};font-size:19px;line-height:28px;font-style:italic;text-align:center;color:${C.ink};">&ldquo;{{quote.text|${textDef}}}&rdquo;</p>
    <p style="margin:12px 0 0 0;font-family:${SANS};font-size:10px;font-weight:bold;letter-spacing:1.6px;text-transform:uppercase;text-align:center;color:${C.mute};">{{quote.by|${whoDef}}}</p>
  </td></tr></table>`, 'padding-bottom:30px;')

/** Big number box, e.g. slots left or a discount code. */
export const callout = (labelKey: string, labelDef: string, valueKey: string, valueDef: string | null, noteKey: string, noteDef: string) =>
  row(`<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;"><tr><td align="center" style="border:2px solid ${C.ink};padding:18px 40px;">
    <p style="margin:0;font-family:${SANS};font-size:10px;font-weight:bold;letter-spacing:2px;text-transform:uppercase;color:${C.mute};">{{${labelKey}|${labelDef}}}</p>
    <p style="margin:4px 0 0 0;font-family:${HEAVY};font-size:34px;line-height:38px;font-weight:900;letter-spacing:2px;color:${C.ink};">{{${valueKey}${valueDef === null ? '' : `|${valueDef}`}}}</p>
  </td></tr></table><p style="margin:12px 0 0 0;font-family:${SANS};font-size:12px;text-align:center;color:${C.mute};">{{${noteKey}|${noteDef}}}</p>`, 'padding-bottom:26px;')

/** Small story block for newsletters. */
export const story = (p: string, titleDef: string, textDef: string, linkDef: string) =>
  row(`<img src="{{${p}.image_url}}" width="520" alt="" style="display:block;width:100%;max-width:520px;height:auto;border:0;background:${C.sand};">
    <p style="margin:16px 0 6px 0;font-family:${SANS};font-size:15px;font-weight:900;text-transform:uppercase;color:${C.ink};">{{${p}.title|${titleDef}}}</p>
    <p style="margin:0 0 10px 0;font-family:${SERIF};font-size:15px;line-height:23px;color:${C.text};">{{${p}.text|${textDef}}}</p>
    <a href="{{${p}.url|https://smartstitch.online}}" style="font-family:${SANS};font-size:11px;font-weight:bold;letter-spacing:1.4px;text-transform:uppercase;color:${C.ink};">{{${p}.link|${linkDef}}} &rarr;</a>`, 'padding-bottom:34px;')

export const signature = () =>
  row(`<p style="margin:0;font-family:${SERIF};font-size:15px;line-height:23px;text-align:center;color:${C.text};">Reply to this email or WhatsApp {{sender.phone}}.<br><strong style="color:${C.ink};">{{sender.name}}</strong>, SmartStitch</p>`, 'padding-top:6px;padding-bottom:34px;')

export const footer = () =>
  `<tr><td class="px" align="center" bgcolor="${C.ink}" style="background:${C.ink};padding:30px 40px;">
    <p style="margin:0 0 12px 0;font-family:${HEAVY};font-size:18px;font-weight:900;color:#FFFFFF;">SmartStitch<span style="color:${C.gold};">.</span></p>
    <p style="margin:0 0 14px 0;font-family:${SANS};font-size:10px;font-weight:bold;letter-spacing:1.6px;text-transform:uppercase;">
      <a href="{{brand.url|https://smartstitch.online}}" style="color:${C.gold};text-decoration:none;">Website</a>
      <span style="color:#5A6B8C;">&nbsp;&nbsp;|&nbsp;&nbsp;</span>
      <a href="mailto:{{sender.email}}" style="color:${C.gold};text-decoration:none;">Email us</a>
    </p>
    <p style="margin:0;font-family:${SANS};font-size:11px;line-height:17px;color:#AEB7C8;">{{brand.address|SmartStitch, Karachi, Pakistan}}<br>You get these emails because you are in touch with SmartStitch. <a href="{{unsubscribe_url}}" style="color:#AEB7C8;">Unsubscribe</a></p>
  </td></tr>`

/** Page shell with the mobile rules. */
export function page(preheader: string, blocks: string[]) {
  return `<!DOCTYPE html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light only">
<title>SmartStitch</title>
<style>
  body { margin:0; padding:0; background:${C.page}; }
  img { -ms-interpolation-mode:bicubic; }
  @media (max-width:620px) {
    .container { width:100% !important; }
    .px { padding-left:20px !important; padding-right:20px !important; }
    .stack { display:block !important; width:100% !important; max-width:100% !important; padding-left:0 !important; padding-right:0 !important; }
    .stack img { max-width:100% !important; }
    .split-text { padding:24px !important; }
    .hero { height:380px !important; }
    .hero-h { font-size:32px !important; line-height:34px !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${C.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${preheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${C.page};">
<tr><td align="center" style="padding:20px 10px;">
<table role="presentation" class="container" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background:#FFFFFF;">
${blocks.join('\n')}
</table>
</td></tr>
</table>
</body>
</html>`
}

// ---------- templates ----------

const TOP = 'Free digital proof on every order · MOQ 50 per design'

export const EDITORIAL_TEMPLATES: { id: string; name: string; subject: string; body: string }[] = [
  {
    id: 'tp_e1',
    name: 'Editorial: New collection lookbook',
    subject: '{{subject.line|New season blanks are here}}, {{contact.firstName}}',
    body: page('{{preheader|Heavyweight tees, hoodies and polos, made to order for your brand.}}', [
      topBar('topbar', TOP),
      logo(),
      heroOverlay('hero', 'New season collection', 'Built for your next drop'),
      greeting(),
      lede('intro', 'Our latest blanks are in: heavier fabrics, cleaner fits and colours your customers will actually wear. Every piece is made to order with your label, print or embroidery.'),
      buttonRow('cta.label', 'View the collection'),
      divider(),
      sectionTitle('grid.title', 'The lineup', 'grid.sub', 'Four best sellers, all customisable with your branding'),
      grid([
        { p: 'p1', name: 'Heavyweight tee', desc: '280 GSM combed cotton, boxy fit.' },
        { p: 'p2', name: 'Oversized hoodie', desc: '400 GSM brushed fleece, drop shoulder.' },
        { p: 'p3', name: 'Pima cotton tee', desc: 'Ultra-soft 100% Pima, regular fit.' },
        { p: 'p4', name: 'Classic polo', desc: '220 GSM pique, embroidery ready.' },
      ]),
      buttonRow('cta2.label', 'Get prices for your brand', 'cta2.url'),
      spacer(26),
      perks(),
      signature(),
      footer(),
    ]),
  },
  {
    id: 'tp_e2',
    name: 'Editorial: Product spotlight',
    subject: '{{subject.line|Find a blank that actually fits your brand}}',
    body: page('{{preheader|Our most requested fits, and what each one is best for.}}', [
      topBar('topbar', TOP),
      logo(),
      ruledLabel('label', 'Fit focus'),
      heroOverlay('hero', 'Signature fits', 'Find a blank that actually fits'),
      greeting(),
      lede('intro', 'Fabric is half the story. The fit is what makes your customers come back. Here are the cuts brands order most from us, with the details that matter.'),
      buttonRow('cta.label', 'See all fits'),
      divider(),
      sectionTitle('section.title', 'Our most requested fits', 'section.sub', 'From relaxed streetwear to sharp uniforms, every cut can carry your branding'),
      feature('f1', 'The boxy tee', 'Wide body, dropped shoulder and a cropped length. 260 to 300 GSM. Made for streetwear labels.', 'Get a sample'),
      feature('f2', 'The relaxed hoodie', 'Roomy without being sloppy. Double-lined hood, ribbed cuffs, 380 to 450 GSM fleece.', 'Get a quote'),
      perks(),
      signature(),
      footer(),
    ]),
  },
  {
    id: 'tp_e3',
    name: 'Editorial: Bulk offer (buy more, save more)',
    subject: '{{subject.line|Order more, pay less per piece}}',
    body: page('{{preheader|Tiered pricing for bulk orders this month. Use your code when you reply.}}', [
      topBar('topbar', 'Bulk pricing this month only'),
      spacer(20),
      split('offer', 'Bulk orders: buy more, save more', 'Order 300+ pieces across your designs and get better pricing on every single piece.', 'Claim the offer'),
      logo(),
      heroOverlay('hero', 'Limited offer', 'More pieces, better price'),
      greeting(),
      lede('intro', 'Planning your next drop? Lock in bulk pricing this month. Mix tees, hoodies and polos, as long as each design is at least 50 pieces.'),
      callout('code.label', 'Your code', 'code.value', 'BULK10', 'code.note', 'Mention it when you reply. Valid until the end of the month.'),
      buttonRow('cta.label', 'Get my bulk quote'),
      divider(),
      sectionTitle('grid.title', 'Most ordered in bulk'),
      grid([
        { p: 'p1', name: 'Heavyweight tee', desc: 'Best price from 300 pcs.' },
        { p: 'p2', name: 'Oversized hoodie', desc: 'Best price from 200 pcs.' },
      ]),
      signature(),
      footer(),
    ]),
  },
  {
    id: 'tp_e4',
    name: 'Editorial: Fabric & GSM guide',
    subject: '{{subject.line|Which fabric weight is right for your brand?}}',
    body: page('{{preheader|A quick guide to GSM: what to pick for tees, hoodies and polos.}}', [
      topBar('topbar', TOP),
      logo(),
      ruledLabel('label', 'The fabric guide'),
      row(`<h1 style="margin:0;font-family:${HEAVY};font-size:34px;line-height:36px;font-weight:900;text-transform:uppercase;text-align:center;color:${C.ink};">{{headline|Weight matters}}</h1>`, 'padding-top:8px;'),
      greeting(),
      lede('intro', 'GSM (grams per square metre) tells you how heavy and durable a fabric is. Here is how our customers choose.'),
      spacer(6),
      sideBySide('g1', '180 GSM: light and breathable', 'Great for summer drops, events and giveaways. Soft drape, lower cost per piece.'),
      sideBySide('g2', '260 GSM: premium everyday', 'The sweet spot for streetwear tees. Holds shape, prints beautifully, feels expensive.'),
      sideBySide('g3', '400 GSM: heavyweight fleece', 'For hoodies and sweatshirts that last. Brushed inside, structured outside.'),
      spacer(10),
      buttonRow('cta.label', 'Ask for fabric swatches'),
      spacer(26),
      signature(),
      footer(),
    ]),
  },
  {
    id: 'tp_e5',
    name: 'Editorial: Production slots open',
    subject: '{{subject.line|Production slots are open}} for {{slots.month|next month}}',
    body: page('{{preheader|Book your slot early so your drop ships on time.}}', [
      topBar('topbar', 'Booking now'),
      logo(),
      heroOverlay('hero', 'Production calendar', 'Book your slot before it fills'),
      greeting(),
      lede('intro', 'We have opened next month\'s production calendar. Slots go to confirmed orders first, so book early if you have a drop coming up.'),
      callout('slots.label', 'Slots left', 'slots.left', '8', 'slots.note', 'Book before the 15th to ship on time.'),
      buttonRow('cta.label', 'Reserve a slot'),
      divider(),
      sectionTitle('steps.title', 'From design to delivery'),
      steps([
        ['Send your design', 'Logo, artwork or a reference photo. Any format works.'],
        ['Free digital proof', 'We mock it up on the garment within 48 hours.'],
        ['50% advance', 'Approve the proof and pay the advance to start.'],
        ['Made and shipped', 'Balance before dispatch, tracked delivery to your door.'],
      ]),
      perks(),
      signature(),
      footer(),
    ]),
  },
  {
    id: 'tp_e6',
    name: 'Editorial: Welcome / how we work',
    subject: '{{subject.line|Welcome to SmartStitch}}, {{contact.firstName}}',
    body: page('{{preheader|How we make your apparel, step by step, and what it costs to start.}}', [
      topBar('topbar', TOP),
      logo(),
      heroOverlay('hero', 'Made to order', 'Your brand. Our stitching.'),
      greeting(),
      lede('intro', 'Thanks for reaching out. We make premium tees, hoodies and polos for brands in the US, UK and UAE. Here is how working with us looks.'),
      divider(),
      sectionTitle('steps.title', 'How it works'),
      steps([
        ['Tell us what you need', 'Product, quantity per design and your artwork.'],
        ['Free digital proof', 'See your design on the garment before anything is made.'],
        ['Order a sample', 'Paid, and credited back on your first bulk order.'],
        ['Bulk production', '50% advance to start, balance before dispatch.'],
      ]),
      perks(),
      quote('The hoodies came out heavier and cleaner than our old supplier. Reorder already placed.', 'Streetwear brand, London'),
      buttonRow('cta.label', 'Request a sample'),
      spacer(26),
      signature(),
      footer(),
    ]),
  },
  {
    id: 'tp_e7',
    name: 'Editorial: Sample follow-up',
    subject: '{{subject.line|How did the sample feel}}, {{contact.firstName}}?',
    body: page('{{preheader|Tell us what you think and we will lock in your bulk order.}}', [
      logo(),
      image('sample.image_url', 'Your sample'),
      row(`<h1 style="margin:0;font-family:${HEAVY};font-size:28px;line-height:30px;font-weight:900;text-transform:uppercase;text-align:center;color:${C.ink};">{{headline|Your sample has landed}}</h1>`, 'padding-top:26px;'),
      greeting(),
      lede('intro', 'We hope you love it. If anything should change (fit, colour, print size), tell us now and we will adjust before bulk. The sample cost is credited on your first bulk invoice.'),
      row(`<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;"><tr><td style="padding:0 6px 10px 6px;">${button('cta.label', 'Approve and book bulk')}</td><td style="padding:0 6px 10px 6px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border:2px solid ${C.ink};"><a href="mailto:{{sender.email}}?subject=Sample%20changes" style="display:inline-block;padding:11px 24px;font-family:${SANS};font-size:11px;font-weight:bold;letter-spacing:1.6px;text-transform:uppercase;color:${C.ink};text-decoration:none;">{{cta2.label|Request changes}}</a></td></tr></table></td></tr></table>`),
      spacer(30),
      signature(),
      footer(),
    ]),
  },
  {
    id: 'tp_e8',
    name: 'Editorial: Newsletter (3 stories)',
    subject: '{{subject.line|The Stitch Report}}: {{issue.title|what is new this month}}',
    body: page('{{preheader|New fabrics, a customer story and production dates.}}', [
      topBar('topbar', 'The Stitch Report'),
      logo(),
      ruledLabel('issue.label', 'Monthly update'),
      row(`<h1 style="margin:0;font-family:${HEAVY};font-size:34px;line-height:36px;font-weight:900;text-transform:uppercase;text-align:center;color:${C.ink};">{{issue.title|What is new this month}}</h1>`),
      greeting(),
      lede('intro', 'Three quick things from the SmartStitch floor this month.'),
      spacer(10),
      story('s1', 'New: 450 GSM fleece', 'Our heaviest hoodie fabric yet, in six core colours. Ask for a swatch with your next quote.', 'See the fabric'),
      story('s2', 'Made for: a London streetwear label', 'How we helped a two-person brand go from sample to 600 pieces in five weeks.', 'Read the story'),
      story('s3', 'Production dates', 'Slots for next month are open now. Book early if you have a drop planned.', 'Book a slot'),
      perks(),
      signature(),
      footer(),
    ]),
  },
]
