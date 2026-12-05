import 'server-only'
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib'
import { DECORATION_LABEL, countryName } from '../config'
import { formatMoney } from '../lib/format'
import { lineTotalMinor, quoteTotals } from '../rules/quote'
import type { Quote } from '../types'
import { getStore } from './store'

const NAVY = rgb(10 / 255, 31 / 255, 68 / 255)
const GOLD = rgb(212 / 255, 175 / 255, 55 / 255)
const GREY = rgb(0.42, 0.45, 0.52)

// pdf-lib standard fonts are WinAnsi: replace characters they can't draw.
const safe = (t: string) => t.replace(/[^\x20-\x7E\xA0-\xFF]/g, (c) => ({ '—': '-', '–': '-', '’': "'", '‘': "'", '“': '"', '”': '"', '→': '->', '·': '-' })[c] ?? '?')

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const out: string[] = []
  for (const para of safe(text).split('\n')) {
    let line = ''
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word
      if (font.widthOfTextAtSize(next, size) > width && line) {
        out.push(line)
        line = word
      } else line = next
    }
    out.push(line)
  }
  return out
}

/**
 * Client-facing quote PDF. Shows sell prices only: no tier names, no list
 * prices, no discount percentages (business rule 6).
 */
export async function renderQuotePdf(quote: Quote): Promise<Uint8Array> {
  const s = getStore()
  const company = s.companies.find((c) => c.id === quote.companyId)
  const contact = s.contacts.find((c) => c.id === quote.contactId)
  const owner = s.users.find((u) => u.id === quote.ownerSalesId)
  const doc = await PDFDocument.create()
  doc.setTitle(`${quote.number} v${quote.version}`)
  doc.setAuthor('SmartStitch')
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const serif = await doc.embedFont(StandardFonts.TimesRomanBold)

  let page: PDFPage = doc.addPage([595, 842])
  const W = 595
  const M = 44
  let y = 0
  const text = (t: string, x: number, yy: number, size = 9, f = font, color = NAVY) => page.drawText(safe(t), { x, y: yy, size, font: f, color })

  const header = () => {
    page.drawRectangle({ x: 0, y: 842 - 92, width: W, height: 92, color: NAVY })
    page.drawText('SmartStitch', { x: M, y: 842 - 50, size: 24, font: serif, color: rgb(1, 1, 1) })
    page.drawText('PREMIUM APPAREL MANUFACTURING', { x: M, y: 842 - 68, size: 7.5, font: bold, color: GOLD })
    page.drawText(safe(`QUOTE ${quote.number}${quote.version > 1 ? `  v${quote.version}` : ''}`), { x: W - M - bold.widthOfTextAtSize(safe(`QUOTE ${quote.number}${quote.version > 1 ? `  v${quote.version}` : ''}`), 12), y: 842 - 50, size: 12, font: bold, color: rgb(1, 1, 1) })
    const dates = `Issued ${new Date(quote.updatedAt).toDateString()}  |  Valid until ${new Date(quote.validUntil).toDateString()}`
    page.drawText(dates, { x: W - M - font.widthOfTextAtSize(dates, 8), y: 842 - 66, size: 8, font, color: rgb(0.85, 0.87, 0.92) })
    y = 842 - 120
  }
  const ensure = (h: number) => {
    if (y - h < 70) {
      page = doc.addPage([595, 842])
      header()
    }
  }
  header()

  text('PREPARED FOR', M, y, 7.5, bold, GREY)
  text('FROM', W / 2 + 10, y, 7.5, bold, GREY)
  y -= 14
  text(company?.name ?? '', M, y, 11, bold)
  text('SmartStitch', W / 2 + 10, y, 11, bold)
  y -= 13
  const left = [contact ? `${contact.firstName} ${contact.lastName}`.trim() : '', contact?.email ?? '', company ? countryName(company.country) : '']
  const right = [owner?.name ?? '', owner?.email ?? '', 'smartstitch.online']
  for (let i = 0; i < 3; i++) {
    text(left[i] ?? '', M, y, 9, font, GREY)
    text(right[i] ?? '', W / 2 + 10, y, 9, font, GREY)
    y -= 12
  }
  y -= 14

  // Table
  const cols = [
    { label: 'ITEM', x: M, w: 230 },
    { label: 'QTY', x: M + 240, w: 50 },
    { label: 'UNIT PRICE', x: M + 300, w: 90 },
    { label: 'TOTAL', x: M + 400, w: W - M - (M + 400) },
  ]
  const rightAlign = (t: string, col: (typeof cols)[number], yy: number, f = font, size = 9) => text(t, col.x + col.w - f.widthOfTextAtSize(safe(t), size), yy, size, f)
  page.drawRectangle({ x: M - 6, y: y - 6, width: W - 2 * M + 12, height: 20, color: rgb(0.96, 0.95, 0.92) })
  cols.forEach((c, i) => (i === 0 ? text(c.label, c.x, y, 7.5, bold, GREY) : rightAlign(c.label, c, y, bold, 7.5)))
  y -= 24

  for (const l of quote.lines) {
    const title = `${l.product}${l.designName ? ` - ${l.designName}` : ''}${l.isSample ? '  (SAMPLE)' : ''}`
    const spec = `${l.fabric}${l.gsm ? `, ${l.gsm} GSM` : ''}, ${l.fit} fit, ${DECORATION_LABEL[l.decoration]}${l.colour ? `, ${l.colour}` : ''}`
    const specLines = wrap(spec, font, 8, cols[0]!.w)
    ensure(18 + specLines.length * 10)
    text(title, M, y, 9.5, bold)
    rightAlign(String(l.quantity), cols[1]!, y)
    rightAlign(formatMoney(l.unitPriceMinor, quote.currency), cols[2]!, y)
    rightAlign(formatMoney(lineTotalMinor(l), quote.currency), cols[3]!, y, bold)
    y -= 12
    for (const sl of specLines) {
      text(sl, M, y, 8, font, GREY)
      y -= 10
    }
    if (l.isSample) {
      for (const sl of wrap('Sample cost is adjusted in the first bulk invoice if bulk is confirmed.', font, 7.5, cols[0]!.w)) {
        text(sl, M, y, 7.5, font, GOLD)
        y -= 10
      }
    }
    y -= 6
    page.drawLine({ start: { x: M - 6, y: y + 4 }, end: { x: W - M + 6, y: y + 4 }, thickness: 0.5, color: rgb(0.9, 0.9, 0.88) })
    y -= 8
  }

  const t = quoteTotals(quote.lines)
  ensure(70)
  const row = (label: string, v: number, strong = false) => {
    text(label, M + 300, y, strong ? 10.5 : 9, strong ? bold : font, strong ? NAVY : GREY)
    rightAlign(formatMoney(v, quote.currency), cols[3]!, y, strong ? bold : font, strong ? 10.5 : 9)
    y -= strong ? 18 : 14
  }
  if (t.sampleMinor) {
    row('Bulk', t.bulkMinor)
    row('Samples', t.sampleMinor)
  }
  row(`Total (${quote.currency})`, t.totalMinor, true)
  row(`${quote.terms.advancePercent}% advance`, Math.round((t.totalMinor * quote.terms.advancePercent) / 100))
  y -= 10

  const terms: [string, string][] = [
    ['Incoterm', quote.terms.incoterm],
    ['Freight', quote.terms.freight === 'air' ? 'Air freight' : 'Sea freight'],
    ['Payment', `${quote.terms.advancePercent}% advance. ${quote.terms.balanceRule}. ${quote.terms.paymentMethods}.`],
    ['Proof', 'Free digital proof before production. Production starts after proof approval.'],
    ['Lead time', quote.terms.leadTime],
    ['Taxes & duties', quote.terms.taxesNote],
    ['Validity', `Prices valid until ${new Date(quote.validUntil).toDateString()}.`],
  ]
  ensure(30)
  text('TERMS', M, y, 7.5, bold, GREY)
  y -= 14
  for (const [k, v] of terms) {
    const ls = wrap(v, font, 8.5, W - 2 * M - 100)
    ensure(ls.length * 11 + 4)
    text(k, M, y, 8.5, bold)
    for (const line of ls) {
      text(line, M + 100, y, 8.5, font, GREY)
      y -= 11
    }
    y -= 3
  }
  if (quote.notes) {
    ensure(30)
    y -= 6
    text('NOTES', M, y, 7.5, bold, GREY)
    y -= 13
    for (const line of wrap(quote.notes.replace(/^From lead L-\d+: /, ''), font, 8.5, W - 2 * M)) {
      ensure(12)
      text(line, M, y, 8.5, font, GREY)
      y -= 11
    }
  }

  const pages = doc.getPages()
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: 46 }, end: { x: W - M, y: 46 }, thickness: 0.5, color: GOLD })
    p.drawText(`SmartStitch  |  smartstitch.online  |  Page ${i + 1} of ${pages.length}`, { x: M, y: 32, size: 7.5, font, color: GREY })
  })
  return doc.save()
}
